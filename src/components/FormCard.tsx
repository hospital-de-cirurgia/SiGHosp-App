import { memo, useRef, type ReactNode } from 'react'
import { StyleSheet, Text, View } from 'react-native'
import { Building2, ChevronRight, ClipboardCheck, FileText, ListChecks, type LucideIcon } from 'lucide-react-native'
import { plural, upper, type FormModel, type IdentificationField } from '../api/types'
import { FadeIn, PressableScale, Skeleton } from './motion'
import { colors, font, radius, shadowSoft } from '../theme'

type FormCardProps = { item: FormModel; delay?: number; enter?: boolean; onPress: () => void }

function sameForm(prev: FormCardProps, next: FormCardProps): boolean {
  return prev.item === next.item && prev.delay === next.delay && prev.enter === next.enter
}

function asks(item: FormModel, field: IdentificationField): boolean {
  const mode = item.identification?.[field]
  return mode != null && mode !== 'off'
}

function updatedLabel(value: string | null | undefined): string {
  if (!value) return ''
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return ''
  const day = date
    .toLocaleDateString('pt-BR', { day: '2-digit', month: 'short' })
    .replace('.', '')
    .replace(/\s+de\s+/i, ' ')
  return `Atualizado ${day}`
}

export const FormCard = memo(function FormCard({ item, delay = 0, enter = true, onPress }: FormCardProps) {
  const onPressRef = useRef(onPress)
  onPressRef.current = onPress
  const Wrap = enter ? FadeIn : Plain
  const questions = item.questions_count ?? item.questions?.length ?? 0
  const evaluations = item.evaluations_count
  const sectors = item.sectors_count
  const sector = upper(item.sector?.name) || 'SEM SETOR'
  const title = upper(item.name)
  const identity = [
    asks(item, 'patient') ? 'Paciente' : null,
    asks(item, 'attendance') ? 'Atendimento' : null,
  ].filter(Boolean)
  const when = updatedLabel(item.updated_at)
  const foot = [identity.length ? identity.join(' · ') : null, when].filter(Boolean).join('  ·  ')
  const a11yLabel = [
    title,
    item.active ? 'Ativo' : 'Inativo',
    sector,
    plural(questions, 'pergunta', 'perguntas'),
    evaluations != null ? plural(evaluations, 'avaliação', 'avaliações') : null,
    sectors ? plural(sectors, 'setor permitido', 'setores permitidos') : null,
    identity.length ? `Identifica ${identity.join(' e ')}` : null,
    when,
  ]
    .filter(Boolean)
    .join(', ')

  return (
    <Wrap delay={delay}>
      <PressableScale
        accessibilityHint="Abre o formulário"
        accessibilityLabel={a11yLabel}
        accessibilityRole="button"
        scaleTo={0.985}
        style={styles.card}
        onPress={() => onPressRef.current()}
      >
        <View style={styles.head}>
          <View style={[styles.wellRing, !item.active && styles.wellRingOff]}>
            <View style={[styles.well, !item.active && styles.wellOff]}>
              <FileText color={item.active ? colors.navy : colors.muted} size={18} strokeWidth={2.15} />
            </View>
          </View>
          <View style={styles.copy}>
            <View style={styles.titleRow}>
              <Text numberOfLines={2} style={[styles.title, !item.active && styles.titleOff]}>
                {title}
              </Text>
              {item.active ? null : (
                <View style={styles.offPill}>
                  <Text style={styles.offPillText}>Inativo</Text>
                </View>
              )}
            </View>
            <Text numberOfLines={1} style={styles.sector}>
              {sector}
            </Text>
          </View>
          <ChevronRight color={colors.faint} size={18} strokeWidth={2.2} />
        </View>

        <View style={styles.stats}>
          <Stat icon={ListChecks} value={questions} label={questions === 1 ? 'pergunta' : 'perguntas'} />
          {evaluations != null ? <Stat icon={ClipboardCheck} value={evaluations} label={evaluations === 1 ? 'avaliação' : 'avaliações'} /> : null}
          {sectors ? <Stat icon={Building2} value={sectors} label={sectors === 1 ? 'setor' : 'setores'} /> : null}
        </View>

        {foot ? (
          <View style={styles.footRow}>
            <Text numberOfLines={1} style={styles.foot}>
              {foot}
            </Text>
          </View>
        ) : null}
      </PressableScale>
    </Wrap>
  )
}, sameForm)

