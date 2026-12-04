import { Pressable, StyleSheet, Text, View } from 'react-native'
import { BadgeCheck, Building2, Eye, Pencil } from 'lucide-react-native'
import { plural, upper, type FormModel } from '../api/types'
import { colors, font, radius } from '../theme'
import { Skeleton } from './motion'
type FormCardProps = {
  item: FormModel
  canManage: boolean
  onOpen: () => void
}

export function FormCard({ item, canManage, onOpen }: FormCardProps) {
  const questions = item.questions_count ?? item.questions?.length
  const name = upper(item.name)
  const sector = item.sector?.name?.trim() || (item.sectors_count ? plural(item.sectors_count, 'setor vinculado', 'setores vinculados') : 'Sem setor vinculado')

  return (
    <View style={styles.card}>
      <View style={styles.heading}>
        <Text style={styles.title}>{name}</Text>
        <View style={[styles.status, !item.active && styles.statusInactive]}>
          {item.active ? <BadgeCheck accessible={false} color={colors.ok} size={14} strokeWidth={2.1} /> : null}
          <Text style={[styles.statusText, !item.active && styles.statusTextInactive]}>{item.active ? 'Ativo' : 'Inativo'}</Text>
        </View>
      </View>
      <View style={styles.sectorRow}>
        <Building2 accessible={false} color={colors.muted} size={15} strokeWidth={1.8} />
        <Text style={styles.sector}>{sector}</Text>
      </View>
      <View style={styles.metadata}>
        {questions != null ? <Text style={styles.counts}>{plural(questions, 'pergunta', 'perguntas')}</Text> : null}
        {item.evaluations_count != null ? <Text style={styles.counts}>{plural(item.evaluations_count, 'avaliação', 'avaliações')}</Text> : null}
      </View>
      <View style={styles.footer}>
        <Pressable accessibilityRole="button" accessibilityLabel={`${canManage ? 'Editar' : 'Ver'} formulário: ${item.name}`} style={({ pressed }) => [styles.details, pressed && styles.pressed]} onPress={onOpen}>
          {canManage ? <Pencil accessible={false} color={colors.muted} size={16} /> : <Eye accessible={false} color={colors.muted} size={16} />}
          <Text style={styles.detailsText}>{canManage ? 'Editar' : 'Ver detalhes'}</Text>
        </Pressable>
      </View>
    </View>
  )
}

export function FormCardSkeleton() {
  return (
    <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={styles.card}>
      <View style={styles.heading}>
        <Skeleton height={22} width="65%" />
        <Skeleton height={18} width={48} />
      </View>
      <Skeleton height={20} width="52%" style={{ marginTop: 6 }} />
      <View style={styles.metadata}><Skeleton height={18} width="65%" /></View>
      <View style={styles.footer}>
        <Skeleton height={48} width={80} radius={radius.sm} />
        <Skeleton height={48} width={112} radius={radius.sm} />
      </View>
    </View>
  )
}

const styles = StyleSheet.create({
  card: { backgroundColor: colors.white, borderWidth: 1, borderColor: colors.line, borderRadius: radius.md, flex: 1, minHeight: 190, padding: 16 },
  heading: { flexDirection: 'row', flexWrap: 'wrap', columnGap: 12, rowGap: 8, alignItems: 'flex-start', justifyContent: 'space-between' },
  title: { flexGrow: 1, flexShrink: 1, flexBasis: 160, color: colors.ink, fontFamily: font.semibold, fontSize: 18, lineHeight: 25 },
  sectorRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 8, marginTop: 8 },
  sector: { flex: 1, color: colors.muted, fontFamily: font.regular, fontSize: 14, lineHeight: 20 },
  metadata: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', columnGap: 16, rowGap: 4, marginTop: 12, marginBottom: 12 },
  status: { flexDirection: 'row', gap: 4, alignItems: 'center', minHeight: 26, paddingHorizontal: 8, borderRadius: radius.pill, backgroundColor: colors.okSoft },
  statusInactive: { backgroundColor: colors.fill },
  statusText: { color: colors.ok, fontFamily: font.semibold, fontSize: 11, lineHeight: 15 },
  statusTextInactive: { color: colors.muted },
  counts: { color: colors.muted, fontFamily: font.regular, fontSize: 13, lineHeight: 18 },
  footer: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'flex-end', gap: 8, marginTop: 'auto', paddingTop: 12, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.lineSoft },
  details: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, minHeight: 48, paddingHorizontal: 8, borderRadius: radius.sm },
  detailsText: { color: colors.muted, fontFamily: font.semibold, fontSize: 14, lineHeight: 20 },
  pressed: { backgroundColor: colors.navyMist },
})
