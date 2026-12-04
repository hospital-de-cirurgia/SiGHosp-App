import { StyleSheet, Text, View } from 'react-native'
import { Trash2 } from 'lucide-react-native'
import { upper } from '../api/types'
import { useLayout } from '../layout'
import { colors, font, radius } from '../theme'
import { PrimaryButton, Sheet } from './ui'

const MISSING = 'Não informado'

export function DeleteEvaluationSheet({
  open,
  formName,
  details,
  busy,
  onClose,
  onConfirm,
}: {
  open: boolean
  formName?: string | null
  details?: { label: string; value: string }[]
  busy: boolean
  onClose: () => void
  onConfirm: () => void
}) {
  const tablet = useLayout().isTablet
  const form = upper(formName)
  const lines = (details ?? []).filter((line) => line.label.trim())
  const columns = tablet && lines.length > 1
  return (
    <Sheet open={open} title="Excluir avaliação" onClose={() => !busy && onClose()}>
      <View style={styles.head}>
        <View style={styles.mark}>
          <Trash2 color={colors.danger} size={18} strokeWidth={2.2} />
        </View>
        <View style={styles.headCopy}>
          <Text style={styles.lead}>Esta avaliação será excluída.</Text>
          {form ? (
            <Text numberOfLines={2} style={styles.form}>
              {form}
            </Text>
          ) : null}
        </View>
      </View>

      {lines.length ? (
        <View accessibilityLabel="Identificação da avaliação" style={[styles.card, columns && styles.cardColumns]}>
          {lines.map((line, index) => {
            const missing = line.value === MISSING
            return (
              <View key={`${line.label}-${index}`} style={[styles.row, columns ? styles.rowCell : index > 0 && styles.rowRuled]}>
                <Text style={[styles.fieldLabel, tablet && styles.fieldLabelTablet]}>{line.label}</Text>
                <Text style={[styles.fieldValue, tablet && styles.fieldValueTablet, missing && styles.fieldMissing]}>{line.value}</Text>
              </View>
            )
          })}
        </View>
      ) : null}

      <Text style={styles.copy}>Esta ação remove a avaliação da lista e dos totais. Não será possível recuperá-la.</Text>
      <PrimaryButton
        disabled={busy}
        loading={busy}
        title={busy ? 'Excluindo…' : 'Excluir avaliação'}
        tone="danger"
        onPress={onConfirm}
      />
      <PrimaryButton disabled={busy} style={styles.keep} title="Manter avaliação" tone="ghost" onPress={onClose} />
    </Sheet>
  )
}

const styles = StyleSheet.create({
  head: { flexDirection: 'row', alignItems: 'center', gap: 12, marginBottom: 14 },
  mark: {
    width: 40,
    height: 40,
    borderRadius: radius.md,
    backgroundColor: colors.dangerSoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  headCopy: { flex: 1, minWidth: 0 },
  lead: { color: colors.ink, fontFamily: font.bold, fontSize: 16, letterSpacing: -0.3, lineHeight: 21 },
  form: { color: colors.body, fontFamily: font.medium, fontSize: 13, lineHeight: 18, marginTop: 2 },
  card: {
    backgroundColor: colors.navyMist,
    borderRadius: radius.lg,
    paddingHorizontal: 14,
    paddingVertical: 4,
    marginBottom: 14,
  },
  cardColumns: { flexDirection: 'row', flexWrap: 'wrap', columnGap: 16, paddingVertical: 8 },
  row: { paddingVertical: 10 },
  rowCell: { width: '46%', flexGrow: 1, paddingVertical: 8 },
  rowRuled: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.line },
  fieldLabelTablet: { fontSize: 13 },
  fieldValueTablet: { fontSize: 17, lineHeight: 22 },
  fieldLabel: { color: colors.muted, fontFamily: font.medium, fontSize: 12, lineHeight: 16 },
  fieldValue: { color: colors.ink, fontFamily: font.semibold, fontSize: 15, lineHeight: 20, marginTop: 1 },
  fieldMissing: { color: colors.faint, fontFamily: font.medium },
  copy: { color: colors.body, fontFamily: font.medium, fontSize: 13, lineHeight: 18, marginBottom: 16 },
  keep: { marginTop: 4 },
})
