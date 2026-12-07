import { Fragment, useMemo, useState, type ReactNode } from 'react'
import { Pressable, ScrollView, StyleSheet, Text, View, type StyleProp, type ViewStyle } from 'react-native'
import {
  Building2, ChevronDown, ChevronRight, ClipboardCheck, Clock3,
  Droplets, Hand, ListChecks, Minus, Target, Users, type LucideIcon,
} from 'lucide-react-native'
import Svg, { Circle, Defs, LinearGradient, Line, Path, Stop, Text as SvgText } from 'react-native-svg'
import type { HygieneDistribution, ScihHygieneData, Tally } from '../api/dashboards'
import { formatRate } from '../api/dashboards'
import { formatRange } from './DateRange'
import { colors, font, radius, shadowSoft } from '../theme'
import { useLayout } from '../layout'
import { ConformityDonut } from './ConformityDonut'

type Props = {
  data: ScihHygieneData
  busy?: boolean
}

const SUCCESS = colors.ok
const NEGATIVE = colors.danger
const TARGET = 70
const EXCELLENCE = 95

export function ScihHygieneView({ data, busy }: Props) {
  const { isTablet, innerWidth, fontScale } = useLayout()
  const [showAll, setShowAll] = useState(false)
  const wide = isTablet || innerWidth >= 660 * Math.max(1, fontScale)
  const period = formatRange({ from: new Date(data.period.from), to: new Date(data.period.to) })
  const records = showAll ? data.records : data.records.slice(0, 6)

  const summary = (
    <View accessibilityState={{ busy: Boolean(busy) }} style={[styles.summary, wide && styles.summaryWide]}>
      <View style={[styles.summaryMain, wide && styles.summaryMainWide]}>
        <View style={styles.summaryHeader}>
          <View style={styles.summaryIcon}><Hand accessible={false} color={colors.white} size={22} /></View>
          <View style={styles.headingCopy}>
            <Text accessibilityRole="header" style={styles.summaryTitle}>Adesão à Higiene das Mãos</Text>
            <Text style={styles.summaryPeriod}>{period}</Text>
          </View>
        </View>
        <View style={styles.leadMetric}>
          <Text style={[styles.summaryValue, wide && styles.summaryValueWide]}>{formatRate(data.adherence.rate)}</Text>
          <Text style={styles.summaryLabel}>{rateStatus(data.adherence.rate)}</Text>
        </View>
        <BenchmarkBar rate={data.adherence.rate} dark />
        <View style={styles.benchmarkLabels}>
          <Text style={styles.summaryPeriod}>Meta {TARGET}%</Text>
          <Text style={styles.summaryPeriod}>Excelência {EXCELLENCE}%</Text>
        </View>
      </View>
      <View style={[styles.summaryAside, wide && styles.summaryAsideWide]}>
        <Text style={styles.summaryAsideLabel}>{data.evaluations.toLocaleString('pt-BR')} auditorias</Text>
        <ResponseCounts tally={data.adherence} yesLabel="Higienizou" noLabel="Não higienizou" dark />
      </View>
    </View>
  )

  return (
    <View style={styles.root}>
      {summary}

      <SectionCard icon={Target} title="Adesão Mês a Mês" hint="Tendência da higiene das mãos no período">
        <MonthlyAdherence rows={data.monthly} />
      </SectionCard>

      <SectionCard icon={ClipboardCheck} title="Auditorias e Técnica Correta">
        <View style={styles.techniqueSummary}>
          <ConformityDonut compact tally={data.technique} />
          <View style={styles.techniqueDetails}>
            <Text style={styles.techniqueTotal}>{data.evaluations.toLocaleString('pt-BR')}</Text>
            <Text style={styles.techniqueTotalLabel}>Auditorias no Período</Text>
            <ResponseCounts tally={data.technique} yesLabel="Técnica Correta" noLabel="Técnica Incorreta" />
          </View>
        </View>
      </SectionCard>

      <SectionCard icon={Building2} title="Adesão por Ala" hint="Maior percentual primeiro">
        {data.by_sector.length ? <SectorRates rows={data.by_sector} columns={wide ? 2 : 1} /> : <EmptyMetric />}
      </SectionCard>

      <Text accessibilityRole="header" style={styles.sectionTitle}>Perfil das Auditorias</Text>
      <View style={[styles.grid, wide && styles.gridWide]}>
        <SectionCard icon={Users} title="Categoria Profissional" style={wide ? styles.halfCard : undefined}>
          <RankedBars rows={data.categories} />
        </SectionCard>

        <SectionCard icon={Clock3} title="Auditorias por Turno" style={wide ? styles.halfCard : undefined}>
          <ShiftDonut rows={data.shifts} />
        </SectionCard>
      </View>

      <SectionCard icon={Target} title="Indicação da Higiene">
        <RankedBars rows={data.indications} />
      </SectionCard>

      <SectionCard icon={Droplets} title="Ação de Higienização" hint="Frequência por indicação observada">
        {data.actions.length ? (
          <View style={[styles.actionList, wide && styles.actionListWide]}>
            {data.actions.map((action) => (
              <View key={action.label} style={[styles.actionGroup, wide && styles.actionGroupWide]}>
                <View style={styles.actionHeading}>
                  <Text style={styles.actionName}>{action.label}</Text>
                  <Text style={styles.actionCount}>{action.count}</Text>
                </View>
                {action.indications.length ? (
                  <View style={styles.actionChildren}>
                    {action.indications.map((indication) => (
                      <View key={indication.label} style={styles.actionChild}>
                        <Text style={styles.actionChildName}>{indication.label}</Text>
                        <Text style={styles.actionChildCount}>{indication.count}</Text>
                      </View>
                    ))}
                  </View>
                ) : null}
              </View>
            ))}
          </View>
        ) : <EmptyMetric />}
      </SectionCard>

      <SectionCard icon={ListChecks} title="Registros de Auditoria" hint={`${data.records.length} registros recentes`}>
        {data.records.length ? (
          <View style={[styles.recordList, wide && styles.recordListWide]}>
            {records.map((record) => (
              <View key={record.id} style={[styles.record, wide && styles.recordWide]}>
                <View style={styles.recordTop}>
                  <Text style={styles.recordDate}>{formatAuditDate(record.date)}</Text>
                  <Text style={styles.recordSector}>{record.sector || 'Ala não informada'}</Text>
                </View>
                <Text style={styles.recordIndication}>{record.indication || 'Indicação não informada'}</Text>
                <View style={styles.recordFacts}>
                  <Fact label="Categoria" value={record.category} />
                  <Fact label="Turno" value={record.shift} />
                </View>
                <Fact label="Realizado por" value={record.author} />
                <View style={styles.recordBottom}>
                  <Text numberOfLines={2} style={styles.recordAction}>{record.action || 'Ação não informada'}</Text>
                  {record.observation ? <Text style={styles.recordObserver}>{record.observation}</Text> : null}
                </View>
              </View>
            ))}
            {data.records.length > 6 ? (
              <Pressable
                accessibilityRole="button"
                accessibilityState={{ expanded: showAll }}
                style={({ pressed }) => [styles.moreButton, wide && styles.moreButtonWide, pressed && styles.pressed]}
                onPress={() => setShowAll((value) => !value)}
              >
                {showAll ? <ChevronDown color={colors.navy} size={16} /> : <ChevronRight color={colors.navy} size={16} />}
                <Text style={styles.moreText}>{showAll ? 'Mostrar menos' : `Ver mais ${data.records.length - 6}`}</Text>
              </Pressable>
            ) : null}
          </View>
        ) : <EmptyMetric />}
      </SectionCard>
    </View>
  )
}

