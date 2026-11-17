import { memo, useMemo } from 'react'
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native'
import { Building2, Download, Flag } from 'lucide-react-native'
import { formatRate, goalColor, numericMonth, shortMonth, type GoalRef, type SectorHistoryData, type Tally } from '../api/dashboards'
import { goalIcon } from '../goalIcon'
import { HistoryBodySkeleton } from './DashboardLoading'
import { DashedLine } from './DashedLine'
import { GoalFlag } from './GoalFlag'
import { PressableScale } from './motion'
import { AlertBox, Choice } from './ui'
import { colors, font, radius, shadowSoft } from '../theme'

export type SectorHistoryFilter = { sector: string; goal: string }

const HISTORY_COLOR = '#3b6fd8'
const HIGHLIGHT = '#ff8a3d'
const PLOT_HEIGHT = 180
const TICKS = [100, 80, 60, 40, 20, 0]

export type SectorHistoryCopy = {
  allSectors: string
  sectorTitle: string
  pdfLabel: string
}

export function sectorHistoryCopy(tabKey: string): SectorHistoryCopy {
  if (tabKey === 'alas') {
    return { allSectors: 'Todas as alas', sectorTitle: 'Qual ala?', pdfLabel: 'Baixar PDF das alas' }
  }
  if (tabKey === 'ccg-cc') {
    return { allSectors: 'Todos os centros', sectorTitle: 'Qual centro?', pdfLabel: 'Baixar PDF dos centros' }
  }
  if (tabKey === 'urgencia-ortopedica') {
    return { allSectors: 'Todos os setores', sectorTitle: 'Qual setor?', pdfLabel: 'Baixar PDF da urgência' }
  }
  return { allSectors: 'Todos os setores', sectorTitle: 'Qual setor?', pdfLabel: 'Baixar PDF' }
}

type Props = {
  busy: boolean
  data: SectorHistoryData
  filter: SectorHistoryFilter
  wide: boolean
  copy?: SectorHistoryCopy
  exporting?: boolean
  exportError?: string
  onFilter: (next: SectorHistoryFilter) => void
  onExport?: () => void
}

