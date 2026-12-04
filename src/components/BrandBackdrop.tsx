import { useId } from 'react'
import { StyleSheet } from 'react-native'
import Svg, { Defs, LinearGradient, RadialGradient, Rect, Stop } from 'react-native-svg'
import { colors } from '../theme'

export function BrandBackdrop() {
  const prefix = useId().replace(/[^\w-]/g, '')
  const base = `brand-base-${prefix}`
  const glow = `brand-glow-${prefix}`
  return (
    <Svg accessible={false} pointerEvents="none" preserveAspectRatio="none" style={StyleSheet.absoluteFill} viewBox="0 0 400 240">
      <Defs>
        <LinearGradient id={base} x1="0%" x2="100%" y1="100%" y2="0%">
          <Stop offset="0%" stopColor={colors.dark} />
          <Stop offset="100%" stopColor={colors.navy} />
        </LinearGradient>
        <RadialGradient id={glow} cx="94%" cy="0%" r="73%">
          <Stop offset="0%" stopColor={colors.brandGlow} stopOpacity="0.32" />
          <Stop offset="100%" stopColor={colors.brandGlow} stopOpacity="0" />
        </RadialGradient>
      </Defs>
      <Rect fill={`url(#${base})`} height="240" width="400" />
      <Rect fill={`url(#${glow})`} height="240" width="400" />
    </Svg>
  )
}