function SectionCard({ icon: Icon, title, hint, children, style }: {
  icon: LucideIcon
  title: string
  hint?: string
  children: ReactNode
  style?: StyleProp<ViewStyle>
}) {
  return (
    <View style={[styles.card, style]}>
      <View style={styles.cardHead}>
        <View style={styles.cardIcon}><Icon accessible={false} color={colors.navy} size={19} strokeWidth={2} /></View>
        <View style={styles.headingCopy}>
          <Text accessibilityRole="header" style={styles.cardTitle}>{title}</Text>
          {hint ? <Text style={styles.cardHint}>{hint}</Text> : null}
        </View>
      </View>
      {children}
    </View>
  )
}

function rateStatus(rate: number | null): string {
  if (rate == null) return 'Sem observações aplicáveis'
  if (rate >= EXCELLENCE) return 'Excelência'
  return rate >= TARGET ? 'Meta atingida' : 'Abaixo da meta'
}

function MonthlyAdherence({ rows }: { rows: ScihHygieneData['monthly'] }) {
  const [viewport, setViewport] = useState(0)
  const { fontScale } = useLayout()
  const months = useMemo(() => {
    const monthIndex = (month: string) => {
      const [year, number] = month.split('-').map(Number)
      return year * 12 + number - 1
    }
    const observed = rows.filter((row) => row.adherence != null)
    if (!observed.length) return []
    const byMonth = new Map(observed.map((row) => [monthIndex(row.month), row]))
    const first = Math.min(...byMonth.keys())
    const last = Math.max(...byMonth.keys())
    return Array.from({ length: last - first + 1 }, (_, index) => {
      const month = first + index
      const row = byMonth.get(month)
      return {
        key: `${Math.floor(month / 12)}-${String(month % 12 + 1).padStart(2, '0')}`,
        label: formatMonth(`${Math.floor(month / 12)}-${String(month % 12 + 1).padStart(2, '0')}`),
        adherence: row?.adherence,
        evaluations: row?.evaluations ?? 0,
      }
    })
  }, [rows])

  if (!months.some(({ adherence }) => adherence?.rate != null)) return <EmptyMetric />

  const rated = months.filter((row) => row.adherence?.rate != null)
  const latest = rated[rated.length - 1]
  const previous = rated.length > 1 ? rated[rated.length - 2] : null
  const latestRate = latest?.adherence?.rate ?? null
  const previousRate = previous?.adherence?.rate ?? null
  const delta = latestRate != null && previousRate != null ? Number((latestRate - previousRate).toFixed(1)) : null
  const rates = rated.map((row) => row.adherence!.rate!)
  const floor = Math.max(0, Math.floor((Math.min(TARGET, ...rates) - 8) / 10) * 10)
  const ceil = Math.min(100, Math.ceil((Math.max(TARGET, ...rates) + 6) / 10) * 10)
  const tickStep = ceil - floor > 50 ? 20 : 10
  const ticks = Array.from({ length: Math.floor((ceil - floor) / tickStep) + 1 }, (_, index) => floor + index * tickStep)

  const scale = Math.max(1, fontScale)
  const axisWidth = 40 * scale
  const rightPad = 12 * scale
  const slot = Math.max(56 * scale, (Math.max(viewport, 280) - axisWidth - rightPad) / Math.max(months.length, 1))
  const chartWidth = Math.max(viewport, axisWidth + slot * months.length + rightPad)
  const plotTop = 28 * scale
  const plotHeight = 168 * scale
  const plotBottom = plotTop + plotHeight
  const chartHeight = plotBottom + 52 * scale
  const y = (rate: number) => plotBottom - ((Math.max(floor, Math.min(ceil, rate)) - floor) / (ceil - floor)) * plotHeight
  const points = months.map(({ key, label, adherence, evaluations }, index) => ({
    key,
    label,
    adherence,
    evaluations,
    x: axisWidth + slot * (index + 0.5),
    rate: adherence?.rate ?? null,
    latest: latest?.key === key,
  }))

  const lineSegments: string[] = []
  const areaSegments: string[] = []
  let segment: typeof points = []
  const flush = () => {
    if (segment.length === 0) return
    const start = segment[0]
    const end = segment[segment.length - 1]
    const curve = smoothPath(segment.map((point) => ({ x: point.x, y: y(point.rate!) })))
    lineSegments.push(curve)
    areaSegments.push(`${curve} L${end.x},${plotBottom} L${start.x},${plotBottom} Z`)
    segment = []
  }
  for (const point of points) {
    if (point.rate == null) flush()
    else segment.push(point)
  }
  flush()

  const description = points.map(({ label, adherence, evaluations, rate }) => {
    if (rate === null || !adherence) return `${label}: sem auditorias`
    const base = evaluations > 0 ? evaluations : adherence.yes + adherence.no
    return `${label}: ${formatRate(rate)}, ${adherence.yes} de ${base} auditorias`
  }).join('; ')

  return (
    <View style={styles.trendRoot} onLayout={({ nativeEvent: { layout } }) => setViewport(layout.width)}>
      <View style={styles.trendSummary}>
        <View style={styles.trendSummaryBlock}>
          <Text style={styles.trendSummaryLabel}>Último mês</Text>
          <Text style={[styles.trendSummaryValue, { color: latestRate != null && latestRate >= TARGET ? SUCCESS : NEGATIVE }]}>
            {formatRate(latestRate)}
          </Text>
          <Text style={styles.cardHint}>{latest?.label ?? '—'}</Text>
        </View>
        <View style={styles.trendSummaryBlock}>
          <Text style={styles.trendSummaryLabel}>Variação</Text>
          <Text style={[
            styles.trendSummaryValue,
            { color: delta == null ? colors.muted : delta >= 0 ? SUCCESS : NEGATIVE },
          ]}>
            {delta == null ? '—' : `${delta > 0 ? '+' : ''}${delta.toLocaleString('pt-BR', { minimumFractionDigits: 1, maximumFractionDigits: 1 })} pp`}
          </Text>
          <Text style={styles.cardHint}>{previous ? `vs ${previous.label}` : 'Sem mês anterior'}</Text>
        </View>
        <View style={styles.trendSummaryBlock}>
          <Text style={styles.trendSummaryLabel}>Status</Text>
          <Text style={[styles.trendSummaryStatus, { color: latestRate != null && latestRate >= TARGET ? SUCCESS : NEGATIVE }]}>
            {rateStatus(latestRate)}
          </Text>
          <Text style={styles.cardHint}>Meta {TARGET}%</Text>
        </View>
      </View>

      <ScrollView horizontal showsHorizontalScrollIndicator={chartWidth > viewport + 1}>
        <View accessible accessibilityRole="image" accessibilityLabel={`Adesão mês a mês. ${description}`}>
          <Svg width={chartWidth} height={chartHeight} accessible={false}>
            <Defs>
              <LinearGradient id="adherenceArea" x1="0" y1="0" x2="0" y2="1">
                <Stop offset="0%" stopColor={colors.navy} stopOpacity="0.38" />
                <Stop offset="70%" stopColor={colors.navy} stopOpacity="0.08" />
                <Stop offset="100%" stopColor={colors.navy} stopOpacity="0" />
              </LinearGradient>
            </Defs>

            {ticks.map((tick) => (
              <Fragment key={tick}>
                <Line x1={axisWidth} x2={chartWidth - rightPad} y1={y(tick)} y2={y(tick)} stroke={colors.lineSoft} strokeWidth={1} />
                <SvgText x={axisWidth - 8} y={y(tick) + 3.5 * scale} textAnchor="end" fill={colors.muted} fontFamily={font.medium} fontSize={10 * scale}>
                  {`${tick}`}
                </SvgText>
              </Fragment>
            ))}

            <Line x1={axisWidth} x2={chartWidth - rightPad} y1={y(TARGET)} y2={y(TARGET)} stroke={colors.ok} strokeWidth={1.6} strokeDasharray="7 5" />
            {ceil >= EXCELLENCE ? (
              <Line x1={axisWidth} x2={chartWidth - rightPad} y1={y(EXCELLENCE)} y2={y(EXCELLENCE)} stroke={colors.gold} strokeWidth={1.4} strokeDasharray="2 5" />
            ) : null}
            <SvgText x={chartWidth - rightPad} y={y(TARGET) - 5 * scale} textAnchor="end" fill={colors.okStrong} fontFamily={font.bold} fontSize={10 * scale}>
              {`Meta ${TARGET}%`}
            </SvgText>

            {areaSegments.map((path, index) => (
              <Path key={`area-${index}`} d={path} fill="url(#adherenceArea)" />
            ))}
            {lineSegments.map((path, index) => (
              <Path key={`line-${index}`} d={path} fill="none" stroke={colors.navy} strokeWidth={3} strokeLinejoin="round" strokeLinecap="round" />
            ))}

            {points.map(({ key, label, x, rate, adherence, evaluations, latest: isLatest }) => {
              const base = evaluations > 0 ? evaluations : (adherence ? adherence.yes + adherence.no : 0)
              const pointColor = rate == null ? colors.muted : rate >= TARGET ? SUCCESS : NEGATIVE
              return (
                <Fragment key={key}>
                  {rate !== null ? (
                    <>
                      <Circle cx={x} cy={y(rate)} r={isLatest ? 7 : 5} fill={pointColor} stroke={colors.white} strokeWidth={isLatest ? 2.5 : 1.8} />
                      <SvgText
                        x={x}
                        y={y(rate) - (isLatest ? 14 : 11) * scale}
                        textAnchor="middle"
                        fill={pointColor}
                        fontFamily={font.bold}
                        fontSize={(isLatest ? 12 : 11) * scale}
                      >
                        {formatRate(rate)}
                      </SvgText>
                    </>
                  ) : null}
                  <SvgText x={x} y={plotBottom + 18 * scale} textAnchor="middle" fill={isLatest ? colors.navy : colors.body} fontFamily={isLatest ? font.bold : font.medium} fontSize={11 * scale}>
                    {label}
                  </SvgText>
                  <SvgText x={x} y={plotBottom + 34 * scale} textAnchor="middle" fill={colors.muted} fontFamily={font.medium} fontSize={10 * scale}>
                    {rate !== null && adherence ? `${adherence.yes}/${base}` : '—'}
                  </SvgText>
                </Fragment>
              )
            })}
          </Svg>
        </View>
      </ScrollView>

      <View style={styles.trendLegend}>
        <View style={styles.legendItem}>
          <View style={[styles.legendSwatch, { backgroundColor: colors.navy }]} />
          <Text style={styles.cardHint}>Adesão</Text>
        </View>
        <View style={styles.legendItem}>
          <View style={[styles.legendLine, { borderColor: colors.ok }]} />
          <Text style={styles.cardHint}>Meta {TARGET}%</Text>
        </View>
        {ceil >= EXCELLENCE ? (
          <View style={styles.legendItem}>
            <View style={[styles.legendLine, { borderColor: colors.gold, borderStyle: 'dotted' }]} />
            <Text style={styles.cardHint}>Excelência {EXCELLENCE}%</Text>
          </View>
        ) : null}
      </View>
    </View>
  )
}

