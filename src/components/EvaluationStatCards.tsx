import { CalendarDays, Check, ChevronRight, FilePenLine, Star } from 'lucide-react-native'
import { StyleSheet, Text, View } from 'react-native'
import { useLayout } from '../layout'
import { PressableScale } from './motion'
import { colors, font, radius, typography } from '../theme'

export type EvaluationStatKey = 'today' | 'drafts' | 'starred'
type Counts = Partial<Record<EvaluationStatKey, number | null>>

const ITEMS: { key: EvaluationStatKey; label: string; icon: typeof CalendarDays }[] = [
  { key: 'today', label: 'Hoje', icon: CalendarDays },
  { key: 'drafts', label: 'Rascunhos', icon: FilePenLine },
  { key: 'starred', label: 'Com estrela', icon: Star },
]

export function EvaluationStatCards({
  counts,
  selected,
  variant = 'filter',
  onSelect,
}: {
  counts: Counts
  selected?: EvaluationStatKey
  variant?: 'filter' | 'overview'
  onSelect: (key: EvaluationStatKey) => void
}) {
  const layout = useLayout()
  const readableWidth = layout.innerWidth / Math.max(1, layout.fontScale)
  const stack = readableWidth < 270
  const overview = variant === 'overview'
  const compactOverview = overview && layout.width < 400
  const horizontal = !overview && (stack || readableWidth >= 580)

  return (
    <View style={[styles.row, overview && styles.rowOverview, stack && styles.stack]}>
      {ITEMS.map(({ key, label, icon: Icon }) => {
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
              overview && styles.cardOverview,
              overview && layout.isTablet && styles.cardOverviewTablet,
              active && styles.cardActive,
            ]}
            onPress={() => onSelect(key)}
          >
            {overview ? (
              <>
                <View style={[styles.overviewHead, compactOverview && styles.overviewHeadCompact]}>
                  <View style={styles.overviewIcon}>
                    <Icon accessible={false} color={colors.navy} size={18} strokeWidth={2.2} />
                  </View>
                  <Text
                    adjustsFontSizeToFit
                    minimumFontScale={0.75}
                    numberOfLines={1}
                    style={[styles.labelOverview, compactOverview && styles.labelOverviewCompact]}
                  >
                    {label}
                  </Text>
                </View>
                <Text
                  adjustsFontSizeToFit
                  minimumFontScale={0.7}
                  numberOfLines={1}
                  style={[styles.countOverview, layout.isTablet && styles.countOverviewTablet]}
                >
                  {displayCount ?? '–'}
                </Text>
              </>
            ) : (
              <>
                <View style={[styles.content, horizontal && styles.contentHorizontal]}>
                  <View style={styles.icon}>
                    <Icon accessible={false} color={colors.muted} size={17} strokeWidth={2.1} />
                  </View>
                  <View style={[styles.copy, horizontal && styles.copyHorizontal]}>
                    <Text adjustsFontSizeToFit minimumFontScale={0.75} numberOfLines={1} style={styles.count}>
                      {displayCount ?? '–'}
                    </Text>
                    <Text style={[styles.label, active && styles.labelActive]}>{label}</Text>
                  </View>
                </View>
                <View style={[styles.affordance, horizontal && styles.affordanceHorizontal, active && styles.affordanceActive]}>
                  <Affordance accessible={false} color={active ? colors.onAccent : colors.muted} size={14} strokeWidth={2.2} />
                </View>
              </>
            )}
          </PressableScale>
        )
      })}
    </View>
  )
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', gap: 8, marginBottom: 14 },
  rowOverview: { gap: 12, marginBottom: 22 },
  stack: { flexDirection: 'column' },
  column: { flex: 1, minWidth: 0 },
  card: {
    minHeight: 104,
    padding: 10,
    backgroundColor: colors.surface,
    borderColor: colors.line,
    borderWidth: 1.5,
    borderRadius: radius.lg,
  },
  cardActive: { borderColor: colors.accentDeep },
  cardHorizontal: { flexDirection: 'row', alignItems: 'center', minHeight: 76, padding: 12, gap: 8 },
  cardOverview: {
    paddingHorizontal: 12,
    paddingVertical: 14,
    justifyContent: 'space-between',
    gap: 8,
  },
  cardOverviewTablet: { paddingHorizontal: 20, paddingVertical: 18 },
  overviewHead: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  overviewHeadCompact: { flexDirection: 'column', alignItems: 'flex-start', gap: 6 },
  overviewIcon: { height: 20, justifyContent: 'center' },
  content: { gap: 7 },
  contentHorizontal: { flex: 1, minWidth: 0, flexDirection: 'row', alignItems: 'center', gap: 10 },
  icon: { width: 32, height: 32, borderRadius: radius.sm, justifyContent: 'center', alignItems: 'center', backgroundColor: colors.white },
  copy: { gap: 1 },
  copyHorizontal: { flex: 1, minWidth: 0 },
  count: { color: colors.ink, fontFamily: font.semibold, fontSize: 27, fontVariant: ['tabular-nums'] },
  countOverview: {
    color: colors.ink,
    fontFamily: font.semibold,
    fontSize: 36,
    lineHeight: 40,
    letterSpacing: -0.8,
    fontVariant: ['tabular-nums'],
  },
  countOverviewTablet: { fontSize: 44, lineHeight: 48 },
  label: { color: colors.muted, fontFamily: font.semibold, ...typography.meta },
  labelActive: { color: colors.ink, fontFamily: font.semibold },
  labelOverview: { color: colors.ink, fontFamily: font.semibold, fontSize: typography.secondary.fontSize, flex: 1, minWidth: 0 },
  labelOverviewCompact: { flex: 0, alignSelf: 'stretch' },
  affordance: { position: 'absolute', top: 11, right: 9, width: 20, height: 20, borderRadius: radius.pill, alignItems: 'center', justifyContent: 'center' },
  affordanceActive: { backgroundColor: colors.accent },
  affordanceHorizontal: { position: 'relative', top: 0, right: 0 },
})
