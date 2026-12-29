import { useCallback, useRef, useState } from 'react'
import { Pressable, ScrollView, StyleSheet, Text, View, type ScrollViewInstance } from 'react-native'
import { useFocusEffect, useNavigation, useScrollToTop } from '@react-navigation/native'
import type { NativeStackNavigationProp } from '@react-navigation/native-stack'
import { ChevronRight, FilePenLine } from 'lucide-react-native'
import { AvaliacoesIcon } from '../components/SighospIcons'
import { prefetchEvaluation } from '../api/evaluationCache'
import { errorText } from '../api/client'
import { toggleEvaluationConfirmation, toggleEvaluationStar } from '../api/evaluationMutations'
import { identificationOf, upper, type Evaluation } from '../api/types'
import { useAuth } from '../auth/AuthProvider'
import { can, PERMS } from '../auth/permissions'
import { HomeEvaluationCard } from '../components/HomeEvaluationCard'
import { EvaluationStatCards, type EvaluationStatKey } from '../components/EvaluationStatCards'
import { HomeHeader, HomeHeaderSpacer, type HomeStatTarget, type HomeSummary } from '../components/HomeHeader'
import { PullRefreshControl, PullRefreshIndicator } from '../components/PullRefreshIndicator'
import { Skeleton } from '../components/motion'
import { AlertBox, EmptyState, PrimaryButton, useStatusBar } from '../components/ui'
import { EvaluationSavedNotice } from '../components/EvaluationSavedNotice'
import { cellWidth, useLayout } from '../layout'
import { ensureOverview, OVERVIEW_KEY, peekEntry, reloadOverview } from '../modules/entry'
import type { HomeStack } from '../navigation/types'
import { useReportCreateLead } from '../navigation/createLead'
import { useModuleDockPadding } from '../navigation/moduleDock'
import { colors, font, listSurface, radius, shadowSoft, typography } from '../theme'

type Overview = {
  recent: Evaluation[]
  last_draft: Evaluation | null
  summary: HomeSummary & { saved?: number; forms_active?: number; starred?: number }
}

function isOverview(overview: Overview | null | undefined): overview is Overview {
  return Array.isArray(overview?.recent) && Boolean(overview?.summary)
}

function isBedField(key: string, label: string | null | undefined): boolean {
  return key.toLowerCase().includes('leito') || (label ?? '').toLowerCase().includes('leito')
}

/** Só o código do leito, no mesmo critério do cartão de avaliação. */
function draftBed(item: Evaluation): string {
  const stored = new Map(
    (item.identification_values ?? []).map((row) => [row.key ?? '', String(row.value ?? '').trim()]),
  )
  const fields = [...(item.form?.identification_fields ?? [])].sort((a, b) => (a.position ?? 0) - (b.position ?? 0))
  for (const field of fields) {
    if (!isBedField(field.key, field.label)) continue
    const raw = stored.get(field.key) ?? ''
    if (raw) return raw
  }
  return ''
}

function draftStarted(value: string | null | undefined): string | null {
  if (!value) return null
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return null
  const day = date.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit', year: 'numeric' })
  const time = date.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })
  return `${day}, ${time}`
}

function ResumeMark({ label, value }: { label: string; value: string }) {
  return (
    <View style={styles.resumeMark}>
      <Text style={styles.resumeMarkLabel}>{label}</Text>
      <Text numberOfLines={1} style={styles.resumeMarkValue}>{value}</Text>
    </View>
  )
}

function ResumeDraftCard({
  draft,
  drafts,
  onContinue,
}: {
  draft: Evaluation
  drafts: number | null
  onContinue: () => void
}) {
  const patient = draft.patient_name?.trim() || null
  const form = upper(draft.form?.name) || null
  const sector = draft.sector?.name ? upper(draft.sector.name) : null
  const asksPatient = identificationOf(draft.form).patient !== 'off'
  const attendance = draft.attendance_number?.trim() || null
  const bed = draftBed(draft)
  const title = patient || sector || (asksPatient ? 'Paciente não informado' : form || 'Avaliação')
  const showSector = Boolean(patient && sector)
  const showForm = Boolean(form && title !== form)
  const started = draftStarted(draft.created_at)
  const many = (drafts ?? 0) > 1
  const status = many ? 'Rascunho mais recente' : 'Rascunho pendente'
  const continueLabel = `Continuar rascunho de ${title}`

  return (
    <View style={styles.resumeCard}>
      <View style={styles.resumeMarkRow}>
        <FilePenLine accessible={false} color={colors.navy} size={22} strokeWidth={2.2} />
        <View style={styles.resumePill}>
          <Text accessibilityRole="header" style={styles.resumeStatus}>{status}</Text>
        </View>
      </View>
      {many ? (
        <Text style={styles.resumeNote}>
          Há {drafts} rascunhos. Continuar abre o mais recente.
        </Text>
      ) : null}
      <Text numberOfLines={2} style={styles.resumeTitle}>{title}</Text>
      {showForm ? <Text numberOfLines={3} style={styles.resumeForm}>{form}</Text> : null}
      {showSector ? <Text numberOfLines={2} style={styles.resumeDetail}>{sector}</Text> : null}
      {attendance || bed ? (
        <View style={styles.resumeMarks}>
          {attendance ? <ResumeMark label="Atendimento" value={attendance} /> : null}
          {bed ? <ResumeMark label="Leito" value={bed} /> : null}
        </View>
      ) : null}
      {started ? <Text style={styles.resumeWhen}>Iniciado em {started}</Text> : null}
      <PrimaryButton
        label={continueLabel}
        style={styles.resumeAction}
        title="Continuar rascunho"
        onPress={onContinue}
      />
    </View>
  )
}

