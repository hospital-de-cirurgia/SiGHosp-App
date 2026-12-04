import { useEffect, useState } from 'react'
import { Animated, Easing, StyleSheet, View } from 'react-native'
import { colors, motion } from '../theme'
import { useReduceMotion } from './motion'

export function LoadingDots({
  color = colors.navy,
  label,
  size = 'compact',
  count = 3,
}: {
  color?: string
  label?: string
  size?: 'compact' | 'regular'
  count?: number
}) {
  const reduceMotion = useReduceMotion()
  const [phase] = useState(() => new Animated.Value(0))
  const diameter = size === 'regular' ? 6 : 4
  const dots = Array.from({ length: Math.max(1, Math.floor(count)) }, (_, index) => index)

  useEffect(() => {
    if (reduceMotion) return

    const animation = Animated.loop(Animated.timing(phase, {
      toValue: 1,
      duration: 1100,
      easing: Easing.linear,
      isInteraction: false,
      useNativeDriver: motion.native,
    }))
    animation.start()
    return () => {
      animation.stop()
      phase.setValue(0)
    }
  }, [phase, reduceMotion])

  return (
    <View
      accessible={Boolean(label)}
      accessibilityElementsHidden={!label}
      accessibilityLabel={label}
      accessibilityRole={label ? 'progressbar' : undefined}
      accessibilityState={label ? { busy: true } : undefined}
      importantForAccessibility={label ? 'yes' : 'no-hide-descendants'}
      pointerEvents="none"
      style={[styles.row, { gap: diameter * (count > 3 ? 0.5 : 0.75) }]}
    >
      {dots.map((index) => {
        const start = index * (count > 3 ? 0.12 : 0.16)
        const inputRange = count > 3 ? [start, start + 0.12, start + 0.28] : [start, start + 0.18, start + 0.38]
        const dot = { width: diameter, height: diameter, borderRadius: diameter / 2, backgroundColor: color }
        return reduceMotion ? (
          <View key={index} style={dot} />
        ) : (
          <Animated.View
            key={index}
            style={[
              dot,
              {
                opacity: phase.interpolate({ inputRange, outputRange: [0.55, 1, 0.55], extrapolate: 'clamp' }),
                transform: [{ translateY: phase.interpolate({ inputRange, outputRange: [0, -diameter * 0.5, 0], extrapolate: 'clamp' }) }],
              },
            ]}
          />
        )
      })}
    </View>
  )
}

const styles = StyleSheet.create({
  row: { minHeight: 16, flexDirection: 'row', alignItems: 'center', flexShrink: 0 },
})
