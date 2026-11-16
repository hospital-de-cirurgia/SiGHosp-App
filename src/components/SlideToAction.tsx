import { useEffect, useRef, useState } from 'react'
import {
  ActivityIndicator,
  Animated,
  Easing,
  PanResponder,
  StyleSheet,
  Text,
  View,
  type LayoutChangeEvent,
  type StyleProp,
  type ViewStyle,
} from 'react-native'
import { ChevronRight } from 'lucide-react-native'
import { tap } from './answer'
import { colors, font, motion } from '../theme'

type Props = {
  label?: string
  loadingLabel?: string
  disabled?: boolean
  loading?: boolean
  resetKey?: string | number | boolean
  style?: StyleProp<ViewStyle>
  onConfirm: () => void | Promise<void>
}

const HEIGHT = 64
const PAD = 5
const THUMB = HEIGHT - PAD * 2
const THRESHOLD = 0.88
const SHINE = 90

export function SlideToAction({
  label = 'Deslize para confirmar',
  loadingLabel = 'Salvando…',
  disabled,
  loading,
  resetKey,
  style,
  onConfirm,
}: Props) {
  const [width, setWidth] = useState(0)
  const [labelWidth, setLabelWidth] = useState(0)
  const max = Math.max(width - THUMB - PAD * 2, 0)
  const x = useRef(new Animated.Value(0)).current
  const shine = useRef(new Animated.Value(0)).current
  const armed = useRef(false)
  const locked = useRef(false)
  const start = useRef(0)
  const maxRef = useRef(0)
  const blocked = useRef(false)
  maxRef.current = max
  blocked.current = Boolean(disabled || loading)

  function home() {
    locked.current = false
    armed.current = false
    Animated.spring(x, { toValue: 0, speed: 20, bounciness: 7, useNativeDriver: false }).start()
  }

  function finish() {
    locked.current = true
    Animated.timing(x, { toValue: maxRef.current, duration: 160, easing: Easing.out(Easing.cubic), useNativeDriver: false }).start(() => {
      tap(true)
      void Promise.resolve(onConfirm()).catch(() => home())
    })
  }

  useEffect(() => {
    if (loading) {
      locked.current = true
      x.setValue(maxRef.current)
      return
    }
    home()
  }, [loading, resetKey])

  useEffect(() => {
    if (blocked.current || !labelWidth) return
    shine.setValue(0)
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(shine, { toValue: 1, duration: 2200, easing: Easing.inOut(Easing.ease), useNativeDriver: motion.native }),
        Animated.delay(500),
      ]),
    )
    loop.start()
    return () => loop.stop()
  }, [disabled, loading, labelWidth, shine])

  const pan = useRef(
    PanResponder.create({
      onStartShouldSetPanResponder: () => !blocked.current && !locked.current && maxRef.current > 0,
      onMoveShouldSetPanResponder: (_, g) => !blocked.current && !locked.current && Math.abs(g.dx) > 3,
      onPanResponderTerminationRequest: () => false,
      onPanResponderGrant: () => {
        x.stopAnimation((value) => {
          start.current = value
        })
        tap()
      },
      onPanResponderMove: (_, g) => {
        if (locked.current) return
        const next = Math.min(Math.max(start.current + g.dx, 0), maxRef.current)
        x.setValue(next)
        const ratio = maxRef.current ? next / maxRef.current : 0
        if (ratio >= THRESHOLD && !armed.current) {
          armed.current = true
          tap()
        } else if (ratio < THRESHOLD - 0.1) armed.current = false
      },
      onPanResponderRelease: (_, g) => {
        if (locked.current) return
        const next = Math.min(Math.max(start.current + g.dx, 0), maxRef.current)
        const ratio = maxRef.current ? next / maxRef.current : 0
        if (ratio >= THRESHOLD || (g.vx > 0.8 && ratio > 0.5)) finish()
        else home()
      },
      onPanResponderTerminate: () => {
        if (!locked.current) home()
      },
    }),
  ).current

  const range = Math.max(max, 1)
  const labelOpacity = x.interpolate({ inputRange: [0, range * 0.45], outputRange: [1, 0], extrapolate: 'clamp' })
  const tint = x.interpolate({ inputRange: [0, range], outputRange: [0, 1], extrapolate: 'clamp' })
  const shineX = shine.interpolate({ inputRange: [0, 1], outputRange: [-SHINE, labelWidth + SHINE] })
  const shineInner = Animated.multiply(shineX, -1)

  return (
    <View
      accessibilityActions={[{ name: 'activate', label }]}
      accessibilityHint="Deslize até o fim ou toque duas vezes para confirmar"
      accessibilityLabel={loading ? loadingLabel : label}
      accessibilityRole="adjustable"
      accessibilityState={{ disabled: Boolean(disabled || loading), busy: Boolean(loading) }}
      style={[styles.track, disabled && !loading && styles.disabled, style]}
      onAccessibilityAction={(event) => {
        if (event.nativeEvent.actionName === 'activate' && !blocked.current && !locked.current) finish()
      }}
      onLayout={(event: LayoutChangeEvent) => setWidth(event.nativeEvent.layout.width)}
    >
      <Animated.View pointerEvents="none" style={[styles.tint, { opacity: tint }]} />

      <Animated.View pointerEvents="none" style={[styles.labelWrap, { opacity: loading ? 0 : labelOpacity }]}>
        <View onLayout={(event) => setLabelWidth(event.nativeEvent.layout.width)}>
          <Text style={styles.label}>{label}</Text>
          <Animated.View style={[styles.shineWindow, { transform: [{ translateX: shineX }] }]}>
            <Animated.View style={{ width: labelWidth, transform: [{ translateX: shineInner }] }}>
              <Text style={[styles.label, styles.labelShine]}>{label}</Text>
            </Animated.View>
          </Animated.View>
        </View>
      </Animated.View>

      {loading ? (
        <View pointerEvents="none" style={styles.loading}>
          <Text style={styles.loadingText}>{loadingLabel}</Text>
        </View>
      ) : null}

      <Animated.View {...pan.panHandlers} style={[styles.thumb, { transform: [{ translateX: x }] }]}>
        {loading ? <ActivityIndicator color={colors.navy} /> : <ChevronRight color={colors.navy} size={26} strokeWidth={2.5} />}
      </Animated.View>
    </View>
  )
}

