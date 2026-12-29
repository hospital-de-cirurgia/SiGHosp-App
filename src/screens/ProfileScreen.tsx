import { useCallback, useEffect, useState, type ReactNode } from 'react'
import { AppState, Linking, Platform, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { useFocusEffect, useNavigation } from '@react-navigation/native'
import type { NativeStackNavigationProp } from '@react-navigation/native-stack'
import * as Application from 'expo-application'
import Constants from 'expo-constants'
import * as IntentLauncher from 'expo-intent-launcher'
import { Bell, ChevronRight, Download, KeyRound, LogOut } from 'lucide-react-native'
import { api, errorText } from '../api/client'
import { initials } from '../api/types'
import { useAuth } from '../auth/AuthProvider'
import { enableDevicePush } from '../components/Inbox'
import { ConfirmationActions, ConfirmationSummary } from '../components/Confirmation'
import { AlertBox, BackButton, Sheet, useStatusBar, type Icon } from '../components/ui'
import { contentFrame, useLayout } from '../layout'
import type { ModulesStack } from '../navigation/types'
import { colors, font, radius, typography } from '../theme'

export function ProfileScreen() {
  const { user, logout } = useAuth()
  const navigation = useNavigation<NativeStackNavigationProp<ModulesStack>>()
  const insets = useSafeAreaInsets()
  const layout = useLayout()
  const frame = {
    ...contentFrame(layout),
    maxWidth: Math.min(layout.contentMax, 560) + (layout.leading ?? 0),
  }
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [confirmOpen, setConfirmOpen] = useState(false)
  const [passwordOpen, setPasswordOpen] = useState(false)
  const [sending, setSending] = useState(false)
  const [sent, setSent] = useState(false)
  const [passwordError, setPasswordError] = useState('')
  const [pushGranted, setPushGranted] = useState<boolean | null>(null)
  useStatusBar('dark')

  const displayName = user?.name || 'Usuário'
  const account = user?.username || user?.email || '—'
  const email = user?.email?.trim()
  const version = Constants.expoConfig?.version
  const whoLines = [account, user?.sector_name].filter(Boolean).join(' · ')

  const refreshPush = useCallback(async () => {
    try {
      const notifications = await import('expo-notifications')
      const { granted } = await notifications.getPermissionsAsync()
      setPushGranted(granted)
    } catch {
      setPushGranted(null)
    }
  }, [])

  useFocusEffect(
    useCallback(() => {
      void refreshPush()
    }, [refreshPush]),
  )

  useEffect(() => {
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'active') void refreshPush()
    })
    return () => sub.remove()
  }, [refreshPush])

  async function signOut() {
    if (busy) return
    setBusy(true)
    setError('')
    try {
      await logout()
    } catch (caught) {
      setConfirmOpen(false)
      setPasswordOpen(false)
      setError(caught instanceof Error ? caught.message : 'Não foi possível sair.')
      setBusy(false)
    }
  }

  async function sendResetLink() {
    if (sending || !email) return
    setSending(true)
    setPasswordError('')
    try {
      await api('/api/v1/auth/forgot-password', { method: 'POST', body: JSON.stringify({ email }) })
      setSent(true)
    } catch (caught) {
      setPasswordError(errorText(caught))
    } finally {
      setSending(false)
    }
  }

  function openPassword() {
    setSent(false)
    setPasswordError('')
    setPasswordOpen(true)
  }

  async function openAlerts() {
    try {
      const notifications = await import('expo-notifications')
      let { granted, canAskAgain } = await notifications.getPermissionsAsync()
      if (!granted && canAskAgain) {
        const next = await notifications.requestPermissionsAsync()
        granted = next.granted
      }
      if (!granted) await Linking.openSettings()
      if (granted && user?.id) void enableDevicePush(user.id).catch(() => undefined)
    } catch {
      await Linking.openSettings()
    }
    await refreshPush()
  }

  async function openInstallSettings() {
    const packageName = Application.applicationId
    if (Platform.OS === 'android' && packageName) {
      try {
        await IntentLauncher.startActivityAsync('android.settings.MANAGE_UNKNOWN_APP_SOURCES', {
          data: `package:${packageName}`,
        })
        return
      } catch {
        // Cai no ajuste geral do sistema.
      }
    }
    await Linking.openSettings()
  }

  return (
    <View style={styles.page}>
      <View style={[styles.bar, { paddingTop: insets.top + 4 }]}>
        <View style={frame}>
          <View style={styles.barRow}>
            <View style={styles.backHit}>
              <BackButton accessibilityLabel="Voltar para Módulos" onPress={() => navigation.goBack()} />
            </View>
            <Text accessibilityRole="header" style={styles.barTitle}>Perfil</Text>
          </View>
        </View>
      </View>

      <ScrollView
        contentContainerStyle={{ paddingBottom: Math.max(insets.bottom, 16) + 24 }}
        showsVerticalScrollIndicator={false}
      >
        <View style={frame}>
          <View
            accessible
            accessibilityLabel={[displayName, whoLines].filter(Boolean).join(', ')}
            style={styles.who}
          >
            <View style={[styles.avatar, layout.isTablet && styles.avatarTablet]}>
              <Text accessible={false} maxFontSizeMultiplier={1.3} style={[styles.avatarText, layout.isTablet && styles.avatarTextTablet]}>
                {initials(user?.name)}
              </Text>
            </View>
            <View style={styles.whoCopy}>
              <Text style={[styles.name, layout.isTablet && styles.nameTablet]}>{displayName}</Text>
              {whoLines ? <Text style={styles.meta}>{whoLines}</Text> : null}
            </View>
          </View>

          {error ? <View style={styles.alert}><AlertBox tone="error" message={error} /></View> : null}

          <Text style={styles.section}>Permissões do aplicativo</Text>
          <View style={styles.group}>
            <Row
              icon={Bell}
              title="Avisos neste aparelho"
              detail={pushGranted ? 'Permitidos. Os avisos aparecem na barra do sistema.' : 'Toque para permitir avisos na barra do sistema.'}
              last={Platform.OS !== 'android'}
              onPress={() => void openAlerts()}
            />
            {Platform.OS === 'android' ? (
              <Row
                icon={Download}
                title="Instalar atualizações"
                detail="Necessário para instalar versões novas neste aparelho"
                last
                onPress={() => void openInstallSettings()}
              />
            ) : null}
          </View>

          <View style={styles.group}>
            <Row
              icon={KeyRound}
              title="Alterar senha"
              detail={email ? 'Enviamos um link para o seu e-mail' : 'Conta sem e-mail. Fale com o administrador'}
              disabled={!email}
              onPress={openPassword}
            />
            <Row icon={LogOut} title="Sair da conta" detail="Encerra a sessão neste aparelho" danger last onPress={() => setConfirmOpen(true)} />
          </View>

          {version ? <Text style={styles.version}>Versão {version}</Text> : null}
        </View>
      </ScrollView>

      <Sheet
        open={passwordOpen}
        title={sent ? 'Link enviado' : 'Alterar senha'}
        onClose={() => !sending && !busy && setPasswordOpen(false)}
        footer={
          <ConfirmationActions
            busy={sending || busy}
            confirmLabel={sent ? 'Sair da conta' : 'Enviar link'}
            cancelLabel={sent ? 'Agora não' : 'Cancelar'}
            onClose={() => setPasswordOpen(false)}
            onConfirm={() => sent ? void signOut() : void sendResetLink()}
          />
        }
      >
        <View style={styles.sheetContent}>
          <ConfirmationSummary details={[{ label: 'E-mail', value: email || 'Não informado' }]} />
          <Text style={styles.sheetText}>
            {sent
              ? 'Para criar a nova senha, saia da conta e abra o link neste aparelho.'
              : 'Você receberá um link por e-mail para criar uma nova senha neste aparelho.'}
          </Text>
          {passwordError ? <AlertBox tone="error" message={passwordError} /> : null}
        </View>
      </Sheet>

      <Sheet
        open={confirmOpen}
        title="Sair da conta"
        onClose={() => !busy && setConfirmOpen(false)}
        footer={
          <ConfirmationActions busy={busy} confirmLabel="Sair" destructive
            onClose={() => setConfirmOpen(false)} onConfirm={() => void signOut()} />
        }
      >
        <View style={styles.sheetContent}>
          <ConfirmationSummary details={[{ label: 'Conta', value: account }]} />
          <Text style={styles.sheetText}>Você precisará entrar novamente para acessar os módulos neste aparelho.</Text>
        </View>
      </Sheet>
    </View>
  )
}

