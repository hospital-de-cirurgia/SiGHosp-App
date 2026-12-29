import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { AppState, Platform, Pressable, StyleSheet, Text } from 'react-native'
import { requireOptionalNativeModule } from 'expo'
import Constants from 'expo-constants'
import * as SecureStore from 'expo-secure-store'
import type { NotificationResponse } from 'expo-notifications'
import { useFocusEffect, useNavigation } from '@react-navigation/native'
import { Bell } from 'lucide-react-native'
import { api, errorText } from '../api/client'
import { listenInbox } from '../api/realtime'
import { getToken } from '../auth/token'
import { openInbox } from '../navigation/root'
import { InboxScreen, type Notice } from '../screens/InboxScreen'
import { InAppNoticeBanner, type InAppNotice } from './InAppNoticeBanner'
import { colors, font, radius } from '../theme'

type Summary = { unread: number; push_enabled: boolean }
type Page = Summary & { data: Notice[]; last_page: number }
const path = '/api/v1/notifications'
// A configuração vem do Metro, não do binário: um build sem expo-notifications também a recebe.
const android =
  Platform.OS === 'android' &&
  Constants.expoConfig?.extra?.androidPush === true &&
  requireOptionalNativeModule('ExpoPushTokenManager') != null
type InboxApi = {
  count: number
  open: () => void
  enter: () => void
  leave: () => void
  rows: Notice[]
  busy: boolean
  error: string
  hasMore: boolean
  read: (id?: number) => void
  retry: () => void
  more: () => void
}

const Inbox = createContext<InboxApi | null>(null)

// Pedir o token dispara o próprio evento de token novo: sem estas guardas o registro entra em laço.
let registering = false
let sentDeviceToken: string | null = null

/** Pede a permissão de avisos e registra o aparelho, se o push estiver disponível. */
export function enableDevicePush(userId: number) {
  return register(userId, true)
}

async function register(userId: number, ask: boolean) {
  if (registering) return false
  registering = true
  try {
    return await registerOnce(userId, ask)
  } finally {
    registering = false
  }
}

async function registerOnce(userId: number, ask: boolean) {
  const session = getToken()
  const key = 'events.push.' + userId
  if (!android || !session || (!ask && !(await SecureStore.getItemAsync(key)))) return false
  const notifications = await import('expo-notifications')
  await notifications.setNotificationChannelAsync('events', {
    name: 'Avisos do SIGHosp',
    importance: notifications.AndroidImportance.DEFAULT,
  })
  let permission = await notifications.getPermissionsAsync()
  if (!permission.granted && ask && permission.canAskAgain) permission = await notifications.requestPermissionsAsync()
  if (!permission.granted) {
    if (getToken() === session) await api('/api/v1/push-device', { method: 'DELETE', softAuth: true })
    if (ask) throw new Error('Permita os avisos do SIGHosp nas configurações do Android.')
    return false
  }
  const projectId = Constants.easConfig?.projectId ?? Constants.expoConfig?.extra?.eas?.projectId
  const device = await notifications.getDevicePushTokenAsync()
  sentDeviceToken = typeof device.data === 'string' ? device.data : null
  const { data: token } = await notifications.getExpoPushTokenAsync({ projectId, devicePushToken: device })
  if (getToken() !== session) return false
  await api('/api/v1/push-device', { method: 'PUT', body: JSON.stringify({ token }), softAuth: true })
  await SecureStore.setItemAsync(key, '1')
  return true
}

