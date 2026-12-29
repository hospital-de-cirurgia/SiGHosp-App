import { createContext, startTransition, useContext, useEffect, useRef, useState, type ReactNode } from 'react'
import { AccessibilityInfo, Animated, Easing, Pressable, StyleSheet, View, type LayoutChangeEvent, type PressableProps, type StyleProp, type ViewStyle } from 'react-native'
import { LinearGradient } from 'expo-linear-gradient'
import { colors, motion } from '../theme'

const easeOut = Easing.bezier(0.22, 1, 0.36, 1)
const ReduceMotionContext = createContext<boolean | null>(null)

/** Espera o frame da animação fechar e aplica a mudança como transição (evita travar a folha). */
export function afterUi(task: () => void) {
  requestAnimationFrame(() => {
    setTimeout(() => startTransition(task), 0)
  })
}

export function FadeIn({
  children,
  delay = 0,
  from = 0,
  axis = 'y',
  duration = motion.fast,
  style,
  onLayout,
}: {
  children: ReactNode
  delay?: number
  from?: number
  axis?: 'x' | 'y'
  duration?: number
  style?: StyleProp<ViewStyle>
  onLayout?: (event: LayoutChangeEvent) => void
}) {
  const reduce = useReduceMotion()
  const [opacity] = useState(() => new Animated.Value(0))
  const [shift] = useState(() => new Animated.Value(from))
  const played = useRef(false)
  useEffect(() => {
    if (reduce || duration === 0) {
      opacity.setValue(1)
      shift.setValue(0)
      played.current = true
      return
    }
    if (played.current) return
    played.current = true
    opacity.setValue(0)
    shift.setValue(from)
    const animation = Animated.parallel([
      Animated.timing(opacity, { toValue: 1, duration, delay, easing: easeOut, useNativeDriver: motion.native }),
      Animated.timing(shift, { toValue: 0, duration, delay, easing: easeOut, useNativeDriver: motion.native }),
    ])
    animation.start()
    return () => animation.stop()
  }, [delay, duration, from, opacity, reduce, shift])
  return (
    <Animated.View onLayout={onLayout} style={[style, !reduce && duration > 0 && (from ? { opacity, transform: [axis === 'x' ? { translateX: shift } : { translateY: shift }] } : { opacity })]}>
      {children}
    </Animated.View>
  )
}

export function MotionPreferenceProvider({ children }: { children: ReactNode }) {
  const [reduce, setReduce] = useState<boolean | null>(null)
  useEffect(() => {
    let alive = true
    void AccessibilityInfo.isReduceMotionEnabled()
      .then((value) => { if (alive) setReduce(value) })
      .catch(() => { if (alive) setReduce(true) })
    const sub = AccessibilityInfo.addEventListener('reduceMotionChanged', setReduce)
    return () => {
      alive = false
      sub.remove()
    }
  }, [])
  return <ReduceMotionContext.Provider value={reduce}>{children}</ReduceMotionContext.Provider>
}

export function useReduceMotion(): boolean {
  return useMotionPreference() ?? true
}

export function useMotionPreference(): boolean | null {
  return useContext(ReduceMotionContext)
}

export function stagger(index: number): number {
  return Math.min(index, 10) * motion.stagger
}

export function PressableScale({
  children,
  style,
  scaleTo = 0.97,
  disabled,
  pressedStyle,
  ...props
}: Omit<PressableProps, 'style' | 'children'> & { children: ReactNode; style?: StyleProp<ViewStyle>; scaleTo?: number; pressedStyle?: ViewStyle }) {
  const reduce = useReduceMotion()
  const [down, setDown] = useState(false)
  const [scale] = useState(() => new Animated.Value(1))
  const to = (value: number) => {
    if (!reduce) Animated.spring(scale, { toValue: value, speed: 40, bounciness: value === 1 ? 6 : 0, useNativeDriver: motion.native }).start()
  }
  const [outer, inner] = splitLayout(style)
  return (
    <Pressable disabled={disabled} style={({ pressed }) => [outer, reduce && pressed && styles.pressed]} onPressIn={() => { setDown(true); to(scaleTo) }} onPressOut={() => { setDown(false); to(1) }} {...props}>
      <Animated.View style={[inner, outer.flex != null || outer.flexGrow != null ? styles.pressFill : null, !reduce && { transform: [{ scale }] }, down && pressedStyle]}>{children}</Animated.View>
    </Pressable>
  )
}