/** Curva monotônica (Fritsch–Carlson): suaviza sem criar picos acima/abaixo dos pontos reais. */
function smoothPath(points: { x: number; y: number }[]): string {
  if (points.length < 3) return points.map((point, index) => `${index === 0 ? 'M' : 'L'}${point.x},${point.y}`).join(' ')
  const slopes = points.slice(1).map((point, index) => (point.y - points[index].y) / (point.x - points[index].x))
  const tangents = points.map((_, index) => {
    if (index === 0) return slopes[0]
    if (index === points.length - 1) return slopes[slopes.length - 1]
    const before = slopes[index - 1]
    const after = slopes[index]
    return before * after <= 0 ? 0 : (2 * before * after) / (before + after)
  })
  let path = `M${points[0].x},${points[0].y}`
  for (let index = 0; index < points.length - 1; index++) {
    const from = points[index]
    const to = points[index + 1]
    const third = (to.x - from.x) / 3
    path += ` C${from.x + third},${from.y + tangents[index] * third} ${to.x - third},${to.y - tangents[index + 1] * third} ${to.x},${to.y}`
  }
  return path
}

function BenchmarkBar({ rate, dark = false }: { rate: number | null; dark?: boolean }) {
  const color = dark ? colors.brandGlow : (rate ?? 0) >= TARGET ? SUCCESS : NEGATIVE
  return (
    <View style={[styles.rateTrack, dark && styles.rateTrackDark]} accessible={false}>
      {rate != null ? (
        <View style={[styles.rateFill, { width: `${Math.max(0, Math.min(100, rate))}%`, backgroundColor: color }]} />
      ) : null}
      <View style={[styles.targetMark, dark && styles.targetMarkDark, { left: `${TARGET}%` }]} />
      <View style={[styles.targetMark, styles.targetExcellent, { left: `${EXCELLENCE}%` }]} />
    </View>
  )
}

