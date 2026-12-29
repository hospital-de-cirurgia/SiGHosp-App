import { useMemo, useRef, useState } from 'react'
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native'
import { ChevronLeft, ChevronRight } from 'lucide-react-native'
import { PrimaryButton, Sheet } from './ui'
import { afterUi } from './motion'
import { colors, font, radius, typography } from '../theme'

export type Range = { from: Date; to: Date }

export type DatePreset = {
  key: string
  label: string
  range: Range
}

const WEEKDAYS = ['D', 'S', 'T', 'Q', 'Q', 'S', 'S']

export function startOfDay(date: Date): Date {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate())
}

export function endOfDay(date: Date): Date {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate(), 23, 59, 59, 999)
}

export function sameDay(a: Date, b: Date): boolean {
  return a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate()
}

export function formatDay(date: Date): string {
  const month = date.toLocaleDateString('pt-BR', { month: 'short' }).replace('.', '')
  return `${String(date.getDate()).padStart(2, '0')} ${month}`
}

function monthLabel(date: Date): string {
  const name = date.toLocaleDateString('pt-BR', { month: 'long' })
  return `${name.charAt(0).toLocaleUpperCase('pt-BR')}${name.slice(1)} ${date.getFullYear()}`
}

export function formatRange(range: Range): string {
  if (sameDay(range.from, range.to)) return formatDay(range.from)
  return `${formatDay(range.from)} – ${formatDay(range.to)}`
}

function dayCount(from: Date, to: Date): number {
  return Math.round((startOfDay(to).getTime() - startOfDay(from).getTime()) / 86_400_000) + 1
}

export function DateRangeSheet({
  open,
  value,
  onClose,
  onApply,
  single = false,
  presets,
  activePreset,
  onPreset,
}: {
  open: boolean
  value: Range | null
  onClose: () => void
  onApply: (range: Range) => void
  single?: boolean
  presets?: DatePreset[]
  activePreset?: string | null
  onPreset?: (key: string) => void
}) {
  const today = startOfDay(new Date())
  const [month, setMonth] = useState(() => new Date(today.getFullYear(), today.getMonth(), 1))
  const [from, setFrom] = useState<Date | null>(value?.from ?? null)
  const [to, setTo] = useState<Date | null>(value?.to ?? null)
  const [pickedPreset, setPickedPreset] = useState<string | null>(activePreset ?? null)
  const pending = useRef<Range | null>(null)
  const pendingPreset = useRef<string | null>(null)
  const [sheetOpen, setSheetOpen] = useState(open)

  if (open !== sheetOpen) {
    setSheetOpen(open)
    if (open) {
      const base = value?.from ?? today
      setMonth(new Date(base.getFullYear(), base.getMonth(), 1))
      setFrom(value ? startOfDay(value.from) : null)
      setTo(value ? startOfDay(value.to) : null)
      setPickedPreset(activePreset ?? null)
    }
  }

  const days = useMemo(() => {
    const first = month.getDay()
    const total = new Date(month.getFullYear(), month.getMonth() + 1, 0).getDate()
    const cells: (Date | null)[] = Array.from({ length: first }, () => null)
    for (let day = 1; day <= total; day += 1) cells.push(new Date(month.getFullYear(), month.getMonth(), day))
    while (cells.length % 7) cells.push(null)
    return cells
  }, [month])

  function pick(day: Date) {
    if (single) {
      setFrom(day)
      setTo(day)
      setPickedPreset(null)
      return
    }
    if (day > today) return
    setPickedPreset(null)
    if (!from || (from && to)) {
      setFrom(day)
      setTo(null)
      return
    }
    if (day < from) {
      setTo(from)
      setFrom(day)
      return
    }
    setTo(day)
  }

  function choosePreset(preset: DatePreset) {
    setPickedPreset(preset.key)
    setFrom(startOfDay(preset.range.from))
    setTo(startOfDay(preset.range.to))
    setMonth(new Date(preset.range.to.getFullYear(), preset.range.to.getMonth(), 1))
    pendingPreset.current = preset.key
    pending.current = null
    onClose()
  }

  const complete = Boolean(from && (single || to))
  const label = from
    ? (to || single ? formatRange({ from, to: to ?? from }) : `${formatDay(from)} – selecione o fim`)
    : 'Toque no dia inicial'
  const span = from && (to || single) ? dayCount(from, to ?? from) : null
  const nextDisabled = !single && month.getFullYear() === today.getFullYear() && month.getMonth() === today.getMonth()
  const showPresets = !single && Boolean(presets?.length)

  return (
    <Sheet
      open={open}
      title={single ? 'Selecionar data' : 'Período'}
      onClose={onClose}
      onClosed={() => {
        const key = pendingPreset.current
        const next = pending.current
        pendingPreset.current = null
        pending.current = null
        if (key) afterUi(() => onPreset?.(key))
        else if (next) afterUi(() => onApply(next))
      }}
    >
      <View style={styles.wrap}>
        {showPresets ? (
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.presets}>
            {presets!.map((preset) => {
              const active = pickedPreset === preset.key
              return (
                <Pressable
                  key={preset.key}
                  accessibilityRole="button"
                  accessibilityState={{ selected: active }}
                  style={({ pressed }) => [styles.preset, active && styles.presetOn, pressed && styles.pressed]}
                  onPress={() => choosePreset(preset)}
                >
                  <Text style={[styles.presetLabel, active && styles.presetLabelOn]}>{preset.label}</Text>
                </Pressable>
              )
            })}
          </ScrollView>
        ) : null}

        <Text style={styles.hint}>
          {complete && span != null
            ? `${label} · ${span} ${span === 1 ? 'dia' : 'dias'}`
            : label}
        </Text>

        <View style={styles.monthRow}>
          <Pressable accessibilityLabel="Mês anterior" accessibilityRole="button" hitSlop={8} style={styles.nav} onPress={() => setMonth(new Date(month.getFullYear(), month.getMonth() - 1, 1))}>
            <ChevronLeft color={colors.navy} size={18} strokeWidth={2.25} />
          </Pressable>
          <Text style={styles.month}>{monthLabel(month)}</Text>
          <Pressable
            accessibilityLabel="Próximo mês"
            accessibilityRole="button"
            disabled={nextDisabled}
            hitSlop={8}
            style={[styles.nav, nextDisabled && styles.off]}
            onPress={() => setMonth(new Date(month.getFullYear(), month.getMonth() + 1, 1))}
          >
            <ChevronRight color={colors.navy} size={18} strokeWidth={2.25} />
          </Pressable>
        </View>

        <View style={styles.grid}>
          {WEEKDAYS.map((day, index) => (
            <Text key={`${day}-${index}`} style={styles.weekday}>
              {day}
            </Text>
          ))}
          {days.map((day, index) => {
            if (!day) return <View key={`empty-${index}`} style={styles.cell} />
            const end = to ?? from
            const isStart = from ? sameDay(day, from) : false
            const isEnd = end ? sameDay(day, end) : false
            const inside = from && end && to ? day > from && day < end : false
            const future = !single && day > today
            const isToday = sameDay(day, today)
            return (
              <View key={day.toISOString()} style={styles.cell}>
                {inside || (isStart && to && !isEnd) || (isEnd && from && !isStart) ? (
                  <View style={[styles.band, isStart && styles.bandStart, isEnd && styles.bandEnd]} />
                ) : null}
                <Pressable
                  disabled={future}
                  style={[styles.day, isToday && !isStart && !isEnd && styles.dayToday, (isStart || isEnd) && styles.dayOn]}
                  onPress={() => pick(day)}
                >
                  <Text style={[styles.dayText, isToday && styles.today, inside && styles.dayInside, (isStart || isEnd) && styles.dayTextOn, future && styles.future]}>
                    {day.getDate()}
                  </Text>
                </Pressable>
              </View>
            )
          })}
        </View>

        <PrimaryButton
          disabled={!from}
          size="lg"
          style={styles.apply}
          title={
            single
              ? 'Aplicar data'
              : span != null
                ? `Aplicar · ${span} ${span === 1 ? 'dia' : 'dias'}`
                : 'Aplicar período'
          }
          onPress={() => {
            if (!from) return
            pendingPreset.current = null
            pending.current = { from: startOfDay(from), to: endOfDay(to ?? from) }
            onClose()
          }}
        />
      </View>
    </Sheet>
  )
}

