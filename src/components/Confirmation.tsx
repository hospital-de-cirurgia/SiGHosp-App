import { StyleSheet, Text, View, useWindowDimensions } from 'react-native'
import { colors, font, radius, typography } from '../theme'
import { PrimaryButton } from './ui'

export function ConfirmationSummary({ details }: { details: { label: string; value: string }[] }) {
  const { width, fontScale } = useWindowDimensions()
  const stacked = width < 360 || fontScale > 1.2
  return (
    <View style={styles.summary}>
      {details.map(({ label, value }, index) => (
        <View key={label + index} style={!stacked && styles.row}>
          <Text style={[styles.label, !stacked && styles.column]}>{label}</Text>
          <Text style={[styles.value, !stacked && styles.remaining]}>{value}</Text>
        </View>
      ))}
    </View>
  )
}

export function ConfirmationActions({ confirmLabel, cancelLabel = 'Cancelar', busy, disabled, destructive, onClose, onConfirm }: {
  confirmLabel: string
  cancelLabel?: string
  busy: boolean
  disabled?: boolean
  destructive?: boolean
  onClose: () => void
  onConfirm: () => void
}) {
  const { width, fontScale } = useWindowDimensions()
  const stacked = fontScale > 1.25 || (width < 360 && confirmLabel.length + cancelLabel.length > 24)
  return (
    <View style={[styles.actions, stacked && styles.stacked]}>
      <PrimaryButton title={cancelLabel} tone="ghost" onPress={onClose} disabled={busy || disabled} size="sm" />
      {confirmLabel ? (
        <PrimaryButton title={confirmLabel} tone={destructive ? 'danger' : 'solid'} size="sm"
          onPress={onConfirm} disabled={disabled} loading={busy} style={styles.action} />
      ) : null}
    </View>
  )
}

const styles = StyleSheet.create({
  summary: { padding: 12, gap: 8, backgroundColor: colors.surface, borderRadius: radius.sm },
  row: { flexDirection: 'row', gap: 12, alignItems: 'baseline' },
  label: { ...typography.label, fontFamily: font.regular, color: colors.muted },
  column: { width: 100 },
  value: { ...typography.secondary, color: colors.ink, fontFamily: font.semibold, fontVariant: ['tabular-nums'] },
  remaining: { flex: 1 },
  actions: { flexDirection: 'row', justifyContent: 'flex-end', alignItems: 'center', gap: 8, paddingHorizontal: 8 },
  stacked: { flexDirection: 'column-reverse', alignItems: 'stretch', gap: 4 },
  action: { flexShrink: 1, paddingVertical: 8 },
})