export function SectorHistoryView({
  busy,
  data,
  filter,
  wide,
  copy = sectorHistoryCopy('alas'),
  exporting = false,
  exportError = '',
  onFilter,
  onExport,
}: Props) {
  const sectors = Array.isArray(data.sectors) ? data.sectors : []
  const goalList = Array.isArray(data.goals) ? data.goals : []
  const byGoal = Array.isArray(data.by_goal) ? data.by_goal : []
  const series = Array.isArray(data.history) ? data.history : []
  const sectorOptions = useMemo(
    () => [
      { value: '', label: copy.allSectors },
      ...sectors.map((sector) => ({
        value: String(sector.id),
        label: sector.name,
      })),
    ],
    [copy.allSectors, sectors],
  )
  const goalOptions = useMemo(() => [{ value: '', label: 'Todas as metas' }, ...goalList.map((goal) => ({ value: goal.key, label: goal.name }))], [goalList])
  const sector = sectors.find((item) => item.id === data.filters?.sector_id)
  const selected = filter.goal ? byGoal.find((item) => item.key === filter.goal) : undefined
  const goal = selected
  const history = selected?.history?.length ? selected.history : series
  const current = selected ? (history[history.length - 1] ?? data.current) : data.current
  const evaluations = selected?.evaluations ?? data.evaluations ?? 0
  const barColor = goal ? goalColor(goal).bar : HISTORY_COLOR
  const visibleGoals = byGoal.filter((item) => item.rate != null)

  return (
    <View>
      <View style={styles.filters}>
        <Choice
          icon={Building2}
          options={sectorOptions}
          placeholder={copy.allSectors}
          title={copy.sectorTitle}
          value={filter.sector}
          variant="chip"
          onChange={(value) => onFilter({ ...filter, sector: value })}
        />
        <Choice
          icon={Flag}
          options={goalOptions}
          placeholder="Todas as metas"
          title="Qual meta?"
          value={filter.goal}
          variant="chip"
          onChange={(value) => onFilter({ ...filter, goal: value })}
        />
        {onExport && !busy ? (
          <PressableScale
            accessibilityLabel={exporting ? 'Gerando PDF' : copy.pdfLabel}
            accessibilityRole="button"
            disabled={exporting}
            scaleTo={0.95}
            style={[styles.exportChip, exporting && styles.exportChipBusy]}
            onPress={onExport}
          >
            {exporting ? (
              <ActivityIndicator color={colors.navy} size="small" />
            ) : (
              <Download color={colors.navy} size={14} strokeWidth={2.2} />
            )}
            <Text style={styles.exportText}>{exporting ? 'Gerando…' : 'PDF'}</Text>
          </PressableScale>
        ) : null}
      </View>

      {exportError ? (
        <View style={styles.exportAlert}>
          <AlertBox tone="error" message={exportError} />
        </View>
      ) : null}

      {busy ? (
        <HistoryBodySkeleton wide={wide} />
      ) : (
        <View>
          <View style={[styles.top, wide && styles.topWide]}>
            <View style={[styles.card, wide && styles.historyWide]}>
              <View style={styles.historyHead}>
                <View style={styles.historyCopy}>
                  <Text style={styles.cardTitle}>HISTÓRICO DOS {data.months} MESES</Text>
                  <Text style={styles.cardHint}>
                    {sector?.name ?? copy.allSectors} · {goal?.short ?? 'Todas as metas'}
                  </Text>
                </View>
                {goal && wide ? <GoalFlag goal={goal} rate={current?.rate ?? null} withTarget /> : null}
              </View>
              {goal && !wide ? (
                <View style={styles.historyFlag}>
                  <GoalFlag goal={goal} rate={current?.rate ?? null} withTarget />
                </View>
              ) : null}
              <HistoryChart color={barColor} history={Array.isArray(history) ? history : []} wide={wide} />
            </View>

            <View style={[styles.hero, wide && styles.heroWide]}>
              <View style={styles.heroGlow} />
              <Text style={styles.heroKicker}>PERCENTUAL DE CONFORMIDADE ALCANÇADA</Text>
              <Text style={styles.heroMonth}>{numericMonth(String(data.month ?? ''))}</Text>
              <Text adjustsFontSizeToFit minimumFontScale={0.6} numberOfLines={1} style={styles.heroValue}>
                {formatRate(current?.rate ?? null)}
              </Text>
              <Text numberOfLines={1} style={styles.heroScope}>
                {(sector?.name ?? copy.allSectors).toUpperCase()}
              </Text>
              <Text numberOfLines={1} style={styles.heroMeta}>
                {goal ? goal.short : 'Todas as metas'} · {Number(evaluations || 0).toLocaleString('pt-BR')} {evaluations === 1 ? 'avaliação' : 'avaliações'}
              </Text>
              {goal ? (
                <View style={styles.heroFlag}>
                  <GoalFlag align="center" goal={goal} rate={current?.rate ?? null} withTarget />
                </View>
              ) : null}
            </View>
          </View>

          <Text style={styles.sectionTitle}>Metas no mês</Text>
          <View style={styles.goals}>
            {visibleGoals.length === 0 ? (
              <Text style={styles.empty}>Sem respostas avaliáveis neste mês.</Text>
            ) : (
              visibleGoals.map((item) => (
                <GoalBadge
                  key={item.key}
                  goal={item}
                  selected={filter.goal === item.key}
                  wide={wide}
                  onPress={() =>
                    onFilter({
                      ...filter,
                      goal: filter.goal === item.key ? '' : item.key,
                    })
                  }
                />
              ))
            )}
          </View>
        </View>
      )}
    </View>
  )
}