function SectorRates({ rows, columns = 1 }: { rows: ScihHygieneData['by_sector']; columns?: 1 | 2 }) {
  const [showAll, setShowAll] = useState(false)
  const ordered = useMemo(() => [...rows].sort((a, b) => {
    if (a.rate == null) return b.rate == null ? a.name.localeCompare(b.name, 'pt-BR') : 1
    if (b.rate == null) return -1
    return b.rate - a.rate || a.name.localeCompare(b.name, 'pt-BR')
  }), [rows])
  const limit = columns === 2 ? 8 : 5
  const visible = showAll ? ordered : ordered.slice(0, limit)
  return (
    <View style={styles.rateList}>
      <View style={[styles.rateGrid, columns === 2 && styles.rateGridWide]}>
        {visible.map((row) => {
          const color = row.rate == null ? colors.muted : row.rate >= TARGET ? SUCCESS : NEGATIVE
          const base = row.evaluations && row.evaluations > 0 ? row.evaluations : row.yes + row.no
          return (
            <View key={`${row.id ?? 'none'}-${row.name}`} style={[styles.rateRow, columns === 2 && styles.rateRowWide]}>
              <View style={styles.rateLabels}>
                <Text style={styles.rankName}>{row.name}</Text>
                <Text style={[styles.rateValue, { color }]}>{formatRate(row.rate)}</Text>
              </View>
              <BenchmarkBar rate={row.rate} />
              <View style={styles.rateLabels}>
                <Text style={[styles.rateStatus, { color }]}>{rateStatus(row.rate)}</Text>
                {base > 0 ? <Text style={styles.rateFoot}>{row.yes.toLocaleString('pt-BR')} de {base.toLocaleString('pt-BR')}</Text> : null}
              </View>
            </View>
          )
        })}
      </View>
      {ordered.length > limit ? (
        <Pressable accessibilityRole="button" accessibilityState={{ expanded: showAll }} style={({ pressed }) => [styles.moreButton, pressed && styles.pressed]} onPress={() => setShowAll((value) => !value)}>
          <ChevronDown accessible={false} color={colors.navy} size={16} />
          <Text style={styles.moreText}>{showAll ? 'Mostrar menos alas' : `Ver todas as alas (${ordered.length})`}</Text>
        </Pressable>
      ) : null}
    </View>
  )
}

