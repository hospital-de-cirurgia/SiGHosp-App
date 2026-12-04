import { memo, useMemo, useState } from 'react'
import { Pressable, StyleSheet, Text, View } from 'react-native'
import { Building2, ChevronDown, ChevronRight, Flag } from 'lucide-react-native'
import Svg, { Circle, Line, Path, Text as SvgText } from 'react-native-svg'
import {
  formatRate,
  goalColor,
  goalTitle,
  type AnalysisGoal,
  type IndicatorAnalysisData,
  type MonthTally,
  type Tally,
} from '../api/dashboards'
import { formatRange } from './DateRange'
import { GoalFlag } from './GoalFlag'
import { KpiHero } from './KpiHero'
import { RankBars } from './RankBars'
import { MultipleChoice } from './ui'
import { colors, font, radius, shadowSoft } from '../theme'
import { useLayout } from '../layout'

export type AnalysisFilter = { sectors: string[]; goals: string[] }

type Props = {
  data: IndicatorAnalysisData
  busy?: boolean
  filter: AnalysisFilter
  onFilter: (next: AnalysisFilter) => void
}

export function IndicatorAnalysisView({ data, busy, filter, onFilter }: Props) {
  const { innerWidth, fontScale } = useLayout()
  const sideBySide = innerWidth >= 800 * Math.max(1, fontScale)
  const [expandedIndicator, setExpandedIndicator] = useState('')
  const sectors = Array.isArray(data.sectors) ? data.sectors : []
  const goals = Array.isArray(data.goals) ? data.goals : []
  const goalOpts = Array.isArray(data.goal_options) ? data.goal_options : []
  const bySector = Array.isArray(data.by_sector) ? data.by_sector : []
  const history = Array.isArray(data.history) ? data.history : []
  const sectorOptions = useMemo(
    () => sectors.map((sector) => ({ value: String(sector.id), label: sector.name })),
    [sectors],
  )
  const goalOptions = useMemo(
    () => goalOpts.map((goal) => ({ value: goal.key, label: goal.short })),
    [goalOpts],
  )
  const scopedGoals = useMemo(
    () => (filter.goals.length ? goals.filter((goal) => filter.goals.includes(goal.key)) : goals),
    [goals, filter.goals],
  )
  const focusedGoal = filter.goals.length === 1 ? (scopedGoals[0] ?? null) : !filter.goals.length && goals.length === 1 ? goals[0] : null
  const heroSummary = filter.goals.length ? sumGoalTallies(scopedGoals) : data.summary
  const sectorSource = filter.goals.length ? sumGoalSectors(scopedGoals) : bySector
  const trend = useMemo(
    () => (filter.goals.length ? buildTrend(scopedGoals) : overallTrend(history)),
    [history, filter.goals, scopedGoals],
  )
  const sectorRows = sectorSource
    .filter((sector) => sector.yes + sector.no > 0 && sector.rate != null)
    .map((sector) => ({
      key: String(sector.id ?? 'none'),
      label: sector.name,
      rate: sector.rate ?? 0,
      yes: sector.yes,
      base: sector.yes + sector.no,
    }))
  const metaRows = scopedGoals
    .filter((goal) => goal.kind !== 'risk' && goal.yes + goal.no > 0 && goal.rate != null)
    .map((goal) => ({
      key: goal.key,
      label: goalTitle(goal),
      rate: goal.rate ?? 0,
      yes: goal.yes,
      base: goal.yes + goal.no,
      color: goalColor(goal).bar,
    }))
  const total = { yes: data.summary.yes, no: data.summary.no, na: data.summary.na, rate: data.summary.rate }

  return (
    <View>
      <View style={styles.filters}>
        <MultipleChoice icon={Building2} options={sectorOptions} placeholder="Todos os setores" title="Qual setor?" values={filter.sectors} variant="chip" onChange={(sectors) => onFilter({ ...filter, sectors })} />
      </View>

      {(
        <>
          <KpiHero
            evaluations={data.evaluations}
            period={formatRange({ from: new Date(data.period.from), to: new Date(data.period.to) })}
            summary={heroSummary}
            title="Conformidade"
          />

          <View style={[styles.split, sideBySide && styles.splitWide]}>
            <View style={[styles.card, sideBySide && styles.splitCard]}>
              <View style={styles.cardHead}>
                <Text style={styles.cardTitle}>Conformidade por mês</Text>
                {focusedGoal ? <GoalFlag goal={focusedGoal} rate={focusedGoal.rate} withTarget /> : null}
              </View>
              {trend ? <ConformityTrend points={trend.points} /> : <Text style={styles.empty}>Nenhuma conformidade mensal no período.</Text>}
            </View>

            <View style={[styles.card, sideBySide && styles.splitCard]}>
              <View style={styles.cardHead}>
                <Text style={styles.cardTitle}>Conformidade por setor</Text>
                {focusedGoal ? <GoalFlag goal={focusedGoal} rate={focusedGoal.rate} withTarget /> : null}
              </View>
              {sectorRows.length === 0 ? (
                <Text style={styles.empty}>Nenhum setor com resposta no período.</Text>
              ) : (
                <RankBars color={colors.navy} rows={sectorRows} />
              )}
            </View>
          </View>

          {metaRows.length > 0 && !filter.goals.length ? (
            <View style={styles.card}>
              <Text style={styles.cardTitle}>Conformidade por meta</Text>
              <RankBars color={colors.navy} rows={metaRows} />
            </View>
          ) : null}

          <View style={[styles.card, styles.tableCard]}>
            <View style={styles.tableToolbar}>
              <View style={styles.tableToolbarCopy}>
                <Text style={styles.tableToolbarTitle}>Detalhamento dos indicadores</Text>
                {focusedGoal ? <GoalFlag goal={focusedGoal} rate={focusedGoal.rate} withTarget /> : null}
              </View>
              <MultipleChoice
                icon={Flag}
                options={goalOptions}
                placeholder="Metas e riscos"
                title="Qual indicador?"
                values={filter.goals}
                variant="chip"
                onChange={(goals) => {
                  setExpandedIndicator(goals.length === 1 ? goals[0] : '')
                  onFilter({ ...filter, goals })
                }}
              />
            </View>
            {scopedGoals.length === 0 ? (
              <Text style={[styles.empty, styles.tableEmpty]}>Nenhum indicador disponível no período.</Text>
            ) : (
              <View>
                <View style={[styles.tableRow, styles.tableHead]}>
                  <Text numberOfLines={2} style={[styles.tableMeta, styles.tableHeadText]}>Indicador</Text>
                  <Text numberOfLines={1} style={[styles.tableNum, styles.tableHeadText]}>C</Text>
                  <Text numberOfLines={1} style={[styles.tableNum, styles.tableHeadText]}>NC</Text>
                  <Text numberOfLines={1} style={[styles.tableNum, styles.tableHeadText]}>N/A</Text>
                  <Text numberOfLines={1} style={[styles.tableNum, styles.tableHeadText]}>Tot.</Text>
                  <Text numberOfLines={2} style={[styles.tablePct, styles.tableHeadText]}>%</Text>
                </View>
                {scopedGoals.map((goal, index) => {
                  const expanded = expandedIndicator === goal.key
                  const questions = goal.question_details ?? []
                  const zebra = index % 2 === 1
                  return (
                    <View key={goal.key}>
                      <Pressable
                        accessibilityRole="button"
                        accessibilityState={{ expanded }}
                        style={({ pressed }) => pressed && styles.groupPressed}
                        onPress={() => setExpandedIndicator((current) => current === goal.key ? '' : goal.key)}
                      >
                        <TableRow goal={goal} expanded={expanded} zebra={zebra} />
                      </Pressable>
                      {expanded ? (
                        <View style={styles.questionGroup}>
                          {questions.length === 0 ? (
                            <Text style={[styles.empty, styles.tableEmpty]}>Nenhuma pergunta disponível para este indicador.</Text>
                          ) : questions.map((question) => (
                            <View key={question.id} style={styles.questionRow}>
                              <Text style={styles.questionText}>{question.text}</Text>
                              <QuestionMetrics tally={question} />
                            </View>
                          ))}
                        </View>
                      ) : null}
                    </View>
                  )
                })}
                {scopedGoals.length > 1 ? (
                  <TableRow goal={{ ...total, short: 'Total geral' }} total />
                ) : null}
              </View>
            )}
          </View>
        </>
      )}
    </View>
  )
}

