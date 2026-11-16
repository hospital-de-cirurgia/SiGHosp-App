import { useEffect, useRef } from 'react'
import { Animated, Easing, Platform, StyleSheet, View } from 'react-native'
import * as Haptics from 'expo-haptics'
import Svg, { Circle, Path } from 'react-native-svg'
import { colors, motion } from '../theme'

const AnimatedCircle = Animated.createAnimatedComponent(Circle)
const AnimatedPath = Animated.createAnimatedComponent(Path)

const SIZE = 104
const STROKE = 5
const R = (SIZE - STROKE) / 2
const RING = 2 * Math.PI * R
const CHECK = 'M32 54 L46 67 L73 39'
const CHECK_LENGTH = 60

export function SuccessMark({ color = colors.ok, onDone }: { color?: string; onDone?: () => void }) {
  const ring = useRef(new Animated.Value(0)).current
  const fill = useRef(new Animated.Value(0)).current
  const check = useRef(new Animated.Value(0)).current
  const ripple = useRef(new Animated.Value(0)).current

  useEffect(() => {
    const sequence = Animated.sequence([
      Animated.timing(ring, { toValue: 1, duration: 420, easing: Easing.bezier(0.65, 0, 0.35, 1), useNativeDriver: false }),
      Animated.parallel([
        Animated.spring(fill, { toValue: 1, speed: 14, bounciness: 10, useNativeDriver: false }),
        Animated.timing(ripple, { toValue: 1, duration: 900, easing: Easing.out(Easing.cubic), useNativeDriver: motion.native }),
        Animated.sequence([
          Animated.delay(90),
          Animated.timing(check, { toValue: 1, duration: 280, easing: Easing.bezier(0.22, 1, 0.36, 1), useNativeDriver: false }),
        ]),
      ]),
    ])
    const timer = setTimeout(() => {
      if (Platform.OS !== 'web') void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => undefined)
    }, 420)
    sequence.start(() => onDone?.())
    return () => {
      clearTimeout(timer)
      sequence.stop()
    }
  }, [check, fill, onDone, ring, ripple])

  const dashOffset = ring.interpolate({ inputRange: [0, 1], outputRange: [RING, 0] })
  const fillOpacity = fill.interpolate({ inputRange: [0, 1], outputRange: [0, 1], extrapolate: 'clamp' })
  const scale = fill.interpolate({ inputRange: [0, 0.5, 1], outputRange: [1, 1.08, 1] })
  const checkOffset = check.interpolate({ inputRange: [0, 1], outputRange: [CHECK_LENGTH, 0] })

  return (
    <View style={styles.wrap}>
      {[0, 1].map((index) => (
        <Animated.View
          key={index}
          pointerEvents="none"
          style={[
            styles.ripple,
            {
              borderColor: color,
              opacity: ripple.interpolate({ inputRange: [0, 0.15 + index * 0.15, 1], outputRange: [0, 0.35, 0] }),
              transform: [{ scale: ripple.interpolate({ inputRange: [0, 1], outputRange: [1, 1.7 + index * 0.35] }) }],
            },
          ]}
        />
      ))}
      <Animated.View style={{ transform: [{ scale }] }}>
        <Svg height={SIZE} viewBox={`0 0 ${SIZE} ${SIZE}`} width={SIZE}>
          <AnimatedCircle cx={SIZE / 2} cy={SIZE / 2} fill={color} fillOpacity={fillOpacity} r={R} />
          <AnimatedCircle
            cx={SIZE / 2}
            cy={SIZE / 2}
            fill="none"
            origin={`${SIZE / 2}, ${SIZE / 2}`}
            r={R}
            rotation={-90}
            stroke={color}
            strokeDasharray={`${RING} ${RING}`}
            strokeDashoffset={dashOffset}
            strokeLinecap="round"
            strokeWidth={STROKE}
          />
          <AnimatedPath
            d={CHECK}
            fill="none"
            stroke={colors.white}
            strokeDasharray={`${CHECK_LENGTH} ${CHECK_LENGTH}`}
            strokeDashoffset={checkOffset}
            strokeLinecap="round"
            strokeLinejoin="round"
            strokeWidth={8}
          />
        </Svg>
      </Animated.View>
    </View>
  )
}

const styles = StyleSheet.create({
  wrap: { width: SIZE, height: SIZE, alignItems: 'center', justifyContent: 'center' },
  ripple: { position: 'absolute', width: SIZE, height: SIZE, borderRadius: SIZE / 2, borderWidth: 2 },
})
