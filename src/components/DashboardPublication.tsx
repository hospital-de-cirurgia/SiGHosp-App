import { useEffect, useRef, useState } from 'react'
import { Animated, Easing, Platform, StyleSheet, Text, View } from 'react-native'
import * as Haptics from 'expo-haptics'
import {
  Bell,
  BellOff,
  Check,
  CheckCircle2,
  CircleAlert,
  FilterX,
  RefreshCw,
  RotateCcw,
  Send,
  Users,
} from 'lucide-react-native'
import { initials } from '../api/types'
import { ConfirmationActions } from './Confirmation'
import type { Range } from './DateRange'
import { PressableScale, Skeleton, useReduceMotion } from './motion'
import { AlertBox, PrimaryButton, Sheet, type Icon } from './ui'
import { colors, font, motion, radius, typography } from '../theme'
import { useDashboardPublication } from './useDashboardPublication'

export function publicationMonth({ from, to }: Range) {
  const year = from.getFullYear()
  const number = from.getMonth()
  const today = new Date()
  const last = year === today.getFullYear() && number === today.getMonth()
    ? today.getDate()
    : new Date(year, number + 1, 0).getDate()
  if (year !== to.getFullYear() || number !== to.getMonth() || from.getDate() !== 1 || to.getDate() !== last) return null

  return year + '-' + String(number + 1).padStart(2, '0')
}

function capitalize(text: string) {
  return text ? text.charAt(0).toUpperCase() + text.slice(1) : text
}

function PublicationGlyph({ published, correction, failed, pending, sealing }: {
  published: boolean
  correction: boolean
  failed: boolean
  pending: boolean
  sealing: boolean
}) {
  const reduce = useReduceMotion()
  const [scale] = useState(() => new Animated.Value(1))
  const color = failed ? colors.dangerOnDark : published ? colors.okSoft : pending ? colors.onDarkMuted : colors.accentOnDark
  const Icon = failed ? CircleAlert : published ? Check : correction ? RefreshCw : Send

  useEffect(() => {
    if (!sealing || reduce) {
      scale.setValue(1)
      return
    }
    scale.setValue(0.92)
    const enter = Animated.timing(scale, {
      toValue: 1,
      duration: motion.base,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: motion.native,
    })
    enter.start()
    return () => enter.stop()
  }, [reduce, scale, sealing])

  return (
    <Animated.View style={!reduce && sealing ? { transform: [{ scale }] } : null}>
      <Icon color={color} size={20} strokeWidth={2} />
    </Animated.View>
  )
}

function EffectRow({ icon: Glyph, title, detail, tint = colors.navy, wellBg = colors.white }: {
  icon: Icon
  title: string
  detail: string
  tint?: string
  wellBg?: string
}) {
  return (
    <View style={styles.effectRow}>
      <View style={[styles.effectIcon, { backgroundColor: wellBg }]}>
        <Glyph color={tint} size={16} strokeWidth={2} />
      </View>
      <View style={styles.effectCopy}>
        <Text style={styles.effectTitle}>{title}</Text>
        <Text style={styles.effectDetail}>{detail}</Text>
      </View>
    </View>
  )
}