const styles = StyleSheet.create({
  wrap: { paddingHorizontal: 8, paddingBottom: 4 },
  presets: { gap: 6, paddingBottom: 12, paddingHorizontal: 2 },
  preset: {
    minHeight: 40,
    justifyContent: 'center',
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: radius.pill,
    backgroundColor: colors.fill,
  },
  presetOn: { backgroundColor: colors.navy },
  presetLabel: { color: colors.body, fontFamily: font.semibold, fontSize: typography.meta.fontSize },
  presetLabelOn: { color: colors.white, fontFamily: font.semibold },
  hint: { color: colors.muted, fontFamily: font.medium, fontSize: typography.meta.fontSize, marginBottom: 10, marginLeft: 2 },
  monthRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 8 },
  nav: { width: 36, height: 36, borderRadius: radius.md, backgroundColor: colors.fill, alignItems: 'center', justifyContent: 'center' },
  off: { opacity: 0.3 },
  month: { color: colors.ink, fontFamily: font.semibold, fontSize: typography.itemTitle.fontSize },
  grid: { flexDirection: 'row', flexWrap: 'wrap' },
  weekday: { width: `${100 / 7}%`, textAlign: 'center', color: colors.muted, fontFamily: font.semibold, fontSize: typography.micro.fontSize, paddingVertical: 8 },
  cell: { width: `${100 / 7}%`, height: 44, alignItems: 'center', justifyContent: 'center' },
  band: { position: 'absolute', left: 0, right: 0, top: 5, bottom: 5, backgroundColor: colors.navySoft },
  bandStart: { left: '50%' },
  bandEnd: { right: '50%' },
  day: { width: 38, height: 38, borderRadius: radius.pill, alignItems: 'center', justifyContent: 'center' },
  dayToday: { borderWidth: 1.5, borderColor: colors.navy },
  dayOn: { backgroundColor: colors.navy },
  dayText: { color: colors.ink, fontFamily: font.semibold, fontSize: 14 },
  dayInside: { color: colors.navy, fontFamily: font.semibold },
  dayTextOn: { color: colors.white, fontFamily: font.semibold },
  today: { color: colors.navy, fontFamily: font.semibold },
  future: { color: colors.line },
  apply: { marginTop: 16 },
  pressed: { opacity: 0.85 },
})
