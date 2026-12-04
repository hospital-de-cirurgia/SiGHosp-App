import { CalendarDays, Check, ChevronRight, FilePenLine, Star } from 'lucide-react-native'
import { StyleSheet, Text, View } from 'react-native'
import { useLayout } from '../layout'
import { PressableScale } from './motion'
import { colors, font, radius, shadowSoft } from '../theme'

export type EvaluationStatKey = 'today' | 'drafts' | 'starred'
type Counts = Partial<Record<EvaluationStatKey, number | null>>

const ITEMS: { key: EvaluationStatKey; label: string; icon: typeof CalendarDays; tint: string; ink: string }[] = [
  { key: 'today', label: 'Hoje', icon: CalendarDays, tint: colors.navySoft, ink: colors.navy },
  { key: 'drafts', label: 'Rascunhos', icon: FilePenLine, tint: colors.fill, ink: colors.body },
  { key: 'starred', label: 'Com estrela', icon: Star, tint: colors.warnSoft, ink: colors.warn },
]

export function EvaluationStatCards({
  counts,
  selected,
  onSelect,
}: {
  counts: Counts
  selected?: EvaluationStatKey
  onSelect: (key: EvaluationStatKey) => void
}) {
  const { innerWidth, fontScale } = useLayout()
  const readableWidth = innerWidth / Math.max(1, fontScale)
  const stack = readableWidth < 270
  const horizontal = stack || readableWidth >= 580

  return (
    <View style={[styles.row, stack && styles.stack]}>
      {ITEMS.map(({ key, label, icon: Icon, tint, ink }) => {
        const count = counts[key]
        const active = selected === key
        const displayCount = count?.toLocaleString('pt-BR')
        const Affordance = active ? Check : ChevronRight
        return (
          <PressableScale
            key={key}
            accessibilityLabel={displayCount == null ? `${label}, carregando` : `${label}: ${displayCount}`}
            accessibilityRole="button"
            accessibilityState={{ selected: active, busy: count == null }}
            scaleTo={0.97}
            style={[
              styles.card,
              !stack && styles.column,
              horizontal && styles.cardHorizontal,
              active && { backgroundColor: tint, borderColor: ink },
            ]}
            onPress={() => onSelect(key)}
          >
            <View style={[styles.content, horizontal && styles.contentHorizontal]}>
              <View style={[styles.icon, { backgroundColor: active ? colors.white : tint }]}>
                <Icon accessible={false} color={ink} size={17} strokeWidth={2.1} />
              </View>
              <View style={[styles.copy, horizontal && styles.copyHorizontal]}>
                <Text adjustsFontSizeToFit minimumFontScale={0.75} numberOfLines={1} style={[styles.count, { color: ink }]}>
                  {displayCount ?? '–'}
                </Text>
                <Text style={[styles.label, active && { color: ink, fontFamily: font.bold }]}>{label}</Text>
              </View>
            </View>
            <View style={[styles.affordance, horizontal && styles.affordanceHorizontal, active && { backgroundColor: ink }]}>
              <Affordance accessible={false} color={active ? colors.white : colors.muted} size={14} strokeWidth={2.2} />
            </View>
          </PressableScale>
        )
      })}
    </View>
  )
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', gap: 8, marginBottom: 14 },
  stack: { flexDirection: 'column' },
  column: { flex: 1, minWidth: 0 },
  card: {
    ...shadowSoft,
    minHeight: 104,
    padding: 10,
    backgroundColor: colors.white,
    borderColor: colors.line,
    borderWidth: 1,
    borderRadius: radius.lg,
  },
  cardHorizontal: { flexDirection: 'row', alignItems: 'center', minHeight: 76, padding: 12, gap: 8 },
  content: { gap: 7 },
  contentHorizontal: { flex: 1, minWidth: 0, flexDirection: 'row', alignItems: 'center', gap: 10 },
  icon: { width: 32, height: 32, borderRadius: radius.sm, justifyContent: 'center', alignItems: 'center' },
  copy: { gap: 1 },
  copyHorizontal: { flex: 1, minWidth: 0 },
  count: { fontFamily: font.extrabold, fontSize: 27, fontVariant: ['tabular-nums'] },
  label: { color: colors.body, fontFamily: font.semibold, fontSize: 13, lineHeight: 17 },
  affordance: { position: 'absolute', top: 11, right: 9, width: 20, height: 20, borderRadius: radius.pill, alignItems: 'center', justifyContent: 'center' },
  affordanceHorizontal: { position: 'relative', top: 0, right: 0 },
})
