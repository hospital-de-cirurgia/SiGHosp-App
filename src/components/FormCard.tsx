import { memo, useRef, type ReactNode } from 'react'
import { Pressable, StyleSheet, Text, View } from 'react-native'
import { Building2, ChevronRight, ClipboardCheck, FileText, ListChecks, type LucideIcon } from 'lucide-react-native'
import { plural, upper, type FormModel, type IdentificationField } from '../api/types'
import { FadeIn, Skeleton } from './motion'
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
      <Pressable
        accessibilityHint="Abre o formulário"
        accessibilityLabel={a11yLabel}
        accessibilityRole="button"
        style={({ pressed }) => [styles.card, pressed && styles.cardPressed]}
        onPress={() => onPressRef.current()}
      >
        <View style={styles.head}>
          <View style={[styles.well, !item.active && styles.wellOff]}>
            <FileText color={item.active ? colors.navy : colors.muted} size={18} strokeWidth={2.15} />
          </View>
          <View style={styles.copy}>
            <View style={styles.titleRow}>
              <Text numberOfLines={2} style={[styles.title, !item.active && styles.titleOff]}>
                {title}
              </Text>
              {item.active ? null : <Text style={styles.offMark}>Inativo</Text>}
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

        {identity.length || when ? (
          <Text numberOfLines={1} style={styles.foot}>
            {[identity.length ? identity.join(' · ') : null, when].filter(Boolean).join('  ·  ')}
          </Text>
        ) : null}
      </Pressable>
    </Wrap>
  )
}, sameForm)

function Stat({ icon: Icon, value, label }: { icon: LucideIcon; value: number; label: string }) {
  return (
    <View style={styles.stat}>
      <Icon color={colors.navy} size={14} strokeWidth={2.15} />
      <Text style={styles.statValue}>{value.toLocaleString('pt-BR')}</Text>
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
        <Skeleton height={40} radius={12} width={40} />
        <View style={styles.copy}>
          <Skeleton height={14} width="78%" />
          <Skeleton height={11} style={styles.skeletonGap} width="42%" />
        </View>
      </View>
      <View style={styles.stats}>
        <Skeleton height={52} radius={12} style={styles.statGrow} />
        <Skeleton height={52} radius={12} style={styles.statGrow} />
        <Skeleton height={52} radius={12} style={styles.statGrow} />
      </View>
      <Skeleton height={11} width="55%" />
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
  cardPressed: { opacity: 0.92 },
  head: { flexDirection: 'row', alignItems: 'flex-start', gap: 12 },
  well: {
    width: 40,
    height: 40,
    borderRadius: 12,
    backgroundColor: colors.navySoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  wellOff: { backgroundColor: colors.fill },
  copy: { flex: 1, minWidth: 0, gap: 3 },
  titleRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 8 },
  title: { flexShrink: 1, color: colors.ink, fontFamily: font.bold, fontSize: 15, lineHeight: 20 },
  titleOff: { color: colors.body },
  offMark: { color: colors.muted, fontFamily: font.semibold, fontSize: 11, lineHeight: 20 },
  sector: { color: colors.muted, fontFamily: font.medium, fontSize: 12, lineHeight: 16 },
  stats: { flexDirection: 'row', gap: 8 },
  stat: {
    flex: 1,
    minWidth: 0,
    backgroundColor: colors.fill,
    borderRadius: 12,
    paddingVertical: 8,
    paddingHorizontal: 8,
    gap: 2,
  },
  statValue: { color: colors.ink, fontFamily: font.bold, fontSize: 15, lineHeight: 18 },
  statLabel: { color: colors.muted, fontFamily: font.medium, fontSize: 11, lineHeight: 14 },
  foot: { color: colors.muted, fontFamily: font.medium, fontSize: 12, lineHeight: 16 },
  skeletonGap: { marginTop: 6 },
  statGrow: { flex: 1 },
})
