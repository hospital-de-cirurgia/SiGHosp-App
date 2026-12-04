import { useState } from 'react'
import { Check, Minus, X } from 'lucide-react-native'
import { StyleSheet, Text, View, useWindowDimensions } from 'react-native'
import type { ConformitySummary } from '../api/types'
import { colors, font, radius } from '../theme'

export function ConformitySummaryCard({ summary }: { summary?: ConformitySummary | null }) {
  const [width, setWidth] = useState(0)
  const { fontScale } = useWindowDimensions()
  if (!summary) return null
  const stacked = width > 0 && width < 252 * Math.max(1, fontScale)
  const compactLabels = !stacked && (width === 0 || (width - 16) / 3 < 104 * Math.max(1, fontScale))
  const rate = summary.rate
  const formattedRate = rate?.toLocaleString('pt-BR', { maximumFractionDigits: 1 })
  const metrics = [
    { count: summary.yes, label: 'Conformes', compactLabel: 'Conformes', icon: Check, ink: colors.ok, tint: colors.okSoft },
    { count: summary.no, label: 'Não conformes', compactLabel: 'Não\nconformes', icon: X, ink: colors.danger, tint: colors.dangerSoft },
    { count: summary.na, label: 'Não se aplica', compactLabel: 'Não se\naplica', icon: Minus, ink: colors.navy, tint: colors.navySoft },
  ]

  // The API returns no summary for forms without conformity questions.
  // A summary without a rate represents a configured indicator with no denominator.
  if (rate === null) {
    return (
      <View style={styles.emptyCard}>
        <Text accessibilityRole="header" style={styles.title}>Conformidade</Text>
        <Text style={styles.empty}>Sem respostas aplicáveis para calcular o percentual.</Text>
        {summary.na > 0 ? (
          <Text style={styles.emptyCount}>Não se aplica: {summary.na.toLocaleString('pt-BR')}</Text>
        ) : null}
      </View>
    )
  }

  return (
    <View style={styles.card}>
      <View style={[styles.result, stacked && styles.resultStacked]}>
        <View style={styles.resultCopy}>
          <Text accessibilityRole="header" style={styles.title}>Conformidade</Text>
          <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={styles.track}>
            <View style={[styles.fill, { width: `${Math.max(0, Math.min(100, rate))}%` }]} />
          </View>
        </View>
        <Text accessibilityLabel={`Conformidade: ${formattedRate} por cento`} style={styles.rate}>
          {formattedRate}<Text style={styles.unit}>%</Text>
        </Text>
      </View>
      <View
        style={[styles.counts, stacked && styles.countsStacked]}
        onLayout={({ nativeEvent }) => setWidth(nativeEvent.layout.width)}
      >
        {metrics.map(({ count, label, compactLabel, icon: Icon, ink, tint }) => (
          <View
            key={label}
            accessible
            accessibilityLabel={`${label}: ${count.toLocaleString('pt-BR')}`}
            style={[
              styles.metric,
              stacked && styles.metricStacked,
            ]}
          >
            <View style={styles.metricTop}>
              <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={[styles.icon, { backgroundColor: tint }]}>
                <Icon accessible={false} color={ink} size={18} strokeWidth={2} />
              </View>
              <Text style={styles.value}>{count.toLocaleString('pt-BR')}</Text>
            </View>
            <Text style={[styles.label, compactLabels && { minHeight: 32 * fontScale }, stacked && styles.labelStacked]}>
              {compactLabels ? compactLabel : label}
            </Text>
          </View>
        ))}
      </View>
    </View>
  )
}

const styles = StyleSheet.create({
  card: { backgroundColor: colors.white, borderColor: colors.line, borderWidth: 1, borderRadius: radius.lg, overflow: 'hidden' },
  result: { paddingHorizontal: 12, paddingTop: 12, flexDirection: 'row', alignItems: 'center', gap: 16 },
  resultStacked: { flexDirection: 'column', alignItems: 'stretch', gap: 8 },
  resultCopy: { flex: 1, minWidth: 0, gap: 8 },
  title: { color: colors.navy, fontFamily: font.semibold, fontSize: 14, lineHeight: 20 },
  rate: { color: colors.navy, fontFamily: font.bold, fontSize: 32, lineHeight: 40, fontVariant: ['tabular-nums'] },
  unit: { color: colors.muted, fontFamily: font.medium, fontSize: 18 },
  empty: { color: colors.muted, fontFamily: font.regular, fontSize: 12, lineHeight: 16 },
  emptyCard: { backgroundColor: colors.surfaceRaised, borderRadius: radius.md, padding: 12, gap: 6 },
  emptyCount: { color: colors.body, fontFamily: font.semibold, fontSize: 12, lineHeight: 16 },
  track: { height: 5, borderRadius: radius.pill, backgroundColor: colors.navySoft, overflow: 'hidden' },
  fill: { height: '100%', borderRadius: radius.pill, backgroundColor: colors.navy },
  counts: { flexDirection: 'row', margin: 12, gap: 8 },
  countsStacked: { flexDirection: 'column' },
  metric: { flex: 1, minWidth: 0, alignItems: 'center', gap: 4, paddingHorizontal: 6, paddingVertical: 8, borderRadius: radius.sm, backgroundColor: colors.surfaceRaised },
  metricStacked: { flex: 0, flexDirection: 'row', alignItems: 'center' },
  icon: { width: 24, height: 24, borderRadius: 8, alignItems: 'center', justifyContent: 'center' },
  metricTop: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'center', gap: 4 },
  value: { color: colors.ink, fontFamily: font.bold, fontSize: 20, lineHeight: 24, fontVariant: ['tabular-nums'] },
  label: { color: colors.body, fontFamily: font.semibold, fontSize: 12, lineHeight: 16, textAlign: 'center' },
  labelStacked: { flex: 1 },
})