const styles = StyleSheet.create({
  track: {
    height: HEIGHT,
    borderRadius: HEIGHT / 2,
    backgroundColor: colors.navy,
    justifyContent: 'center',
    overflow: 'hidden',
    shadowColor: colors.navy,
    shadowOpacity: 0.22,
    shadowRadius: 18,
    shadowOffset: { width: 0, height: 10 },
    elevation: 5,
  },
  disabled: { opacity: 0.5 },
  tint: { ...StyleSheet.absoluteFill, backgroundColor: colors.navyDeep },
  labelWrap: {
    ...StyleSheet.absoluteFill,
    alignItems: 'center',
    justifyContent: 'center',
    paddingLeft: THUMB,
  },
  label: { color: 'rgba(255,255,255,0.72)', fontFamily: font.semibold, fontSize: 17, letterSpacing: -0.2 },
  labelShine: { color: colors.white },
  shineWindow: {
    position: 'absolute',
    top: 0,
    bottom: 0,
    left: 0,
    width: SHINE,
    overflow: 'hidden',
    opacity: 0.95,
  },
  loading: { ...StyleSheet.absoluteFill, alignItems: 'center', justifyContent: 'center', paddingRight: THUMB },
  loadingText: { color: colors.white, fontFamily: font.semibold, fontSize: 17, letterSpacing: -0.2 },
  thumb: {
    position: 'absolute',
    left: PAD,
    width: THUMB,
    height: THUMB,
    borderRadius: THUMB / 2,
    backgroundColor: colors.white,
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: colors.navyDeep,
    shadowOpacity: 0.28,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 4 },
    elevation: 4,
  },
})
