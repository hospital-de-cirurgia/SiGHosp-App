import { useCallback, useEffect, useMemo, useState } from 'react'
import { Pressable, StyleSheet, Text, View } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import * as Haptics from 'expo-haptics'
import { Gesture, GestureDetector } from 'react-native-gesture-handler'
import Animated, {
  cancelAnimation,
  Easing,
  interpolate,
  useAnimatedStyle,
  useSharedValue,
  withSpring,
  withTiming,
} from 'react-native-reanimated'
import { scheduleOnRN } from 'react-native-worklets'
import { BarChart3, Bell, Download, Megaphone } from 'lucide-react-native'
import type { Icon } from './ui'
import { useReduceMotion } from './motion'
import { colors, font, radius, shadowStrong, typography } from '../theme'

export type InAppNotice = {
  key: string
  title: string
  body?: string | null
  code?: string | null
  type?: string | null
}

type Props = {
  notice: InAppNotice | null
  onOpen: () => void
  onDismiss: () => void
}

const AUTO_DISMISS_MS = 4800
const DISMISS_DISTANCE = -44
const DISMISS_VELOCITY = -350
const HIDDEN_Y = -140
const ENTER_SPRING = { duration: 320, dampingRatio: 0.85, overshootClamping: false }
const SNAP_SPRING = { duration: 280, dampingRatio: 0.85, overshootClamping: false }
const EXIT_EASE = Easing.bezier(0.23, 1, 0.32, 1)

function bannerStyleFor(notice: InAppNotice): { icon: Icon; bg: string; color: string } {
  const code = notice.code ?? ''
  if (code.startsWith('dashboards.')) {
    return { icon: BarChart3, bg: colors.accentSoft, color: colors.accent }
  }
  if (code.startsWith('system.update')) {
    return { icon: Download, bg: colors.okSoft, color: colors.okStrong }
  }
  const type = (notice.type ?? '').toLowerCase()
  if (type.includes('indicador')) {
    return { icon: BarChart3, bg: colors.accentSoft, color: colors.accent }
  }
  if (type.includes('comunicado')) {
    return { icon: Megaphone, bg: colors.navySoft, color: colors.navy }
  }
  return { icon: Bell, bg: colors.navySoft, color: colors.navy }
}

