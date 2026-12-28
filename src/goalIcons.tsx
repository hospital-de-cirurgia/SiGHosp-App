import { Image, type ImageSourcePropType } from 'react-native'
import Svg, { Circle } from 'react-native-svg'
import { goalNumber, type GoalRef } from './api/dashboards'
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

/** Ícone da meta, escolhido entre componentes estáticos. */
export function GoalGlyph({ goal, size }: { goal: Pick<GoalRef, 'short' | 'name'>; size: number }) {
  switch (goalNumber(goal)) {
    case '1':
      return <Meta1Icon size={size} />
    case '2':
      return <Meta2Icon size={size} />
    case '3':
      return <Meta3Icon size={size} />
    case '4':
      return <Meta4Icon size={size} />
    case '5':
      return <Meta5Icon size={size} />
    case '6.1':
      return <Meta61Icon size={size} />
    case '6.2':
      return <Meta62Icon size={size} />
    default:
      return <MetaFallbackIcon size={size} />
  }
}

/** Fallback quando a meta não tem ícone próprio. */
export function MetaFallbackIcon({ size = 24 }: GoalGlyphProps) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24">
      <Circle cx="12" cy="12" r="11" fill={colors.navy} />
      <Circle cx="12" cy="12" r="4" fill="none" stroke={colors.white} strokeWidth="1.6" />
    </Svg>
  )
}
