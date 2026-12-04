import { useEffect, useState } from 'react'
import { Animated, Easing, Platform, StyleSheet } from 'react-native'
import * as Haptics from 'expo-haptics'
import { Check } from 'lucide-react-native'
import { colors, motion } from '../theme'
import { useReduceMotion } from './motion'

export function SuccessMark() {
  const reduce = useReduceMotion()
  const [scale] = useState(() => new Animated.Value(0.9))

  useEffect(() => {
    if (Platform.OS !== 'web') void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => undefined)
  }, [])

  useEffect(() => {
    if (reduce) return
    const enter = Animated.timing(scale, { toValue: 1, duration: motion.base, easing: Easing.out(Easing.cubic), useNativeDriver: motion.native })
    enter.start()
    return () => enter.stop()
  }, [reduce, scale])

  return (
    <Animated.View
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={[styles.mark, !reduce && { transform: [{ scale }] }]}
    >
      <Check color={colors.ok} size={44} strokeWidth={2.5} />
    </Animated.View>
  )
}

const styles = StyleSheet.create({
  mark: { width: 88, height: 88, borderRadius: 44, backgroundColor: colors.okSoft, alignItems: 'center', justifyContent: 'center' },
})
