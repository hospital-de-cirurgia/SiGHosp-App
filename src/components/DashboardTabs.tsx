import { useEffect, useRef, useState } from 'react'
import { AccessibilityInfo, Animated, Easing, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native'
import * as Haptics from 'expo-haptics'
import { Activity, BarChart3, Building2, ClipboardCheck, FileText, Hospital, LayoutDashboard, type LucideIcon } from 'lucide-react-native'
import type { DashboardTabRef } from '../api/dashboards'
import { colors, font, motion } from '../theme'

const TAB_ICONS: Record<string, LucideIcon> = {
  goals_by_sector: BarChart3,
  sector_history: Building2,
  questions_audit: ClipboardCheck,
  indicator_analysis: FileText,
}

const TAB_KEY_ICONS: Record<string, LucideIcon> = {
  alas: Building2,
  'ccg-cc': Hospital,
  'urgencia-ortopedica': Activity,
}
const MAX_SEGMENTS = 4
const PAD = 4

type Props = { tabs: DashboardTabRef[]; value: string; onChange: (key: string) => void }

export function DashboardTabs({ tabs, value, onChange }: Props) {
  if (tabs.length > MAX_SEGMENTS) return <ScrollTabs tabs={tabs} value={value} onChange={onChange} />
  return <SegmentTabs tabs={tabs} value={value} onChange={onChange} />
}

function select(tab: DashboardTabRef, value: string, onChange: (key: string) => void) {
  if (tab.key === value) return
  void Haptics.selectionAsync()
  onChange(tab.key)
}

function SegmentTabs({ tabs, value, onChange }: Props) {
  const [width, setWidth] = useState(0)
  const index = Math.max(
    tabs.findIndex((tab) => tab.key === value),
    0,
  )
  const position = useRef(new Animated.Value(index)).current
  const reduceMotion = useRef(false)

  useEffect(() => {
    void AccessibilityInfo.isReduceMotionEnabled().then((reduce) => {
      reduceMotion.current = reduce
    })
  }, [])

  useEffect(() => {
    if (reduceMotion.current) {
      position.setValue(index)
      return
    }
    Animated.timing(position, { toValue: index, duration: motion.base, easing: Easing.out(Easing.cubic), useNativeDriver: motion.native }).start()
  }, [index, position])

  const slot = width > 0 ? (width - PAD * 2) / tabs.length : 0
  const translateX = position.interpolate({
    inputRange: [0, Math.max(tabs.length - 1, 1)],
    outputRange: [0, slot * Math.max(tabs.length - 1, 1)],
  })

  return (
    <View accessibilityRole="tablist" style={styles.track} onLayout={(event) => setWidth(event.nativeEvent.layout.width)}>
      {slot ? <Animated.View pointerEvents="none" style={[styles.thumb, { width: slot, transform: [{ translateX }] }]} /> : null}
      {tabs.map((tab) => (
        <TabButton key={tab.key} active={tab.key === value} grow tab={tab} onPress={() => select(tab, value, onChange)} />
      ))}
    </View>
  )
}

function ScrollTabs({ tabs, value, onChange }: Props) {
  const scrollRef = useRef<ScrollView>(null)
  const frames = useRef<Record<string, { x: number; width: number }>>({})
  const thumbX = useRef(new Animated.Value(0)).current
  const thumbW = useRef(new Animated.Value(0)).current
  const seen = useRef(false)
  const reduceMotion = useRef(false)

  useEffect(() => {
    void AccessibilityInfo.isReduceMotionEnabled().then((reduce) => {
      reduceMotion.current = reduce
    })
  }, [])

  function place(key: string, animate: boolean) {
    const frame = frames.current[key]
    if (!frame) return
    const glide = animate && seen.current && !reduceMotion.current
    seen.current = true
    if (glide) {
      Animated.parallel([
        Animated.timing(thumbX, { toValue: frame.x, duration: motion.base, easing: Easing.out(Easing.cubic), useNativeDriver: false }),
        Animated.timing(thumbW, { toValue: frame.width, duration: motion.base, easing: Easing.out(Easing.cubic), useNativeDriver: false }),
      ]).start()
    } else {
      thumbX.setValue(frame.x)
      thumbW.setValue(frame.width)
    }
    const scroller = scrollRef.current as { scrollTo?: (options: { x: number; animated: boolean }) => void } | null
    scroller?.scrollTo?.({ x: Math.max(0, frame.x - 24), animated: glide })
  }

  useEffect(() => {
    place(value, true)
  }, [value])

  return (
    <ScrollView ref={scrollRef} horizontal accessibilityRole="tablist" contentContainerStyle={styles.scrollContent} showsHorizontalScrollIndicator={false} style={styles.scroll}>
      <Animated.View pointerEvents="none" style={[styles.thumb, styles.scrollThumb, { width: thumbW, transform: [{ translateX: thumbX }] }]} />
      {tabs.map((tab) => (
        <View
          key={tab.key}
          onLayout={(event) => {
            const { x, width } = event.nativeEvent.layout
            const prev = frames.current[tab.key]
            frames.current[tab.key] = { x, width }
            if (tab.key === value && (!prev || prev.x !== x || prev.width !== width)) place(value, Boolean(prev))
          }}
        >
          <TabButton active={tab.key === value} tab={tab} onPress={() => select(tab, value, onChange)} />
        </View>
      ))}
    </ScrollView>
  )
}

function TabButton({ tab, active, grow, filled, onPress }: { tab: DashboardTabRef; active: boolean; grow?: boolean; filled?: boolean; onPress: () => void }) {
  const Glyph = TAB_KEY_ICONS[tab.key] ?? TAB_ICONS[tab.type] ?? LayoutDashboard
  const tint = active ? colors.navy : colors.onDarkMuted
  return (
    <Pressable
      accessibilityRole="tab"
      accessibilityState={{ selected: active }}
      hitSlop={4}
      style={({ pressed }) => [styles.tab, grow && styles.tabGrow, filled && active && styles.tabFilled, pressed && !active && styles.tabPressed]}
      onPress={onPress}
    >
      <Glyph color={tint} size={16} strokeWidth={2.25} />
      <Text numberOfLines={1} style={[styles.tabText, active && styles.tabTextOn]}>
        {tab.name}
      </Text>
    </Pressable>
  )
}

const styles = StyleSheet.create({
  track: {
    flexDirection: 'row',
    padding: PAD,
    marginTop: 16,
    borderRadius: 16,
    backgroundColor: 'rgba(255,255,255,0.08)',
  },
  thumb: {
    position: 'absolute',
    top: PAD,
    bottom: PAD,
    left: PAD,
    borderRadius: 12,
    backgroundColor: colors.white,
    shadowColor: colors.navyDeep,
    shadowOpacity: 0.28,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 2 },
    elevation: 3,
  },
  scroll: { flexGrow: 0, marginTop: 16 },
  scrollContent: { gap: 8, position: 'relative' },
  scrollThumb: { top: 0, bottom: 0, left: 0 },
  tab: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    minHeight: 44,
    paddingHorizontal: 14,
    borderRadius: 12,
  },
  tabGrow: { flex: 1, minWidth: 0 },
  tabFilled: { backgroundColor: colors.white },
  tabPressed: { backgroundColor: 'rgba(255,255,255,0.06)' },
  tabText: { color: colors.onDarkMuted, fontFamily: font.semibold, fontSize: 14, letterSpacing: 0.1 },
  tabTextOn: { color: colors.navy, fontFamily: font.bold },
})
