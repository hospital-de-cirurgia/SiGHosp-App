import { useId } from 'react'
import { StyleSheet } from 'react-native'
import Svg, { Defs, LinearGradient, Rect, Stop } from 'react-native-svg'
import { colors } from '../theme'

/** Fundo dos cabeçalhos escuros: degradê de `dark` a `navy`, sem brilho. */
export function BrandBackdrop() {
  const base = `brand-base-${useId().replace(/[^\w-]/g, '')}`
  return (
    <Svg accessible={false} pointerEvents="none" preserveAspectRatio="none" style={StyleSheet.absoluteFill} viewBox="0 0 400 240">
      <Defs>
        <LinearGradient id={base} x1="0%" x2="100%" y1="100%" y2="0%">
          <Stop offset="0%" stopColor={colors.dark} />
          <Stop offset="100%" stopColor={colors.navy} />
        </LinearGradient>
      </Defs>
      <Rect fill={`url(#${base})`} height="240" width="400" />
    </Svg>
  )
}
