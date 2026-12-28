import { memo } from 'react'
import { StyleSheet, Text, View } from 'react-native'
import { identificationFieldsOf, plural, upper, type FormModel } from '../api/types'
import { colors, font, radius, typography } from '../theme'
import { PressableScale, Skeleton } from './motion'

type FormCardProps = {
  item: FormModel
  canManage: boolean
  onOpen: () => void
}

function updatedDay(value: string | null | undefined): string | null {
  if (!value) return null
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return null
  return date.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit', year: 'numeric' })
}

function identificationLine(item: FormModel): string | null {
  if (!item.identification_fields?.length && !item.identification) return null
  const labels = identificationFieldsOf(item)
    .map((field) => field.label.trim())
    .filter(Boolean)
  if (!labels.length) return null
  const shown = labels.slice(0, 3)
  const extra = labels.length - shown.length
  return extra > 0 ? `${shown.join(' · ')} · +${extra}` : shown.join(' · ')
}

export const FormCard = memo(function FormCard({ item, canManage, onOpen }: FormCardProps) {
  const questions = item.questions_count ?? item.questions?.length
  const name = upper(item.name)
  const sector = item.sector?.name?.trim() || (item.sectors_count ? plural(item.sectors_count, 'setor vinculado', 'setores vinculados') : 'Sem setor vinculado')
  const counts = [
    questions != null ? plural(questions, 'pergunta', 'perguntas') : null,
    item.evaluations_count != null ? plural(item.evaluations_count, 'avaliação', 'avaliações') : null,
  ].filter(Boolean).join(' · ')
  const asks = identificationLine(item)
  const updated = updatedDay(item.updated_at)
  const action = canManage ? 'Editar' : 'Ver detalhes'
  const status = item.active ? 'Ativo' : 'Inativo'

  return (
    <PressableScale
      accessibilityLabel={`${action} formulário: ${item.name}. ${status}. ${sector}. ${counts}`}
      accessibilityRole="button"
      onPress={onOpen}
      scaleTo={0.98}
      style={styles.press}
    >
      <View style={[styles.card, !item.active && styles.cardInactive]}>
        <View style={styles.heading}>
          <Text style={styles.title}>{name}</Text>
          <View style={styles.status}>
            <View style={[styles.dot, item.active ? styles.dotOn : styles.dotOff]} />
            <Text style={[styles.statusText, !item.active && styles.statusTextInactive]}>{status}</Text>
          </View>
        </View>
        <Text style={styles.sector}>{sector}</Text>
        {counts ? <Text style={styles.counts}>{counts}</Text> : null}
        {asks ? (
          <View style={styles.asks}>
            <Text style={styles.asksLabel}>Identificação</Text>
            <Text style={styles.asksValue}>{asks}</Text>
          </View>
        ) : null}
        <View style={styles.footer}>
          {updated ? <Text style={styles.updated}>Atualizado em {updated}</Text> : <View />}
          <Text style={styles.action}>{action}</Text>
        </View>
      </View>
    </PressableScale>
  )
})

export function FormCardSkeleton() {
  return (
    <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={styles.card}>
      <View style={styles.heading}>
        <Skeleton height={22} width="62%" />
        <Skeleton height={14} width={52} />
      </View>
      <Skeleton height={20} width="48%" style={{ marginTop: 8 }} />
      <Skeleton height={16} width="56%" style={{ marginTop: 8 }} />
      <View style={styles.footer}>
        <Skeleton height={14} width={118} />
        <Skeleton height={16} width={56} />
      </View>
    </View>
  )
}

const styles = StyleSheet.create({
  press: { flex: 1, alignSelf: 'stretch' },
  card: {
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.line,
    borderRadius: radius.md,
    flexGrow: 1,
    alignSelf: 'stretch',
    minHeight: 148,
    paddingHorizontal: 16,
    paddingTop: 14,
    paddingBottom: 4,
  },
  cardInactive: { backgroundColor: colors.white },
  heading: { flexDirection: 'row', alignItems: 'flex-start', gap: 12 },
  title: { flex: 1, minWidth: 0, color: colors.ink, fontFamily: font.semibold, ...typography.itemTitle },
  status: { flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: 23, paddingTop: 2 },
  dot: { width: 7, height: 7, borderRadius: 4 },
  dotOn: { backgroundColor: colors.ok },
  dotOff: { backgroundColor: colors.faint },
  statusText: { color: colors.okStrong, fontFamily: font.semibold, fontSize: typography.meta.fontSize },
  statusTextInactive: { color: colors.muted },
  sector: { marginTop: 6, color: colors.body, fontFamily: font.regular, ...typography.secondary },
  counts: { marginTop: 4, color: colors.muted, fontFamily: font.regular, fontSize: typography.meta.fontSize, fontVariant: ['tabular-nums'] },
  asks: { marginTop: 12, paddingTop: 10, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.lineSoft, gap: 2 },
  asksLabel: { color: colors.muted, fontFamily: font.medium, fontSize: typography.meta.fontSize },
  asksValue: { color: colors.ink, fontFamily: font.regular, ...typography.label },
  footer: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
    marginTop: 'auto',
    minHeight: 48,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.lineSoft,
  },
  updated: { flex: 1, color: colors.muted, fontFamily: font.regular, fontSize: typography.meta.fontSize, fontVariant: ['tabular-nums'] },
  action: { color: colors.navy, fontFamily: font.semibold, fontSize: typography.label.fontSize },
})
