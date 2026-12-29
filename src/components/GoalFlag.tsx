import { StyleSheet, Text, View } from 'react-native'
import { goalFlagLabel, goalStanding, goalStandingLabel, goalTarget, type GoalRef } from '../api/dashboards'
import { colors, font, radius, typography } from '../theme'

type Props = {
  rate: number | null
  goal: Pick<GoalRef, 'short' | 'name'>
  align?: 'end' | 'center'
  /** Inclui o limite na flag (ex. "Na meta · ≥ 95%") — padrão do card de gráfico. */
  withTarget?: boolean
}

/** Selo da meta: na meta, abaixo, mínima ou excelência. */
export function GoalFlag({ rate, goal, align = 'end', withTarget = false }: Props) {
  const target = goalTarget(goal)
  const standing = goalStanding(rate, target)
  if (!standing || !target) return null
  const label = withTarget ? goalFlagLabel(standing, target) : goalStandingLabel(standing)
  const tone = standing === 'below' ? danger : standing === 'minimum' ? warn : ok
  return (
    <View accessibilityLabel={label} style={[styles.flag, align === 'center' && styles.center, tone.flag]}>
      <Text numberOfLines={2} style={[styles.text, tone.text]}>{label}</Text>
    </View>
  )
}

const ok = { flag: { backgroundColor: colors.okSoft }, text: { color: colors.okStrong } }
const warn = { flag: { backgroundColor: colors.warnSoft }, text: { color: colors.warn } }
const danger = { flag: { backgroundColor: colors.dangerSoft }, text: { color: colors.danger } }

const styles = StyleSheet.create({
  flag: { alignSelf: 'flex-start', borderRadius: radius.pill, paddingHorizontal: 10, paddingVertical: 4 },
  center: { alignSelf: 'center' },
  text: { fontFamily: font.semibold, fontSize: typography.micro.fontSize, textAlign: 'center' },
})
