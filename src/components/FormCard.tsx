import { memo } from 'react'
import { StyleSheet, Text, View } from 'react-native'
import { ChevronRight, ClipboardCheck, ListChecks } from 'lucide-react-native'
import { identificationFieldsOf, plural, upper, type FormModel } from '../api/types'
import { FormulariosIcon } from './SighospIcons'
import { PressableScale, Skeleton } from './motion'
import { colors, dashboardCardSurface, font, radius, typography } from '../theme'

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
  return extra > 0 ? `${shown.join(', ')} +${extra}` : shown.join(', ')
}

export const FormCard = memo(function FormCard({ item, canManage, onOpen }: FormCardProps) {
  const questions = item.questions_count ?? item.questions?.length
  const evaluations = item.evaluations_count
  const name = upper(item.name)
  const sector = item.sector?.name?.trim() || (item.sectors_count ? plural(item.sectors_count, 'setor vinculado', 'setores vinculados') : 'Sem setor vinculado')
  const asks = identificationLine(item)
  const updated = updatedDay(item.updated_at)
  const action = canManage ? 'Editar' : 'Ver detalhes'
  const status = item.active ? 'Ativo' : 'Inativo'
  const a11yCounts = [
    questions != null ? plural(questions, 'pergunta', 'perguntas') : null,
    evaluations != null ? plural(evaluations, 'avaliação', 'avaliações') : null,
  ].filter(Boolean).join(', ')

  return (
    <PressableScale
      accessibilityLabel={`${action} formulário: ${item.name}. ${status}. ${sector}. ${a11yCounts}`}
      accessibilityRole="button"
      onPress={onOpen}
      scaleTo={0.98}
      style={styles.press}
    >
      <View style={[styles.card, !item.active && styles.cardInactive]}>
        <View style={[styles.top, !item.active && styles.dimmed]}>
          <View style={[styles.iconWell, !item.active && styles.iconWellInactive]}>
            <FormulariosIcon
              color={item.active ? colors.accent : colors.muted}
              size={20}
              strokeWidth={2.05}
            />
          </View>
          <View style={styles.headingCopy}>
            <View style={styles.titleRow}>
              <Text numberOfLines={2} style={styles.title}>{name}</Text>
              <View style={styles.status}>
                <View style={[styles.dot, item.active ? styles.dotOn : styles.dotOff]} />
                <Text style={[styles.statusText, !item.active && styles.statusTextOff]}>{status}</Text>
              </View>
            </View>
            <Text numberOfLines={1} style={styles.sector}>{sector}</Text>
          </View>
        </View>

        {questions != null || evaluations != null ? (
          <View style={[styles.metrics, !item.active && styles.dimmed]}>
            {questions != null ? (
              <View style={styles.metric}>
                <ListChecks accessible={false} color={colors.muted} size={14} strokeWidth={2} />
                <Text style={styles.metricValue}>{questions.toLocaleString('pt-BR')}</Text>
                <Text style={styles.metricLabel}>{questions === 1 ? 'pergunta' : 'perguntas'}</Text>
              </View>
            ) : null}
            {evaluations != null ? (
              <View style={styles.metric}>
                <ClipboardCheck accessible={false} color={colors.muted} size={14} strokeWidth={2} />
                <Text style={styles.metricValue}>{evaluations.toLocaleString('pt-BR')}</Text>
                <Text style={styles.metricLabel}>{evaluations === 1 ? 'avaliação' : 'avaliações'}</Text>
              </View>
            ) : null}
          </View>
        ) : null}

        {asks ? (
          <Text numberOfLines={1} style={[styles.asks, !item.active && styles.dimmed]}>
            <Text style={styles.asksLabel}>Identificação: </Text>
            {asks}
          </Text>
        ) : null}

        <View style={styles.footer}>
          {updated ? <Text numberOfLines={1} style={styles.updated}>Atualizado em {updated}</Text> : <View />}
          <View style={styles.actionRow}>
            <Text style={[styles.action, !canManage && styles.actionMuted]}>{action}</Text>
            <ChevronRight
              accessible={false}
              color={canManage ? colors.accent : colors.muted}
              size={15}
              strokeWidth={2.2}
            />
          </View>
        </View>
      </View>
    </PressableScale>
  )
})

export function FormCardSkeleton() {
  return (
    <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={styles.card}>
      <View style={styles.top}>
        <Skeleton height={40} radius={12} width={40} />
        <View style={styles.headingCopy}>
          <Skeleton height={18} width="72%" />
          <Skeleton height={14} style={styles.skeletonGap} width="46%" />
        </View>
      </View>
      <View style={styles.metrics}>
        <Skeleton height={14} width={88} />
        <Skeleton height={14} width={96} />
      </View>
      <View style={styles.footer}>
        <Skeleton height={13} width={116} />
        <Skeleton height={14} width={52} />
      </View>
    </View>
  )
}

const styles = StyleSheet.create({
  press: { flex: 1, alignSelf: 'stretch' },
  card: {
    ...dashboardCardSurface,
    flexGrow: 1,
    alignSelf: 'stretch',
    paddingHorizontal: 16,
    paddingTop: 16,
    paddingBottom: 0,
    gap: 12,
  },
  cardInactive: {
    backgroundColor: colors.white,
    borderColor: colors.lineSoft,
  },
  dimmed: { opacity: 0.72 },
  top: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 12,
  },
  iconWell: {
    width: 40,
    height: 40,
    borderRadius: radius.md,
    backgroundColor: colors.white,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.line,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  iconWellInactive: {
    backgroundColor: colors.fill,
    borderColor: colors.lineSoft,
  },
  headingCopy: {
    flex: 1,
    minWidth: 0,
    gap: 3,
  },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 8,
  },
  title: {
    flex: 1,
    minWidth: 0,
    color: colors.ink,
    fontFamily: font.semibold,
    ...typography.itemTitle,
  },
  status: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingTop: 4,
    flexShrink: 0,
  },
  dot: { width: 7, height: 7, borderRadius: 3.5 },
  dotOn: { backgroundColor: colors.ok },
  dotOff: { backgroundColor: colors.faint },
  statusText: {
    color: colors.okStrong,
    fontFamily: font.semibold,
    fontSize: typography.micro.fontSize,
  },
  statusTextOff: { color: colors.muted },
  sector: {
    color: colors.muted,
    fontFamily: font.medium,
    fontSize: typography.meta.fontSize,
  },
  metrics: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: 16,
  },
  metric: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  metricValue: {
    color: colors.ink,
    fontFamily: font.semibold,
    fontSize: typography.meta.fontSize,
    fontVariant: ['tabular-nums'],
  },
  metricLabel: {
    color: colors.muted,
    fontFamily: font.regular,
    fontSize: typography.meta.fontSize,
  },
  asks: {
    color: colors.body,
    fontFamily: font.regular,
    fontSize: typography.meta.fontSize,
  },
  asksLabel: {
    color: colors.muted,
    fontFamily: font.semibold,
  },
  footer: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
    marginTop: 'auto',
    minHeight: 44,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.lineSoft,
  },
  updated: {
    flex: 1,
    color: colors.muted,
    fontFamily: font.regular,
    fontSize: typography.micro.fontSize,
    fontVariant: ['tabular-nums'],
  },
  actionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 2,
  },
  action: {
    color: colors.accent,
    fontFamily: font.semibold,
    fontSize: typography.label.fontSize,
  },
  actionMuted: { color: colors.navy },
  skeletonGap: { marginTop: 6 },
})