const OUTER_KEYS = [
  'flex',
  'flexGrow',
  'flexShrink',
  'flexBasis',
  'width',
  'minWidth',
  'maxWidth',
  'alignSelf',
  'margin',
  'marginTop',
  'marginBottom',
  'marginLeft',
  'marginRight',
  'marginHorizontal',
  'marginVertical',
  'position',
  'top',
  'right',
  'bottom',
  'left',
] as const

/** Medidas de layout vão no Pressable (para `flex`/largura funcionarem na linha); visual fica na camada animada. */
function splitLayout(style: StyleProp<ViewStyle>): [ViewStyle, ViewStyle] {
  const flat = { ...(StyleSheet.flatten(style) ?? {}) } as Record<string, unknown>
  const outer: Record<string, unknown> = {}
  for (const key of OUTER_KEYS) {
    if (flat[key] !== undefined) {
      outer[key] = flat[key]
      delete flat[key]
    }
  }
  return [outer as ViewStyle, flat as ViewStyle]
}

export function Skeleton({
  width = '100%',
  height = 14,
  radius = 8,
  style,
  tone = 'light',
}: {
  width?: number | `${number}%`
  height?: number
  radius?: number
  style?: StyleProp<ViewStyle>
  tone?: 'light' | 'dark'
}) {
  const [span, setSpan] = useState(0)
  const [sweep] = useState(() => new Animated.Value(0))
  const reduce = useReduceMotion()
  useEffect(() => {
    if (reduce) return
    const loop = Animated.loop(Animated.timing(sweep, { toValue: 1, duration: 1300, easing: Easing.inOut(Easing.ease), isInteraction: false, useNativeDriver: motion.native }))
    loop.start()
    return () => loop.stop()
  }, [reduce, sweep])
  const translateX = sweep.interpolate({ inputRange: [0, 1], outputRange: [-span, span] })
  return (
    <View
      onLayout={reduce ? undefined : (event: LayoutChangeEvent) => setSpan(event.nativeEvent.layout.width)}
      style={[styles.skeleton, tone === 'dark' && styles.skeletonDark, { width, height, borderRadius: radius }, style]}
    >
      {!reduce && span > 0 ? (
        <Animated.View style={[StyleSheet.absoluteFill, { transform: [{ translateX }] }]}>
          <LinearGradient
            colors={
              tone === 'dark' ? ['rgba(255,255,255,0)', 'rgba(255,255,255,0.12)', 'rgba(255,255,255,0)'] : ['rgba(255,255,255,0)', 'rgba(255,255,255,0.75)', 'rgba(255,255,255,0)']
            }
            end={{ x: 1, y: 0.5 }}
            start={{ x: 0, y: 0.5 }}
            style={StyleSheet.absoluteFill}
          />
        </Animated.View>
      ) : null}
    </View>
  )
}

export function ProgressBar({ value, height = 6, tone = colors.navy }: { value: number; height?: number; tone?: string }) {
  const reduce = useReduceMotion()
  const [width, setWidth] = useState(0)
  const [fill] = useState(() => new Animated.Value(value))
  useEffect(() => {
    if (reduce) {
      fill.setValue(value)
      return
    }
    Animated.timing(fill, { toValue: value, duration: motion.slow, easing: easeOut, useNativeDriver: motion.native }).start()
  }, [fill, reduce, value])
  const translateX = fill.interpolate({ inputRange: [0, 1], outputRange: [-width, 0], extrapolate: 'clamp' })
  return (
    <View onLayout={(event) => setWidth(event.nativeEvent.layout.width)} style={[styles.track, { height, borderRadius: height }]}>
      <Animated.View style={[styles.fill, { borderRadius: height, backgroundColor: tone, transform: [{ translateX }] }]} />
    </View>
  )
}

export function Toggle({ value, onChange, disabled, label }: { value: boolean; onChange: (value: boolean) => void; disabled?: boolean; label?: string }) {
  const reduce = useReduceMotion()
  const [progress] = useState(() => new Animated.Value(value ? 1 : 0))
  useEffect(() => {
    if (reduce) {
      progress.setValue(value ? 1 : 0)
      return
    }
    Animated.spring(progress, { toValue: value ? 1 : 0, speed: 24, bounciness: 6, useNativeDriver: motion.native }).start()
  }, [progress, reduce, value])
  const translateX = progress.interpolate({ inputRange: [0, 1], outputRange: [0, 20] })
  return (
    <Pressable
      accessibilityLabel={label}
      accessibilityRole="switch"
      accessibilityState={{ checked: value, disabled }}
      disabled={disabled}
      hitSlop={8}
      style={[styles.toggle, disabled && styles.segmentsLocked]}
      onPress={() => onChange(!value)}
    >
      <Animated.View style={[styles.toggleOn, { opacity: progress }]} />
      <Animated.View style={[styles.toggleThumb, { transform: [{ translateX }] }]} />
    </Pressable>
  )
}

