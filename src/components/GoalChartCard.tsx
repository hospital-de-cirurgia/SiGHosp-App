import { memo, useEffect, useMemo, useRef, useState } from 'react'
import { Animated, Easing, StyleSheet, Text, View } from 'react-native'
import { formatRate, goalColor, goalTitle, type Goal, type GoalColor, type GoalSector } from '../api/dashboards'
import { goalIcon } from '../goalIcon'
import { plural } from '../api/types'
import { DashedLine } from './DashedLine'
import { GoalFlag } from './GoalFlag'
import { useLayout } from '../layout'
import { colors, font, motion, radius, shadowSoft } from '../theme'

const HEAD = 18
const PLOT = 150
const COLUMN_MIN = 40
const COLUMN_GAP = 6
const AXIS_TICKS = [100, 50, 0]
const AXIS_WIDTH = 30
const AXIS_GAP = 6

type Props = { goal: Goal; reduceMotion: boolean }

/** Meta com colunas por setor, da maior para a menor. */
export const GoalChartCard = memo(function GoalChartCard({ goal, reduceMotion }: Props) {
  const phone = !useLayout().isTablet
  const color = goalColor(goal)
  const Glyph = goalIcon(goal)
  const sectors = useMemo(
    () => goal.sectors.filter((sector) => sector.rate != null).sort((a, b) => (b.rate as number) - (a.rate as number) || a.name.localeCompare(b.name, 'pt-BR')),
    [goal.sectors],
  )
  return (
    <View style={styles.card}>
      <View style={styles.head}>
        <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={styles.badge}>
          <Glyph size={42} />
        </View>
        <View style={styles.copy}>
          <Text accessibilityRole="header" numberOfLines={2} style={styles.title}>
            {goalTitle(goal)}
          </Text>
          <Text numberOfLines={1} style={styles.meta}>
            {goal.short} · {plural(sectors.length, 'setor', 'setores')}
            {goal.in_overall === false ? ' · fora do total' : ''}
          </Text>
        </View>
        <View style={styles.side}>
          <Text style={styles.value}>{formatRate(goal.rate)}</Text>
          {phone ? null : <GoalFlag goal={goal} rate={goal.rate} withTarget />}
        </View>
      </View>
      {phone ? (
        <View style={styles.flagRow}>
          <GoalFlag goal={goal} rate={goal.rate} withTarget />
        </View>
      ) : null}

      {sectors.length > 0 ? (
        <ColumnChart color={color} reduceMotion={reduceMotion} sectors={sectors} />
      ) : (
        <Text style={styles.empty}>Sem respostas avaliáveis no período.</Text>
      )}

      <Text style={styles.foot}>
        {goal.yes.toLocaleString('pt-BR')} conformes · {goal.no.toLocaleString('pt-BR')} não conformes · {goal.na.toLocaleString('pt-BR')} N/A
      </Text>
    </View>
  )
})

function ColumnChart({ sectors, color, reduceMotion }: { sectors: GoalSector[]; color: GoalColor; reduceMotion: boolean }) {
  const [width, setWidth] = useState(0)
  const plotWidth = Math.max(width - AXIS_WIDTH - AXIS_GAP, 0)
  const perRow = Math.max(1, Math.floor((plotWidth + COLUMN_GAP) / (COLUMN_MIN + COLUMN_GAP)))
  const rows = Math.ceil(sectors.length / perRow)
  const balanced = Math.ceil(sectors.length / Math.max(rows, 1))
  const chunks: GoalSector[][] = []
  for (let start = 0; start < sectors.length; start += balanced) chunks.push(sectors.slice(start, start + balanced))
  const columnWidth = (count: number) => Math.min((plotWidth - (count - 1) * COLUMN_GAP) / count, 72)

  return (
    <View style={styles.stack} onLayout={(event) => setWidth(event.nativeEvent.layout.width)}>
      {width > 0
        ? chunks.map((chunk, index) => (
            <View key={index} style={styles.chart}>
              <View style={styles.axis}>
                {AXIS_TICKS.map((tick) => (
                  <Text key={tick} style={[styles.axisText, { top: HEAD + PLOT * (1 - tick / 100) - 7 }]}>
                    {tick}%
                  </Text>
                ))}
              </View>
              <View style={styles.plotArea}>
                <View pointerEvents="none" style={styles.gridLayer}>
                  {AXIS_TICKS.map((tick) => (
                    <View key={tick} style={[styles.gridLine, { top: HEAD + PLOT * (1 - tick / 100) }]}>
                      <DashedLine color={tick === 0 ? colors.faint : colors.lineSoft} />
                    </View>
                  ))}
                </View>
                <View style={styles.columns}>
                  {chunk.map((sector, position) => (
                    <Column
                      key={sector.id ?? 'none'}
                      color={color}
                      delay={reduceMotion ? 0 : position * 35}
                      reduceMotion={reduceMotion}
                      sector={sector}
                      width={columnWidth(chunk.length)}
                    />
                  ))}
                </View>
                <View style={styles.names}>
                  {chunk.map((sector) => (
                    <Text key={sector.id ?? 'none'} numberOfLines={2} style={[styles.name, { width: columnWidth(chunk.length) }]}>
                      {sector.name}
                    </Text>
                  ))}
                </View>
              </View>
            </View>
          ))
        : null}
    </View>
  )
}