const GoalBadge = memo(function GoalBadge({ goal, selected, wide, onPress }: { goal: GoalRef & Tally; selected: boolean; wide: boolean; onPress: () => void }) {
  const color = goalColor(goal)
  const Glyph = goalIcon(goal)
  return (
    <Pressable
      accessibilityHint={selected ? 'Remove o filtro desta meta' : 'Filtra o histórico por esta meta'}
      accessibilityLabel={`${goal.short}: ${formatRate(goal.rate)} no mês`}
      accessibilityRole="button"
      accessibilityState={{ selected }}
      style={({ pressed }) => [styles.badge, !wide && styles.badgePhone, selected && { borderColor: color.bar, backgroundColor: colors.white }, pressed && styles.badgePressed]}
      onPress={onPress}
    >
      <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={[styles.mark, !wide && styles.markPhone]}>
        <Glyph size={wide ? 58 : 42} />
      </View>
      <Text adjustsFontSizeToFit minimumFontScale={0.7} numberOfLines={1} style={[styles.badgeValue, { color: color.ink }]}>
        {formatRate(goal.rate)}
      </Text>
      <Text numberOfLines={1} style={[styles.badgeLabel, { color: color.ink }]}>
        {String(goal.short ?? '').toUpperCase()}
      </Text>
      <View style={styles.badgeFlag}>
        <GoalFlag align="center" goal={goal} rate={goal.rate} withTarget />
      </View>
    </Pressable>
  )
})

function HistoryChart({ history, color, wide }: { history: SectorHistoryData['history']; color: string; wide: boolean }) {
  const columns = (
    <View style={[styles.columns, !wide && styles.columnsPhone]}>
      {history.map((month) => {
            const height = month.rate == null ? 0 : Math.max((month.rate / 100) * PLOT_HEIGHT, 3)
            return (
              <View
                key={month.month}
                accessible
                accessibilityLabel={`${shortMonth(month.month)}: ${month.rate == null ? 'sem dados' : `${formatRate(month.rate)} de conformidade`}`}
                style={[styles.column, !wide && styles.columnPhone]}
              >
                <View style={styles.columnPlot}>
                  <Text numberOfLines={1} style={[styles.columnValue, month.rate == null && styles.columnValueEmpty]}>
                    {month.rate == null ? '—' : formatRate(month.rate)}
                  </Text>
                  <View style={[styles.bar, { height, backgroundColor: color }]} />
                </View>
                <Text numberOfLines={1} style={styles.columnLabel}>
                  {shortMonth(month.month)}
                </Text>
              </View>
            )
          })}
    </View>
  )
  return (
    <View style={styles.chart}>
      <View style={styles.axis}>
        {TICKS.map((tick) => (
          <Text key={tick} style={[styles.axisText, { top: PLOT_HEIGHT * (1 - tick / 100) - 7 }]}>
            {tick}%
          </Text>
        ))}
      </View>
      <View style={styles.plot}>
        <View pointerEvents="none" style={styles.grid}>
          {TICKS.map((tick) => (
            <View key={tick} style={[styles.gridLine, { top: PLOT_HEIGHT * (1 - tick / 100) }]}>
              <DashedLine color={tick === 0 ? colors.faint : colors.lineSoft} />
            </View>
          ))}
        </View>
        {wide ? columns : (
          <ScrollView horizontal showsHorizontalScrollIndicator={false}>
            {columns}
          </ScrollView>
        )}
      </View>
    </View>
  )
}

const TABULAR = { fontVariant: ['tabular-nums' as const] }