function ResponseCounts({ tally, yesLabel, noLabel, dark = false }: { tally: Tally; yesLabel: string; noLabel: string; dark?: boolean }) {
  if (tally.yes + tally.no + tally.na === 0) return dark ? null : <EmptyMetric />
  return (
    <View style={[styles.counts, dark && styles.countsDark]}>
      <Count label={yesLabel} value={tally.yes} dark={dark} />
      <Count label={noLabel} value={tally.no} dark={dark} />
      {tally.na > 0 ? <Count label="Não se aplica" value={tally.na} dark={dark} /> : null}
    </View>
  )
}

function Count({ label, value, dark }: { label: string; value: number; dark: boolean }) {
  return (
    <View style={styles.count}>
      <Text style={[styles.countValue, dark && styles.countValueDark]}>{value.toLocaleString('pt-BR')}</Text>
      <Text style={[styles.countLabel, dark && styles.summaryPeriod]}>{label}</Text>
    </View>
  )
}

function RankedBars({ rows, compact = false }: { rows: HygieneDistribution[]; compact?: boolean }) {
  const [showAll, setShowAll] = useState(false)
  if (!rows.length) return <EmptyMetric />
  const maximum = Math.max(1, ...rows.map((row) => row.count))
  const limit = compact ? 6 : 5
  const visible = showAll ? rows : rows.slice(0, limit)
  return (
    <View style={styles.rankList}>
      {visible.map((row) => (
        <View key={row.label} style={styles.rankRow}>
          <View style={styles.rankHeader}>
            <Text numberOfLines={2} style={styles.rankName}>{row.label}</Text>
            <Text style={styles.rankCount}>{row.count.toLocaleString('pt-BR')}</Text>
          </View>
          <View style={styles.rankTrack}>
            <View style={[styles.rankFill, { width: `${row.count / maximum * 100}%` }]} />
          </View>
        </View>
      ))}
      {rows.length > limit ? (
        <Pressable accessibilityRole="button" accessibilityState={{ expanded: showAll }} style={({ pressed }) => [styles.moreButton, pressed && styles.pressed]} onPress={() => setShowAll((value) => !value)}>
          <ChevronDown accessible={false} color={colors.navy} size={16} />
          <Text style={styles.moreText}>{showAll ? 'Mostrar menos' : `Ver mais (${rows.length - limit})`}</Text>
        </Pressable>
      ) : null}
    </View>
  )
}