const MONTH_NAMES = ['Jan', 'Fev', 'Mar', 'Abr', 'Mai', 'Jun', 'Jul', 'Ago', 'Set', 'Out', 'Nov', 'Dez']
const TREND_H = 196
const TREND_TOP = 28
const TREND_BOTTOM = 24
const TREND_LEFT = 32
const TREND_RIGHT = 8

type TrendPoint = { month: string; rate: number | null }

function overallTrend(history: MonthTally[] | undefined): { points: TrendPoint[] } | null {
  if (!history?.length) return null
  const points = history.map((item) => ({ month: item.month, rate: item.rate }))
  if (!points.some((point) => point.rate != null)) return null
  return { points }
}

function sumGoalTallies(goals: AnalysisGoal[]): Tally {
  const tally = goals.reduce((sum, goal) => ({ yes: sum.yes + goal.yes, no: sum.no + goal.no, na: sum.na + goal.na }), { yes: 0, no: 0, na: 0 })
  const base = tally.yes + tally.no
  return { ...tally, rate: base ? Math.round((tally.yes * 1000) / base) / 10 : null }
}

function sumGoalSectors(goals: AnalysisGoal[]) {
  const sectors = new Map<string, { id: number | null; name: string; yes: number; no: number; na: number }>()
  goals.forEach((goal) => goal.sectors.forEach((sector) => {
    const key = String(sector.id ?? 'none')
    const current = sectors.get(key) ?? { id: sector.id, name: sector.name, yes: 0, no: 0, na: 0 }
    current.yes += sector.yes
    current.no += sector.no
    current.na += sector.na
    sectors.set(key, current)
  }))
  return [...sectors.values()].map((sector) => {
    const base = sector.yes + sector.no
    return { ...sector, rate: base ? Math.round((sector.yes * 1000) / base) / 10 : null }
  })
}