export function DashboardPublication({ id, name, month }: { id: number; name: string; month: string }) {
  const state = useDashboardPublication(id, month)
  const [limit, setLimit] = useState(12)
  const [sealing, setSealing] = useState(false)
  const pendingSeal = useRef(false)
  const people = state.preview?.recipients ?? []
  const published = state.published
  const revision = state.revision > 0 ? state.revision : 0
  const failed = Boolean(state.error) && !state.open
  const pending = state.loading && !state.open
  const correction = !published && revision > 0
  const notificationsOn = Boolean(state.preview?.notifications_enabled)
  const monthText = capitalize(state.monthLabel)

  const review = () => {
    setLimit(12)
    void state.review()
  }

  useEffect(() => {
    if (!pendingSeal.current || !state.published) return
    pendingSeal.current = false
    setSealing(true)
    if (Platform.OS !== 'web') void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => undefined)
  }, [state.published])

  const stampLabel = published && revision
    ? `Indicadores publicados, revisão ${revision}, ${state.monthLabel}`
    : `${state.trigger}, ${state.monthLabel}`

  const statusTone = published
    ? { bg: colors.okSoft, ink: colors.okStrong, label: revision ? `Publicada · Rev. ${revision}` : 'Publicada', Icon: CheckCircle2 }
    : correction
      ? { bg: colors.warnSoft, ink: colors.warn, label: `Reaberta · Rev. ${revision}`, Icon: RefreshCw }
      : { bg: colors.accentSoft, ink: colors.accent, label: 'Pronta para publicar', Icon: Send }

  const remaining = Math.max(0, people.length - limit)

  return (
    <>
      <PressableScale
        accessibilityRole="button"
        accessibilityLabel={stampLabel}
        accessibilityHint={published ? 'Ver status e opção de reabertura' : 'Conferir o que acontece e os destinatários antes de publicar'}
        accessibilityState={{ expanded: state.open, busy: state.loading, disabled: state.loading }}
        disabled={state.loading}
        pressedStyle={styles.pressed}
        style={styles.icon}
        onPress={review}
      >
        <PublicationGlyph correction={correction} failed={failed} pending={pending} published={published} sealing={sealing} />
      </PressableScale>

      <Sheet
        open={state.open}
        title={state.loading || state.error ? 'Publicação de indicadores' : state.action}
        onClose={state.close}
        footer={
          <ConfirmationActions
            confirmLabel={state.loading ? '' : state.error ? 'Conferir novamente' : state.confirmation}
            busy={state.busy}
            onClose={state.close}
            onConfirm={() => {
              pendingSeal.current = !state.published && !state.error
              if (state.error) review()
              else void state.confirm()
            }}
          />
        }
      >
        <View style={styles.body}>
          <View style={styles.heroCard}>
            <View style={[styles.heroIcon, { backgroundColor: statusTone.bg }]}>
              <statusTone.Icon color={statusTone.ink} size={22} strokeWidth={2.05} />
            </View>
            <View style={styles.heroCopy}>
              <Text numberOfLines={2} style={styles.heroTitle}>{name}</Text>
              <Text style={styles.heroMonth}>{monthText}</Text>
              {!state.loading && !state.error ? (
                <View style={[styles.statusPill, { backgroundColor: statusTone.bg }]}>
                  <Text style={[styles.statusText, { color: statusTone.ink }]}>{statusTone.label}</Text>
                </View>
              ) : null}
            </View>
          </View>

          {state.loading ? (
            <View accessibilityLabel="Conferindo a competência" accessibilityLiveRegion="polite" style={styles.skeletonBox}>
              <Skeleton height={14} width="44%" />
              <Skeleton height={12} width="92%" />
              <Skeleton height={12} width="78%" />
              <Skeleton height={12} width="64%" />
            </View>
          ) : state.error ? (
            <AlertBox tone="error" message={state.error} />
          ) : published ? (
            <View style={styles.effectsCard}>
              <Text accessibilityRole="header" style={styles.sectionLabel}>O que acontece ao reabrir</Text>
              <EffectRow
                icon={RotateCcw}
                title="Volta para revisão"
                detail="A competência fica aberta para que você possa publicar uma nova revisão depois."
                tint={colors.warn}
                wellBg={colors.warnSoft}
              />
              <EffectRow
                icon={BellOff}
                title="Não envia novo aviso"
                detail={`O aviso da revisão ${revision} continua na central de Avisos de quem recebeu.`}
                tint={colors.muted}
                wellBg={colors.fill}
              />
            </View>
          ) : (
            <>
              <View style={styles.effectsCard}>
                <Text accessibilityRole="header" style={styles.sectionLabel}>O que acontece ao confirmar</Text>
                <EffectRow
                  icon={CheckCircle2}
                  title={correction ? `Publica a revisão ${revision + 1}` : 'Registra a competência como publicada'}
                  detail={
                    correction
                      ? `Substitui a revisão ${revision} e registra que houve correção nos dados do mês.`
                      : 'Marca os indicadores desta competência como oficiais (revisão 1).'
                  }
                  tint={correction ? colors.warn : colors.okStrong}
                  wellBg={correction ? colors.warnSoft : colors.okSoft}
                />
                {!notificationsOn ? (
                  <EffectRow
                    icon={BellOff}
                    title="Avisos automáticos desligados"
                    detail="A publicação fica registrada no histórico, mas nenhuma notificação é disparada."
                    tint={colors.muted}
                    wellBg={colors.fill}
                  />
                ) : !people.length ? (
                  <EffectRow
                    icon={BellOff}
                    title="Sem destinatários com acesso"
                    detail="Ninguém receberá notificação neste momento. A publicação fica registrada."
                    tint={colors.muted}
                    wellBg={colors.fill}
                  />
                ) : (
                  <EffectRow
                    icon={Bell}
                    title={
                      correction
                        ? `Notifica ${people.length} ${people.length === 1 ? 'pessoa' : 'pessoas'} sobre a correção`
                        : `Notifica ${people.length} ${people.length === 1 ? 'pessoa' : 'pessoas'} com acesso`
                    }
                    detail="Enviado na central de Avisos e como push no celular de quem tem o app."
                    tint={colors.accent}
                    wellBg={colors.accentSoft}
                  />
                )}
                <EffectRow
                  icon={FilterX}
                  title="Cobre o painel inteiro"
                  detail="Filtros aplicados nesta tela (como setor ou meta) não restringem a publicação."
                  tint={colors.navy}
                  wellBg={colors.navySoft}
                />
              </View>

              {notificationsOn && people.length > 0 ? (
                <View style={styles.audienceSection}>
                  <View style={styles.audienceHead}>
                    <Users color={colors.navy} size={16} strokeWidth={2.1} />
                    <Text accessibilityRole="header" style={styles.heading}>Destinatários</Text>
                    <View style={styles.countPill}>
                      <Text style={styles.countText}>{people.length}</Text>
                    </View>
                  </View>
                  <View style={styles.peopleCard}>
                    {people.slice(0, limit).map((person, index) => (
                      <View
                        key={person.id}
                        style={[styles.person, index > 0 && styles.personLine]}
                      >
                        <View style={styles.avatar}>
                          <Text style={styles.avatarText}>{initials(person.name)}</Text>
                        </View>
                        <View style={styles.personCopy}>
                          <Text numberOfLines={1} style={styles.name}>{person.name}</Text>
                          {person.username ? (
                            <Text numberOfLines={1} style={styles.username}>@{person.username}</Text>
                          ) : null}
                        </View>
                      </View>
                    ))}
                  </View>
                  {remaining > 0 ? (
                    <PrimaryButton
                      title={`Ver mais ${remaining} ${remaining === 1 ? 'destinatário' : 'destinatários'}`}
                      tone="soft"
                      onPress={() => setLimit(limit + 12)}
                    />
                  ) : null}
                </View>
              ) : null}
            </>
          )}
        </View>
      </Sheet>
    </>
  )
}