const SHIFT_COLORS = [colors.navy, colors.ok, colors.gold, colors.danger, colors.brandGlow]

function ShiftDonut({ rows }: { rows: HygieneDistribution[] }) {
  if (!rows.length) return <EmptyMetric />
  const size = 92
  const stroke = 12
  const radiusValue = (size - stroke) / 2
  const circumference = 2 * Math.PI * radiusValue
  const total = rows.reduce((sum, row) => sum + row.count, 0)
  let offset = 0
  const segments = rows.map((row, index) => {
    const length = total > 0 ? row.count / total * circumference : 0
    const segment = { ...row, color: SHIFT_COLORS[index % SHIFT_COLORS.length], length, offset }
    offset += length
    return segment
  })

  return (
    <View style={styles.shiftDonutLayout}>
      <View accessible accessibilityLabel={`${total.toLocaleString('pt-BR')} auditorias por turno`} style={styles.shiftDonut}>
        <Svg width={size} height={size}>
          <Circle cx={size / 2} cy={size / 2} r={radiusValue} fill="none" stroke={colors.lineSoft} strokeWidth={stroke} />
          {segments.map((segment) => segment.length > 0 ? (
            <Circle
              key={segment.label}
              cx={size / 2}
              cy={size / 2}
              r={radiusValue}
              fill="none"
              stroke={segment.color}
              strokeDasharray={`${segment.length} ${circumference - segment.length}`}
              strokeDashoffset={-segment.offset}
              strokeWidth={stroke}
              transform={`rotate(-90 ${size / 2} ${size / 2})`}
            />
          ) : null)}
        </Svg>
        <View pointerEvents="none" style={styles.shiftDonutCenter}>
          <Text style={styles.shiftTotal}>{total.toLocaleString('pt-BR')}</Text>
          <Text style={styles.shiftUnit}>turnos</Text>
        </View>
      </View>
      <View style={styles.shiftLegend}>
        {segments.map((segment) => (
          <View key={segment.label} style={styles.shiftLegendRow}>
            <View style={[styles.shiftLegendMark, { backgroundColor: segment.color }]} />
            <Text numberOfLines={1} style={styles.shiftLegendLabel}>{segment.label}</Text>
            <Text style={styles.shiftLegendCount}>{segment.count.toLocaleString('pt-BR')}</Text>
          </View>
        ))}
      </View>
    </View>
  )
}

function Fact({ label, value }: { label: string; value: string }) {
  return (
    <View style={styles.fact}>
      <Text style={styles.factLabel}>{label}</Text>
      <Text numberOfLines={2} style={styles.factValue}>{value || '—'}</Text>
    </View>
  )
}

function EmptyMetric() {
  return (
    <View style={styles.emptyMetric}>
      <Minus color={colors.muted} size={16} />
      <Text style={styles.emptyText}>Sem respostas deste campo no período.</Text>
    </View>
  )
}

function formatMonth(value: string): string {
  const [year, month] = value.split('-')
  const labels = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez']
  const label = labels[Number(month) - 1]
  return label ? `${label}/${year.slice(-2)}` : value
}

function formatAuditDate(value: string): string {
  const parsed = new Date(value)
  return Number.isNaN(parsed.getTime()) ? value : parsed.toLocaleDateString('pt-BR')
}

