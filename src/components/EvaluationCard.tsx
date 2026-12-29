import { StyleSheet, Text, View } from 'react-native'
import { ChevronRight, ClipboardCheck } from 'lucide-react-native'
import { evaluationSubtitle, evaluationTitle, identificationOf, shortDate, upper, type Evaluation } from '../api/types'
import { FadeIn, PressableScale } from './motion'
import { colors, font, listSurface, typography } from '../theme'

function when(value: string | null | undefined): string {
  if (!value) return '—'
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return '—'
  const now = new Date()
  const start = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime()
  const day = 24 * 60 * 60 * 1000
  if (date.getTime() >= start) return date.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })
  if (date.getTime() >= start - day) return 'Ontem'
  return shortDate(value)
}

export function EvaluationCard({
  item,
  delay = 0,
  dense = false,
  onPress,
}: {
  item: Evaluation
  delay?: number
  /** Lista clínica: mais compacta, sem avatar grande. */
  dense?: boolean
  onPress: () => void
}) {
  const title = evaluationTitle(item)
  const draft = item.status === 'draft'
  const meta = [
    item.sector?.name ? upper(item.sector.name) : null,
    identificationOf(item.form).attendance !== 'off' ? (item.attendance_number ? `Atend. ${item.attendance_number}` : 'Sem atendimento') : null,
  ].filter(Boolean)

  const whenLabel = when(item.created_at)
  const a11yLabel = [title, evaluationSubtitle(item), draft ? 'Rascunho' : null, whenLabel, ...meta].filter(Boolean).join(', ')

  return (
    <FadeIn delay={delay}>
      <PressableScale
        accessibilityHint="Abre a avaliação"
        accessibilityLabel={a11yLabel}
        accessibilityRole="button"
        scaleTo={0.985}
        style={[styles.card, dense && styles.cardDense]}
        onPress={onPress}
      >
        {!dense ? (
          <View accessible={false} importantForAccessibility="no" style={[styles.avatar, draft && styles.avatarDraft]}>
            <ClipboardCheck color={draft ? colors.warn : colors.navy} size={18} strokeWidth={1.5} />
          </View>
        ) : (
          <View accessible={false} importantForAccessibility="no" style={[styles.rail, draft && styles.railDraft]} />
        )}
        <View accessible={false} importantForAccessibility="no" style={styles.copy}>
          <View style={styles.top}>
            <Text numberOfLines={1} style={[styles.title, dense && styles.titleDense]}>
              {title}
            </Text>
            <Text style={styles.date}>{whenLabel}</Text>
            <ChevronRight color={colors.faint} size={16} strokeWidth={1.5} />
          </View>
          <Text numberOfLines={1} style={[styles.subtitle, dense && styles.subtitleDense]}>
            {[evaluationSubtitle(item), ...meta].filter(Boolean).join(' · ')}
          </Text>
          {draft ? (
            <View style={styles.metaRow}>
              <View style={styles.draft}>
                <View style={styles.draftDot} />
                <Text style={styles.draftText}>Rascunho</Text>
              </View>
            </View>
          ) : null}
        </View>
      </PressableScale>
    </FadeIn>
  )
}

const styles = StyleSheet.create({
  card: {
    ...listSurface,
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 12,
    paddingVertical: 14,
    paddingLeft: 14,
    paddingRight: 12,
    marginBottom: 8,
  },
  cardDense: {
    alignItems: 'center',
    gap: 8,
    borderRadius: 0,
    borderWidth: 0,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.line,
    paddingVertical: 11,
    paddingLeft: 12,
    paddingRight: 10,
    marginBottom: 0,
  },
  avatar: { width: 40, height: 40, borderRadius: 12, backgroundColor: colors.navySoft, alignItems: 'center', justifyContent: 'center' },
  avatarDraft: { backgroundColor: colors.warnSoft },
  rail: { width: 3, alignSelf: 'stretch', borderRadius: 2, backgroundColor: colors.line, marginVertical: 2 },
  railDraft: { backgroundColor: colors.warn },
  copy: { flex: 1, minWidth: 0 },
  top: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  title: { flex: 1, color: colors.ink, fontFamily: font.semibold, fontSize: typography.itemTitle.fontSize },
  titleDense: { fontSize: typography.secondary.fontSize },
  date: { color: colors.muted, fontFamily: font.medium, fontSize: typography.meta.fontSize },
  subtitle: { color: colors.body, fontFamily: font.medium, fontSize: typography.meta.fontSize, marginTop: 2, marginRight: 18 },
  subtitleDense: { fontSize: typography.meta.fontSize, color: colors.muted, marginTop: 1 },
  metaRow: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 6, marginRight: 18 },
  draft: { flexDirection: 'row', alignItems: 'center', gap: 5, paddingHorizontal: 8, paddingVertical: 3, borderRadius: 999, backgroundColor: colors.warnSoft },
  draftDot: { width: 6, height: 6, borderRadius: 3, backgroundColor: colors.warn },
  draftText: { color: colors.warn, fontFamily: font.semibold, fontSize: typography.micro.fontSize },
})