function toSummary(overview: Overview): HomeSummary {
  return {
    today: overview.summary.today,
    drafts: overview.summary.drafts,
    starred: overview.summary.starred ?? 0,
  }
}

function todayLabel(): string {
  const raw = new Date().toLocaleDateString('pt-BR', {
    weekday: 'long',
    day: 'numeric',
    month: 'short',
  })
  const clean = raw.replace(/\./g, '')
  return clean.charAt(0).toUpperCase() + clean.slice(1)
}

function homeDetail(loading: boolean, error: string, hasSummary: boolean): string {
  if (error && !loading && !hasSummary) return 'Não foi possível carregar o resumo do dia'
  return todayLabel()
}

export function HomeScreen() {
  const layout = useLayout()
  const { leaveModule, user } = useAuth()
  const canManage = can(user, PERMS.evaluationsManage)
  const paddingBottom = useModuleDockPadding()
  const navigation = useNavigation<NativeStackNavigationProp<HomeStack>>()
  const cardWidth = cellWidth(layout.innerWidth, layout.listColumns, layout.listGap)
  const multiCol = layout.listColumns > 1
  const cached = peekEntry<Overview>(OVERVIEW_KEY)
  const cachedOverview = isOverview(cached) ? cached : null
  const [recent, setRecent] = useState<Evaluation[]>(cachedOverview?.recent ?? [])
  const [lastDraft, setLastDraft] = useState<Evaluation | null>(cachedOverview?.last_draft ?? null)
  const [summary, setSummary] = useState<HomeSummary | null>(cachedOverview ? toSummary(cachedOverview) : null)
  const [loading, setLoading] = useState(!cachedOverview)
  const [refreshing, setRefreshing] = useState(false)
  const [error, setError] = useState('')
  const loaded = useRef(Boolean(cachedOverview))
  const shortcutSequence = useRef(0)
  const scrollRef = useRef<ScrollViewInstance>(null)
  useScrollToTop(scrollRef)
  useStatusBar('light')
  useReportCreateLead(canManage && !loading && !error && recent.length === 0)

  const load = useCallback(async (mode: 'focus' | 'refresh' = 'focus') => {
    if (mode === 'refresh') setRefreshing(true)
    else if (!loaded.current) setLoading(true)
    try {
      const overview = mode === 'refresh' ? await reloadOverview<Overview>() : await ensureOverview<Overview>()
      if (!isOverview(overview)) throw new Error('A API retornou um resumo inválido para a tela inicial.')
      setRecent(overview.recent)
      setLastDraft(overview.last_draft ?? null)
      setSummary(toSummary(overview))
      setError('')
      loaded.current = true
    } catch (caught) {
      setError(errorText(caught))
    } finally {
      setLoading(false)
      setRefreshing(false)
    }
  }, [setLastDraft, setRecent])

  useFocusEffect(
    useCallback(() => {
      void load('focus')
    }, [load]),
  )

  function openList(period: 'today' | 'all' = 'all', lens: 'all' | 'starred' = 'all') {
    navigation.getParent()?.navigate('Avaliacoes', {
      screen: 'EvaluationsList',
      params: { lens, entry: { period, key: ++shortcutSequence.current } },
    })
  }

  function openStat(target: HomeStatTarget) {
    if (target === 'Avaliacoes') {
      openList('today')
      return
    }
    if (target === 'Estrelas') {
      openList('all', 'starred')
      return
    }
    navigation.getParent()?.navigate('Rascunhos', { screen: 'EvaluationsList', params: { slice: 'draft' } })
  }

  function openEvaluation(id: number) {
    prefetchEvaluation(id)
    navigation.navigate('EvaluationEditor', { id })
  }

  async function toggleStar(item: Evaluation) {
    const next = !item.starred
    setRecent((current) => current.map((row) => (row.id === item.id ? { ...row, starred: next } : row)))
    setSummary((current) => (current ? { ...current, starred: Math.max(0, (current.starred ?? 0) + (next ? 1 : -1)) } : current))
    try {
      const updated = await toggleEvaluationStar(item.id)
      setRecent((current) => current.map((row) => (row.id === item.id ? { ...row, ...updated } : row)))
    } catch (caught) {
      setRecent((current) => current.map((row) => (row.id === item.id ? { ...row, starred: item.starred } : row)))
      setSummary((current) => (current ? { ...current, starred: Math.max(0, (current.starred ?? 0) + (next ? -1 : 1)) } : current))
      setError(errorText(caught))
    }
  }

  async function toggleConfirm(item: Evaluation) {
    if (item.status === 'draft') return
    const next = !item.confirmed
    setRecent((current) => current.map((row) => (row.id === item.id ? { ...row, confirmed: next } : row)))
    try {
      const updated = await toggleEvaluationConfirmation(item.id)
      setRecent((current) => current.map((row) => (row.id === item.id ? { ...row, ...updated } : row)))
    } catch (caught) {
      setRecent((current) => current.map((row) => (row.id === item.id ? { ...row, confirmed: item.confirmed } : row)))
      setError(errorText(caught))
    }
  }

  return (
    <View style={styles.page}>
      <EvaluationSavedNotice />
      <HomeHeader
        detail={homeDetail(loading, error, Boolean(summary))}
        detailTone={!summary && error && !loading ? 'danger' : 'default'}
        onSwitchModule={() => void leaveModule()}
      />

      <HomeHeaderSpacer>
        <View style={styles.scrollFrame}>
          <ScrollView
            ref={scrollRef}
            contentContainerStyle={[styles.scroll, { paddingBottom }]}
            showsVerticalScrollIndicator={false}
            style={styles.scroller}
            refreshControl={<PullRefreshControl align="viewport" refreshing={refreshing} onRefresh={() => void load('refresh')} />}
          >
          {error ? (
            <View style={styles.alert}>
              <AlertBox tone="error" message={error} />
              <PrimaryButton title="Tentar novamente" tone="soft" onPress={() => void load('refresh')} />
            </View>
          ) : null}

          {canManage && lastDraft ? (
            <ResumeDraftCard
              draft={lastDraft}
              drafts={summary?.drafts ?? null}
              onContinue={() => openEvaluation(lastDraft.id)}
            />
          ) : null}

          <EvaluationStatCards
            counts={{ today: summary?.today, drafts: summary?.drafts, starred: summary?.starred ?? (summary ? 0 : null) }}
            variant="overview"
            onSelect={(key: EvaluationStatKey) => openStat(key === 'today' ? 'Avaliacoes' : key === 'drafts' ? 'Rascunhos' : 'Estrelas')}
          />

          <View style={[styles.sectionHead, layout.fontScale >= 1.3 && styles.sectionHeadStacked]}>
            <Text accessibilityRole="header" style={styles.sectionTitle}>
              Atividade recente
            </Text>
            <Pressable
              accessibilityLabel="Ver todas as avaliações"
              accessibilityRole="button"
              hitSlop={8}
              style={({ pressed }) => [styles.linkHit, pressed && styles.linkPressed]}
              onPress={() => openList()}
            >
              <Text numberOfLines={1} style={styles.sectionLink}>Ver todas</Text>
              <ChevronRight accessible={false} color={colors.accent} size={16} strokeWidth={2.2} />
            </Pressable>
          </View>

          {canManage && recent.length > 0 ? (
            <Text style={styles.swipeHint}>Deslize para favoritar ou confirmar</Text>
          ) : null}

          {loading ? (
            <View
              accessibilityLabel="Carregando avaliações recentes"
              accessibilityRole="progressbar"
              accessibilityState={{ busy: true }}
              style={[styles.stack, multiCol && styles.stackGrid]}
            >
              {[0, 1, 2, ...(multiCol ? [3] : [])].map((index) => (
                <View key={index} importantForAccessibility="no" style={[styles.skeletonCard, multiCol && { width: cardWidth }]}>
                  <View style={styles.skeletonHead}>
                    <Skeleton height={16} width="56%" />
                    <Skeleton height={13} width={52} />
                  </View>
                  <Skeleton height={12} width="68%" />
                  <View style={styles.skeletonMetaRow}>
                    <Skeleton height={12} width="32%" />
                    <Skeleton height={12} width="36%" />
                  </View>
                  <View style={styles.skeletonFoot}>
                    <Skeleton height={22} radius={11} width="46%" />
                    <Skeleton height={11} width={88} />
                  </View>
                </View>
              ))}
            </View>
          ) : recent.length === 0 && !error ? (
            <View style={styles.empty}>
              <EmptyState
                icon={AvaliacoesIcon}
                message="Nenhuma avaliação ainda"
                hint={canManage ? 'Toque em Nova avaliação para registrar a primeira.' : undefined}
                action={canManage ? { title: 'Nova avaliação', onPress: () => navigation.navigate('EvaluationEditor', { pick: true }) } : undefined}
              />
            </View>
          ) : (
            <View style={[styles.stack, multiCol && styles.stackGrid]}>
              {recent.map((item) => (
                <View key={item.id} style={multiCol ? { width: cardWidth, alignSelf: 'stretch' } : undefined}>
                  <HomeEvaluationCard
                    enter={false}
                    item={item}
                    swipeEnabled={canManage}
                    onConfirm={canManage ? () => void toggleConfirm(item) : undefined}
                    onPress={() => openEvaluation(item.id)}
                    onStar={canManage ? () => void toggleStar(item) : undefined}
                  />
                </View>
              ))}
            </View>
          )}
          </ScrollView>
          <PullRefreshIndicator align="viewport" safeArea={false} top={8} visible={refreshing} />
        </View>
      </HomeHeaderSpacer>

    </View>
  )
}

