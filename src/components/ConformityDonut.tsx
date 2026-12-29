import { StyleSheet, Text, View } from 'react-native'
import Svg, { Circle } from 'react-native-svg'
import { formatRate, type Tally } from '../api/dashboards'
import { colors, font, typography } from '../theme'

const SIZE = 112
const STROKE = 14
/** Bege do BI legado para “Não se aplica” (não usar `warn` de texto). */

type Props = { tally: Tally; compact?: boolean }

/** Anel conforme / não conforme / N/A (ordem do BI legado). */
export function ConformityDonut({ tally, compact = false }: Props) {
  const size = compact ? 88 : SIZE
  const stroke = compact ? 11 : STROKE
  const r = (size - stroke) / 2
  const c = 2 * Math.PI * r
  const total = tally.yes + tally.no + tally.na
  const parts = total
    ? [
        { value: tally.yes, color: colors.ok },
        { value: tally.na, color: colors.naRing },
        { value: tally.no, color: colors.danger },
      ]
    : []

  let offset = 0
  const arcs = parts
    .filter((part) => part.value > 0)
    .map((part) => {
      const length = (part.value / total) * c
      const arc = { ...part, length, offset }
      offset += length
      return arc
    })

  return (
    <View style={[styles.wrap, { width: size, height: size }]}>
      <Svg height={size} width={size}>
        <Circle cx={size / 2} cy={size / 2} fill="none" r={r} stroke={colors.lineSoft} strokeWidth={stroke} />
        {arcs.map((arc, index) => (
          <Circle
            key={index}
            cx={size / 2}
            cy={size / 2}
            fill="none"
            r={r}
            stroke={arc.color}
            strokeDasharray={`${arc.length} ${c - arc.length}`}
            strokeDashoffset={-arc.offset}
            strokeLinecap="butt"
            strokeWidth={stroke}
            transform={`rotate(-90 ${size / 2} ${size / 2})`}
          />
        ))}
      </Svg>
      <View pointerEvents="none" style={styles.center}>
        <Text style={[styles.rate, compact && styles.rateCompact]}>{formatRate(tally.rate)}</Text>
        <Text style={styles.caption}>conforme</Text>
      </View>
    </View>
  )
}

const styles = StyleSheet.create({
  wrap: { alignItems: 'center', justifyContent: 'center' },
  center: { ...StyleSheet.absoluteFill, alignItems: 'center', justifyContent: 'center' },
  rate: { color: colors.ink, fontFamily: font.semibold, fontSize: 18, letterSpacing: -0.4 },
  rateCompact: { fontSize: 15 },
  caption: { color: colors.muted, fontFamily: font.medium, fontSize: typography.micro.fontSize, marginTop: -1 },
})
