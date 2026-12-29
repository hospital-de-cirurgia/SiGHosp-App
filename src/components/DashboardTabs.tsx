import { useCallback, useEffect, useRef, useState, type ComponentRef } from 'react'
import { Pressable, ScrollView, StyleSheet, Text, View, type LayoutChangeEvent } from 'react-native'
import * as Haptics from 'expo-haptics'
import Reanimated, {
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withSpring,
  withTiming,
} from 'react-native-reanimated'
import {
  Activity,
  BarChart3,
  Building2,
  ClipboardCheck,
  FileText,
  Hand,
  Hospital,
  LayoutDashboard,
  type LucideIcon,
} from 'lucide-react-native'
import type { DashboardTabRef } from '../api/dashboards'
import { useLayout } from '../layout'
import { colors, font, radius, typography } from '../theme'
import { useReduceMotion } from './motion'

const TAB_ICONS: Record<string, LucideIcon> = {
  goals_by_sector: BarChart3,
  sector_history: Building2,
  questions_audit: ClipboardCheck,
  indicator_analysis: FileText,
  scih_hygiene: Hand,
}

const TAB_KEY_ICONS: Record<string, LucideIcon> = {
  alas: Building2,
  'ccg-cc': Hospital,
  'urgencia-ortopedica': Activity,
}

const TAB_GAP = 4
const INDICATOR_HEIGHT = 3
const INDICATOR_EASE = Easing.bezier(0.22, 1, 0.36, 1)
const INDICATOR_DURATION = 220
const ICON_POP_SPRING = { damping: 16, stiffness: 420, mass: 0.6 }

type Frame = { x: number; width: number }
type Props = { tabs: DashboardTabRef[]; value: string; onChange: (key: string) => void }
type TabFaceProps = { tab: DashboardTabRef; active: boolean; compact?: boolean }

export function DashboardTabs({ tabs, value, onChange }: Props) {
  const { innerWidth, fontScale } = useLayout()
  if (tabs.length === 0) return null
  if (tabs.length === 1) {
    return (
      <View style={[styles.rail, styles.singleRail]}>
        <View style={styles.singleTab}>
          <TabFace tab={tabs[0]} active />
          <View style={styles.singleIndicator} />
        </View>
      </View>
    )
  }

  const slotWidth = (innerWidth - TAB_GAP * (tabs.length - 1)) / tabs.length
  const scaledSlotWidth = slotWidth / Math.max(1, fontScale)
  const scrollable = scaledSlotWidth < 92 || tabs.length > 5
  const compact = !scrollable && scaledSlotWidth < 168

  return (
    <View accessibilityRole="tablist" style={styles.rail}>
      {scrollable ? (
        <ScrollTabs tabs={tabs} value={value} onChange={onChange} />
      ) : (
        <FixedTabs compact={compact} tabs={tabs} value={value} onChange={onChange} />
      )}
    </View>
  )
}

function useSlidingIndicator(value: string) {
  const reduceMotion = useReduceMotion()
  const frames = useRef<Record<string, Frame>>({})
  const hasPlaced = useRef(false)
  const x = useSharedValue(0)
  const width = useSharedValue(0)
  const opacity = useSharedValue(0)

  const sync = useCallback(
    (key: string, animate: boolean) => {
      const frame = frames.current[key]
      if (!frame) return
      const shouldAnimate = animate && hasPlaced.current && !reduceMotion
      if (shouldAnimate) {
        x.set(withTiming(frame.x, { duration: INDICATOR_DURATION, easing: INDICATOR_EASE }))
        width.set(withTiming(frame.width, { duration: INDICATOR_DURATION, easing: INDICATOR_EASE }))
      } else {
        x.set(frame.x)
        width.set(frame.width)
      }
      opacity.set(1)
      hasPlaced.current = true
    },
    [opacity, reduceMotion, width, x],
  )

  useEffect(() => {
    sync(value, true)
  }, [sync, value])

  const measure = useCallback(
    (key: string, event: LayoutChangeEvent) => {
      const { x: nextX, width: nextWidth } = event.nativeEvent.layout
      const prev = frames.current[key]
      frames.current[key] = { x: nextX, width: nextWidth }
      if (key === value && (!prev || prev.x !== nextX || prev.width !== nextWidth)) {
        sync(key, false)
      }
      return nextX
    },
    [sync, value],
  )

  const indicatorStyle = useAnimatedStyle(() => ({
    opacity: opacity.get(),
    width: width.get(),
    transform: [{ translateX: x.get() }],
  }))

  const getFrame = useCallback((key: string): Frame | undefined => frames.current[key], [])

  return { indicatorStyle, measure, getFrame }
}

function FixedTabs({ tabs, value, compact, onChange }: Props & { compact: boolean }) {
  const { indicatorStyle, measure } = useSlidingIndicator(value)

  return (
    <View style={styles.track}>
      <View style={styles.row}>
        {tabs.map((tab) => (
          <View
            key={tab.key}
            onLayout={(event) => {
              measure(tab.key, event)
            }}
            style={styles.tabSlot}
          >
            <TabButton
              active={tab.key === value}
              compact={compact}
              grow
              onSelect={onChange}
              tab={tab}
            />
          </View>
        ))}
      </View>
      <Reanimated.View pointerEvents="none" style={[styles.indicator, indicatorStyle]} />
    </View>
  )
}

