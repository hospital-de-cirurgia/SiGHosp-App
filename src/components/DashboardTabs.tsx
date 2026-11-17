import { useEffect, useRef, useState, type ComponentRef } from 'react'
import { Pressable, ScrollView, StyleSheet, Text, useWindowDimensions, View } from 'react-native'
import * as Haptics from 'expo-haptics'
import { Activity, BarChart3, Building2, ClipboardCheck, FileText, Hospital, LayoutDashboard, type LucideIcon } from 'lucide-react-native'
import type { DashboardTabRef } from '../api/dashboards'
import { colors, font } from '../theme'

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
  void Haptics.selectionAsync().catch(() => undefined)
  onChange(tab.key)
}

function SegmentTabs({ tabs, value, onChange }: Props) {
  const [width, setWidth] = useState(0)
  const index = Math.max(
    tabs.findIndex((tab) => tab.key === value),
    0,
  )
  const slot = width > 0 ? (width - PAD * 2) / tabs.length : 0

  return (
    <View accessibilityRole="tablist" style={styles.track} onLayout={(event) => setWidth(event.nativeEvent.layout.width)}>
      {slot ? <View pointerEvents="none" style={[styles.thumb, { width: slot, left: PAD + slot * index }]} /> : null}
      {tabs.map((tab) => (
        <TabButton key={tab.key} active={tab.key === value} grow tab={tab} onPress={() => select(tab, value, onChange)} />
      ))}
    </View>
  )
}

function ScrollTabs({ tabs, value, onChange }: Props) {
  const scrollRef = useRef<ComponentRef<typeof ScrollView>>(null)
  const frames = useRef<Record<string, { x: number; width: number }>>({})

  useEffect(() => {
    const frame = frames.current[value]
    if (!frame) return
    const node = scrollRef.current as unknown as { scrollTo?: (opts: { x: number; animated: boolean }) => void } | null
    if (typeof node?.scrollTo === 'function') {
      node.scrollTo({ x: Math.max(0, frame.x - 24), animated: true })
    }
  }, [value])

  return (
    <ScrollView
      ref={scrollRef}
      horizontal
      accessibilityRole="tablist"
      contentContainerStyle={styles.scrollContent}
      showsHorizontalScrollIndicator={false}
      style={styles.scroll}
    >
      {tabs.map((tab) => (
        <View
          key={tab.key}
          onLayout={(event) => {
            const { x, width } = event.nativeEvent.layout
            frames.current[tab.key] = { x, width }
          }}
        >
          <TabButton active={tab.key === value} filled tab={tab} onPress={() => select(tab, value, onChange)} />
        </View>
      ))}
    </ScrollView>
  )
}

function TabButton({ tab, active, grow, filled, onPress }: { tab: DashboardTabRef; active: boolean; grow?: boolean; filled?: boolean; onPress: () => void }) {
  const phone = useWindowDimensions().width < 768
  const Glyph = TAB_KEY_ICONS[tab.key] ?? TAB_ICONS[tab.type] ?? LayoutDashboard
  const tint = active ? colors.navy : colors.onDarkMuted
  return (
    <Pressable
      accessibilityRole="tab"
      accessibilityState={{ selected: active }}
      hitSlop={4}
      style={({ pressed }) => [styles.tab, phone && styles.tabPhone, grow && styles.tabGrow, filled && active && styles.tabFilled, pressed && !active && styles.tabPressed]}
      onPress={onPress}
    >
      <Glyph color={tint} size={16} strokeWidth={2.25} />
      <Text numberOfLines={phone ? 2 : 1} style={[styles.tabText, phone && styles.tabTextPhone, active && styles.tabTextOn]}>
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
  tab: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    minHeight: 44,
    paddingHorizontal: 14,
    borderRadius: 12,
  },
  tabPhone: { flexDirection: 'column', gap: 2, paddingHorizontal: 8, paddingVertical: 6 },
  tabGrow: { flex: 1, minWidth: 0 },
  tabFilled: { backgroundColor: colors.white },
  tabPressed: { backgroundColor: 'rgba(255,255,255,0.06)' },
  tabText: { color: colors.onDarkMuted, fontFamily: font.semibold, fontSize: 14, letterSpacing: 0.1 },
  tabTextPhone: { fontSize: 11, lineHeight: 13, textAlign: 'center' },
  tabTextOn: { color: colors.navy, fontFamily: font.bold },
})
