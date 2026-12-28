import { useState } from 'react'
import { ScrollView, StyleSheet, Text, View } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { useNavigation } from '@react-navigation/native'
import type { NativeStackNavigationProp } from '@react-navigation/native-stack'
import { ChevronLeft, Clock3, LockKeyhole, WifiOff } from 'lucide-react-native'
import { initials } from '../api/types'
import { useAuth } from '../auth/AuthProvider'
import { ErrorFeedback } from '../components/ErrorFeedback'
import { FadeIn, PressableScale } from '../components/motion'
import { AlertBox, PrimaryButton, Sheet, useStatusBar } from '../components/ui'
import { contentFrame, useLayout } from '../layout'
import { moduleLook } from '../modules/catalog'
import type { ModulesStack } from '../navigation/types'
import { colors, font, typography } from '../theme'

const listNotices = {
  connection: {
    title: 'Não foi possível conectar',
    message: 'Verifique sua conexão para carregar os módulos.',
    icon: WifiOff,
  },
  forbidden: {
    title: 'Acesso aos módulos negado',
    message: 'Peça ao administrador para verificar suas permissões.',
    icon: LockKeyhole,
  },
  rateLimit: {
    title: 'Muitas tentativas',
    message: 'Aguarde um pouco antes de atualizar a lista.',
    icon: Clock3,
  },
  unavailable: {
    title: 'Não foi possível carregar os módulos',
    message: 'Tente novamente em alguns instantes.',
  },
}