function buildTrend(goals: AnalysisGoal[]): { points: TrendPoint[] } | null {
  const months = goals[0]?.months.map((item) => item.month) ?? []
  if (goals.length === 0 || months.length === 0) return null
  const points = months.map((month) => {
    let yes = 0
    let no = 0
    for (const goal of goals) {
      const cell = goal.months.find((item) => item.month === month)
      yes += cell?.yes ?? 0
      no += cell?.no ?? 0
    }
    const base = yes + no
    return { month, rate: base > 0 ? Math.round((yes * 1000) / base) / 10 : null }
  })
  if (!points.some((point) => point.rate != null)) return null
  return { points }
}

function monthTick(month: string, withYear: boolean): string {
  const [year, value] = month.split('-')
  const name = MONTH_NAMES[Number(value) - 1] ?? value
  return withYear ? `${name}/${year.slice(2)}` : name
}

function trendDomain(values: number[]): { min: number; max: number; ticks: number[] } {
  let low = Math.min(...values)
  let high = Math.max(...values)
  const pad = Math.max((high - low) * 0.28, 4)
  low = Math.max(0, Math.floor((low - pad) / 5) * 5)
  high = Math.min(100, Math.ceil((high + pad) / 5) * 5)
  if (high - low < 15) {
    const mid = (Math.min(...values) + Math.max(...values)) / 2
    low = Math.max(0, Math.floor((mid - 10) / 5) * 5)
    high = Math.min(100, low + 20)
    if (high === 100) low = 80
  }
  const step = high - low <= 25 ? 5 : 10
  const ticks: number[] = []
  for (let tick = low; tick <= high + 0.01; tick += step) ticks.push(tick)
  return { min: low, max: high, ticks }
}

