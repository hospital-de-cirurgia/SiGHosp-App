import { useMemo, useState, type ReactNode } from 'react'
import { Pressable, StyleSheet, Text, View } from 'react-native'
import { CalendarDays, ChevronDown } from 'lucide-react-native'
import { DateRangeSheet, formatRange, type DatePreset, type Range } from './DateRange'
import { PressableScale } from './motion'
import { colors, font, radius, typography } from '../theme'

type PeriodOption<T extends string> = { key: T; label: string }

type PeriodBarProps<T extends string> = {
  range: Range
  options: PeriodOption<T>[]
  value: T | 'custom'
  custom: Range | null
  onSelect: (key: T) => void
  onCustom: (range: Range) => void
}

/** Chip compacto de período; a escolha fica na folha (atalhos + calendário). */
export function DashboardPeriodBar<T extends string>({
  range,
  options,
  value,
  custom,
  onSelect,
  onCustom,
}: PeriodBarProps<T>) {
  const [open, setOpen] = useState(false)
  const active = options.find((item) => item.key === value)
  const title = value === 'custom' ? 'Personalizado' : (active?.label ?? 'Período')
  const presets = useMemo<DatePreset[]>(
    () => options.map((item) => ({ key: item.key, label: item.label, range: rangeForPreset(item.key) })),
    [options],
  )

  return (
    <>
      <PressableScale
        accessibilityHint="Abre a escolha de período"
        accessibilityLabel={`Período: ${title}, ${formatRange(range)}`}
        accessibilityRole="button"
        accessibilityState={{ expanded: open }}
        hitSlop={0}
        scaleTo={0.97}
        style={styles.trigger}
        onPress={() => setOpen(true)}
      >
        <CalendarDays color={colors.navy} size={15} strokeWidth={2.1} />
        <Text numberOfLines={1} style={styles.triggerText}>
          {title}
          <Text style={styles.triggerSep}> · </Text>
          <Text style={styles.triggerRange}>{formatRange(range)}</Text>
        </Text>
        <ChevronDown color={colors.muted} size={15} strokeWidth={2.1} />
      </PressableScale>

      <DateRangeSheet
        open={open}
        value={value === 'custom' && custom ? custom : range}
        presets={presets}
        activePreset={value === 'custom' ? null : value}
        onClose={() => setOpen(false)}
        onPreset={(key) => onSelect(key as T)}
        onApply={onCustom}
      />
    </>
  )
}

/**
 * Barra única de filtros do dashboard: período à esquerda, chips da aba no meio,
 * limpar / PDF à direita. Fica sticky sob o header, fora do scroll dos gráficos.
 */
export function DashboardFilterToolbar({
  period,
  children,
  active = false,
  onClear,
  actions,
}: {
  period: ReactNode
  children?: ReactNode
  active?: boolean
  onClear?: () => void
  actions?: ReactNode
}) {
  return (
    <View accessibilityRole="toolbar" style={styles.toolbar}>
      {period}
      {children}
      {active && onClear ? (
        <Pressable
          accessibilityLabel="Limpar todos os filtros"
          accessibilityRole="button"
          hitSlop={10}
          style={({ pressed }) => [styles.clear, pressed && styles.pressed]}
          onPress={onClear}
        >
          <Text style={styles.clearText}>Limpar</Text>
        </Pressable>
      ) : null}
      {actions ? <View style={styles.actions}>{actions}</View> : null}
    </View>
  )
}

export function rangeForPreset(key: string): Range {
  const now = new Date()
  const year = now.getFullYear()
  const month = now.getMonth()
  const start = (date: Date) => new Date(date.getFullYear(), date.getMonth(), date.getDate())
  const end = (date: Date) => new Date(date.getFullYear(), date.getMonth(), date.getDate(), 23, 59, 59, 999)
  switch (key) {
    case '7d':
      return { from: start(new Date(year, month, now.getDate() - 6)), to: end(now) }
    case '30d':
      return { from: start(new Date(year, month, now.getDate() - 29)), to: end(now) }
    case 'lastMonth':
      return { from: new Date(year, month - 1, 1), to: end(new Date(year, month, 0)) }
    case 'month':
    default:
      return { from: new Date(year, month, 1), to: end(now) }
  }
}

const styles = StyleSheet.create({
  trigger: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    maxWidth: '100%',
    minHeight: 48,
    paddingHorizontal: 14,
    paddingVertical: 6,
    borderRadius: radius.pill,
    backgroundColor: colors.fill,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.line,
  },
  triggerText: { flexShrink: 1, color: colors.navy, fontFamily: font.semibold, fontSize: typography.meta.fontSize },
  triggerSep: { color: colors.muted, fontFamily: font.medium },
  triggerRange: { color: colors.body, fontFamily: font.medium },
  toolbar: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: 8,
  },
  actions: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'flex-end', alignItems: 'center', gap: 8, marginLeft: 'auto', maxWidth: '100%' },
  clear: { minHeight: 48, justifyContent: 'center', paddingHorizontal: 4 },
  clearText: { color: colors.navy, fontFamily: font.semibold, fontSize: typography.meta.fontSize, textDecorationLine: 'underline' },
  pressed: { opacity: 0.7 },
})