function Stat({ icon: Icon, value, label }: { icon: LucideIcon; value: number; label: string }) {
  return (
    <View style={styles.stat}>
      <View style={styles.statTop}>
        <View style={styles.statIcon}>
          <Icon color={colors.navy} size={12} strokeWidth={2.2} />
        </View>
        <Text style={styles.statValue}>{value.toLocaleString('pt-BR')}</Text>
      </View>
      <Text numberOfLines={1} style={styles.statLabel}>
        {label}
      </Text>
    </View>
  )
}

export function FormCardSkeleton() {
  return (
    <View style={styles.card}>
      <View style={styles.head}>
        <View style={styles.wellRing}>
          <Skeleton height={40} radius={12} width={40} />
        </View>
        <View style={styles.copy}>
          <Skeleton height={15} width="78%" />
          <Skeleton height={11} style={styles.skeletonGap} width="42%" />
        </View>
      </View>
      <View style={styles.stats}>
        <Skeleton height={56} radius={12} style={styles.statGrow} />
        <Skeleton height={56} radius={12} style={styles.statGrow} />
        <Skeleton height={56} radius={12} style={styles.statGrow} />
      </View>
      <View style={styles.footRow}>
        <Skeleton height={11} width="55%" />
      </View>
    </View>
  )
}

function Plain({ children }: { children: ReactNode; delay?: number }) {
  return <>{children}</>
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: colors.white,
    borderRadius: radius.lg,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.line,
    padding: 14,
    gap: 12,
    ...shadowSoft,
  },
  head: { flexDirection: 'row', alignItems: 'flex-start', gap: 12 },
  wellRing: {
    width: 44,
    height: 44,
    borderRadius: 14,
    padding: 2,
    backgroundColor: colors.navyMist,
    alignItems: 'center',
    justifyContent: 'center',
  },
  wellRingOff: { backgroundColor: colors.fill },
  well: {
    width: 40,
    height: 40,
    borderRadius: 12,
    backgroundColor: colors.navySoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  wellOff: { backgroundColor: colors.white },
  copy: { flex: 1, minWidth: 0, gap: 4 },
  titleRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 8 },
  title: {
    flexShrink: 1,
    color: colors.ink,
    fontFamily: font.bold,
    fontSize: 15,
    lineHeight: 20,
    letterSpacing: -0.3,
  },
  titleOff: { color: colors.body },
  offPill: {
    marginTop: 1,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: radius.pill,
    backgroundColor: colors.fill,
  },
  offPillText: { color: colors.muted, fontFamily: font.semibold, fontSize: 10, lineHeight: 12 },
  sector: { color: colors.muted, fontFamily: font.medium, fontSize: 12, lineHeight: 16 },
  stats: { flexDirection: 'row', gap: 8 },
  stat: {
    flex: 1,
    minWidth: 0,
    backgroundColor: colors.navyMist,
    borderRadius: 12,
    paddingVertical: 10,
    paddingHorizontal: 10,
    gap: 6,
  },
  statTop: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  statIcon: {
    width: 22,
    height: 22,
    borderRadius: 8,
    backgroundColor: colors.white,
    alignItems: 'center',
    justifyContent: 'center',
  },
  statValue: {
    color: colors.ink,
    fontFamily: font.extrabold,
    fontSize: 16,
    lineHeight: 20,
    fontVariant: ['tabular-nums'],
  },
  statLabel: { color: colors.muted, fontFamily: font.medium, fontSize: 11, lineHeight: 14 },
  footRow: {
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.lineSoft,
    paddingTop: 10,
  },
  foot: { color: colors.muted, fontFamily: font.medium, fontSize: 11, lineHeight: 15 },
  skeletonGap: { marginTop: 6 },
  statGrow: { flex: 1 },
})
