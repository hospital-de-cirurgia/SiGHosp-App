import { StyleSheet, Text, View } from 'react-native'
import { colors, font, typography } from '../theme'
import { ConfirmationActions, ConfirmationSummary } from './Confirmation'
import { Sheet } from './ui'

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
  const lines = (details ?? []).filter(line => line.label.trim())
  const summary = formName ? [{ label: 'Formulário', value: formName }, ...lines] : lines

  return (
    <Sheet
      open={open}
      title="Excluir avaliação"
      onClose={() => !busy && onClose()}
      footer={
        <ConfirmationActions
          confirmLabel={busy ? 'Excluindo…' : 'Excluir'}
          cancelLabel="Manter avaliação"
          busy={busy}
          destructive
          onClose={onClose}
          onConfirm={onConfirm}
        />
      }
    >
      <View style={styles.body}>
        {summary.length ? <ConfirmationSummary details={summary} /> : null}
        <Text style={styles.copy}>A avaliação será removida da lista e dos totais. Não será possível recuperá-la.</Text>
      </View>
    </Sheet>
  )
}

const styles = StyleSheet.create({
  body: { gap: 16, paddingHorizontal: 8, paddingBottom: 16 },
  copy: { color: colors.body, fontFamily: font.regular, ...typography.secondary },
})