const styles = StyleSheet.create({
  filters: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 14 },
  exportChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    minHeight: 36,
    paddingHorizontal: 12,
    borderRadius: radius.pill,
    backgroundColor: colors.white,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.line,
    ...shadowSoft,
  },
  exportChipBusy: { opacity: 0.75 },
  exportText: { color: colors.navy, fontFamily: font.semibold, fontSize: 13 },
  exportAlert: { marginBottom: 12 },
  top: { gap: 12, marginBottom: 18 },
  topWide: { flexDirection: 'row', alignItems: 'stretch' },
  hero: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 22,
    paddingHorizontal: 18,
    borderRadius: radius.xl,
    backgroundColor: colors.dark,
    overflow: 'hidden',
  },
  heroWide: { width: 300 },
  heroGlow: {
    position: 'absolute',
    top: -90,
    right: -70,
    width: 220,
    height: 220,
    borderRadius: 110,
    backgroundColor: 'rgba(143,163,212,0.14)',
  },
  heroKicker: {
    color: colors.onDark,
    fontFamily: font.extrabold,
    fontSize: 13,
    letterSpacing: 1.2,
    lineHeight: 18,
    textAlign: 'center',
  },
  heroMonth: {
    color: colors.onDark,
    fontFamily: font.extrabold,
    fontSize: 30,
    marginTop: 10,
    ...TABULAR,
  },
  heroValue: {
    color: HIGHLIGHT,
    fontFamily: font.extrabold,
    fontSize: 56,
    lineHeight: 64,
    marginTop: 4,
    ...TABULAR,
  },
  heroScope: {
    color: colors.onDark,
    fontFamily: font.extrabold,
    fontSize: 18,
    letterSpacing: 0.8,
    marginTop: 2,
  },
  heroMeta: {
    color: colors.onDarkMuted,
    fontFamily: font.medium,
    fontSize: 12,
    marginTop: 8,
  },
  heroFlag: { marginTop: 10, alignSelf: 'stretch', alignItems: 'center' },
  historyFlag: { alignSelf: 'flex-start', marginBottom: 12 },
  card: {
    backgroundColor: colors.white,
    borderRadius: radius.lg,
    padding: 16,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.line,
    ...shadowSoft,
  },
  historyWide: { flex: 1 },
  historyHead: { flexDirection: 'row', alignItems: 'flex-start', gap: 10, marginBottom: 14 },
  historyCopy: { flex: 1, minWidth: 0 },
  cardTitle: {
    color: colors.ink,
    fontFamily: font.bold,
    fontSize: 12,
    letterSpacing: 0.8,
  },
  cardHint: {
    color: colors.muted,
    fontFamily: font.medium,
    fontSize: 12,
    marginTop: 2,
  },
  chart: { flexDirection: 'row', gap: 6 },
  axis: { width: 34, height: PLOT_HEIGHT },
  axisText: {
    position: 'absolute',
    right: 0,
    color: colors.muted,
    fontFamily: font.semibold,
    fontSize: 10,
    lineHeight: 14,
    ...TABULAR,
  },
  plot: { flex: 1, minWidth: 0 },
  grid: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    height: PLOT_HEIGHT,
  },
  gridLine: { position: 'absolute', left: 0, right: 0 },
  columns: { flexDirection: 'row', gap: 8 },
  columnsPhone: { gap: 4 },
  column: { flex: 1, minWidth: 0, alignItems: 'center' },
  columnPhone: { flex: 0, width: 44, minWidth: 44 },
  columnPlot: {
    height: PLOT_HEIGHT,
    width: '100%',
    maxWidth: 64,
    justifyContent: 'flex-end',
    alignItems: 'stretch',
  },
  columnValue: {
    color: colors.body,
    fontFamily: font.semibold,
    fontSize: 11,
    textAlign: 'center',
    marginBottom: 4,
    ...TABULAR,
  },
  columnValueEmpty: { color: colors.faint },
  bar: { borderTopLeftRadius: 4, borderTopRightRadius: 4 },
  columnLabel: {
    color: colors.ink,
    fontFamily: font.bold,
    fontSize: 11,
    marginTop: 6,
  },
  sectionTitle: {
    color: colors.ink,
    fontFamily: font.bold,
    fontSize: 15,
    marginBottom: 10,
  },
  goals: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  empty: { color: colors.muted, fontFamily: font.medium, fontSize: 13 },
  badge: {
    flexGrow: 1,
    flexBasis: '30%',
    alignItems: 'center',
    paddingTop: 18,
    paddingBottom: 12,
    paddingHorizontal: 6,
    borderRadius: radius.lg,
    backgroundColor: colors.white,
    borderWidth: 1.5,
    borderColor: colors.lineSoft,
    ...shadowSoft,
  },
  badgePressed: { opacity: 0.85, transform: [{ scale: 0.98 }] },
  badgePhone: { flexBasis: '46%' },
  mark: { width: 58, height: 58, alignItems: 'center', justifyContent: 'center', marginBottom: 10 },
  markPhone: { width: 42, height: 42 },
  badgeValue: {
    fontFamily: font.extrabold,
    fontSize: 22,
    lineHeight: 26,
    ...TABULAR,
  },
  badgeLabel: {
    fontFamily: font.bold,
    fontSize: 11,
    letterSpacing: 0.5,
    marginTop: 2,
  },
  badgeFlag: { marginTop: 8 },
})