function Column({ sector, color, width, delay, reduceMotion }: { sector: GoalSector; color: GoalColor; width: number; delay: number; reduceMotion: boolean }) {
  const rate = sector.rate ?? 0
  const height = Math.max((rate / 100) * PLOT, 3)
  const grow = useRef(new Animated.Value(reduceMotion ? height : 0)).current
  useEffect(() => {
    if (reduceMotion) {
      grow.setValue(height)
      return
    }
    grow.setValue(0)
    const animation = Animated.timing(grow, { toValue: height, duration: motion.slow, delay, easing: Easing.out(Easing.cubic), useNativeDriver: false })
    animation.start()
    return () => animation.stop()
  }, [delay, grow, height, reduceMotion])

  return (
    <View
      accessible
      accessibilityLabel={`${sector.name}: ${formatRate(sector.rate)} de conformidade, ${sector.yes} de ${sector.yes + sector.no}`}
      style={[styles.column, { width }]}
    >
      <Text adjustsFontSizeToFit minimumFontScale={0.7} numberOfLines={1} style={[styles.columnValue, { color: color.ink }]}>
        {formatRate(sector.rate)}
      </Text>
      <Animated.View style={[styles.bar, { height: grow, backgroundColor: color.bar }]} />
    </View>
  )
}

const TABULAR = { fontVariant: ['tabular-nums' as const] }

const styles = StyleSheet.create({
  card: {
    backgroundColor: colors.white,
    borderRadius: radius.lg,
    padding: 16,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.line,
    ...shadowSoft,
  },
  head: { flexDirection: 'row', alignItems: 'flex-start', gap: 12, marginBottom: 14 },
  badge: { width: 42, height: 42, alignItems: 'center', justifyContent: 'center' },
  copy: { flex: 1, minWidth: 0 },
  title: { color: colors.ink, fontFamily: font.bold, fontSize: 15, lineHeight: 20 },
  meta: { color: colors.muted, fontFamily: font.medium, fontSize: 12, marginTop: 2 },
  side: { alignItems: 'flex-end', gap: 6, flexShrink: 0 },
  flagRow: { alignSelf: 'stretch', alignItems: 'flex-start', marginTop: -4, marginBottom: 12 },
  value: { color: colors.ink, fontFamily: font.extrabold, fontSize: 22, lineHeight: 26, ...TABULAR },
  stack: { gap: 16 },
  chart: { flexDirection: 'row', gap: AXIS_GAP },
  axis: { width: AXIS_WIDTH, height: HEAD + PLOT },
  axisText: { position: 'absolute', right: 0, color: colors.muted, fontFamily: font.semibold, fontSize: 10, lineHeight: 14, ...TABULAR },
  plotArea: { flex: 1, minWidth: 0 },
  gridLayer: { position: 'absolute', top: 0, left: 0, right: 0, height: HEAD + PLOT },
  gridLine: { position: 'absolute', left: 0, right: 0 },
  columns: { flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'center', gap: COLUMN_GAP, height: HEAD + PLOT },
  column: { alignItems: 'stretch', justifyContent: 'flex-end' },
  columnValue: { textAlign: 'center', fontFamily: font.bold, fontSize: 11, lineHeight: 14, marginBottom: 3, ...TABULAR },
  bar: { borderTopLeftRadius: 5, borderTopRightRadius: 5 },
  names: { flexDirection: 'row', justifyContent: 'center', gap: COLUMN_GAP, marginTop: 6 },
  name: { color: colors.body, fontFamily: font.semibold, fontSize: 10, lineHeight: 12, textAlign: 'center', minHeight: 24 },
  empty: { color: colors.muted, fontFamily: font.medium, fontSize: 13 },
  foot: {
    color: colors.muted,
    fontFamily: font.medium,
    fontSize: 12,
    marginTop: 10,
    paddingTop: 10,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.lineSoft,
    ...TABULAR,
  },
})
