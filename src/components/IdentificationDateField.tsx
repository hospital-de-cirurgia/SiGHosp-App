import { useState } from 'react'
import { Pressable, StyleSheet, Text, View } from 'react-native'
import { CalendarDays, ChevronDown, X } from 'lucide-react-native'
import { DateRangeSheet } from './DateRange'
import { Field, FieldMessage } from './ui'
import { PressableScale } from './motion'
import { colors, font, radius, typography } from '../theme'

export function identificationDateError(type: string, value: string): string | undefined {
  if (!value || (type !== 'date' && type !== 'datetime')) return undefined
  const match = /^(\d{4})-(\d{2})-(\d{2})(?:[T ](\d{2}):(\d{2})(?::\d{2})?)?$/.exec(value)
  const local = type === 'date' ? /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(value) : null
  const parts = match ? [+match[1], +match[2], +match[3]] : local ? [+local[3], +local[2], +local[1]] : null
  if (!parts) return 'Selecione uma data válida.'
  const date = new Date(parts[0], parts[1] - 1, parts[2])
  if (date.getFullYear() !== parts[0] || date.getMonth() !== parts[1] - 1 || date.getDate() !== parts[2]) return 'Selecione uma data válida.'
  if (type === 'datetime' && (!match?.[4] || +match[4] > 23 || +match[5] > 59)) return 'Informe um horário válido (HH:mm).'
  return undefined
}

/** Calendar dates are serialized without UTC conversion to preserve the chosen day. */
export function IdentificationDateField({ label, value, error, disabled, onChange, withTime = false }: {
  label: string
  value: string
  error?: string
  disabled: boolean
  onChange: (value: string) => void
  withTime?: boolean
}) {
  const [open, setOpen] = useState(false)
  const clock = /[T ](.*)$/.exec(value)?.[1]?.slice(0, 5) ?? ''
  const iso = /^(\d{4})-(\d{2})-(\d{2})/.exec(value)
  const local = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(value)
  const parts = iso ? [+iso[1], +iso[2], +iso[3]] : local ? [+local[3], +local[2], +local[1]] : null
  const parsed = parts ? new Date(parts[0], parts[1] - 1, parts[2]) : null
  const date = parsed && parts && parsed.getFullYear() === parts[0] && parsed.getMonth() === parts[1] - 1 && parsed.getDate() === parts[2] ? parsed : null
  const formattedDate = date?.toLocaleDateString('pt-BR')
  return <>
    <View style={styles.wrapper}>
      <PressableScale
        accessibilityLabel={`${label}: ${formattedDate ?? 'Selecionar data'}`}
        accessibilityRole="button"
        accessibilityState={{ disabled, expanded: open }}
        disabled={disabled}
        style={styles.dateField}
        onPress={() => setOpen(true)}
      >
        <View pointerEvents="none" style={styles.calendarIcon}>
          <CalendarDays color={colors.navy} size={19} strokeWidth={2} />
        </View>
        <View style={styles.dateCopy}>
          <Text numberOfLines={1} style={styles.dateLabel}>{label}</Text>
          <Text numberOfLines={1} style={[styles.dateValue, !formattedDate && styles.datePlaceholder]}>
            {(formattedDate ?? value) || 'Selecionar data'}
          </Text>
        </View>
        <ChevronDown accessible={false} color={colors.muted} size={18} strokeWidth={2} />
      </PressableScale>
      {value ? (
        <Pressable
          accessibilityLabel="Limpar data"
          accessibilityRole="button"
          accessibilityState={{ disabled }}
          disabled={disabled}
          hitSlop={4}
          style={({ pressed }) => [styles.clearDate, pressed && styles.clearDatePressed]}
          onPress={() => onChange('')}
        >
          <X accessible={false} color={colors.muted} size={15} strokeWidth={2} />
          <Text style={styles.clearDateText}>Limpar data</Text>
        </Pressable>
      ) : null}
    </View>
    {withTime ? <Field label="Horário" placeholder="HH:mm" keyboardType="number-pad" editable={!disabled} value={clock} maxLength={5} onChangeText={(text) => {
      const digits = text.replace(/\D/g, '').slice(0, 4)
      const time = digits.length > 2 ? `${digits.slice(0, 2)}:${digits.slice(2)}` : digits
      onChange(`${iso ? iso[0] : ''}T${time}`)
    }} /> : null}
    <FieldMessage error={error} />
    <DateRangeSheet single open={open} value={date ? { from: date, to: date } : null} onClose={() => setOpen(false)} onApply={({ from }) => {
      onChange(`${from.getFullYear()}-${String(from.getMonth() + 1).padStart(2, '0')}-${String(from.getDate()).padStart(2, '0')}${withTime ? `T${clock}` : ''}`)
      setOpen(false)
    }} />
  </>
}

const styles = StyleSheet.create({
  wrapper: { gap: 8 },
  dateField: {
    minHeight: 68,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderRadius: radius.md,
    backgroundColor: colors.white,
    borderWidth: 1,
    borderColor: colors.line,
  },
  calendarIcon: { width: 40, height: 40, alignItems: 'center', justifyContent: 'center', borderRadius: 12, backgroundColor: colors.navySoft },
  dateCopy: { flex: 1, minWidth: 0, gap: 2 },
  dateLabel: { color: colors.muted, fontFamily: font.medium, ...typography.meta },
  dateValue: { color: colors.ink, fontFamily: font.semibold, ...typography.secondary },
  datePlaceholder: { color: colors.navy, fontFamily: font.semibold },
  clearDate: { minHeight: 40, flexDirection: 'row', alignItems: 'center', alignSelf: 'flex-end', gap: 6, marginRight: 4, paddingHorizontal: 8, borderRadius: radius.sm },
  clearDatePressed: { backgroundColor: colors.fill },
  clearDateText: { color: colors.muted, fontFamily: font.semibold, fontSize: typography.meta.fontSize },
})
