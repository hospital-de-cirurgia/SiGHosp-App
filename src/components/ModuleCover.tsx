import { useId } from 'react'
import { StyleSheet } from 'react-native'
import Svg, { Circle, Defs, G, LinearGradient, Path, Rect, Stop } from 'react-native-svg'
import { MODULE_DASHBOARDS } from '../api/types'
import { colors } from '../theme'

/**
 * Capa ilustrada de um módulo: uma folha branca do mundo do hospital sobre navy,
 * sangrando pela base, com um único objeto em destaque (accent) à frente.
 * O desenho escala pela altura e se apoia na base; o fundo cobre a capa em qualquer largura.
 */
export function ModuleCover({ moduleId }: { moduleId: string }) {
  const light = `cover-light-${useId().replace(/[^\w-]/g, '')}`

  return (
    <>
      <Svg accessible={false} height="100%" pointerEvents="none" style={StyleSheet.absoluteFill} width="100%">
        <Defs>
          <LinearGradient id={light} x1="0" x2="1" y1="1" y2="0">
            <Stop offset="0" stopColor={colors.white} stopOpacity="0" />
            <Stop offset="1" stopColor={colors.white} stopOpacity="0.09" />
          </LinearGradient>
        </Defs>
        <Rect fill={`url(#${light})`} height="100%" width="100%" />
      </Svg>
      <Svg
        accessible={false}
        pointerEvents="none"
        preserveAspectRatio="xMidYMax meet"
        style={StyleSheet.absoluteFill}
        viewBox="0 16 360 164"
      >
        {moduleId === MODULE_DASHBOARDS ? <Indicators /> : <Checklist />}
      </Svg>
    </>
  )
}

/** Formulários: a folha de auditoria com o selo de conferido. */
function Checklist() {
  return (
    <G>
      <G transform="rotate(9 214 120)">
        <Rect fill={colors.white} fillOpacity="0.08" height="170" rx="12" stroke={colors.white} strokeOpacity="0.16" width="132" x="148" y="36" />
      </G>
      <G transform="rotate(-4 165 120)">
        <Rect fill={colors.white} height="180" rx="12" width="152" x="90" y="30" />
        <Rect fill={colors.navy} height="8" rx="4" width="64" x="108" y="48" />
        <Rect fill={colors.line} height="5" rx="2.5" width="96" x="108" y="64" />
        {[88, 116, 144].map((y, index) => (
          <G key={y}>
            <Rect fill={index < 2 ? colors.navy : colors.white} height="16" rx="5" stroke={index < 2 ? colors.navy : colors.line} strokeWidth="2" width="16" x="108" y={y} />
            {index < 2 ? (
              <Path d={`M112 ${y + 8.5}l3 3 5.5-6`} fill="none" stroke={colors.accentOnDark} strokeLinecap="round" strokeLinejoin="round" strokeWidth="2.2" />
            ) : null}
            <Rect fill={colors.line} height="6" rx="3" width={[92, 76, 84][index]} x="132" y={y + 1} />
            <Rect fill={colors.fill} height="5" rx="2.5" width={[60, 68, 48][index]} x="132" y={y + 11} />
          </G>
        ))}
      </G>
      <Circle cx="244" cy="58" fill={colors.navy} fillOpacity="0.28" r="27" />
      <Circle cx="242" cy="53" fill={colors.accentOnDark} r="26" />
      <Circle cx="242" cy="53" fill="none" r="20" stroke={colors.navy} strokeOpacity="0.28" strokeWidth="1" />
      <Path d="M232 53.5l7 7 13-14" fill="none" stroke={colors.navy} strokeLinecap="round" strokeLinejoin="round" strokeWidth="4" />
    </G>
  )
}

/** Dashboards: o painel com a curva do indicador e o anel de conformidade. */
function Indicators() {
  return (
    <G>
      <Rect fill={colors.white} height="180" rx="12" width="200" x="58" y="34" />
      <Rect fill={colors.navy} height="8" rx="4" width="56" x="76" y="50" />
      <Rect fill={colors.line} height="5" rx="2.5" width="92" x="76" y="66" />
      {[92, 116, 140, 164].map((y) => (
        <Path key={y} d={`M76 ${y}H240`} stroke={colors.line} strokeDasharray="2 4" strokeWidth="1" />
      ))}
      {[30, 46, 38, 58, 52, 70].map((height, index) => (
        <Rect key={index} fill={colors.navy} fillOpacity={0.1 + index * 0.025} height={height + 20} rx="4" width="18" x={78 + index * 28} y={160 - height} />
      ))}
      <Path d="M87 128C101 122 105 112 115 112s17 10 28 8 17-28 28-28 18 12 28 9 17-20 28-27" fill="none" stroke={colors.accentOnDark} strokeLinecap="round" strokeWidth="3.5" />
      <Circle cx="227" cy="74" fill={colors.white} r="7" stroke={colors.accentOnDark} strokeWidth="3.5" />

      <Rect fill={colors.navy} fillOpacity="0.24" height="88" rx="14" width="88" x="232" y="86" />
      <Rect fill={colors.navy} height="88" rx="14" stroke={colors.white} strokeOpacity="0.2" width="88" x="228" y="80" />
      <Circle cx="272" cy="124" fill="none" r="26" stroke={colors.white} strokeOpacity="0.14" strokeWidth="9" />
      <Path d="M272 98a26 26 0 1 1-24.7 34" fill="none" stroke={colors.accentOnDark} strokeLinecap="round" strokeWidth="9" />
      <Path d="M261 124.5l7.5 7.5 14-15" fill="none" stroke={colors.white} strokeLinecap="round" strokeLinejoin="round" strokeWidth="4" />
    </G>
  )
}