function curvePath(points: { x: number; y: number }[], top: number, bottom: number): string {
  if (points.length === 0) return ''
  const clamp = (value: number) => Math.min(bottom, Math.max(top, value))
  let path = `M ${points[0].x.toFixed(1)} ${points[0].y.toFixed(1)}`
  if (points.length === 1) return path
  for (let index = 0; index < points.length - 1; index += 1) {
    const p0 = points[index - 1] ?? points[index]
    const p1 = points[index]
    const p2 = points[index + 1]
    const p3 = points[index + 2] ?? p2
    const c1x = p1.x + (p2.x - p0.x) / 6
    const c1y = clamp(p1.y + (p2.y - p0.y) / 6)
    const c2x = p2.x - (p3.x - p1.x) / 6
    const c2y = clamp(p2.y - (p3.y - p1.y) / 6)
    path += ` C ${c1x.toFixed(1)} ${c1y.toFixed(1)}, ${c2x.toFixed(1)} ${c2y.toFixed(1)}, ${p2.x.toFixed(1)} ${p2.y.toFixed(1)}`
  }
  return path
}

function baselineArea(points: { x: number; y: number }[], baseline: number, top: number): string {
  if (points.length < 2) return ''
  const last = points[points.length - 1]
  const first = points[0]
  return `${curvePath(points, top, baseline)} L ${last.x.toFixed(1)} ${baseline.toFixed(1)} L ${first.x.toFixed(1)} ${baseline.toFixed(1)} Z`
}

function ConformityTrend({ points }: { points: TrendPoint[] }) {
  const [width, setWidth] = useState(0)
  const withYear = new Set(points.map((point) => point.month.slice(0, 4))).size > 1
  const plotW = Math.max(width - TREND_LEFT - TREND_RIGHT, 0)
  const plotH = TREND_H - TREND_TOP - TREND_BOTTOM
  const baseline = TREND_TOP + plotH
  const rates = points.flatMap((point) => (point.rate == null ? [] : [point.rate]))
  const domain = rates.length > 0 ? trendDomain(rates) : null
  const slot = points.length > 0 ? plotW / points.length : 0
  const xAt = (index: number) => TREND_LEFT + slot * index + slot / 2
  const yAt = (value: number) => (domain ? TREND_TOP + plotH * (1 - (value - domain.min) / (domain.max - domain.min)) : baseline)
  const placed = points.map((point, index) => ({
    ...point,
    x: xAt(index),
    y: point.rate == null || !domain ? null : yAt(point.rate),
  }))
  const runs: { x: number; y: number }[][] = []
  let run: { x: number; y: number }[] = []
  for (const point of placed) {
    if (point.y == null) {
      if (run.length > 0) runs.push(run)
      run = []
    } else {
      run.push({ x: point.x, y: point.y })
    }
  }
  if (run.length > 0) runs.push(run)
  const summary = points.map((point) => `${monthTick(point.month, withYear)} ${formatRate(point.rate)}`).join(', ')

  return (
    <View accessible accessibilityRole="image" accessibilityLabel={`Conformidade por mês. ${summary}`} onLayout={(event) => setWidth(event.nativeEvent.layout.width)}>
      {width > 0 && domain ? (
        <Svg height={TREND_H} width={width}>
          {domain.ticks.map((tick) => (
            <Line key={tick} stroke={colors.lineSoft} strokeWidth={1} x1={TREND_LEFT} x2={width - TREND_RIGHT} y1={yAt(tick)} y2={yAt(tick)} />
          ))}
          {domain.ticks.map((tick) => (
            <SvgText key={`label-${tick}`} fill={colors.muted} fontFamily={font.semibold} fontSize={10} textAnchor="end" x={TREND_LEFT - 6} y={yAt(tick) + 3}>
              {tick}
            </SvgText>
          ))}
          {runs.map((segment, index) => (
            <Path key={`area-${index}`} d={baselineArea(segment, baseline, TREND_TOP)} fill={colors.navy} opacity={0.08} />
          ))}
          {runs.map((segment, index) => (
            <Path key={`line-${index}`} d={curvePath(segment, TREND_TOP, baseline)} fill="none" stroke={colors.navy} strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.25} />
          ))}
          {placed.map((point) =>
            point.y == null || point.rate == null ? null : (
              <Circle key={`dot-${point.month}`} cx={point.x} cy={point.y} fill={colors.navy} r={4.5} stroke={colors.white} strokeWidth={1.5} />
            ),
          )}
          {placed.map((point, index) => {
            if (point.y == null || point.rate == null) return null
            const lift = index % 2 === 0 ? 9 : 20
            const above = point.y - lift > 12
            return (
              <SvgText
                key={`value-${point.month}`}
                fill={colors.navy}
                fontFamily={font.bold}
                fontSize={10}
                textAnchor="middle"
                x={point.x}
                y={above ? point.y - lift : point.y + lift}
              >
                {formatRate(point.rate)}
              </SvgText>
            )
          })}
          {placed.map((point) => (
            <SvgText key={`month-${point.month}`} fill={colors.body} fontFamily={font.semibold} fontSize={10} textAnchor="middle" x={point.x} y={TREND_H - 6}>
              {monthTick(point.month, withYear)}
            </SvgText>
          ))}
        </Svg>
      ) : (
        <View style={{ height: TREND_H }} />
      )}
    </View>
  )
}

