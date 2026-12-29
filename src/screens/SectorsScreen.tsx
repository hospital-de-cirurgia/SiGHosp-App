import { memo, useCallback, useMemo, useState } from 'react'
import { FlatList, Platform, StyleSheet, Text, View, type ListRenderItem } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { useFocusEffect, useNavigation } from '@react-navigation/native'
import type { NativeStackNavigationProp } from '@react-navigation/native-stack'
import { Building2, Plus, Search } from 'lucide-react-native'
import { invalidateCatalog } from '../api/catalog'
import { api, errorText, readData } from '../api/client'
import { plural, upper, type Sector } from '../api/types'
import { useAuth } from '../auth/AuthProvider'
import { can, PERMS } from '../auth/permissions'
import { FadeIn, Skeleton } from '../components/motion'
import { AlertBox, EmptyState, Field, PrimaryButton, TopBar, layout } from '../components/ui'
import type { FormsStack } from '../navigation/types'
import { colors, font, shadowSoft, typography } from '../theme'

export function SectorsScreen() {
  const navigation = useNavigation<NativeStackNavigationProp<FormsStack>>()
  const { user } = useAuth()
  const canManage = can(user, PERMS.sectorsManage)
  const [rows, setRows] = useState<Sector[]>([])
  const [name, setName] = useState('')
  const [query, setQuery] = useState('')
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [pending, setPending] = useState(false)
  const insets = useSafeAreaInsets()

  const load = useCallback(() => {
    return api<{ data: Sector[] }>('/api/v1/formularios/sectors')
      .then((body) => setRows(body.data))
      .catch((caught) => setError(errorText(caught)))
      .finally(() => setLoading(false))
  }, [])

  useFocusEffect(
    useCallback(() => {
      void load()
    }, [load]),
  )

  const visible = useMemo(() => {
    const term = query.trim().toLocaleLowerCase('pt-BR')
    const sorted = [...rows].sort((a, b) => a.name.localeCompare(b.name, 'pt-BR'))
    return term ? sorted.filter((row) => row.name.toLocaleLowerCase('pt-BR').includes(term)) : sorted
  }, [query, rows])

  const last = visible.length - 1
  const renderSector = useCallback<ListRenderItem<Sector>>(
    ({ item, index }) => <SectorRow first={index === 0} last={index === last} name={item.name} />,
    [last],
  )

  async function create() {
    const trimmed = name.trim()
    if (!trimmed) {
      setError('Informe o nome do setor.')
      return
    }
    setPending(true)
    setError('')
    setNotice('')
    try {
      await readData<Sector>('/api/v1/formularios/sectors', { method: 'POST', body: JSON.stringify({ name: trimmed, active: true }) })
      invalidateCatalog()
      setName('')
      setNotice('Setor cadastrado.')
      await load()
    } catch (caught) {
      setError(errorText(caught))
    } finally {
      setPending(false)
    }
  }

  return (
    <View style={layout.page}>
      <TopBar
        kicker={loading ? 'Carregando' : plural(rows.length, 'ativo', 'ativos')}
        title="Setores"
        backLabel="Formulários"
        onBack={() => navigation.goBack()}
      />
      <FlatList
        contentContainerStyle={[layout.content, { paddingTop: 20, paddingBottom: Math.max(insets.bottom, 24) + 90, flexGrow: 1 }]}
        data={loading ? [] : visible}
        initialNumToRender={14}
        keyboardShouldPersistTaps="handled"
        keyExtractor={sectorKey}
        maxToRenderPerBatch={14}
        removeClippedSubviews={Platform.OS === 'android'}
        renderItem={renderSector}
        showsVerticalScrollIndicator={false}
        windowSize={9}
        ListHeaderComponent={
          <View>
            {error ? <AlertBox tone="error" message={error} /> : null}
            {notice ? <AlertBox tone="ok" message={notice} /> : null}

            {canManage ? (
              <FadeIn delay={60} style={styles.create}>
                <Text style={styles.createTitle}>Novo setor</Text>
                <View style={styles.createRow}>
                  <View style={styles.createField}>
                    <Field icon={Building2} label="Nome do setor" maxLength={255} placeholder="Ex.: UTI Adulto" returnKeyType="done" value={name} variant="fill" onChangeText={setName} onSubmitEditing={() => void create()} />
                  </View>
                  <PrimaryButton disabled={pending || !name.trim()} icon={Plus} label="Cadastrar setor" style={styles.add} title="" onPress={() => void create()} />
                </View>
              </FadeIn>
            ) : null}

            <FadeIn delay={100} style={styles.search}>
              <Field accessibilityLabel="Buscar setor" icon={Search} placeholder="Buscar setor" value={query} onChangeText={setQuery} />
            </FadeIn>

            {loading ? (
              <View style={styles.group}>
                {[0, 1, 2, 3, 4].map((key) => (
                  <View key={key} style={[styles.skeletonRow, key > 0 && styles.divider]}>
                    <Skeleton height={36} radius={12} width={36} />
                    <Skeleton height={13} style={styles.skeletonText} width="50%" />
                  </View>
                ))}
              </View>
            ) : null}
          </View>
        }
        ListEmptyComponent={
          loading ? undefined : (
            <EmptyState icon={Building2} message={query ? 'Nenhum setor encontrado' : 'Nenhum setor ativo'} hint={query ? 'Tente outro termo.' : 'Cadastre o primeiro setor acima.'} />
          )
        }
      />
    </View>
  )
}