export function SlidingSegment<T extends string>({
  options,
  value,
  onChange,
  disabled,
  render,
  compact,
}: {
  options: T[]
  value: T | ''
  onChange: (value: T) => void
  disabled?: boolean
  render: (option: T, active: boolean) => ReactNode
  compact?: boolean
}) {
  const [width, setWidth] = useState(0)
  const index = options.indexOf(value as T)
  const reduce = useReduceMotion()
  const [position] = useState(() => new Animated.Value(Math.max(index, 0)))
  const [visible] = useState(() => new Animated.Value(index >= 0 ? 1 : 0))
  useEffect(() => {
    if (reduce) {
      position.setValue(Math.max(index, 0))
      visible.setValue(index >= 0 ? 1 : 0)
      return
    }
    const transition = Animated.parallel([
      Animated.timing(position, { toValue: Math.max(index, 0), duration: motion.base, easing: Easing.bezier(0.22, 1, 0.36, 1), useNativeDriver: motion.native }),
      Animated.timing(visible, { toValue: index >= 0 ? 1 : 0, duration: motion.fast, easing: Easing.out(Easing.cubic), useNativeDriver: motion.native }),
    ])
    transition.start()
    return () => transition.stop()
  }, [index, position, reduce, visible])
  const inner = Math.max(width - 8, 0)
  const slot = options.length ? inner / options.length : 0
  const translateX = position.interpolate({ inputRange: [0, Math.max(options.length - 1, 1)], outputRange: [0, slot * Math.max(options.length - 1, 1)] })
  return (
    <View accessibilityRole="tablist" onLayout={(event) => setWidth(event.nativeEvent.layout.width)} style={[styles.segments, disabled && styles.segmentsLocked]}>
      {slot ? (
        <Animated.View
          pointerEvents="none"
          style={[
            styles.thumb,
            compact && styles.thumbCompact,
            { width: slot, opacity: visible, transform: [{ translateX }, { scale: visible.interpolate({ inputRange: [0, 1], outputRange: [0.92, 1] }) }] },
          ]}
        />
      ) : null}
      {options.map((option) => (
        <Pressable key={option} accessibilityRole="tab" accessibilityState={{ selected: option === value, disabled }} disabled={disabled} style={[styles.segment, compact && styles.segmentCompact]} onPress={() => onChange(option)}>
          {render(option, option === value)}
        </Pressable>
      ))}
    </View>
  )
}

const styles = StyleSheet.create({
  pressed: { opacity: 0.72 },
  pressFill: { flexGrow: 1 },
  skeleton: { backgroundColor: colors.lineSoft, overflow: 'hidden' },
  skeletonDark: { backgroundColor: colors.darkLift },
  track: { width: '100%', backgroundColor: colors.lineSoft, overflow: 'hidden' },
  fill: { position: 'absolute', top: 0, right: 0, bottom: 0, left: 0, backgroundColor: colors.navy },
  segments: { flexDirection: 'row', backgroundColor: colors.lineSoft, borderRadius: 12, padding: 3 },
  segmentsLocked: { opacity: 0.7 },
  thumb: {
    position: 'absolute',
    top: 3,
    bottom: 3,
    left: 4,
    borderRadius: 9,
    backgroundColor: colors.navy,
    shadowColor: colors.navy,
    shadowOpacity: 0.3,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 4 },
    elevation: 3,
  },
  thumbCompact: { backgroundColor: colors.white, shadowColor: colors.navy, shadowOpacity: 0.08, shadowRadius: 3, shadowOffset: { width: 0, height: 1 }, elevation: 1 },
  toggle: { width: 48, height: 28, borderRadius: 14, backgroundColor: colors.line, padding: 3, justifyContent: 'center' },
  toggleOn: { position: 'absolute', top: 0, right: 0, bottom: 0, left: 0, borderRadius: 14, backgroundColor: colors.navy },
  toggleThumb: {
    width: 22,
    height: 22,
    borderRadius: 11,
    backgroundColor: colors.white,
    shadowColor: colors.navy,
    shadowOpacity: 0.18,
    shadowRadius: 3,
    shadowOffset: { width: 0, height: 1 },
    elevation: 2,
  },
  segment: { flex: 1, minHeight: 44, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 8 },
  segmentCompact: { minHeight: 48, paddingHorizontal: 8 },
})