export function InAppNoticeBanner({ notice, onOpen, onDismiss }: Props) {
  const insets = useSafeAreaInsets()
  const reduce = useReduceMotion()
  const translateY = useSharedValue(HIDDEN_Y)
  const opacity = useSharedValue(0)
  const [dragging, setDragging] = useState(false)
  const [closingKey, setClosingKey] = useState<string | null>(null)
  const currentKey = notice?.key ?? null
  const isClosing = currentKey !== null && closingKey === currentKey

  const requestDismiss = useCallback(() => {
    if (!currentKey) return
    setClosingKey(currentKey)
  }, [currentKey])

  const handleOpen = useCallback(() => {
    if (!currentKey || isClosing) return
    onOpen()
    setClosingKey(currentKey)
  }, [currentKey, isClosing, onOpen])

  // Entrada do banner atual.
  useEffect(() => {
    if (!currentKey) return
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => undefined)
    if (reduce) {
      translateY.set(0)
      opacity.set(0)
      opacity.set(withTiming(1, { duration: 180 }))
    } else {
      translateY.set(HIDDEN_Y)
      opacity.set(0)
      translateY.set(withSpring(0, ENTER_SPRING))
      opacity.set(withTiming(1, { duration: 180, easing: EXIT_EASE }))
    }
    return () => {
      cancelAnimation(translateY)
      cancelAnimation(opacity)
    }
  }, [currentKey, opacity, reduce, translateY])

  // Animação de saída e remoção da fila ao concluir.
  useEffect(() => {
    if (!isClosing) return
    cancelAnimation(translateY)
    cancelAnimation(opacity)
    if (reduce) {
      opacity.set(withTiming(0, { duration: 140 }, (finished) => {
        if (finished) scheduleOnRN(onDismiss)
      }))
      return
    }
    opacity.set(withTiming(0, { duration: 180, easing: EXIT_EASE }))
    translateY.set(withTiming(HIDDEN_Y, { duration: 200, easing: EXIT_EASE }, (finished) => {
      if (finished) scheduleOnRN(onDismiss)
    }))
  }, [isClosing, onDismiss, opacity, reduce, translateY])

  // Auto-dismiss pausado enquanto o usuário arrasta o banner.
  useEffect(() => {
    if (!currentKey || dragging || isClosing) return
    const id = setTimeout(() => setClosingKey(currentKey), AUTO_DISMISS_MS)
    return () => clearTimeout(id)
  }, [currentKey, dragging, isClosing])

  const pan = useMemo(
    () =>
      Gesture.Pan()
        .activeOffsetY([-8, 8])
        .onStart(() => {
          scheduleOnRN(setDragging, true)
        })
        .onUpdate((event) => {
          const y = event.translationY < 0
            ? event.translationY
            : event.translationY * 0.22
          translateY.set(y)
        })
        .onEnd((event) => {
          scheduleOnRN(setDragging, false)
          if (event.translationY <= DISMISS_DISTANCE || event.velocityY <= DISMISS_VELOCITY) {
            scheduleOnRN(requestDismiss)
            return
          }
          translateY.set(withSpring(0, { ...SNAP_SPRING, velocity: event.velocityY }))
        }),
    [requestDismiss, translateY],
  )

  const animatedStyle = useAnimatedStyle(() => ({
    opacity: opacity.get(),
    transform: [
      { translateY: translateY.get() },
      { scale: interpolate(opacity.get(), [0, 1], [0.96, 1]) },
    ],
  }))

  if (!notice) return null

  const { icon: Glyph, bg, color } = bannerStyleFor(notice)
  const preview = notice.body?.trim()

  return (
    <View
      pointerEvents="box-none"
      style={[styles.host, { top: insets.top + 8 }]}
    >
      <GestureDetector gesture={pan}>
        <Animated.View style={[styles.frame, animatedStyle]}>
          <Pressable
            accessibilityHint="Toque para abrir a central de avisos ou arraste para cima para dispensar"
            accessibilityLabel={`${notice.title}${preview ? `. ${preview}` : ''}`}
            accessibilityLiveRegion="polite"
            accessibilityRole="button"
            onPress={handleOpen}
            style={({ pressed }) => [styles.card, pressed && styles.cardPressed]}
          >
            <View style={[styles.well, { backgroundColor: bg }]}>
              <Glyph color={color} size={20} strokeWidth={2} />
            </View>
            <View style={styles.copy}>
              <Text numberOfLines={1} style={styles.title}>{notice.title}</Text>
              {preview ? (
                <Text numberOfLines={2} style={styles.body}>{preview}</Text>
              ) : null}
            </View>
            <View style={styles.pill} />
          </Pressable>
        </Animated.View>
      </GestureDetector>
    </View>
  )
}

const styles = StyleSheet.create({
  host: {
    position: 'absolute',
    left: 12,
    right: 12,
    alignItems: 'center',
    zIndex: 1000,
  },
  frame: {
    width: '100%',
    maxWidth: 480,
  },
  card: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingHorizontal: 14,
    paddingTop: 13,
    paddingBottom: 17,
    borderRadius: radius.lg,
    backgroundColor: colors.white,
    borderWidth: 1,
    borderColor: colors.line,
    ...shadowStrong,
  },
  cardPressed: {
    backgroundColor: colors.surface,
  },
  well: {
    width: 40,
    height: 40,
    borderRadius: radius.pill,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  copy: {
    flex: 1,
    minWidth: 0,
    gap: 2,
  },
  title: {
    color: colors.ink,
    fontFamily: font.semibold,
    fontSize: typography.label.fontSize,
  },
  body: {
    color: colors.muted,
    fontFamily: font.regular,
    ...typography.meta,
  },
  pill: {
    position: 'absolute',
    bottom: 6,
    left: '50%',
    marginLeft: -16,
    width: 32,
    height: 3,
    borderRadius: 2,
    backgroundColor: colors.line,
  },
})
