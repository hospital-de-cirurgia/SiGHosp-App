import { memo, useMemo } from 'react'
import { FlatList, ScrollView, StyleSheet, Text, View } from 'react-native'
import { Building2, ClipboardCheck } from 'lucide-react-native'
import { type AuditQuestion, type QuestionsAuditData } from '../api/dashboards'
import { formatRange } from './DateRange'
import { ConformityDonut } from './ConformityDonut'
import { KpiHero } from './KpiHero'
import { RankBars } from './RankBars'
import { AuditBodySkeleton } from './DashboardLoading'
import { PullRefreshControl } from './PullRefreshIndicator'
import { EmptyState, MultipleChoice } from './ui'
import { useLayout } from '../layout'
import { colors, font, radius, shadowSoft } from '../theme'

const GRID_GAP = 12
const NA_RING = '#c9a227'
const TABULAR = { fontVariant: ['tabular-nums'] as const }

type Props = {
  data: QuestionsAuditData
  busy?: boolean
  sectors: string[]
  onSectors: (value: string[]) => void
  refreshing?: boolean
  onRefresh?: () => void
}

export function QuestionsAuditView({ data, busy, sectors: selectedSectors, onSectors, refreshing = false, onRefresh }: Props) {
  const layout = useLayout()
  const columns = layout.listColumns
  const sectors = Array.isArray(data.sectors) ? data.sectors : []
  const questions = (Array.isArray(data.questions) ? data.questions : []).filter((item) => item.yes + item.no + item.na > 0)
  const units = useMemo(
    () =>
      sectors
        .filter((item) => item.yes + item.no > 0 && item.rate != null)
        .sort((a, b) => (b.rate ?? 0) - (a.rate ?? 0) || a.name.localeCompare(b.name, 'pt-BR'))
        .map((item) => ({
          key: String(item.id ?? 'none'),
          label: item.name,
          rate: item.rate ?? 0,
          yes: item.yes,
          base: item.yes + item.no,
          color: rateColor(item.rate),
        })),
    [sectors],
  )
  const sectorOptions = useMemo(
    () => [
      ...(data.sector_options ?? sectors).filter((item) => item.id != null).map((item) => ({ value: String(item.id), label: item.name })),
    ],
    [data.sector_options, sectors],
  )
  const empty = data.evaluations === 0 && questions.length === 0

  const refresh = onRefresh ? (
    <PullRefreshControl refreshing={refreshing} onRefresh={onRefresh} />
  ) : undefined

  const header = (
    <View style={styles.header}>
      <KpiHero
        evaluations={data.evaluations}
        period={formatRange({ from: new Date(data.period.from), to: new Date(data.period.to) })}
        summary={data.summary}
        title="Conformidade geral"
      />
      {units.length > 0 ? (
        <>
          <Text style={styles.sectionTitle}>Por unidade</Text>
          <View style={styles.unitCard}>
            <RankBars color={colors.navy} rows={units} />
          </View>
        </>
      ) : null}
      {questions.length > 0 ? <Text style={styles.sectionTitle}>Por pergunta</Text> : null}
    </View>
  )

  return (
    <View style={styles.root}>
      <MultipleChoice icon={Building2} options={sectorOptions} placeholder="Todos os setores" title="Qual setor?" values={selectedSectors} variant="chip" onChange={onSectors} />
      {busy && data.evaluations === 0 ? (
        <ScrollView contentContainerStyle={styles.scroll} refreshControl={refresh} style={styles.fill}>
          <AuditBodySkeleton />
        </ScrollView>
      ) : empty ? (
        <ScrollView contentContainerStyle={styles.scroll} refreshControl={refresh} style={styles.fill}>
          <EmptyState icon={ClipboardCheck} message="Nenhuma avaliação no período" hint="Troque o período ou o setor, ou registre auditorias deste formulário." />
        </ScrollView>
      ) : (
        <FlatList
          key={columns}
          contentContainerStyle={styles.list}
          data={questions}
          keyExtractor={(item) => String(item.id)}
          ListHeaderComponent={header}
          numColumns={columns}
          refreshControl={refresh}
          renderItem={({ item }) => <QuestionCard question={item} />}
          style={styles.fill}
        />
      )}
    </View>
  )
}

const QuestionCard = memo(function QuestionCard({ question }: { question: AuditQuestion }) {
  return (
    <View style={styles.cell}>
      <View style={styles.qCard}>
        <Text numberOfLines={3} style={styles.qTitle}>
          {question.text}
        </Text>
        <View style={styles.qBody}>
          <ConformityDonut compact tally={question} />
          <View style={styles.legend}>
            <LegendRow color={colors.ok} label="Conforme" value={question.yes} total={question.yes + question.no + question.na} />
            <LegendRow color={NA_RING} label="Não se aplica" value={question.na} total={question.yes + question.no + question.na} />
            <LegendRow color={colors.danger} label="Não conforme" value={question.no} total={question.yes + question.no + question.na} />
          </View>
        </View>
      </View>
    </View>
  )
})


function LegendRow({ color, label, value, total }: { color: string; label: string; value: number; total: number }) {
  if (value <= 0) return null
  const pct = total > 0 ? ((value / total) * 100).toLocaleString('pt-BR', { maximumFractionDigits: 1 }) : '0'
  return (
    <View style={styles.legendRow}>
      <View style={[styles.legendDot, { backgroundColor: color }]} />
      <Text style={styles.legendLabel}>{label}</Text>
      <Text style={styles.legendValue}>
        {value} · {pct}%
      </Text>
    </View>
  )
}

function rateColor(rate: number | null): string {
  if (rate == null) return colors.line
  if (rate >= 90) return colors.ok
  if (rate >= 70) return colors.warn
  return colors.danger
}

const styles = StyleSheet.create({
  root: { flex: 1, gap: 16 },
  fill: { flex: 1 },
  scroll: { paddingBottom: 28 },
  list: { paddingBottom: 28 },
  header: { gap: 16, paddingBottom: 4 },
  cell: { flex: 1, padding: GRID_GAP / 2 },
  sectionTitle: { color: colors.ink, fontFamily: font.bold, fontSize: 16, letterSpacing: -0.2, marginTop: 4 },
  unitCard: {
    backgroundColor: colors.white,
    borderRadius: radius.lg,
    padding: 16,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.line,
    ...shadowSoft,
  },
  qCard: {
    backgroundColor: colors.white,
    borderRadius: radius.lg,
    padding: 14,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.line,
    gap: 12,
    ...shadowSoft,
  },
  qTitle: { color: colors.ink, fontFamily: font.semibold, fontSize: 13, lineHeight: 18 },
  qBody: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  legend: { flex: 1, minWidth: 0, gap: 6 },
  legendRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  legendDot: { width: 8, height: 8, borderRadius: 4 },
  legendLabel: { flex: 1, minWidth: 0, color: colors.muted, fontFamily: font.medium, fontSize: 11 },
  legendValue: { color: colors.ink, fontFamily: font.semibold, fontSize: 11, ...TABULAR },
})
