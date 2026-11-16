import type { ReactNode } from 'react'
import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native'
import Svg, { Circle, Defs, Line, RadialGradient, Rect, Stop } from 'react-native-svg'
import { colors } from '../theme'

const NODES: Array<[number, number, number]> = [
  [248, 28, 1.8],
  [292, 16, 1.4],
  [330, 42, 1.9],
  [358, 22, 1.4],
  [276, 64, 1.5],
  [314, 86, 1.7],
  [348, 74, 1.3],
  [360, 108, 1.5],
]

const LINKS: Array<[number, number]> = [
  [0, 1], [1, 2], [2, 3], [0, 4], [4, 5], [2, 5], [5, 6], [3, 6], [5, 7], [6, 7],
]

/** Assinatura do login, estática e discreta — não compete com o conteúdo. */
function PlexusMotif() {
  return (
    <Svg
      accessible={false}
      importantForAccessibility="no"
      pointerEvents="none"
      preserveAspectRatio="xMaxYMin slice"
      style={StyleSheet.absoluteFill}
      viewBox="0 0 390 140"
    >
      <Defs>
        <RadialGradient cx="84%" cy="18%" id="chromeGlow" r="58%">
          <Stop offset="0%" stopColor={colors.brandGlow} stopOpacity="0.18" />
          <Stop offset="100%" stopColor={colors.navy} stopOpacity="0" />
        </RadialGradient>
      </Defs>
      <Rect fill="url(#chromeGlow)" height="140" width="390" />
      {LINKS.map(([a, b], index) => (
        <Line
          key={`l-${index}`}
          stroke={colors.brandGlow}
          strokeOpacity={0.2}
          strokeWidth={0.7}
          x1={NODES[a][0]}
          x2={NODES[b][0]}
          y1={NODES[a][1]}
          y2={NODES[b][1]}
        />
      ))}
      {NODES.map(([x, y, r], index) => (
        <Circle key={`n-${index}`} cx={x} cy={y} fill={colors.navySoft} fillOpacity={0.55} r={r} />
      ))}
    </Svg>
  )
}

export function BrandChrome({ children, style }: { children: ReactNode; style?: StyleProp<ViewStyle> }) {
  return (
    <View style={[styles.chrome, style]}>
      <PlexusMotif />
      {children}
    </View>
  )
}

const styles = StyleSheet.create({
  chrome: {
    backgroundColor: colors.navyDeep,
    paddingHorizontal: 20,
    borderBottomLeftRadius: 22,
    borderBottomRightRadius: 22,
    overflow: 'hidden',
  },
})