const styles = StyleSheet.create({
  root: { gap: 12, paddingBottom: 28 },
  summary: {
    gap: 12,
    overflow: 'hidden',
    paddingHorizontal: 20,
    paddingVertical: 18,
    borderRadius: radius.xl,
    backgroundColor: colors.navy,
  },
  summaryWide: { flexDirection: 'row', alignItems: 'stretch', gap: 20 },
  summaryMain: { gap: 12 },
  summaryMainWide: { flex: 1.2, minWidth: 0 },
  summaryAside: { gap: 8 },
  summaryAsideWide: {
    flex: 0.8,
    minWidth: 220,
    justifyContent: 'flex-end',
    paddingLeft: 16,
    borderLeftWidth: StyleSheet.hairlineWidth,
    borderLeftColor: colors.darkLiftStrong,
  },
  summaryAsideLabel: { color: colors.onDarkMuted, fontFamily: font.semibold, fontSize: 13 },
  summaryHeader: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  summaryIcon: { width: 42, height: 42, borderRadius: radius.md, backgroundColor: colors.darkLiftStrong, alignItems: 'center', justifyContent: 'center' },
  headingCopy: { flex: 1, minWidth: 0, gap: 3 },
  summaryTitle: { color: colors.white, fontFamily: font.bold, fontSize: 18, lineHeight: 23 },
  leadMetric: { gap: 2, paddingTop: 6 },
  summaryLabel: { color: colors.white, fontFamily: font.semibold, fontSize: 14 },
  summaryValue: { color: colors.white, fontFamily: font.extrabold, fontSize: 48, lineHeight: 54, fontVariant: ['tabular-nums'] },
  summaryValueWide: { fontSize: 56, lineHeight: 62 },
  summaryPeriod: { color: colors.onDarkMuted, fontFamily: font.medium, fontSize: 13 },
  benchmarkLabels: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', gap: 8 },
  counts: { flexDirection: 'row', flexWrap: 'wrap', gap: 12, borderTopWidth: 1, borderTopColor: colors.line, paddingTop: 12, marginTop: 8 },
  countsDark: { borderTopWidth: 0, paddingTop: 0, marginTop: 0 },
  count: { flexGrow: 1, flexBasis: 104, gap: 2 },
  countValue: { color: colors.ink, fontFamily: font.bold, fontSize: 17, fontVariant: ['tabular-nums'] },
  countValueDark: { color: colors.white },
  countLabel: { color: colors.muted, fontFamily: font.medium, fontSize: 13 },
  techniqueSummary: { flexDirection: 'row', alignItems: 'center', gap: 16 },
  techniqueDetails: { flex: 1, minWidth: 0 },
  techniqueTotal: { color: colors.navy, fontFamily: font.extrabold, fontSize: 28, lineHeight: 34, fontVariant: ['tabular-nums'] },
  techniqueTotalLabel: { color: colors.muted, fontFamily: font.medium, fontSize: 13, lineHeight: 18, marginTop: -2, marginBottom: 2 },
  sectionTitle: { color: colors.navy, fontFamily: font.bold, fontSize: 19, marginTop: 8 },
  grid: { gap: 0 },
  gridWide: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', columnGap: 12 },
  halfCard: { width: '48.5%' },
  card: {
    marginBottom: 8,
    padding: 16,
    borderWidth: 1,
    borderColor: colors.line,
    borderRadius: radius.lg,
    backgroundColor: colors.white,
    ...shadowSoft,
  },
  cardHead: { flexDirection: 'row', alignItems: 'center', gap: 10, marginBottom: 14 },
  cardIcon: { width: 36, height: 36, borderRadius: radius.sm, backgroundColor: colors.navySoft, alignItems: 'center', justifyContent: 'center' },
  cardTitle: { color: colors.ink, fontFamily: font.bold, fontSize: 17, lineHeight: 22 },
  cardHint: { color: colors.muted, fontFamily: font.medium, fontSize: 13, lineHeight: 17 },
  rateList: { gap: 12 },
  rateGrid: { gap: 12 },
  rateGridWide: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', rowGap: 12 },
  rateRow: { gap: 7, padding: 12, backgroundColor: colors.surfaceRaised, borderRadius: radius.md },
  rateRowWide: { width: '48.5%' },
  rateLabels: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline', gap: 8 },
  trendRoot: { gap: 12 },
  trendSummary: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    padding: 12,
    borderRadius: radius.md,
    backgroundColor: colors.surfaceRaised,
    borderWidth: 1,
    borderColor: colors.lineSoft,
  },
  trendSummaryBlock: { flexGrow: 1, flexBasis: 96, gap: 2, minWidth: 88 },
  trendSummaryLabel: { color: colors.muted, fontFamily: font.medium, fontSize: 11 },
  trendSummaryValue: { color: colors.ink, fontFamily: font.extrabold, fontSize: 22, lineHeight: 26, fontVariant: ['tabular-nums'] },
  trendSummaryStatus: { color: colors.ink, fontFamily: font.bold, fontSize: 15, lineHeight: 20 },
  trendLegend: { flexDirection: 'row', flexWrap: 'wrap', columnGap: 14, rowGap: 8 },
  legendItem: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  legendSwatch: { width: 10, height: 10, borderRadius: 3 },
  legendLine: { width: 16, borderTopWidth: 2, borderColor: colors.ok },
  rateValue: { fontFamily: font.extrabold, fontSize: 16, fontVariant: ['tabular-nums'] },
  rateTrack: { position: 'relative', height: 10, justifyContent: 'center', borderRadius: radius.pill, backgroundColor: colors.fill },
  rateTrackDark: { backgroundColor: colors.darkLiftStrong },
  rateFill: { height: '100%', borderRadius: radius.pill },
  targetMark: { position: 'absolute', top: -2, bottom: -2, width: 2, backgroundColor: colors.navy },
  targetMarkDark: { backgroundColor: colors.white },
  targetExcellent: { backgroundColor: colors.gold },
  rateFoot: { color: colors.muted, fontFamily: font.medium, fontSize: 12 },
  rateStatus: { flex: 1, fontFamily: font.bold, fontSize: 12 },
  rankList: { gap: 11 },
  rankRow: { gap: 4 },
  rankHeader: { flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between', gap: 8 },
  rankName: { flex: 1, color: colors.body, fontFamily: font.semibold, fontSize: 12, lineHeight: 16 },
  rankCount: { color: colors.ink, fontFamily: font.bold, fontSize: 12, fontVariant: ['tabular-nums'] },
  rankTrack: { height: 7, overflow: 'hidden', borderRadius: 6, backgroundColor: colors.fill },
  rankFill: { height: '100%', borderRadius: 6, backgroundColor: colors.navy },
  actionList: { gap: 2 },
  actionListWide: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', gap: 0 },
  actionGroup: { paddingVertical: 9, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.lineSoft },
  actionGroupWide: { width: '48.5%', paddingRight: 8 },
  actionHeading: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 12 },
  actionName: { flex: 1, color: colors.ink, fontFamily: font.bold, fontSize: 13 },
  actionCount: { minWidth: 30, color: colors.navy, fontFamily: font.extrabold, fontSize: 14, textAlign: 'right', fontVariant: ['tabular-nums'] },
  actionChildren: { marginTop: 6, marginLeft: 10, paddingLeft: 10, borderLeftWidth: 2, borderLeftColor: colors.navySoft, gap: 5 },
  actionChild: { flexDirection: 'row', justifyContent: 'space-between', gap: 10 },
  actionChildName: { flex: 1, color: colors.muted, fontFamily: font.medium, fontSize: 12, lineHeight: 16 },
  actionChildCount: { color: colors.body, fontFamily: font.semibold, fontSize: 12, fontVariant: ['tabular-nums'] },
  recordList: { gap: 9 },
  recordListWide: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', rowGap: 9 },
  record: { gap: 8, padding: 12, borderRadius: radius.md, backgroundColor: colors.page },
  recordWide: { width: '48.5%' },
  recordTop: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  recordDate: { color: colors.ink, fontFamily: font.bold, fontSize: 12, fontVariant: ['tabular-nums'] },
  recordSector: { maxWidth: '56%', overflow: 'hidden', color: colors.navy, fontFamily: font.bold, fontSize: 11 },
  recordIndication: { color: colors.body, fontFamily: font.semibold, fontSize: 13, lineHeight: 18 },
  recordFacts: { flexDirection: 'row', gap: 8 },
  fact: { flex: 1, gap: 2 },
  factLabel: { color: colors.muted, fontFamily: font.medium, fontSize: 10 },
  factValue: { color: colors.body, fontFamily: font.semibold, fontSize: 11, lineHeight: 15 },
  recordBottom: { flexDirection: 'row', justifyContent: 'space-between', gap: 12, paddingTop: 7, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.line },
  recordAction: { flex: 1, color: colors.navy, fontFamily: font.semibold, fontSize: 11, lineHeight: 15 },
  recordObserver: { flex: 1, color: colors.muted, fontFamily: font.medium, fontSize: 11, lineHeight: 15, textAlign: 'right' },
  moreButton: { minHeight: 44, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, marginTop: 3, borderRadius: radius.md, backgroundColor: colors.navySoft },
  moreButtonWide: { width: '100%' },
  moreText: { color: colors.navy, fontFamily: font.bold, fontSize: 13 },
  pressed: { opacity: 0.7 },
  emptyMetric: { minHeight: 54, flexDirection: 'row', alignItems: 'center', gap: 7, paddingHorizontal: 4 },
  shiftDonutLayout: { flexDirection: 'row', alignItems: 'center', gap: 14 },
  shiftDonut: { width: 92, height: 92 },
  shiftDonutCenter: { ...StyleSheet.absoluteFill, alignItems: 'center', justifyContent: 'center' },
  shiftTotal: { color: colors.ink, fontFamily: font.bold, fontSize: 17, lineHeight: 20, fontVariant: ['tabular-nums'] },
  shiftUnit: { color: colors.muted, fontFamily: font.medium, fontSize: 10, lineHeight: 13 },
  shiftLegend: { flex: 1, minWidth: 0, gap: 8 },
  shiftLegendRow: { flexDirection: 'row', alignItems: 'center', gap: 7 },
  shiftLegendMark: { width: 9, height: 9, borderRadius: 3 },
  shiftLegendLabel: { flex: 1, minWidth: 0, color: colors.body, fontFamily: font.medium, fontSize: 12 },
  shiftLegendCount: { color: colors.ink, fontFamily: font.bold, fontSize: 12, fontVariant: ['tabular-nums'] },
  emptyText: { color: colors.muted, fontFamily: font.medium, fontSize: 12 },
})