export function InboxProvider({ userId, children }: { userId: number; children: ReactNode }) {
  const [count, setCount] = useState(0)
  const [pushAvailable, setPushAvailable] = useState(false)
  const [open, setOpen] = useState(false)
  const [busy, setBusy] = useState(false)
  const [rows, setRows] = useState<Notice[]>([])
  const [next, setNext] = useState(0)
  const [error, setError] = useState('')
  const [bannerQueue, setBannerQueue] = useState<InAppNotice[]>([])
  const openRef = useRef(open)
  const seenKeysRef = useRef<Set<string>>(new Set())
  const highestIdRef = useRef<number | null>(null)

  useEffect(() => {
    openRef.current = open
  }, [open])

  const enqueueBanner = useCallback((notice: InAppNotice) => {
    if (openRef.current || AppState.currentState !== 'active') return
    if (seenKeysRef.current.has(notice.key)) return
    seenKeysRef.current.add(notice.key)
    if (seenKeysRef.current.size > 50) {
      const oldest = seenKeysRef.current.values().next().value
      if (oldest) seenKeysRef.current.delete(oldest)
    }
    setBannerQueue(old => (old.some(item => item.key === notice.key) ? old : [...old, notice]))
  }, [])

  const dismissBanner = useCallback(() => {
    setBannerQueue(old => old.slice(1))
  }, [])

  const load = useCallback(async (page = 1) => {
    setBusy(true)
    setError('')
    try {
      const result = await api<Page>(path + '?page=' + page)
      setRows(old => page === 1 ? result.data : [...old, ...result.data.filter(n => !old.some(o => n.id === o.id))])
      setCount(result.unread)
      setPushAvailable(result.push_enabled)
      setNext(page < result.last_page ? page + 1 : 0)
      if (page === 1 && result.data.length) {
        const maxId = Math.max(...result.data.map(n => n.id))
        if (highestIdRef.current === null || maxId > highestIdRef.current) {
          highestIdRef.current = maxId
        }
      }
    } catch (err) {
      setError(errorText(err))
    } finally {
      setBusy(false)
    }
  }, [])

  // Com a central aberta: avisos novos entram no topo sem esqueleto e sem perder as páginas já carregadas.
  const refresh = useCallback(async (announceNew = false) => {
    const result = await api<Page>(path + '?page=1', { softAuth: true })
    setRows(old => [...result.data, ...old.filter(o => !result.data.some(n => n.id === o.id))])
    setCount(result.unread)
    setPushAvailable(result.push_enabled)
    if (!result.data.length) return
    const prevMax = highestIdRef.current
    const maxId = Math.max(...result.data.map(n => n.id))
    highestIdRef.current = prevMax === null ? maxId : Math.max(prevMax, maxId)
    if (announceNew && prevMax !== null && !openRef.current) {
      const fresh = result.data
        .filter(item => item.id > prevMax && !item.read_at)
        .sort((a, b) => a.id - b.id)
      fresh.forEach(item => {
        enqueueBanner({
          key: `notice-${item.id}`,
          title: item.title,
          body: item.body,
          code: item.code,
          type: item.type,
        })
      })
    }
  }, [enqueueBanner])

  const enter = useCallback(() => {
    setOpen(true)
    void load()
  }, [load])

  const leave = useCallback(() => {
    setOpen(false)
  }, [])

  const show = useCallback(() => {
    openInbox()
  }, [])

  useEffect(() => {
    let active = true
    const subscriptions: { remove: () => void }[] = []
    async function sync(announceNew = false) {
      if (AppState.currentState !== 'active') return
      try {
        if (openRef.current || announceNew || highestIdRef.current === null) {
          await refresh(announceNew)
          return
        }
        const summary = await api<Summary>(path + '/unread', { softAuth: true })
        if (!active) return
        setCount(summary.unread)
        setPushAvailable(summary.push_enabled)
      } catch {
        // A contagem pode ficar indisponível sem bloquear os outros módulos.
      }
    }
    const receive = (response: NotificationResponse | null) => {
      if (active && response?.notification.request.content.data?.screen === 'inbox') {
        show()
        void import('expo-notifications').then(n => n.clearLastNotificationResponse()).catch(() => undefined)
      }
    }
    if (android) {
      void import('expo-notifications').then(n => {
        if (!active) return
        // Em primeiro plano usamos o banner in-app para não duplicar com o banner do sistema.
        n.setNotificationHandler({
          handleNotification: async () => {
            const foreground = AppState.currentState === 'active'
            return {
              shouldShowBanner: !foreground,
              shouldShowList: !foreground,
              shouldPlaySound: !foreground,
              shouldSetBadge: false,
            }
          },
        })
        subscriptions.push(n.addNotificationResponseReceivedListener(receive))
        // Sempre busca o aviso real na API para evitar duplicata (push + Reverb)
        // e exibir o título/texto completo mesmo quando o push traz mensagem genérica.
        subscriptions.push(n.addNotificationReceivedListener(() => {
          void sync(true)
        }))
        subscriptions.push(n.addPushTokenListener(changed => {
          if (registering || changed.data === sentDeviceToken) return
          void register(userId, false).catch(() => undefined)
        }))
        receive(n.getLastNotificationResponse())
      }).catch(() => undefined)
    }
    void sync(false)
    const timer = setInterval(() => void sync(false), 60000)
    const stopRealtime = listenInbox(userId, {
      onSignal: () => void sync(true),
      onRecovered: () => void sync(false),
    })
    subscriptions.push({ remove: stopRealtime })
    subscriptions.push(AppState.addEventListener('change', state => { if (state === 'active') void sync(false) }))
    return () => {
      active = false
      clearInterval(timer)
      subscriptions.forEach(subscription => subscription.remove())
    }
  }, [enqueueBanner, refresh, show, userId])

  // Sem chave na central: o push é registrado sozinho e se desliga nas configurações do Android.
  useEffect(() => {
    if (!android || !pushAvailable) return
    const asked = 'events.push.asked.' + userId
    void SecureStore.getItemAsync(asked).then(async done => {
      try {
        await register(userId, !done)
      } catch {
        // Sem permissão ou sem token: a caixa de entrada segue funcionando.
      } finally {
        if (!done) await SecureStore.setItemAsync(asked, '1')
      }
    }).catch(() => undefined)
  }, [pushAvailable, userId])

  const read = useCallback(async (id?: number) => {
    try {
      const result = await api<Summary>(path + (id ? '/' + id + '/read' : '/read-all'), {
        method: 'PUT', body: id ? undefined : JSON.stringify({ through: rows[0]?.id }),
      })
      setCount(result.unread)
      setRows(old => old.map(n => (!id || n.id === id) ? { ...n, read_at: 'read' } : n))
    } catch (err) {
      setError(errorText(err))
    }
  }, [rows])

  const retry = useCallback(() => { void load() }, [load])
  const more = useCallback(() => { void load(next) }, [load, next])

  const value = useMemo<InboxApi>(() => ({
    count,
    open: show,
    enter,
    leave,
    rows,
    busy,
    error,
    hasMore: next > 0,
    read: id => void read(id),
    retry,
    more,
  }), [busy, count, enter, error, leave, more, next, read, retry, rows, show])

  return (
    <Inbox.Provider value={value}>
      {children}
      <InAppNoticeBanner
        notice={bannerQueue[0] ?? null}
        onDismiss={dismissBanner}
        onOpen={show}
      />
    </Inbox.Provider>
  )
}