export function ProfileScreen() {
  const { user, modules, modulesError, reloadModules, logout } = useAuth()
  const navigation = useNavigation<NativeStackNavigationProp<ModulesStack>>()
  const insets = useSafeAreaInsets()
  const layout = useLayout()
  const frame = {
    ...contentFrame(layout),
    maxWidth: Math.min(layout.contentMax, 640) + (layout.leading ?? 0),
  }
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [retrying, setRetrying] = useState(false)
  const [confirmOpen, setConfirmOpen] = useState(false)
  useStatusBar('dark')

  const displayName = user?.name || 'Usuário'
  const account = user?.username || user?.email || '—'
  const titleSize = layout.isTablet ? 34 : 30
  const stackAccess = !layout.isTablet || layout.fontScale >= 1.2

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

  async function retryModules() {
    if (retrying) return
    setRetrying(true)
    try {
      await reloadModules()
    } finally {
      setRetrying(false)
    }
  }

  return (
    <>
      <ScrollView
        style={styles.page}
        contentContainerStyle={{ paddingTop: insets.top + 8, paddingBottom: insets.bottom + 32 }}
        showsVerticalScrollIndicator={false}
      >
        <FadeIn>
          <View style={frame}>
            <PressableScale
              accessibilityLabel="Voltar para Módulos"
              accessibilityRole="button"
              hitSlop={10}
              style={styles.back}
              onPress={() => navigation.goBack()}
            >
              <ChevronLeft color={colors.navy} size={22} strokeWidth={2.25} />
              <Text style={styles.backText}>Módulos</Text>
            </PressableScale>
            <Text accessibilityRole="header" style={[styles.title, { fontSize: titleSize }]}>
              Perfil
            </Text>
          </View>

          {error ? (
            <View style={[frame, styles.alert]}>
              <AlertBox tone="error" message={error} />
            </View>
          ) : null}

          <View style={styles.band}>
            <View style={frame}>
              <Text style={styles.label}>Conta</Text>
              <View accessible accessibilityLabel={[displayName, account, user?.sector_name].filter(Boolean).join(', ')} style={styles.who}>
                <View style={styles.avatar}>
                  <Text accessible={false} style={styles.avatarText}>
                    {initials(user?.name)}
                  </Text>
                </View>
                <View style={styles.whoCopy}>
                  <Text style={[styles.name, layout.isTablet && styles.nameTablet]}>{displayName}</Text>
                  <Text style={styles.user}>{account}</Text>
                  {user?.sector_name && <Text style={styles.user}>{user.sector_name}</Text>}
                </View>
              </View>
            </View>
          </View>

          <View style={styles.band}>
            <View style={frame}>
              <Text style={styles.label}>Acesso</Text>
              {modulesError ? (
                <View style={styles.notice}>
                  <ErrorFeedback key={modulesError} {...listNotices[modulesError]} />
                  <PrimaryButton
                    disabled={retrying}
                    loading={retrying}
                    title={retrying ? 'Atualizando…' : 'Tentar novamente'}
                    tone="soft"
                    onPress={() => void retryModules()}
                  />
                </View>
              ) : null}
              {modules.length ? (
                modules.map((module, index) => {
                  const look = moduleLook(module.id, module.icon)
                  const blurb = module.description?.trim() || look.blurb
                  return (
                    <View
                      key={module.id}
                      accessible
                      accessibilityLabel={`${module.name}. ${blurb}`}
                      style={[styles.row, stackAccess && styles.rowStack, index === modules.length - 1 && styles.rowLast]}
                    >
                      <Text style={[styles.moduleName, stackAccess && styles.moduleNameStack]}>{module.name}</Text>
                      <Text style={[styles.moduleBlurb, stackAccess && styles.moduleBlurbStack]}>{blurb}</Text>
                    </View>
                  )
                })
              ) : modulesError ? null : (
                <View>
                  <Text style={styles.empty}>Nenhum módulo liberado nesta conta.</Text>
                  <Text style={styles.emptyHint}>Peça ao administrador para liberar o acesso.</Text>
                </View>
              )}
            </View>
          </View>

          <View style={styles.band}>
            <View style={frame}>
              <Text style={styles.label}>Sessão</Text>
              <PressableScale
                accessibilityRole="button"
                accessibilityState={{ disabled: busy }}
                disabled={busy}
                style={styles.signOut}
                onPress={() => setConfirmOpen(true)}
              >
                <Text style={styles.signOutText}>Sair da conta</Text>
              </PressableScale>
            </View>
          </View>
        </FadeIn>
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
  back: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    minHeight: 48,
    marginLeft: -6,
    paddingRight: 8,
  },
  backText: { color: colors.navy, fontFamily: font.semibold, fontSize: typography.body.fontSize, marginLeft: -2 },
  title: { color: colors.ink, fontFamily: font.extrabold, letterSpacing: -0.6, marginBottom: 16 },
  alert: { marginBottom: 8 },
  band: { borderTopWidth: 1, borderTopColor: colors.line, paddingVertical: 20 },
  label: {
    color: colors.muted,
    fontFamily: font.bold,
    ...typography.meta,
    letterSpacing: 0.3,
    marginBottom: 12,
  },
  who: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  avatar: {
    width: 52,
    height: 52,
    borderRadius: 26,
    backgroundColor: colors.accent,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarText: { color: colors.onAccent, fontFamily: font.bold, fontSize: 16 },
  whoCopy: { flex: 1, minWidth: 0 },
  name: { color: colors.ink, fontFamily: font.extrabold, fontSize: 20, letterSpacing: -0.3 },
  nameTablet: { fontSize: 22 },
  user: { color: colors.muted, fontFamily: font.medium, ...typography.secondary, marginTop: 2 },
  row: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    gap: 16,
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: colors.line,
  },
  rowStack: { flexDirection: 'column', alignItems: 'stretch', gap: 2, paddingVertical: 12 },
  rowLast: { borderBottomWidth: 0, paddingBottom: 0 },
  moduleName: {
    color: colors.ink,
    fontFamily: font.bold,
    fontSize: typography.body.fontSize,
    flexShrink: 1,
    maxWidth: '46%',
  },
  moduleNameStack: { maxWidth: '100%' },
  moduleBlurb: {
    flex: 1,
    color: colors.muted,
    fontFamily: font.medium,
    ...typography.secondary,
    textAlign: 'right',
  },
  moduleBlurbStack: { flex: 0, textAlign: 'left' },
  empty: { color: colors.ink, fontFamily: font.semibold, ...typography.secondary },
  emptyHint: { color: colors.muted, fontFamily: font.medium, ...typography.secondary, marginTop: 4 },
  notice: { marginBottom: 8, gap: 4 },
  signOut: { minHeight: 48, justifyContent: 'center', alignSelf: 'flex-start', paddingRight: 12 },
  signOutText: { color: colors.danger, fontFamily: font.semibold, fontSize: typography.body.fontSize },
  sheetText: { color: colors.body, fontFamily: font.medium, ...typography.secondary, marginBottom: 18 },
  sheetRow: { flexDirection: 'row', gap: 10 },
  sheetButton: { flex: 1 },
})
