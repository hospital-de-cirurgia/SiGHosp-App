import { useCallback, useEffect, useRef, useState, type ComponentRef } from 'react'
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native'
import * as Haptics from 'expo-haptics'
import { Activity, BarChart3, Building2, ClipboardCheck, FileText, Hand, Hospital, LayoutDashboard, type LucideIcon } from 'lucide-react-native'
import type { DashboardTabRef } from '../api/dashboards'
import { useLayout } from '../layout'
import { colors, font, radius } from '../theme'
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

const TAB_GAP = 6
type Props = { tabs: DashboardTabRef[]; value: string; onChange: (key: string) => void }
type TabFaceProps = { tab: DashboardTabRef; active: boolean; compact?: boolean }

export function DashboardTabs({ tabs, value, onChange }: Props) {
  const { innerWidth, fontScale } = useLayout()
  if (tabs.length === 0) return null
  if (tabs.length === 1) {
    return (
      <View style={[styles.rail, styles.singleRail]}>
        <View style={[styles.tab, styles.activeTab, styles.singleTab]}>
          <TabFace tab={tabs[0]} active />
        </View>
      </View>
    )
  }

  const slotWidth = (innerWidth - TAB_GAP * (tabs.length - 1)) / tabs.length
  const scaledSlotWidth = slotWidth / Math.max(1, fontScale)
  const scrollable = scaledSlotWidth < 96 || tabs.length > 5
  const compact = !scrollable && scaledSlotWidth < 174

  return (
    <View accessibilityRole="tablist" style={styles.rail}>
      {scrollable ? (
        <ScrollTabs tabs={tabs} value={value} onChange={onChange} />
      ) : (
        <View style={styles.row}>
          {tabs.map((tab) => (
            <TabButton key={tab.key} tab={tab} active={tab.key === value} compact={compact} grow onSelect={onChange} />
          ))}
        </View>
      )}
    </View>
  )
}

function ScrollTabs({ tabs, value, onChange }: Props) {
  const { innerWidth, fontScale } = useLayout()
  const scrollRef = useRef<ComponentRef<typeof ScrollView>>(null)
  const frames = useRef<Record<string, number>>({})
  const reduceMotion = useReduceMotion()

  const reveal = useCallback((key: string, animated: boolean) => {
    const x = frames.current[key]
    if (x !== undefined) scrollRef.current?.scrollTo({ x: Math.max(0, x - 8), animated: animated && !reduceMotion })
  }, [reduceMotion])

  useEffect(() => {
    reveal(value, true)
  }, [reveal, value])

  return (
    <ScrollView ref={scrollRef} horizontal contentContainerStyle={styles.row} style={styles.scroll}>
      {tabs.map((tab) => (
        <View key={tab.key} style={{ maxWidth: Math.min(innerWidth, 260 * Math.max(1, fontScale)) }} onLayout={({ nativeEvent: { layout } }) => {
          const previousX = frames.current[tab.key]
          frames.current[tab.key] = layout.x
          if (tab.key === value && previousX !== layout.x) reveal(tab.key, false)
        }}>
          <TabButton tab={tab} active={tab.key === value} onSelect={onChange} />
        </View>
      ))}
    </ScrollView>
  )
}

function TabButton({ tab, active, compact, grow, onSelect }: TabFaceProps & {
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
      accessibilityRole="tab"
      accessibilityLabel={tab.name}
      accessibilityState={{ selected: active }}
      onBlur={() => setFocused(false)}
      onFocus={() => setFocused(true)}
      onPress={select}
      style={({ pressed }) => [
        styles.tab, grow && styles.tabGrow, compact && styles.tabCompact,
        active && styles.activeTab, pressed && !active && styles.pressedTab, focused && styles.focusedTab,
      ]}
    >
      <TabFace tab={tab} active={active} compact={compact} />
    </Pressable>
  )
}

function TabFace({ tab, active, compact }: TabFaceProps) {
  const Glyph = TAB_KEY_ICONS[tab.key] ?? TAB_ICONS[tab.type] ?? LayoutDashboard
  return (
    <>
      <View style={[styles.icon, active && styles.activeIcon]}>
        <Glyph accessible={false} color={active ? colors.navy : colors.white} size={17} strokeWidth={1.9} />
      </View>
      <Text style={[styles.label, compact && styles.labelCompact, active && styles.activeLabel]}>{tab.name}</Text>
      {active ? <View pointerEvents="none" style={styles.marker} /> : null}
    </>
  )
}

const styles = StyleSheet.create({
  rail: { marginTop: 18, borderBottomWidth: 1, borderBottomColor: colors.darkLiftStrong },
  singleRail: { alignItems: 'flex-start' },
  singleTab: { maxWidth: '100%' },
  row: { flexDirection: 'row', gap: TAB_GAP },
  scroll: { flexGrow: 0 },
  tab: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 9,
    minHeight: 54,
    paddingHorizontal: 12,
    paddingTop: 8,
    paddingBottom: 10,
    borderWidth: 1,
    borderColor: 'transparent',
    borderTopLeftRadius: radius.md,
    borderTopRightRadius: radius.md,
  },
  tabGrow: { flex: 1, minWidth: 0 },
  tabCompact: { flexDirection: 'column', gap: 5, paddingHorizontal: 5 },
  activeTab: { backgroundColor: colors.navyMist, borderColor: colors.navigationTabOutline },
  pressedTab: { backgroundColor: colors.darkLiftStrong },
  focusedTab: { borderColor: colors.brandGlow },
  icon: { width: 29, height: 29, borderRadius: 9, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.darkLift },
  activeIcon: { backgroundColor: colors.navigationSelected },
  label: { flexShrink: 1, color: colors.white, fontFamily: font.semibold, fontSize: 14, lineHeight: 18 },
  labelCompact: { textAlign: 'center', fontSize: 13, lineHeight: 16 },
  activeLabel: { color: colors.navy, fontFamily: font.bold },
  marker: { position: 'absolute', bottom: 0, left: 10, right: 10, height: 3, borderTopLeftRadius: 3, borderTopRightRadius: 3, backgroundColor: colors.navy },
})
