import { StyleSheet, Text, View } from 'react-native'
import { formatRate } from '../api/dashboards'
import { colors, font, typography } from '../theme'

export type RankRow = { key: string; label: string; rate: number; yes: number; base: number; color?: string }

/** Ranking em barras horizontais (0–100%), na ordem recebida. Nome legível, sem rotação. Limite de meta fica na flag do card, não na barra. */
export function RankBars({ rows, color }: { rows: RankRow[]; color: string }) {
  return (
    <View style={styles.root}>
      {rows.map((row) => (
        <View
          key={row.key}
          accessible
          accessibilityLabel={`${row.label}: ${formatRate(row.rate)} de conformidade, ${row.yes} de ${row.base}`}
          style={styles.row}
        >
          <View style={styles.head}>
            <Text numberOfLines={2} style={styles.label}>
              {row.label}
            </Text>
            <Text style={styles.value}>{formatRate(row.rate)}</Text>
            <Text style={styles.base}>
              {row.yes}/{row.base}
            </Text>
          </View>
          <View style={styles.track}>
            <View style={[styles.fill, { width: `${Math.min(Math.max(row.rate, 0), 100)}%`, minWidth: row.rate > 0 ? 6 : 0, backgroundColor: row.color ?? color }]} />
          </View>
        </View>
      ))}
    </View>
  )
}

const TABULAR = { fontVariant: ['tabular-nums' as const] }

const styles = StyleSheet.create({
  root: { gap: 14 },
  row: { gap: 6 },
  head: { flexDirection: 'row', alignItems: 'baseline', gap: 8 },
  label: { flex: 1, minWidth: 0, color: colors.ink, fontFamily: font.semibold, ...typography.meta },
  value: { color: colors.ink, fontFamily: font.semibold, fontSize: typography.meta.fontSize, ...TABULAR },
  base: { minWidth: 44, textAlign: 'right', color: colors.muted, fontFamily: font.medium, fontSize: typography.micro.fontSize, ...TABULAR },
  track: { height: 12, borderRadius: 6, backgroundColor: colors.navySoft, overflow: 'hidden', justifyContent: 'center' },
  fill: { height: 12, borderRadius: 6 },
})
