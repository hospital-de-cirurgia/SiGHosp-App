import { useState } from 'react'
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { useNavigation } from '@react-navigation/native'
import type { NativeStackNavigationProp } from '@react-navigation/native-stack'
import { ChevronLeft } from 'lucide-react-native'
import { initials } from '../api/types'
import { useAuth } from '../auth/AuthProvider'
import { FadeIn, PressableScale } from '../components/motion'
import { AlertBox, PrimaryButton, Sheet, useStatusBar } from '../components/ui'
import type { ModulesStack } from '../navigation/types'
import { colors, font } from '../theme'

export function ProfileScreen() {
  const { user, logout } = useAuth()
  const navigation = useNavigation<NativeStackNavigationProp<ModulesStack>>()
  const insets = useSafeAreaInsets()
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [confirmOpen, setConfirmOpen] = useState(false)
  useStatusBar('dark')

  async function signOut() {
    if (busy) return
    setBusy(true)
    setError('')
    try {
      await logout()
    } catch (caught) {
      setConfirmOpen(false)
      setError(caught instanceof Error ? caught.message : 'Não foi possível sair.')
      setBusy(false)
    }
  }

  return (
    <>
      <ScrollView
        style={styles.page}
        contentContainerStyle={[styles.content, { paddingTop: insets.top + 8, paddingBottom: insets.bottom + 40 }]}
        showsVerticalScrollIndicator={false}
      >
        <FadeIn>
          <PressableScale accessibilityLabel="Voltar" hitSlop={10} style={styles.back} onPress={() => navigation.goBack()}>
            <ChevronLeft color={colors.navy} size={22} strokeWidth={2.25} />
            <Text style={styles.backText}>Módulos</Text>
          </PressableScale>
        </FadeIn>

        <FadeIn>
          <Text style={styles.largeTitle}>Perfil</Text>
        </FadeIn>

        <FadeIn delay={40} style={styles.identity}>
          <View style={styles.avatar}>
            <Text style={styles.avatarText}>{initials(user?.name)}</Text>
          </View>
          <Text numberOfLines={1} style={styles.name}>
            {user?.name || 'Usuário'}
          </Text>
          <Text numberOfLines={1} style={styles.email}>
            {user?.username || user?.email || '—'}
          </Text>
        </FadeIn>

        {error ? <AlertBox tone="error" message={error} /> : null}

        <FadeIn delay={120}>
          <View style={styles.group}>
            <Pressable
              accessibilityRole="button"
              disabled={busy}
              style={({ pressed }) => [styles.signOut, pressed && styles.signOutPressed]}
              onPress={() => setConfirmOpen(true)}
            >
              <Text style={styles.signOutText}>Sair da conta</Text>
            </Pressable>
          </View>
        </FadeIn>

        <Text style={styles.footer}>SIGHosp · Conta</Text>
      </ScrollView>

      <Sheet open={confirmOpen} title="Sair da conta?" onClose={() => !busy && setConfirmOpen(false)}>
        <Text style={styles.sheetText}>Você precisará entrar novamente para acessar os módulos neste aparelho.</Text>
        <View style={styles.sheetRow}>
          <View style={styles.sheetButton}>
            <PrimaryButton disabled={busy} title="Cancelar" tone="soft" onPress={() => setConfirmOpen(false)} />
          </View>
          <View style={styles.sheetButton}>
            <PrimaryButton loading={busy} title={busy ? 'Saindo…' : 'Sair'} tone="danger" onPress={() => void signOut()} />
          </View>
        </View>
      </Sheet>
    </>
  )
}

const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: colors.page },
  content: { paddingHorizontal: 20, width: '100%', maxWidth: 680, alignSelf: 'center' },
  back: { flexDirection: 'row', alignItems: 'center', alignSelf: 'flex-start', marginLeft: -6, marginBottom: 8, paddingVertical: 4, paddingRight: 8 },
  backText: { color: colors.navy, fontFamily: font.semibold, fontSize: 16, marginLeft: -2 },
  largeTitle: { color: colors.ink, fontFamily: font.extrabold, fontSize: 34, letterSpacing: -0.8, marginBottom: 20 },
  identity: { alignItems: 'center', marginBottom: 34 },
  avatar: {
    width: 92,
    height: 92,
    borderRadius: 46,
    backgroundColor: colors.navy,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 14,
    shadowColor: colors.navy,
    shadowOpacity: 0.25,
    shadowRadius: 16,
    shadowOffset: { width: 0, height: 8 },
    elevation: 4,
  },
  avatarText: { color: colors.white, fontFamily: font.bold, fontSize: 32, letterSpacing: 0.5 },
  name: { color: colors.ink, fontFamily: font.extrabold, fontSize: 22, letterSpacing: -0.4, maxWidth: '90%' },
  email: { color: colors.muted, fontFamily: font.medium, fontSize: 14, marginTop: 4, maxWidth: '90%' },
  group: { backgroundColor: colors.white, borderRadius: 14, overflow: 'hidden', marginBottom: 18 },
  signOut: { minHeight: 50, alignItems: 'center', justifyContent: 'center' },
  signOutPressed: { backgroundColor: colors.fill },
  signOutText: { color: colors.danger, fontFamily: font.semibold, fontSize: 16 },
  footer: { textAlign: 'center', color: colors.faint, fontFamily: font.medium, fontSize: 12 },
  sheetText: { color: colors.body, fontFamily: font.medium, fontSize: 14, lineHeight: 20, marginBottom: 18 },
  sheetRow: { flexDirection: 'row', gap: 10 },
  sheetButton: { flex: 1 },
})
