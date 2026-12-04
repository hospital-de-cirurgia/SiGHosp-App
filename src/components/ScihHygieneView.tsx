import { Fragment, useMemo, useState, type ReactNode } from 'react'
import { Pressable, ScrollView, StyleSheet, Text, View, type StyleProp, type ViewStyle } from 'react-native'
import {
  Building2, ChevronDown, ChevronRight, ClipboardCheck, Clock3,
  Droplets, Hand, ListChecks, Minus, Target, Users, type LucideIcon,
} from 'lucide-react-native'
import Svg, { Circle, Line, Path, Text as SvgText } from 'react-native-svg'
import type { HygieneDistribution, ScihHygieneData, Tally } from '../api/dashboards'
import { formatRate } from '../api/dashboards'
import type { AnalysisFilter } from './IndicatorAnalysisView'
import { formatRange } from './DateRange'
import { MultipleChoice } from './ui'
import { colors, font, radius, shadowSoft } from '../theme'
import { useLayout } from '../layout'
import { ConformityDonut } from './ConformityDonut'

type Props = {
  data: ScihHygieneData
  busy?: boolean
  filter: AnalysisFilter
  onFilter: (next: AnalysisFilter) => void
}

const SUCCESS = colors.ok
const NEGATIVE = colors.danger
const TARGET = 70
const EXCELLENCE = 95
const MONTH_PLOT_HEIGHT = 112