const ROW_HEIGHT = 60

function sectorKey(sector: Sector): string {
  return String(sector.id)
}

const SectorRow = memo(function SectorRow({ name, first, last }: { name: string; first: boolean; last: boolean }) {
  const label = upper(name)
  return (
    <View style={[styles.item, first && styles.itemFirst, last && styles.itemLast, !first && styles.divider]}>
      <View style={styles.badge}>
        <Text style={styles.badgeText}>{label.charAt(0)}</Text>
      </View>
      <Text numberOfLines={1} style={styles.name}>{label}</Text>
      <View style={styles.status}>
        <View style={styles.statusDot} />
        <Text style={styles.statusText}>Ativo</Text>
      </View>
    </View>
  )
})

const styles = StyleSheet.create({
  create: { backgroundColor: colors.surface, borderRadius: 20, padding: 16, paddingBottom: 0, marginBottom: 16, ...shadowSoft },
  createTitle: { color: colors.ink, fontFamily: font.semibold, fontSize: typography.label.fontSize, marginBottom: 12 },
  createRow: { flexDirection: 'row', gap: 10 },
  createField: { flex: 1 },
  add: { width: 52, height: 52, minHeight: 52, paddingHorizontal: 0 },
  group: { backgroundColor: colors.surface, borderRadius: 20, paddingHorizontal: 16, paddingVertical: 4, ...shadowSoft },
  search: { marginBottom: 16 },
  skeletonRow: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 12 },
  item: { height: ROW_HEIGHT, flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 16, backgroundColor: colors.surface },
  itemFirst: { borderTopLeftRadius: 20, borderTopRightRadius: 20 },
  itemLast: { borderBottomLeftRadius: 20, borderBottomRightRadius: 20 },
  divider: { borderTopWidth: 1, borderTopColor: colors.lineSoft },
  badge: { width: 36, height: 36, borderRadius: 18, backgroundColor: colors.white, alignItems: 'center', justifyContent: 'center' },
  badgeText: { color: colors.navy, fontFamily: font.semibold, fontSize: typography.label.fontSize },
  name: { flex: 1, color: colors.ink, fontFamily: font.semibold, fontSize: typography.secondary.fontSize },
  status: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  statusDot: { width: 6, height: 6, borderRadius: 3, backgroundColor: colors.ok },
  statusText: { color: colors.okStrong, fontFamily: font.semibold, fontSize: typography.meta.fontSize },
  skeletonText: { marginLeft: 4 },
})