const styles = StyleSheet.create({
  icon: {
    width: 48,
    height: 48,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radius.lg,
    backgroundColor: colors.darkLift,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.darkLiftStrong,
  },
  pressed: { backgroundColor: colors.darkLiftStrong },
  body: { paddingHorizontal: 8, paddingBottom: 16, gap: 16 },
  heroCard: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 12,
    padding: 14,
    borderRadius: radius.lg,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.line,
  },
  heroIcon: {
    width: 44,
    height: 44,
    borderRadius: radius.md,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  heroCopy: { flex: 1, minWidth: 0, gap: 2 },
  heroTitle: { color: colors.ink, fontFamily: font.semibold, ...typography.itemTitle },
  heroMonth: { color: colors.muted, fontFamily: font.medium, ...typography.secondary },
  statusPill: {
    alignSelf: 'flex-start',
    marginTop: 6,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: radius.pill,
  },
  statusText: { fontFamily: font.semibold, fontSize: typography.micro.fontSize },
  skeletonBox: {
    padding: 16,
    gap: 12,
    borderRadius: radius.lg,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.line,
  },
  effectsCard: {
    padding: 14,
    gap: 14,
    borderRadius: radius.lg,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.line,
  },
  sectionLabel: {
    color: colors.ink,
    fontFamily: font.semibold,
    fontSize: typography.label.fontSize,
  },
  effectRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 10,
  },
  effectIcon: {
    width: 32,
    height: 32,
    borderRadius: radius.pill,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
    marginTop: 1,
  },
  effectCopy: { flex: 1, minWidth: 0, gap: 2 },
  effectTitle: { color: colors.ink, fontFamily: font.semibold, ...typography.meta },
  effectDetail: { color: colors.muted, fontFamily: font.regular, ...typography.meta },
  audienceSection: { gap: 10 },
  audienceHead: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 2 },
  heading: { fontSize: typography.itemTitle.fontSize, fontFamily: font.semibold, color: colors.ink },
  countPill: {
    minWidth: 24,
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: radius.pill,
    backgroundColor: colors.accentSoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  countText: {
    color: colors.accent,
    fontFamily: font.semibold,
    fontSize: typography.micro.fontSize,
    fontVariant: ['tabular-nums'],
  },
  peopleCard: {
    borderRadius: radius.lg,
    backgroundColor: colors.white,
    borderWidth: 1,
    borderColor: colors.line,
    overflow: 'hidden',
  },
  person: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  personLine: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.lineSoft },
  avatar: {
    width: 34,
    height: 34,
    borderRadius: radius.pill,
    backgroundColor: colors.navySoft,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  avatarText: { color: colors.navy, fontFamily: font.semibold, fontSize: typography.micro.fontSize },
  personCopy: { flex: 1, minWidth: 0, gap: 1 },
  name: { ...typography.secondary, fontFamily: font.medium, color: colors.ink },
  username: { ...typography.meta, fontFamily: font.regular, color: colors.muted },
})