/** Rota da pilha autenticada: gesto de voltar da plataforma e seta iguais. */
export function InboxRoute() {
  const navigation = useNavigation()
  const inbox = useInbox()
  const enter = inbox?.enter
  const leave = inbox?.leave
  useFocusEffect(useCallback(() => {
    enter?.()
    return () => leave?.()
  }, [enter, leave]))
  if (!inbox) return null
  return (
    <InboxScreen
      unread={inbox.count}
      rows={inbox.rows}
      busy={inbox.busy}
      error={inbox.error}
      hasMore={inbox.hasMore}
      onClose={() => navigation.goBack()}
      onRead={inbox.read}
      onRetry={inbox.retry}
      onMore={inbox.more}
    />
  )
}

/** Contagem e abertura da central, para entradas que não são o sino. */
export function useInbox() {
  return useContext(Inbox)
}

export function InboxBell() {
  const inbox = useContext(Inbox)
  if (!inbox) return null
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={inbox.count === 0 ? 'Avisos' : inbox.count === 1 ? 'Avisos, 1 aviso não lido' : `Avisos, ${inbox.count} avisos não lidos`}
      onPress={() => inbox.open()}
      style={({ pressed }) => [styles.bell, pressed && styles.pressed]}
    >
      <Bell color={colors.onDark} size={22} />
      {inbox.count > 0 && <Text style={styles.badge}>{inbox.count > 99 ? '99+' : inbox.count}</Text>}
    </Pressable>
  )
}

const styles = StyleSheet.create({
  bell: { width: 48, height: 48, alignItems: 'center', justifyContent: 'center', borderRadius: radius.lg },
  pressed: { backgroundColor: colors.darkLiftStrong },
  badge: { position: 'absolute', top: 1, right: 0, overflow: 'hidden', backgroundColor: colors.accentOnDark, color: colors.onAccentOnDark, textAlign: 'center', minWidth: 20, paddingHorizontal: 4, fontFamily: font.semibold, fontSize: 12, borderRadius: 12 },
})