type RowProps = {
  icon: Icon
  title: string
  detail: string
  trailing?: ReactNode
  disabled?: boolean
  danger?: boolean
  last?: boolean
  onPress: () => void
}

function Row({ icon: Glyph, title, detail, trailing, disabled, danger, last, onPress }: RowProps) {
  const ink = danger ? colors.danger : disabled ? colors.faint : colors.ink
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${title}. ${detail}`}
      accessibilityState={{ disabled: !!disabled }}
      android_ripple={{ color: colors.navySoft }}
      disabled={disabled}
      style={({ pressed }) => [styles.row, !last && styles.rowLine, pressed && styles.rowPressed]}
      onPress={onPress}
    >
      <View style={[styles.well, danger && styles.wellDanger, disabled && styles.wellDisabled]}>
        <Glyph color={danger ? colors.danger : disabled ? colors.faint : colors.navy} size={20} strokeWidth={1.75} />
      </View>
      <View style={styles.rowCopy}>
        <Text style={[styles.rowTitle, { color: ink }]}>{title}</Text>
        <Text style={styles.rowDetail}>{detail}</Text>
      </View>
      {trailing}
      {danger ? null : <ChevronRight color={colors.faint} size={20} strokeWidth={1.5} />}
    </Pressable>
  )
}

const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: colors.fill },
  bar: { backgroundColor: colors.fill, paddingBottom: 4 },
  barRow: { flexDirection: 'row', alignItems: 'center', gap: 0 },
  backHit: { marginLeft: -12 },
  barTitle: { color: colors.ink, fontFamily: font.semibold, fontSize: typography.itemTitle.fontSize },
  who: { flexDirection: 'row', alignItems: 'center', gap: 16, paddingTop: 12, paddingBottom: 28 },
  avatar: {
    width: 72,
    height: 72,
    borderRadius: radius.pill,
    backgroundColor: colors.accent,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarTablet: { width: 80, height: 80 },
  avatarText: { color: colors.onAccent, fontFamily: font.semibold, fontSize: 24 },
  avatarTextTablet: { fontSize: 26 },
  whoCopy: { flex: 1, minWidth: 0 },
  name: { color: colors.ink, fontFamily: font.semibold, fontSize: 22, lineHeight: 28 },
  nameTablet: { fontSize: 24, lineHeight: 30 },
  meta: { color: colors.muted, fontFamily: font.medium, ...typography.secondary, marginTop: 4 },
  section: { color: colors.muted, fontFamily: font.semibold, ...typography.meta, marginBottom: 8, marginLeft: 4 },
  alert: { marginBottom: 16 },
  group: {
    backgroundColor: colors.white,
    borderRadius: radius.lg,
    marginBottom: 16,
    overflow: 'hidden',
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    minHeight: 72,
    paddingHorizontal: 16,
    paddingVertical: 12,
  },
  rowLine: { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.line },
  rowPressed: { backgroundColor: colors.fill },
  well: {
    width: 40,
    height: 40,
    borderRadius: radius.pill,
    backgroundColor: colors.navySoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  wellDanger: { backgroundColor: colors.dangerSoft },
  wellDisabled: { backgroundColor: colors.fill },
  rowCopy: { flex: 1, minWidth: 0 },
  rowTitle: { fontFamily: font.semibold, ...typography.body },
  rowDetail: { color: colors.muted, fontFamily: font.regular, ...typography.meta, marginTop: 2 },
  version: { color: colors.muted, fontFamily: font.regular, textAlign: 'center', ...typography.meta, marginTop: 8 },
  sheetContent: { paddingHorizontal: 8, paddingBottom: 16, gap: 16 },
  sheetText: { color: colors.body, fontFamily: font.regular, ...typography.secondary },
})
