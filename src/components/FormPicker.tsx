import { memo, useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { FlatList, Modal, Pressable, StyleSheet, Text, TextInput, View, useWindowDimensions, type ListRenderItem } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { Check, Search, Star, X } from 'lucide-react-native'
import { upper, type FormModel } from '../api/types'
import { colors, font, radius, shadowStrong, typography } from '../theme'
import { PressableScale, Skeleton } from './motion'

type Props = {
  open: boolean
  forms: FormModel[]
  value: string
  loading?: boolean
  recentIds?: number[]
  onClose: () => void
  onChange: (formId: string) => void
}

export function FormPicker({ open, forms, value, loading = false, recentIds = [], onClose, onChange }: Props) {
  const [query, setQuery] = useState('')
  const [searchFocused, setSearchFocused] = useState(false)
  const insets = useSafeAreaInsets()
  const { height } = useWindowDimensions()

  const filtered = useMemo(() => {
    const term = query.trim().toLocaleLowerCase('pt-BR')
    if (!term) return forms
    return forms.filter((form) => {
      const hay = `${form.name} ${form.sector?.name ?? ''}`.toLocaleLowerCase('pt-BR')
      return hay.includes(term)
    })
  }, [forms, query])

  const recent = useMemo(() => {
    const map = new Map(forms.map((form) => [form.id, form]))
    return recentIds.map((id) => map.get(id)).filter((form): form is FormModel => Boolean(form)).slice(0, 5)
  }, [forms, recentIds])

  const groups = useMemo(() => {
    const bucket = new Map<string, FormModel[]>()
    for (const form of filtered) {
      const key = upper(form.sector?.name) || 'SEM SETOR'
      const list = bucket.get(key) ?? []
      list.push(form)
      bucket.set(key, list)
    }
    return [...bucket.entries()]
      .map(([name, items]) => ({ name, items: items.sort((a, b) => a.name.localeCompare(b.name, 'pt-BR')) }))
      .sort((a, b) => a.name.localeCompare(b.name, 'pt-BR'))
  }, [filtered])

  const rows = useMemo<PickerRow[]>(() => {
    const out: PickerRow[] = []
    if (!query && recent.length) {
      out.push({ type: 'recentHead', key: 'recent-head' })
      for (const form of recent) out.push({ type: 'form', key: `recent-${form.id}`, form })
    }
    for (const group of groups) {
      out.push({ type: 'group', key: `group-${group.name}`, name: group.name })
      for (const form of group.items) out.push({ type: 'form', key: `form-${form.id}`, form })
    }
    return out
  }, [groups, query, recent])

  const onChangeRef = useRef(onChange)
  const onCloseRef = useRef(onClose)
  useEffect(() => {
    onChangeRef.current = onChange
    onCloseRef.current = onClose
  }, [onChange, onClose])
  const pick = useCallback((formId: number) => {
    onChangeRef.current(String(formId))
    setQuery('')
    onCloseRef.current()
  }, [])

  const renderRow = useCallback<ListRenderItem<PickerRow>>(
    ({ item }) => {
      if (item.type === 'recentHead') {
        return (
          <View style={styles.sectionHead}>
            <Star color={colors.navy} size={14} strokeWidth={2.25} />
            <Text style={styles.sectionTitle}>Frequentes</Text>
          </View>
        )
      }
      if (item.type === 'group') return <Text style={styles.group}>{item.name}</Text>
      return <FormRow form={item.form} selected={String(item.form.id) === value} onPick={pick} />
    },
    [pick, value],
  )

  if (!open) return null

  // Altura fixa + flex: sem isso o FlatList fica com altura 0 no Android (lista “quebrada”).
  const sheetHeight = Math.round(height * 0.88)

  return (
    <Modal transparent animationType="fade" visible onRequestClose={onClose}>
      <View style={styles.root}>
        <Pressable accessibilityLabel="Fechar" style={styles.backdrop} onPress={onClose} />
        <View style={[styles.sheet, { height: sheetHeight, paddingBottom: Math.max(insets.bottom, 16) }]}>
          <View style={styles.grabber} />
          <View style={styles.head}>
            <Text accessibilityRole="header" style={styles.title}>Escolher formulário</Text>
            <PressableScale accessibilityRole="button" accessibilityLabel="Fechar" style={styles.close} onPress={onClose}>
              <X color={colors.muted} size={18} strokeWidth={2.25} />
            </PressableScale>
          </View>
          <View style={[styles.search, searchFocused && styles.searchFocus, loading && styles.searchDisabled]}>
            <Search color={colors.faint} size={18} strokeWidth={2} />
            {loading ? (
              <Skeleton height={14} style={styles.searchSkeleton} width="55%" />
            ) : (
              <TextInput
                accessibilityLabel="Buscar formulários por nome ou setor"
                placeholder="Buscar por nome ou setor"
                placeholderTextColor={colors.muted}
                style={styles.searchInput}
                value={query}
                onBlur={() => setSearchFocused(false)}
                onChangeText={setQuery}
                onFocus={() => setSearchFocused(true)}
              />
            )}
            {query && !loading ? (
              <Pressable accessibilityRole="button" accessibilityLabel="Limpar busca" style={({ pressed }) => [styles.clearSearch, pressed && styles.rowOn]} onPress={() => setQuery('')}>
                <X color={colors.muted} size={18} strokeWidth={2} />
              </Pressable>
            ) : null}
          </View>

          {loading ? (
            <View style={styles.list}>
              <View style={styles.loadingBox}>
                <Skeleton height={11} style={styles.groupSkeleton} width={88} />
                {[0, 1, 2, 3, 4, 5].map((slot) => (
                  <View key={slot} style={styles.loadingRow}>
                    <View style={styles.loadingCopy}>
                      <Skeleton height={14} width={slot % 2 === 0 ? '68%' : '54%'} />
                      <Skeleton height={10} width={slot % 3 === 0 ? '42%' : '36%'} />
                    </View>
                    <Skeleton height={28} radius={14} width={28} />
                  </View>
                ))}
              </View>
            </View>
          ) : (
            <FlatList
              data={rows}
              extraData={value}
              initialNumToRender={14}
              keyboardShouldPersistTaps="handled"
              keyExtractor={rowKey}
              maxToRenderPerBatch={14}
              renderItem={renderRow}
              showsVerticalScrollIndicator={false}
              style={styles.list}
              windowSize={7}
              ListEmptyComponent={<Text style={styles.empty}>Nenhum formulário encontrado.</Text>}
            />
          )}
        </View>
      </View>
    </Modal>
  )
}

type PickerRow =
  | { type: 'recentHead'; key: string }
  | { type: 'group'; key: string; name: string }
  | { type: 'form'; key: string; form: FormModel }

function rowKey(row: PickerRow): string {
  return row.key
}

const FormRow = memo(function FormRow({ form, selected, onPick }: { form: FormModel; selected: boolean; onPick: (formId: number) => void }) {
  return (
    <PressableScale accessibilityRole="button" accessibilityLabel={form.name} accessibilityState={{ selected }} scaleTo={0.985} style={[styles.row, selected && styles.rowOn]} onPress={() => onPick(form.id)}>
      <View style={styles.rowCopy}>
        <Text style={[styles.rowTitle, selected && styles.rowTitleOn]}>
          {upper(form.name)}
        </Text>
        {form.questions_count != null ? (
          <Text numberOfLines={1} style={styles.rowMeta}>
            {form.questions_count} pergunta{form.questions_count === 1 ? '' : 's'}
          </Text>
        ) : null}
      </View>
      {selected ? (
        <View style={styles.check}>
          <Check color={colors.white} size={14} strokeWidth={3} />
        </View>
      ) : null}
    </PressableScale>
  )
})

const styles = StyleSheet.create({
  root: { flex: 1, justifyContent: 'flex-end', backgroundColor: 'rgba(15, 23, 42, 0.42)' },
  backdrop: { ...StyleSheet.absoluteFill },
  sheet: {
    width: '100%',
    maxWidth: 720,
    alignSelf: 'center',
    backgroundColor: colors.white,
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    paddingHorizontal: 12,
    paddingTop: 10,
    ...shadowStrong,
  },
  grabber: { alignSelf: 'center', width: 42, height: 4, borderRadius: 999, backgroundColor: colors.line, marginBottom: 10 },
  head: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 12, paddingBottom: 10 },
  title: { flex: 1, color: colors.ink, fontFamily: font.display, fontSize: typography.pageTitle.fontSize },
  close: { width: 48, height: 48, borderRadius: 12, backgroundColor: colors.fill, alignItems: 'center', justifyContent: 'center' },
  clearSearch: { width: 48, height: 48, alignItems: 'center', justifyContent: 'center', borderRadius: radius.sm },
  search: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    marginHorizontal: 8,
    marginBottom: 10,
    minHeight: 52,
    borderRadius: radius.sm,
    borderBottomWidth: 2,
    borderBottomColor: colors.line,
    backgroundColor: colors.navyMist,
    paddingHorizontal: 12,
  },
  searchFocus: { borderBottomColor: colors.navy },
  searchInput: { flex: 1, minWidth: 0, color: colors.ink, fontFamily: font.regular, fontSize: typography.body.fontSize, paddingVertical: 12 },
  searchSkeleton: { flex: 1 },
  searchDisabled: { opacity: 0.85 },
  list: { flex: 1, minHeight: 0, paddingHorizontal: 4 },
  loadingBox: { paddingHorizontal: 8, paddingTop: 6, paddingBottom: 24 },
  groupSkeleton: { marginHorizontal: 12, marginTop: 10, marginBottom: 10 },
  loadingRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    minHeight: 64,
    paddingHorizontal: 14,
    paddingVertical: 12,
    marginBottom: 4,
  },
  loadingCopy: { flex: 1, gap: 8 },
  sectionHead: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 12, marginTop: 6, marginBottom: 8 },
  sectionTitle: { color: colors.navy, fontFamily: font.semibold, ...typography.label },
  group: {
    color: colors.muted,
    fontFamily: font.bold,
    ...typography.meta,
    marginTop: 14,
    marginBottom: 8,
    marginHorizontal: 12,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    minHeight: 64,
    borderRadius: radius.lg,
    paddingHorizontal: 14,
    paddingVertical: 10,
    marginBottom: 2,
  },
  rowOn: { backgroundColor: colors.navyMist },
  rowCopy: { flex: 1, gap: 2 },
  rowTitle: { color: colors.ink, fontFamily: font.semibold, ...typography.itemTitle },
  rowTitleOn: { color: colors.navy },
  rowMeta: { color: colors.muted, fontFamily: font.regular, ...typography.meta },
  check: { width: 28, height: 28, borderRadius: 14, backgroundColor: colors.navy, alignItems: 'center', justifyContent: 'center' },
  empty: { color: colors.muted, fontFamily: font.medium, fontSize: typography.secondary.fontSize, textAlign: 'center', paddingVertical: 28 },
})
