import { Image, type ImageSourcePropType } from 'react-native'
import Svg, { Circle } from 'react-native-svg'
import { colors } from './theme'

export type GoalGlyphProps = {
  color?: string
  size?: number
  strokeWidth?: number
}

function mark(source: ImageSourcePropType) {
  return function GoalMark({ size = 24 }: GoalGlyphProps) {
    return <Image accessibilityIgnoresInvertColors resizeMode="contain" source={source} style={{ width: size, height: size }} />
  }
}

/** Losangos oficiais do NSP, 1460 px. A meta 6 veio junta e foi separada em queda e lesão. */
export const Meta1Icon = mark(require('../assets/goal-icons/meta-1.png'))
export const Meta2Icon = mark(require('../assets/goal-icons/meta-2.png'))
export const Meta3Icon = mark(require('../assets/goal-icons/meta-3.png'))
export const Meta4Icon = mark(require('../assets/goal-icons/meta-4.png'))
export const Meta5Icon = mark(require('../assets/goal-icons/meta-5.png'))
export const Meta61Icon = mark(require('../assets/goal-icons/meta-6-1.png'))
export const Meta62Icon = mark(require('../assets/goal-icons/meta-6-2.png'))

/** Fallback quando a meta não tem ícone próprio. */
export function MetaFallbackIcon({ size = 24 }: GoalGlyphProps) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24">
      <Circle cx="12" cy="12" r="11" fill={colors.navy} />
      <Circle cx="12" cy="12" r="4" fill="none" stroke={colors.white} strokeWidth="1.6" />
    </Svg>
  )
}
