import { cloneElement, isValidElement, useEffect, useMemo, type ComponentProps } from 'react'
import * as Haptics from 'expo-haptics'
import { Platform, RefreshControl, StyleSheet, View, type ScrollViewProps } from 'react-native'
import { Gesture, GestureDetector } from 'react-native-gesture-handler'
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withDelay,
  withSequence,
  withSpring,
  type SharedValue,
} from 'react-native-reanimated'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { scheduleOnRN } from 'react-native-worklets'
import { colors } from '../theme'
import { LoadingDots } from './LoadingDots'
import { useReduceMotion } from './motion'

const REFRESH_DISTANCE = 48
const MAX_PULL_DISTANCE = 88
const REFRESH_HOLD_DISTANCE = 40
const PULL_RESISTANCE = 115
const SETTLE_SPRING = { damping: 24, stiffness: 280, overshootClamping: true }
const REFRESH_DOTS = [0, 1, 2, 3, 4]
const INDICATOR_HEIGHT = 16

type PullRefreshControlProps = ComponentProps<typeof RefreshControl>

function signalRefreshThreshold() {
  void Haptics.performAndroidHapticsAsync(Haptics.AndroidHaptics.Segment_Tick).catch(() => undefined)
}

export function PullRefreshControl(props: PullRefreshControlProps) {
  if (Platform.OS === 'android') return <AndroidPullRefreshControl {...props} />

  return <RefreshControl {...props} tintColor="transparent" />
}

function AndroidPullRefreshControl({ children, onRefresh, refreshing, style }: PullRefreshControlProps) {
  const reduceMotion = useReduceMotion()
  const scrollOffset = useSharedValue(0)
  const distance = useSharedValue(0)
  const didSignalThreshold = useSharedValue(false)

  useEffect(() => {
    const target = refreshing ? REFRESH_HOLD_DISTANCE : 0
    distance.set(reduceMotion ? target : withSpring(target, SETTLE_SPRING))
  }, [distance, reduceMotion, refreshing])

  const nativeScroll = useMemo(() => Gesture.Native(), [])
  const pull = useMemo(() => Gesture.Pan()
    .enabled(Boolean(onRefresh) && !refreshing)
    .activeOffsetY(8)
    .failOffsetY(-8)
    .failOffsetX([-18, 18])
    .maxPointers(1)
    .simultaneousWithExternalGesture(nativeScroll)
    .onTouchesDown((_event, state) => {
      'worklet'
      if (scrollOffset.get() > 0) state.fail()
    })
    .onStart(() => {
      'worklet'
      didSignalThreshold.set(false)
    })
    .onUpdate(({ translationY }) => {
      'worklet'
      const pullDistance = MAX_PULL_DISTANCE * (1 - Math.exp(-Math.max(0, translationY) / PULL_RESISTANCE))
      distance.set(pullDistance)
      if (pullDistance >= REFRESH_DISTANCE && !didSignalThreshold.get()) {
        didSignalThreshold.set(true)
        scheduleOnRN(signalRefreshThreshold)
      }
    })
    .onEnd((_event, completed) => {
      'worklet'
      if (completed && distance.get() >= REFRESH_DISTANCE && onRefresh) {
        // Keep the indicator visible while the caller enters its refreshing state.
        distance.set(reduceMotion ? 0 : withSequence(
          withSpring(REFRESH_HOLD_DISTANCE, SETTLE_SPRING),
          withDelay(140, withSpring(0, SETTLE_SPRING)),
        ))
        scheduleOnRN(onRefresh)
        return
      }
      distance.set(reduceMotion ? 0 : withSpring(0, SETTLE_SPRING))
    }), [didSignalThreshold, distance, nativeScroll, onRefresh, reduceMotion, refreshing, scrollOffset])

  const contentStyle = useAnimatedStyle(() => ({ transform: [{ translateY: distance.get() }] }))
  const indicatorStyle = useAnimatedStyle(() => {
    const pullDistance = distance.get()
    return {
      opacity: Math.min(1, Math.max(0, (pullDistance - 14) / 10)),
      transform: [{ translateY: Math.max(0, (pullDistance - INDICATOR_HEIGHT) / 2) }],
    }
  })

  // ScrollView supplies its native scroll view as a child on Android.
  if (!isValidElement<ScrollViewProps>(children)) return null
  const scrollView = cloneElement(children, {
    scrollEventThrottle: 16,
    onScroll: (event) => {
      scrollOffset.set(event.nativeEvent.contentOffset.y)
      children.props.onScroll?.(event)
    },
  })

  return (
    <GestureDetector gesture={pull}>
      <View style={[style, styles.viewport]}>
        <Animated.View pointerEvents="none" style={[styles.pullIndicator, indicatorStyle]}>
          {refreshing ? (
            <LoadingDots count={5} label="Atualizando" size="regular" />
          ) : (
            <View importantForAccessibility="no-hide-descendants" style={styles.previewDots}>
              {REFRESH_DOTS.map((index) => (
                <PullPreviewDot key={index} distance={distance} index={index} reduceMotion={reduceMotion} />
              ))}
            </View>
          )}
        </Animated.View>
        <Animated.View style={[styles.content, contentStyle]}>
          <GestureDetector gesture={nativeScroll}>{scrollView}</GestureDetector>
        </Animated.View>
      </View>
    </GestureDetector>
  )
}

function PullPreviewDot({ distance, index, reduceMotion }: {
  distance: SharedValue<number>
  index: number
  reduceMotion: boolean
}) {
  const dotStyle = useAnimatedStyle(() => {
    const spread = Math.min(1, Math.max(0, (distance.get() - 18) / (REFRESH_DISTANCE - 18)))
    const offset = index - 2
    const progress = Math.min(1, Math.max(0, (spread - Math.abs(offset) * 0.22) / 0.56))
    return {
      opacity: progress,
      transform: [
        { translateX: reduceMotion ? 0 : -offset * 5 * (1 - spread) },
        { scale: reduceMotion ? 1 : 0.55 + 0.45 * progress },
      ],
    }
  }, [index, reduceMotion])

  return <Animated.View style={[styles.previewDot, dotStyle]} />
}

export function PullRefreshIndicator({
  visible,
  top = 8,
  safeArea = true,
}: {
  visible: boolean
  /** Offset within the scroll viewport. */
  top?: number
  /** Include the device top inset when the viewport begins at the screen edge. */
  safeArea?: boolean
}) {
  const insets = useSafeAreaInsets()
  if (!visible || Platform.OS === 'android') return null

  return (
    <View pointerEvents="none" style={[styles.overlay, { top: top + (safeArea ? insets.top : 0) }]}>
      <LoadingDots count={5} label="Atualizando" size="regular" />
    </View>
  )
}

const styles = StyleSheet.create({
  viewport: { overflow: 'hidden' },
  content: { flex: 1 },
  pullIndicator: {
    position: 'absolute',
    left: 0,
    right: 0,
    top: 0,
    height: INDICATOR_HEIGHT,
    alignItems: 'center',
    justifyContent: 'center',
  },
  previewDots: { flexDirection: 'row', alignItems: 'center', gap: 3 },
  previewDot: { width: 6, height: 6, borderRadius: 3, backgroundColor: colors.navy },
  overlay: {
    position: 'absolute',
    left: 0,
    right: 0,
    zIndex: 20,
    alignItems: 'center',
    justifyContent: 'center',
  },
})
