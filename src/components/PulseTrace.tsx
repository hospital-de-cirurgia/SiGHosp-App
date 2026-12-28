import { useEffect, useState } from 'react'
import { View, type LayoutChangeEvent, type StyleProp, type ViewStyle } from 'react-native'
import Animated, {
  cancelAnimation,
  Easing,
  useAnimatedProps,
  useSharedValue,
  withDelay,
  withRepeat,
  withSequence,
  withTiming,
} from 'react-native-reanimated'
import Svg, { Path } from 'react-native-svg'
import { useReduceMotion } from './motion'

const AnimatedPath = Animated.createAnimatedComponent(Path)
const sweep = Easing.inOut(Easing.quad)

/** Um batimento: x em múltiplos de `altura / 48`, y em frações da altura. */
const BEAT: [number, number][] = [
  [-36, 0], [-27, -0.12], [-19, 0], [-10, 0], [-6, 0.14], [0, -0.56],
  [8, 0.34], [14, 0], [25, -0.2], [36, 0],
]

function beatLine(width: number, height: number, at: number) {
  const unit = height / 48
  const base = height * 0.62
  const center = width * at
  const points: [number, number][] = [
    [0, base],
    ...BEAT.map(([x, y]): [number, number] => [center + x * unit, base + y * height]),
    [width, base],
  ]
  const d = points.map(([x, y], index) => `${index ? 'L' : 'M'} ${x.toFixed(1)} ${y.toFixed(1)}`).join(' ')
  const length = points.slice(1).reduce((total, [x, y], index) => total + Math.hypot(x - points[index][0], y - points[index][1]), 0)
  return { d, length }
}

type Props = {
  color: string
  height: number
  /** Posição do pico, de 0 a 1 na largura. */
  at?: number
  /** Repete o traçado enquanto algo está abrindo. */
  beating?: boolean
  style?: StyleProp<ViewStyle>
}

/** Linha de batimento do SIGHosp. Decorativa: não entra na leitura de tela. */
export function PulseTrace({ color, height, at = 0.72, beating = false, style }: Props) {
  const [width, setWidth] = useState(0)
  const reduceMotion = useReduceMotion()
  /** 1 = linha escondida, 0 = desenhada por inteiro. */
  const hidden = useSharedValue(1)
  const { d, length } = beatLine(width, height, at)
  const ready = width > 0

  useEffect(() => {
    if (!ready) return
    if (reduceMotion) {
      hidden.set(0)
    } else if (beating) {
      hidden.set(withRepeat(withSequence(withTiming(1, { duration: 0 }), withTiming(0, { duration: 700, easing: sweep })), -1))
    } else {
      hidden.set(withDelay(120, withTiming(0, { duration: 900, easing: sweep })))
    }
    return () => cancelAnimation(hidden)
  }, [ready, beating, reduceMotion, hidden])

  const animatedProps = useAnimatedProps(() => ({ strokeDashoffset: hidden.get() * length }))

  return (
    <View
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      pointerEvents="none"
      style={[{ height }, style]}
      onLayout={(event: LayoutChangeEvent) => setWidth(event.nativeEvent.layout.width)}
    >
      {ready ? (
        <Svg height={height} width={width}>
          <AnimatedPath
            animatedProps={animatedProps}
            d={d}
            fill="none"
            stroke={color}
            strokeDasharray={[length, length]}
            strokeLinecap="round"
            strokeLinejoin="round"
            strokeWidth={2.25}
          />
        </Svg>
      ) : null}
    </View>
  )
}
