import { memo, useMemo } from 'react'
import { Pressable, ScrollView, StyleSheet, Text, View, type ViewStyle } from 'react-native'
import { LoadingDots } from './LoadingDots'
import { Building2, Download, Flag } from 'lucide-react-native'
import { formatRate, goalColor, goalTitle, goalTarget, goalTargetLabel, numericMonth, shortMonth, type GoalRef, type SectorHistoryData, type Tally } from '../api/dashboards'
import { goalIcon } from '../goalIcon'
import { DashedLine } from './DashedLine'
import { GoalFlag } from './GoalFlag'
import { PressableScale } from './motion'
import { AlertBox, CHIP_HIT_SLOP, MultipleChoice } from './ui'
import { colors, font, radius, shadowSoft } from '../theme'

export type SectorHistoryFilter = { sectors: string[]; goals: string[] }

const PLOT_HEIGHT = 180
/** Faixa acima do 100% para o rótulo da coluna cheia não sair do gráfico. */
const VALUE_SPACE = 22
const TICKS = [100, 80, 60, 40, 20, 0]
/** Abaixo disso o título vira "Últimos N meses" em vez de "Histórico dos N meses". */
const MIN_CHART_MONTHS = 4

type BarTones = { past: ViewStyle; current: ViewStyle }

function historyTitle(count: number, compact: boolean) {
  if (!compact) return `HISTÓRICO DOS ${count} MESES`
  return count === 1 ? 'ÚLTIMO MÊS' : `ÚLTIMOS ${count} MESES`
}

function sumGoalHistory(goals: (GoalRef & Tally & { history?: { month: string; yes: number; no: number; na: number; rate: number | null }[] })[]) {
  const months = goals[0]?.history ?? []
  return months.map((month) => {
    const tally = goals.reduce((sum, goal) => {
      const cell = goal.history?.find((item) => item.month === month.month)
      return { yes: sum.yes + (cell?.yes ?? 0), no: sum.no + (cell?.no ?? 0), na: sum.na + (cell?.na ?? 0) }
    }, { yes: 0, no: 0, na: 0 })
    const base = tally.yes + tally.no
    return { month: month.month, ...tally, rate: base ? Math.round((tally.yes * 1000) / base) / 10 : null }
  })
}

export type SectorHistoryCopy = {
  allSectors: string
  sectorTitle: string
  pdfLabel: string
}

