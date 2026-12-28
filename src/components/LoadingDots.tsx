import { useEffect, useState } from 'react'
import { Animated, Easing, StyleSheet, Text, View } from 'react-native'
import { colors, font, motion, radius, typography } from '../theme'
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

/** Faixa compacta de “atualizando” — pull-to-refresh, listas e troca de filtro com conteúdo. */
export function UpdatingStatus({
  label = 'Atualizando…',
  tone = 'soft',
  align = 'start',
}: {
  label?: string
  tone?: 'soft' | 'plain'
  align?: 'start' | 'center'
}) {
  return (
    <View
      accessibilityLiveRegion="polite"
      accessibilityRole="progressbar"
      accessibilityState={{ busy: true }}
      style={[styles.status, tone === 'soft' && styles.statusSoft, align === 'center' && styles.statusCenter]}
    >
      <LoadingDots color={colors.navy} label={label} size="compact" />
      <Text style={styles.statusText}>{label}</Text>
    </View>
  )
}

const styles = StyleSheet.create({
  row: { minHeight: 16, flexDirection: 'row', alignItems: 'center', flexShrink: 0 },
  status: {
    alignSelf: 'flex-start',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    minHeight: 32,
    paddingHorizontal: 2,
  },
  statusSoft: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: radius.pill,
    backgroundColor: colors.navySoft,
  },
  statusCenter: { alignSelf: 'center' },
  statusText: { color: colors.navy, fontFamily: font.semibold, fontSize: typography.meta.fontSize },
})