function ScrollTabs({ tabs, value, onChange }: Props) {
  const { innerWidth, fontScale, gutter } = useLayout()
  const scrollRef = useRef<ComponentRef<typeof ScrollView>>(null)
  const reduceMotion = useReduceMotion()
  const { indicatorStyle, measure, getFrame } = useSlidingIndicator(value)

  const reveal = useCallback(
    (key: string, animated: boolean) => {
      const frame = getFrame(key)
      if (!frame) return
      const targetX = Math.max(0, frame.x - Math.max(16, (innerWidth - frame.width) / 2))
      scrollRef.current?.scrollTo({ x: targetX, animated: animated && !reduceMotion })
    },
    [getFrame, innerWidth, reduceMotion],
  )

  useEffect(() => {
    reveal(value, true)
  }, [reveal, value])

  return (
    <ScrollView
      contentContainerStyle={[styles.scrollContent, { paddingHorizontal: gutter }]}
      horizontal
      ref={scrollRef}
      showsHorizontalScrollIndicator={false}
      style={[styles.scroll, { marginHorizontal: -gutter }]}
    >
      <View style={styles.scrollInner}>
        <View style={styles.row}>
          {tabs.map((tab) => (
            <View
              key={tab.key}
              onLayout={(event) => {
                measure(tab.key, event)
                if (tab.key === value) reveal(tab.key, false)
              }}
              style={{ maxWidth: Math.min(innerWidth, 240 * Math.max(1, fontScale)) }}
            >
              <TabButton active={tab.key === value} onSelect={onChange} tab={tab} />
            </View>
          ))}
        </View>
        <Reanimated.View pointerEvents="none" style={[styles.indicator, indicatorStyle]} />
      </View>
    </ScrollView>
  )
}

function TabButton({
  tab,
  active,
  compact,
  grow,
  onSelect,
}: TabFaceProps & {
  grow?: boolean
  onSelect: (key: string) => void
}) {
  const [focused, setFocused] = useState(false)

  const select = () => {
    if (active) return
    void Haptics.selectionAsync().catch(() => undefined)
    onSelect(tab.key)
  }

  return (
    <Pressable
      accessibilityLabel={tab.name}
      accessibilityRole="tab"
      accessibilityState={{ selected: active }}
      onBlur={() => setFocused(false)}
      onFocus={() => setFocused(true)}
      onPress={select}
      style={({ pressed }) => [
        styles.tab,
        grow && styles.tabGrow,
        compact && styles.tabCompact,
        pressed && !active && styles.pressedTab,
        focused && styles.focusedTab,
      ]}
    >
      <TabFace active={active} compact={compact} tab={tab} />
    </Pressable>
  )
}

function TabFace({ tab, active, compact }: TabFaceProps) {
  const Glyph = TAB_KEY_ICONS[tab.key] ?? TAB_ICONS[tab.type] ?? LayoutDashboard
  const reduceMotion = useReduceMotion()
  const scale = useSharedValue(1)
  const wasActive = useRef(active)

  useEffect(() => {
    const activated = !wasActive.current && active
    wasActive.current = active
    if (!activated || reduceMotion) {
      scale.set(1)
      return
    }
    scale.set(0.88)
    scale.set(withSpring(1, ICON_POP_SPRING))
  }, [active, reduceMotion, scale])

  const iconStyle = useAnimatedStyle(() => ({
    transform: [{ scale: scale.get() }],
  }))

  return (
    <>
      <Reanimated.View style={iconStyle}>
        <Glyph
          accessible={false}
          color={active ? colors.accentOnDark : colors.onDarkMuted}
          size={compact ? 18 : 17}
          strokeWidth={active ? 2.25 : 1.85}
        />
      </Reanimated.View>
      <Text
        numberOfLines={1}
        style={[
          styles.label,
          compact && styles.labelCompact,
          active && styles.activeLabel,
        ]}
      >
        {tab.name}
      </Text>
    </>
  )
}

const styles = StyleSheet.create({
  rail: {
    marginTop: 14,
  },
  track: {
    position: 'relative',
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.darkLiftStrong,
  },
  singleRail: {
    alignItems: 'flex-start',
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.darkLiftStrong,
  },
  singleTab: {
    position: 'relative',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    minHeight: 48,
    paddingHorizontal: 4,
    paddingBottom: 10,
    maxWidth: '100%',
  },
  singleIndicator: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    height: INDICATOR_HEIGHT,
    borderTopLeftRadius: radius.pill,
    borderTopRightRadius: radius.pill,
    backgroundColor: colors.accentOnDark,
  },
  row: {
    flexDirection: 'row',
    gap: TAB_GAP,
  },
  tabSlot: {
    flex: 1,
    minWidth: 0,
  },
  scroll: {
    flexGrow: 0,
  },
  scrollContent: {
    flexGrow: 1,
  },
  scrollInner: {
    position: 'relative',
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.darkLiftStrong,
  },
  tab: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 7,
    minHeight: 48,
    paddingHorizontal: 12,
    paddingTop: 8,
    paddingBottom: 11,
    borderRadius: radius.sm,
  },
  tabGrow: {
    flex: 1,
    minWidth: 0,
  },
  tabCompact: {
    flexDirection: 'column',
    gap: 5,
    paddingHorizontal: 4,
    paddingTop: 8,
    paddingBottom: 10,
  },
  pressedTab: {
    opacity: 0.72,
    backgroundColor: colors.darkLift,
  },
  focusedTab: {
    borderWidth: 1,
    borderColor: colors.brandGlow,
  },
  label: {
    flexShrink: 1,
    color: colors.onDarkMuted,
    fontFamily: font.medium,
    fontSize: typography.label.fontSize,
  },
  labelCompact: {
    textAlign: 'center',
    fontSize: typography.micro.fontSize,
  },
  activeLabel: {
    color: colors.white,
    fontFamily: font.semibold,
  },
  indicator: {
    position: 'absolute',
    left: 0,
    bottom: 0,
    height: INDICATOR_HEIGHT,
    borderTopLeftRadius: radius.pill,
    borderTopRightRadius: radius.pill,
    backgroundColor: colors.accentOnDark,
  },
})