function QuestionMetrics({ tally }: { tally: Tally }) {
  const metrics = [
    { label: 'C', value: tally.yes.toLocaleString('pt-BR') },
    { label: 'NC', value: tally.no.toLocaleString('pt-BR') },
    { label: 'N/A', value: tally.na.toLocaleString('pt-BR') },
    { label: 'Total', value: (tally.yes + tally.no + tally.na).toLocaleString('pt-BR') },
    { label: '%', value: formatRate(tally.rate) },
  ]
  return (
    <View style={styles.questionMetrics}>
      {metrics.map(({ label, value }) => (
        <View key={label} style={styles.questionMetric}>
          <Text style={styles.questionMetricLabel}>{label}</Text>
          <Text adjustsFontSizeToFit minimumFontScale={0.75} numberOfLines={1} style={styles.questionMetricValue}>{value}</Text>
        </View>
      ))}
    </View>
  )
}

const TableRow = memo(function TableRow({ goal, zebra = false, total = false, expanded }: {
  goal: Tally & { short: string }
  zebra?: boolean
  total?: boolean
  expanded?: boolean
}) {
  const answers = goal.yes + goal.no + goal.na
  const cell = [styles.tableNum, total && styles.tableTotalText]
  const Chevron = expanded ? ChevronDown : ChevronRight
  return (
    <View style={[styles.tableRow, zebra && styles.tableZebra, total && styles.tableTotal]}>
      <View style={styles.tableLabel}>
        {expanded !== undefined ? <Chevron color={colors.navy} size={14} /> : null}
        <Text style={[styles.tableLabelText, total && styles.tableTotalText]}>{goal.short}</Text>
      </View>
      <Text adjustsFontSizeToFit minimumFontScale={0.75} numberOfLines={1} style={cell}>{goal.yes.toLocaleString('pt-BR')}</Text>
      <Text adjustsFontSizeToFit minimumFontScale={0.75} numberOfLines={1} style={cell}>{goal.no.toLocaleString('pt-BR')}</Text>
      <Text adjustsFontSizeToFit minimumFontScale={0.75} numberOfLines={1} style={cell}>{goal.na.toLocaleString('pt-BR')}</Text>
      <Text adjustsFontSizeToFit minimumFontScale={0.75} numberOfLines={1} style={cell}>{answers.toLocaleString('pt-BR')}</Text>
      <Text adjustsFontSizeToFit minimumFontScale={0.75} numberOfLines={1} style={[styles.tablePct, total && styles.tableTotalText]}>{formatRate(goal.rate)}</Text>
    </View>
  )
})