const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: colors.navy },
  scrollFrame: { flex: 1, position: 'relative' },
  scroller: { flex: 1 },
  scroll: { flexGrow: 1 },
  alert: { marginBottom: 12, gap: 8 },

  sectionHead: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'space-between',
    columnGap: 12,
    rowGap: 4,
    marginTop: 8,
    marginBottom: 2,
    minHeight: 40,
  },
  sectionHeadStacked: {
    flexDirection: 'column',
    alignItems: 'flex-start',
  },
  sectionTitle: {
    color: colors.ink,
    fontFamily: font.semibold,
    ...typography.section,
    letterSpacing: -0.3,
  },
  linkHit: {
    minHeight: 44,
    minWidth: 48,
    paddingLeft: 8,
    flexDirection: 'row',
    alignItems: 'center',
    flexShrink: 0,
    gap: 2,
  },
  linkPressed: { opacity: 0.7 },
  sectionLink: {
    color: colors.accent,
    fontFamily: font.semibold,
    fontSize: typography.label.fontSize,
    flexShrink: 0,
  },
  swipeHint: {
    color: colors.muted,
    fontFamily: font.regular,
    fontSize: typography.meta.fontSize,
    marginBottom: 10,
  },

  resumeCard: { ...listSurface, ...shadowSoft, padding: 16, gap: 6, marginBottom: 12 },
  resumeMarkRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  resumePill: {
    alignSelf: 'flex-start',
    flexShrink: 1,
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: radius.pill,
    backgroundColor: colors.accent,
  },
  resumeStatus: { color: colors.onAccent, fontFamily: font.semibold, fontSize: typography.label.fontSize },
  resumeNote: { color: colors.muted, fontFamily: font.medium, ...typography.meta },
  resumeTitle: { color: colors.ink, fontFamily: font.semibold, ...typography.section, letterSpacing: -0.3, marginTop: 4 },
  resumeForm: { color: colors.muted, fontFamily: font.medium, ...typography.meta },
  resumeDetail: { color: colors.muted, fontFamily: font.medium, ...typography.meta },
  resumeMarks: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 6, marginTop: 4 },
  resumeMark: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    maxWidth: '100%',
    backgroundColor: colors.white,
    borderRadius: radius.pill,
    paddingVertical: 2,
    paddingHorizontal: 8,
    minHeight: 28,
  },
  resumeMarkLabel: { flexShrink: 1, color: colors.muted, fontFamily: font.medium, fontSize: typography.meta.fontSize },
  resumeMarkValue: { flexShrink: 1, color: colors.navy, fontFamily: font.semibold, fontSize: typography.meta.fontSize, fontVariant: ['tabular-nums'] },
  resumeWhen: { color: colors.muted, fontFamily: font.medium, ...typography.meta, fontVariant: ['tabular-nums'], marginTop: 2 },
  resumeAction: { alignSelf: 'flex-start', marginTop: 8 },
  stack: { gap: 12 },
  stackGrid: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'stretch' },
  empty: { width: '100%', flexGrow: 1, minHeight: 240 },
  skeletonCard: {
    ...listSurface,
    padding: 16,
    gap: 10,
  },
  skeletonHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 },
  skeletonMetaRow: { flexDirection: 'row', alignItems: 'center', gap: 24, paddingTop: 2 },
  skeletonFoot: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.lineSoft,
    paddingTop: 10,
  },
})
