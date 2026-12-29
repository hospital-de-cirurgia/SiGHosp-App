import { useEffect, useState } from 'react'
import { Animated, Easing, Image, StyleSheet, View, useWindowDimensions } from 'react-native'
import { StatusBar } from 'expo-status-bar'
import { colors, motion } from '../theme'
import { LoadingDots } from './LoadingDots'
import { useMotionPreference } from './motion'

const ICON = require('../../assets/sighosp-intro-icon.png')
const WORDMARK = require('../../assets/sighosp-intro-word.png')
const ICON_RATIO = 350 / 340
const WORDMARK_RATIO = 1027 / 340
const GAP = 10
const easeOut = Easing.bezier(0.2, 0.8, 0.2, 1)

export function IntroSplash({ ready, onDone }: { ready: boolean; onDone: () => void }) {
  const reduce = useMotionPreference()
  const { width } = useWindowDimensions()
  const available = Math.min(460, Math.max(0, width - 48))
  const logoHeight = Math.max(0, (available - GAP) / (ICON_RATIO + WORDMARK_RATIO))
  const iconWidth = logoHeight * ICON_RATIO
  const wordmarkWidth = logoHeight * WORDMARK_RATIO
  const [spin] = useState(() => new Animated.Value(0))
  const [reveal] = useState(() => new Animated.Value(0))
  const [exit] = useState(() => new Animated.Value(0))
  const [played, setPlayed] = useState(false)
  const settled = reduce === true || played

  useEffect(() => {
    if (reduce !== false || played) return
    const entrance = Animated.sequence([
      Animated.timing(spin, { toValue: 1, duration: 1050, easing: easeOut, useNativeDriver: motion.native }),
      Animated.timing(reveal, { toValue: 1, duration: 640, easing: Easing.inOut(Easing.cubic), useNativeDriver: motion.native }),
    ])
    entrance.start(({ finished }) => { if (finished) setPlayed(true) })
    return () => entrance.stop()
  }, [played, reduce, reveal, spin])

  useEffect(() => {
    if (!ready || !settled) return
    if (reduce !== false) {
      onDone()
      return
    }
    const fade = Animated.timing(exit, { toValue: 1, duration: 240, easing: easeOut, useNativeDriver: motion.native })
    fade.start(({ finished }) => { if (finished) onDone() })
    return () => fade.stop()
  }, [exit, onDone, ready, reduce, settled])

  const logoShown = reduce !== null
  const animated = reduce === false

  return (
    <Animated.View
      accessible
      accessibilityLabel="Carregando SiGHosp"
      accessibilityRole="progressbar"
      accessibilityState={{ busy: true }}
      style={[
        styles.screen,
        animated && {
          opacity: exit.interpolate({ inputRange: [0, 1], outputRange: [1, 0] }),
          transform: [{ scale: exit.interpolate({ inputRange: [0, 1], outputRange: [1, 1.035] }) }],
        },
      ]}
    >
      <StatusBar style="light" />
      {logoShown ? (
        <View style={[styles.logo, { width: available, height: logoHeight }]}>
          <Animated.View style={animated ? {
            opacity: spin.interpolate({ inputRange: [0, 0.58, 1], outputRange: [0, 1, 1] }),
            transform: [
              { translateX: reveal.interpolate({ inputRange: [0, 1], outputRange: [(wordmarkWidth + GAP) / 2, 0] }) },
              { scale: spin.interpolate({ inputRange: [0, 0.85, 1], outputRange: [0.2, 1.08, 1] }) },
              { rotate: spin.interpolate({ inputRange: [0, 0.85, 1], outputRange: ['-540deg', '10deg', '0deg'] }) },
            ],
          } : undefined}>
            <Image source={ICON} style={{ width: iconWidth, height: logoHeight }} resizeMode="contain" />
          </Animated.View>
          <View style={styles.wordmarkMask}>
            <Animated.View style={animated ? {
              opacity: reveal,
              transform: [{ translateX: reveal.interpolate({ inputRange: [0, 1], outputRange: [-wordmarkWidth * 0.36, 0] }) }],
            } : undefined}>
              <Image source={WORDMARK} style={{ width: wordmarkWidth, height: logoHeight }} resizeMode="contain" />
            </Animated.View>
          </View>
          {settled && !ready ? (
            <View style={styles.waiting} pointerEvents="none">
              <LoadingDots color={colors.white} size="regular" />
            </View>
          ) : null}
        </View>
      ) : null}
    </Animated.View>
  )
}

const styles = StyleSheet.create({
  screen: { ...StyleSheet.absoluteFill, zIndex: 1, backgroundColor: colors.dark, alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
  logo: { flexDirection: 'row', alignItems: 'center', gap: GAP },
  wordmarkMask: { overflow: 'hidden' },
  waiting: { position: 'absolute', left: 0, right: 0, top: '100%', marginTop: 20, alignItems: 'center' },
})