const TABULAR = { fontVariant: ['tabular-nums' as const] }

const styles = StyleSheet.create({
  filters: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 16 },
  split: { gap: 12, marginTop: 16 },
  splitWide: { flexDirection: 'row', alignItems: 'flex-start' },
  splitCard: { flex: 1, minWidth: 0 },
  card: {
    backgroundColor: colors.white,
    borderRadius: radius.lg,
    padding: 16,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.line,
    ...shadowSoft,
    marginTop: 12,
  },
  cardHead: { flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between', gap: 10, marginBottom: 12 },
  cardTitle: { flex: 1, minWidth: 0, color: colors.ink, fontFamily: font.bold, fontSize: 15, lineHeight: 20 },
  empty: { color: colors.muted, fontFamily: font.medium, fontSize: 13 },
  tableCard: { padding: 0, overflow: 'hidden' },
  tableToolbar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
    paddingHorizontal: 14,
    paddingVertical: 12,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.lineSoft,
  },
  tableToolbarCopy: { flex: 1, minWidth: 0, gap: 6 },
  tableToolbarTitle: { color: colors.ink, fontFamily: font.bold, fontSize: 15, lineHeight: 20 },
  groupPressed: { opacity: 0.65 },
  questionGroup: { backgroundColor: colors.navyMist, paddingHorizontal: 12 },
  questionRow: { paddingVertical: 12, gap: 8, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.line },
  questionText: { color: colors.ink, fontFamily: font.semibold, fontSize: 14, lineHeight: 20 },
  questionMetrics: { flexDirection: 'row', gap: 6 },
  questionMetric: { flex: 1, minWidth: 0 },
  questionMetricLabel: { color: colors.muted, fontFamily: font.semibold, fontSize: 11 },
  questionMetricValue: { color: colors.ink, fontFamily: font.bold, fontSize: 13, ...TABULAR },
  tableEmpty: { padding: 16 },
  tableRow: { flexDirection: 'row', alignItems: 'center', minHeight: 44, backgroundColor: colors.white },
  tableHead: { minHeight: 36, backgroundColor: colors.navy },
  tableZebra: { backgroundColor: colors.page },
  tableTotal: { backgroundColor: colors.navyMist, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.line },
  tableMeta: { flex: 1.5, minWidth: 0, color: colors.ink, fontFamily: font.semibold, fontSize: 12, lineHeight: 16, paddingHorizontal: 10, paddingVertical: 8 },
  tableLabel: { flex: 1.5, minWidth: 0, flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: 8, paddingVertical: 8 },
  tableLabelText: { flex: 1, minWidth: 0, color: colors.ink, fontFamily: font.semibold, fontSize: 12, lineHeight: 16 },
  tableNum: { flex: 1, minWidth: 0, textAlign: 'right', color: colors.ink, fontFamily: font.medium, fontSize: 11, lineHeight: 14, paddingRight: 6, ...TABULAR },
  tablePct: { flex: 1, minWidth: 0, textAlign: 'right', color: colors.ink, fontFamily: font.bold, fontSize: 11, lineHeight: 14, paddingRight: 8, ...TABULAR },
  tableHeadText: { color: colors.white, fontFamily: font.bold, fontSize: 10, lineHeight: 13 },
  tableTotalText: { fontFamily: font.bold },
})