export function ScihHygieneView({ data, busy, filter, onFilter }: Props) {
  const { innerWidth, fontScale } = useLayout()
  const [showAll, setShowAll] = useState(false)
  const isWide = innerWidth >= 660 * Math.max(1, fontScale)
  const sectorOptions = useMemo(
    () => data.sectors.map((sector) => ({ value: String(sector.id), label: sector.name })),
    [data.sectors],
  )
  const period = formatRange({ from: new Date(data.period.from), to: new Date(data.period.to) })
  const records = showAll ? data.records : data.records.slice(0, 6)

  return (
    <View style={styles.root}>
      <View style={styles.filters}>
        <MultipleChoice
          icon={Building2}
          options={sectorOptions}
          placeholder="Todas as Alas"
          title="Filtrar por Ala"
          values={filter.sectors}
          variant="chip"
          onChange={(sectors) => onFilter({ ...filter, sectors })}
        />
      </View>

      <View accessibilityState={{ busy: Boolean(busy) }} style={styles.summary}>
        <View style={styles.summaryHeader}>
          <View style={styles.summaryIcon}><Hand accessible={false} color={colors.white} size={22} /></View>
          <View style={styles.headingCopy}>
            <Text accessibilityRole="header" style={styles.summaryTitle}>Adesão à Higiene das Mãos</Text>
            <Text style={styles.summaryPeriod}>{period}</Text>
          </View>
        </View>
        <View style={styles.leadMetric}>
          <Text style={styles.summaryValue}>{formatRate(data.adherence.rate)}</Text>
          <Text style={styles.summaryLabel}>{rateStatus(data.adherence.rate)}</Text>
        </View>
        <BenchmarkBar rate={data.adherence.rate} dark />
        <View style={styles.benchmarkLabels}>
          <Text style={styles.summaryPeriod}>Meta {TARGET}%</Text>
          <Text style={styles.summaryPeriod}>Excelência {EXCELLENCE}%</Text>
        </View>
        <ResponseCounts tally={data.adherence} yesLabel="Higienizou" noLabel="Não higienizou" dark />
      </View>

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


      <SectionCard icon={Target} title="Adesão Mês a Mês" hint="Higiene das Mãos">
        <MonthlyAdherence rows={data.monthly} />
      </SectionCard>

      <View style={[styles.grid, isWide && styles.gridWide]}>
        <SectionCard icon={Building2} title="Adesão por Ala" hint="Maior Percentual Primeiro" style={isWide ? styles.halfCard : undefined}>
          {data.by_sector.length ? <SectorRates rows={data.by_sector} /> : <EmptyMetric />}
        </SectionCard>
      </View>

      <Text accessibilityRole="header" style={styles.sectionTitle}>Perfil das Auditorias</Text>
      <View style={[styles.grid, isWide && styles.gridWide]}>
        <SectionCard icon={Users} title="Categoria Profissional" style={isWide ? styles.halfCard : undefined}>
          <RankedBars rows={data.categories} />
        </SectionCard>

        <SectionCard icon={Clock3} title="Auditorias por Turno" style={isWide ? styles.halfCard : undefined}>
          <ShiftDonut rows={data.shifts} />
        </SectionCard>

        <SectionCard icon={Target} title="Indicação da Higiene" style={isWide ? styles.halfCard : undefined}>
          <RankedBars rows={data.indications} />
        </SectionCard>
      </View>

      <SectionCard icon={Droplets} title="Ação de Higienização" hint="Frequência por Indicação Observada">
        {data.actions.length ? (
          <View style={styles.actionList}>
            {data.actions.map((action) => (
              <View key={action.label} style={styles.actionGroup}>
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

      <SectionCard icon={ListChecks} title="Registros de Auditoria" hint={`${data.records.length} Registros Recentes`}>
        {data.records.length ? (
          <View style={styles.recordList}>
            {records.map((record) => (
              <View key={record.id} style={styles.record}>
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
                style={({ pressed }) => [styles.moreButton, pressed && styles.pressed]}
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
    const byMonth = new Map(observed.map((row) => [monthIndex(row.month), row.adherence]))
    const first = Math.min(...byMonth.keys())
    const last = Math.max(...byMonth.keys())
    return Array.from({ length: last - first + 1 }, (_, index) => {
      const month = first + index
      return {
        label: formatMonth(`${Math.floor(month / 12)}-${String(month % 12 + 1).padStart(2, '0')}`),
        adherence: byMonth.get(month),
      }
    })
  }, [rows])

  if (!months.some(({ adherence }) => adherence?.rate != null)) return <EmptyMetric />

  const scale = Math.max(1, fontScale)
  const axisWidth = 46 * scale
  const slot = Math.max(70 * scale, (viewport - axisWidth - 8) / months.length)
  const chartWidth = axisWidth + slot * months.length + 8
  const plotTop = 24 * scale
  const plotHeight = 134 * scale
  const plotBottom = plotTop + plotHeight
  const chartHeight = plotBottom + 50 * scale
  const y = (rate: number) => plotBottom - (rate / 100) * plotHeight
  const points = months.map(({ label, adherence }, index) => ({
    label,
    adherence,
    x: axisWidth + slot * (index + 0.5),
    rate: adherence?.rate ?? null,
  }))
  let previousHasRate = false
  const path = points.map(({ x, rate }) => {
    const command = previousHasRate ? 'L' : 'M'
    previousHasRate = rate !== null
    return rate === null ? '' : `${command}${x},${y(rate)}`
  }).join(' ')
  const description = points.map(({ label, adherence, rate }) => {
    if (rate === null || !adherence) return `${label}: sem observações aplicáveis`
    return `${label}: ${formatRate(rate)}, ${adherence.yes} de ${adherence.yes + adherence.no} observações`
  }).join('; ')

  return (
    <View onLayout={({ nativeEvent: { layout } }) => setViewport(layout.width)}>
      <ScrollView horizontal showsHorizontalScrollIndicator={chartWidth > viewport}>
        <View accessible accessibilityRole="image" accessibilityLabel={`Adesão mês a mês. ${description}`}>
          <Svg width={chartWidth} height={chartHeight} accessible={false}>
            {[0, 25, 50, 75, 100].map((tick) => (
              <Fragment key={tick}>
                <Line x1={axisWidth} x2={chartWidth - 8} y1={y(tick)} y2={y(tick)} stroke={colors.line} strokeWidth={1} />
                <SvgText x={axisWidth - 6} y={y(tick) + 4 * scale} textAnchor="end" fill={colors.muted} fontSize={10 * scale}>
                  {`${tick}%`}
                </SvgText>
              </Fragment>
            ))}
            {[TARGET, EXCELLENCE].map((target) => (
              <Line key={target} x1={axisWidth} x2={chartWidth - 8} y1={y(target)} y2={y(target)}
                stroke={target === TARGET ? colors.ok : colors.gold} strokeWidth={1.5} strokeDasharray={target === TARGET ? '6 4' : '2 4'} />
            ))}
            <Path d={path} fill="none" stroke={colors.navy} strokeWidth={2.5} strokeLinejoin="round" strokeLinecap="round" />
            {points.map(({ label, x, rate, adherence }) => (
              <Fragment key={label}>
                {rate !== null ? (
                  <>
                    <Circle cx={x} cy={y(rate)} r={4.5} fill={colors.navy} stroke={colors.white} strokeWidth={1.5} />
                    <SvgText x={x} y={y(rate) - 9 * scale} textAnchor="middle" fill={colors.navy} fontFamily={font.bold} fontSize={11 * scale}>
                      {formatRate(rate)}
                    </SvgText>
                  </>
                ) : null}
                <SvgText x={x} y={plotBottom + 20 * scale} textAnchor="middle" fill={colors.body} fontSize={11 * scale}>
                  {label}
                </SvgText>
                <SvgText x={x} y={plotBottom + 37 * scale} textAnchor="middle" fill={colors.muted} fontSize={10 * scale}>
                  {rate !== null && adherence ? `${adherence.yes}/${adherence.yes + adherence.no}` : '—'}
                </SvgText>
              </Fragment>
            ))}
          </Svg>
        </View>
      </ScrollView>
      <View style={styles.trendLegend}>
        <Text style={styles.cardHint}>— — Meta {TARGET}%</Text>
        <Text style={styles.cardHint}>···· Excelência {EXCELLENCE}%</Text>
      </View>
      <Text style={styles.cardHint}>Higienizações / observações aplicáveis</Text>
    </View>
  )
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

function SectorRates({ rows }: { rows: ScihHygieneData['by_sector'] }) {
  const [showAll, setShowAll] = useState(false)
  const ordered = useMemo(() => [...rows].sort((a, b) => {
    if (a.rate == null) return b.rate == null ? a.name.localeCompare(b.name, 'pt-BR') : 1
    if (b.rate == null) return -1
    return b.rate - a.rate || a.name.localeCompare(b.name, 'pt-BR')
  }), [rows])
  const visible = showAll ? ordered : ordered.slice(0, 5)
  return (
    <View style={styles.rateList}>
      {visible.map((row) => {
        const color = row.rate == null ? colors.muted : row.rate >= TARGET ? SUCCESS : NEGATIVE
        return (
          <View key={`${row.id ?? 'none'}-${row.name}`} style={styles.rateRow}>
            <View style={styles.rateLabels}>
              <Text style={styles.rankName}>{row.name}</Text>
              <Text style={[styles.rateValue, { color }]}>{formatRate(row.rate)}</Text>
            </View>
            <BenchmarkBar rate={row.rate} />
            <View style={styles.rateLabels}>
              <Text style={[styles.rateStatus, { color }]}>{rateStatus(row.rate)}</Text>
              {(row.yes + row.no) > 0 ? <Text style={styles.rateFoot}>{row.yes.toLocaleString('pt-BR')} de {(row.yes + row.no).toLocaleString('pt-BR')}</Text> : null}
            </View>
          </View>
        )
      })}
      {ordered.length > 5 ? (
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
  filters: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  summary: {
    gap: 12,
    overflow: 'hidden',
    paddingHorizontal: 20,
    paddingVertical: 18,
    borderRadius: radius.xl,
    backgroundColor: colors.navy,
  },
  summaryHeader: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  summaryIcon: { width: 42, height: 42, borderRadius: radius.md, backgroundColor: colors.darkLiftStrong, alignItems: 'center', justifyContent: 'center' },
  headingCopy: { flex: 1, minWidth: 0, gap: 3 },
  summaryTitle: { color: colors.white, fontFamily: font.bold, fontSize: 18, lineHeight: 23 },
  leadMetric: { gap: 2, paddingTop: 6 },
  summaryLabel: { color: colors.white, fontFamily: font.semibold, fontSize: 14 },
  summaryValue: { color: colors.white, fontFamily: font.extrabold, fontSize: 48, lineHeight: 54, fontVariant: ['tabular-nums'] },
  summaryPeriod: { color: colors.onDarkMuted, fontFamily: font.medium, fontSize: 13 },
  benchmarkLabels: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', gap: 8 },
  counts: { flexDirection: 'row', flexWrap: 'wrap', gap: 12, borderTopWidth: 1, borderTopColor: colors.line, paddingTop: 12, marginTop: 8 },
  countsDark: { borderTopColor: colors.darkLiftStrong },
  count: { flexGrow: 1, flexBasis: 104, gap: 2 },
  countValue: { color: colors.ink, fontFamily: font.bold, fontSize: 17, fontVariant: ['tabular-nums'] },
  countValueDark: { color: colors.white },
  countLabel: { color: colors.muted, fontFamily: font.medium, fontSize: 13 },
  techniqueSummary: { flexDirection: 'row', alignItems: 'center', gap: 16 },
  techniqueDetails: { flex: 1, minWidth: 0 },
  techniqueTotal: { color: colors.navy, fontFamily: font.extrabold, fontSize: 28, lineHeight: 34, fontVariant: ['tabular-nums'] },
  techniqueTotalLabel: { color: colors.muted, fontFamily: font.medium, fontSize: 13, lineHeight: 18, marginTop: -2, marginBottom: 2 },
  loading: { color: colors.muted, fontFamily: font.medium, fontSize: 12, marginLeft: 4 },
  sectionTitle: { color: colors.navy, fontFamily: font.bold, fontSize: 19, marginTop: 8 },
  grid: { gap: 0 },
  gridWide: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', columnGap: 12 },
  halfCard: { width: '48%' },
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
  monthTrack: { width: '100%', height: MONTH_PLOT_HEIGHT, justifyContent: 'flex-end', alignItems: 'center' },
  monthGrid: { ...StyleSheet.absoluteFill, justifyContent: 'space-between' },
  monthGridLine: { height: 1, backgroundColor: colors.lineSoft },
  rateList: { gap: 12 },
  rateRow: { gap: 7, padding: 12, backgroundColor: colors.surfaceRaised, borderRadius: radius.md },
  rateLabels: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline', gap: 8 },
  trendLegend: { flexDirection: 'row', flexWrap: 'wrap', columnGap: 16, rowGap: 4, marginBottom: 4 },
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
  actionGroup: { paddingVertical: 9, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.lineSoft },
  actionHeading: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 12 },
  actionName: { flex: 1, color: colors.ink, fontFamily: font.bold, fontSize: 13 },
  actionCount: { minWidth: 30, color: colors.navy, fontFamily: font.extrabold, fontSize: 14, textAlign: 'right', fontVariant: ['tabular-nums'] },
  actionChildren: { marginTop: 6, marginLeft: 10, paddingLeft: 10, borderLeftWidth: 2, borderLeftColor: colors.navySoft, gap: 5 },
  actionChild: { flexDirection: 'row', justifyContent: 'space-between', gap: 10 },
  actionChildName: { flex: 1, color: colors.muted, fontFamily: font.medium, fontSize: 12, lineHeight: 16 },
  actionChildCount: { color: colors.body, fontFamily: font.semibold, fontSize: 12, fontVariant: ['tabular-nums'] },
  recordList: { gap: 9 },
  record: { gap: 8, padding: 12, borderRadius: radius.md, backgroundColor: colors.page },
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