export function sectorHistoryCopy(tabKey: string): SectorHistoryCopy {
  if (tabKey === 'alas') {
    return { allSectors: 'Alas e UTIs', sectorTitle: 'Qual ala ou UTI?', pdfLabel: 'Baixar PDF das alas e UTIs' }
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
  historyMonths?: number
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
  historyMonths,
  filter,
  wide,
  copy = sectorHistoryCopy('alas'),
  exporting = false,
  exportError = '',
  onFilter,
  onExport,
}: Props) {
  const sectors = Array.isArray(data.sectors) ? data.sectors : []
  const byGoal = Array.isArray(data.by_goal) ? data.by_goal : []
  const series = Array.isArray(data.history) ? data.history : []
  const sectorOptions = useMemo(
    () => sectors.map((sector) => ({
        value: String(sector.id),
        label: sector.name,
      })),
    [sectors],
  )
  // A lista de metas acompanha o escopo de alas que veio da API.
  const goalOptions = useMemo(() => byGoal.map((goal) => ({ value: goal.key, label: goal.name })), [byGoal])
  const sector = sectors.find((item) => filter.sectors.includes(String(item.id)))
  const selectedGoals = byGoal.filter((item) => filter.goals.includes(item.key))
  const goal = selectedGoals.length === 1 ? selectedGoals[0] : undefined
  const selected = goal
  const fullHistory = selectedGoals.length ? sumGoalHistory(selectedGoals) : series
  const history = historyMonths ? fullHistory.slice(-historyMonths) : fullHistory
  const current = selectedGoals.length ? (fullHistory[fullHistory.length - 1] ?? data.current) : data.current
  const evaluations = selected?.evaluations ?? data.evaluations ?? 0
  const strong = goal ? goalColor(goal).bar : colors.navy
  const tones: BarTones = {
    current: { backgroundColor: strong },
    past: goal ? { backgroundColor: strong, opacity: 0.45 } : { backgroundColor: colors.chartSoft },
  }
  const compact = history.length > 0 && history.length < MIN_CHART_MONTHS
  const visibleGoals = byGoal.filter((item) => item.rate != null)
  const scopeName = sector?.name ?? copy.allSectors
  const goalScope = goal ? goal.short : selectedGoals.length > 1 ? `${selectedGoals.length} metas` : 'Todas as metas'

  const historyCard = (
    <View style={[styles.card, wide && styles.historyWide]}>
      <View style={styles.historyHead}>
        <View style={styles.historyCopy}>
          <Text style={styles.cardTitle}>{historyTitle(compact ? history.length : historyMonths ?? data.months, compact)}</Text>
          <Text style={styles.cardHint}>
            {scopeName} · {goalScope}
          </Text>
        </View>
        {goal && wide ? <GoalFlag goal={goal} rate={current?.rate ?? null} withTarget /> : null}
      </View>
      {goal && !wide ? (
        <View style={styles.historyFlag}>
          <GoalFlag goal={goal} rate={current?.rate ?? null} withTarget />
        </View>
      ) : null}
      <HistoryChart history={history} tones={tones} wide={wide} />
    </View>
  )

  const hero = (
    <View style={[styles.hero, wide && styles.heroWide]}>
      <View style={styles.heroGlow} />
      <Text style={styles.heroKicker}>PERCENTUAL DE CONFORMIDADE ALCANÇADA</Text>
      <Text style={styles.heroMonth}>{numericMonth(String(data.month ?? ''))}</Text>
      <Text adjustsFontSizeToFit minimumFontScale={0.6} numberOfLines={1} style={styles.heroValue}>
        {formatRate(current?.rate ?? null)}
      </Text>
      <Text numberOfLines={2} style={styles.heroScope}>
        {scopeName.toUpperCase()}
      </Text>
      <Text numberOfLines={2} style={styles.heroMeta}>
        {goalScope} · {Number(evaluations || 0).toLocaleString('pt-BR')} {evaluations === 1 ? 'avaliação' : 'avaliações'}
      </Text>
      {goal ? (
        <View style={styles.heroFlag}>
          <GoalFlag align="center" goal={goal} rate={current?.rate ?? null} withTarget />
        </View>
      ) : null}
    </View>
  )

  return (
    <View>
      <View style={styles.filters}>
        <MultipleChoice
          icon={Building2}
          options={sectorOptions}
          placeholder={copy.allSectors}
          title={copy.sectorTitle}
          values={filter.sectors}
          variant="chip"
          onChange={(sectors) => onFilter({ sectors, goals: [] })}
        />
        <MultipleChoice
          icon={Flag}
          options={goalOptions}
          placeholder="Todas as metas"
          title="Qual meta?"
          values={filter.goals}
          variant="chip"
          onChange={(goals) => onFilter({ ...filter, goals })}
        />
        {onExport && !busy ? (
          <PressableScale
            accessibilityLabel={exporting ? 'Gerando PDF' : copy.pdfLabel}
            accessibilityRole="button"
            accessibilityState={{ busy: exporting, disabled: exporting }}
            disabled={exporting}
            hitSlop={CHIP_HIT_SLOP}
            scaleTo={0.95}
            style={[styles.exportChip, exporting && styles.exportChipBusy]}
            onPress={onExport}
          >
            {exporting ? (
              <LoadingDots />
            ) : (
              <>
                <Download color={colors.navy} size={14} strokeWidth={2.2} />
                <Text style={styles.exportText}>PDF</Text>
              </>
            )}
          </PressableScale>
        ) : null}
      </View>

      {exportError ? (
        <View style={styles.exportAlert}>
          <AlertBox tone="error" message={exportError} />
        </View>
      ) : null}

      {!busy && data.current?.rate == null ? (
        <View accessibilityLiveRegion="polite" style={styles.notice}>
          <Text style={styles.noticeText}>
            Sem avaliações em {numericMonth(String(data.month ?? ''))} até agora. O histórico mostra os meses anteriores.
          </Text>
        </View>
      ) : null}

      {(
        <View>
          {/* No telefone o percentual vem antes do histórico (visão geral → detalhe). */}
          <View style={[styles.top, wide && styles.topWide]}>
            {wide ? historyCard : hero}
            {wide ? hero : historyCard}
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
                  selected={filter.goals.includes(item.key)}
                  wide={wide}
                  onPress={() =>
                    onFilter({
                      ...filter,
                      goals: filter.goals.includes(item.key) ? filter.goals.filter((key) => key !== item.key) : [...filter.goals, item.key],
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
  const target = goalTarget(goal)
  const Glyph = goalIcon(goal)
  return (
    <Pressable
      accessibilityHint={selected ? 'Remove o filtro desta meta' : 'Filtra o histórico por esta meta'}
      accessibilityLabel={`${goal.short}, ${goalTitle(goal)}: ${formatRate(goal.rate)} no mês`}
      accessibilityRole="button"
      accessibilityState={{ selected }}
      style={({ pressed }) => [styles.badge, !wide && styles.badgePhone, selected && styles.badgeSelected, pressed && styles.badgePressed]}
      onPress={onPress}
    >
      <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={[styles.mark, !wide && styles.markPhone]}>
        <Glyph size={wide ? 48 : 40} />
      </View>
      <Text adjustsFontSizeToFit minimumFontScale={0.7} numberOfLines={1} style={[styles.badgeValue, { color: color.ink }]}>
        {formatRate(goal.rate)}
      </Text>
      <Text numberOfLines={1} style={[styles.badgeLabel, { color: color.ink }]}>
        {String(goal.short ?? '').toUpperCase()}
      </Text>
      <Text style={styles.badgeName}>{goalTitle(goal)}</Text>
      {target ? <Text style={styles.badgeTarget}>{goalTargetLabel(target)}</Text> : null}
      <View style={styles.badgeFlag}>
        <GoalFlag align="center" goal={goal} rate={goal.rate} />
      </View>
    </Pressable>
  )
})

function monthLabel(month: SectorHistoryData['history'][number], last: boolean) {
  const value = month.rate == null ? 'sem dados' : `${formatRate(month.rate)} de conformidade`
  return `${shortMonth(month.month)}${last ? ', mês atual' : ''}: ${value}`
}

function HistoryChart({ history, tones, wide }: { history: SectorHistoryData['history']; tones: BarTones; wide: boolean }) {
  // Poucos meses cabem na largura do card: colunas largas, sem rolagem, e o "100,0%" não trunca.
  const fill = wide || history.length < MIN_CHART_MONTHS
  const columns = (
    <View style={[styles.columns, !fill && styles.columnsPhone]}>
      {history.map((month, index) => {
            const last = index === history.length - 1
            const height = month.rate == null ? 0 : Math.max((month.rate / 100) * PLOT_HEIGHT, 3)
            return (
              <View
                key={month.month}
                accessible
                accessibilityLabel={monthLabel(month, last)}
                style={[styles.column, !fill && styles.columnPhone]}
              >
                <View style={styles.columnPlot}>
                  <Text numberOfLines={1} style={[styles.columnValue, month.rate == null && styles.columnValueEmpty]}>
                    {month.rate == null ? '—' : formatRate(month.rate)}
                  </Text>
                  <View style={[styles.bar, { height }, last ? tones.current : tones.past]} />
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
          <Text key={tick} style={[styles.axisText, { top: VALUE_SPACE + PLOT_HEIGHT * (1 - tick / 100) - 7 }]}>
            {tick}%
          </Text>
        ))}
      </View>
      <View style={styles.plot}>
        <View pointerEvents="none" style={styles.grid}>
          {TICKS.map((tick) => (
            <View key={tick} style={[styles.gridLine, { top: VALUE_SPACE + PLOT_HEIGHT * (1 - tick / 100) }]}>
              <DashedLine color={tick === 0 ? colors.faint : colors.lineSoft} />
            </View>
          ))}
        </View>
        {fill ? columns : (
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
  notice: { marginBottom: 12, paddingVertical: 10, paddingHorizontal: 12, borderRadius: radius.md, backgroundColor: colors.warnSoft },
  noticeText: { color: colors.warn, fontFamily: font.semibold, fontSize: 13, lineHeight: 18 },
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
    color: colors.heroAccent,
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
    lineHeight: 23,
    letterSpacing: 0.8,
    marginTop: 2,
    textAlign: 'center',
  },
  heroMeta: {
    color: colors.onDarkMuted,
    fontFamily: font.medium,
    fontSize: 13,
    lineHeight: 18,
    marginTop: 8,
    textAlign: 'center',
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
  axis: { width: 34, height: VALUE_SPACE + PLOT_HEIGHT },
  axisText: {
    position: 'absolute',
    right: 0,
    color: colors.muted,
    fontFamily: font.semibold,
    fontSize: 11,
    lineHeight: 14,
    ...TABULAR,
  },
  plot: { flex: 1, minWidth: 0 },
  grid: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    height: VALUE_SPACE + PLOT_HEIGHT,
  },
  gridLine: { position: 'absolute', left: 0, right: 0 },
  columns: { flexDirection: 'row', gap: 8 },
  columnsPhone: { gap: 4 },
  column: { flex: 1, minWidth: 0, alignItems: 'center' },
  columnPhone: { flex: 0, width: 44, minWidth: 44 },
  columnPlot: {
    height: VALUE_SPACE + PLOT_HEIGHT,
    width: '100%',
    maxWidth: 64,
    justifyContent: 'flex-end',
    alignItems: 'stretch',
  },
  columnValue: {
    color: colors.body,
    fontFamily: font.semibold,
    fontSize: 12,
    textAlign: 'center',
    marginBottom: 4,
    ...TABULAR,
  },
  columnValueEmpty: { color: colors.muted },
  bar: { borderTopLeftRadius: 4, borderTopRightRadius: 4 },
  columnLabel: {
    color: colors.ink,
    fontFamily: font.bold,
    fontSize: 12,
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
    backgroundColor: 'transparent',
    borderWidth: 1.5,
    borderColor: 'transparent',
    borderRadius: radius.md,
    flexGrow: 1,
    flexBasis: '30%',
    alignItems: 'center',
    paddingTop: 14,
    paddingBottom: 14,
    paddingHorizontal: 12,
  },
  badgeSelected: { backgroundColor: colors.navySoft, borderColor: colors.navy },
  badgePressed: { backgroundColor: colors.navySoft, opacity: 0.85, transform: [{ scale: 0.98 }] },
  badgePhone: { flexBasis: '46%' },
  mark: { width: 48, height: 48, alignItems: 'center', justifyContent: 'center', marginBottom: 8 },
  markPhone: { width: 42, height: 42 },
  badgeValue: {
    fontFamily: font.extrabold,
    fontSize: 22,
    lineHeight: 26,
    ...TABULAR,
  },
  badgeLabel: {
    fontFamily: font.bold,
    fontSize: 12,
    letterSpacing: 0.5,
    marginTop: 2,
  },
  badgeFlag: { marginTop: 8 },
  badgeName: { fontFamily: font.medium, fontSize: 12, lineHeight: 16, color: colors.body, textAlign: 'center', marginTop: 6, minHeight: 32 },
  badgeTarget: { fontFamily: font.regular, fontSize: 12, lineHeight: 16, color: colors.muted, textAlign: 'center', marginTop: 6 },
})
