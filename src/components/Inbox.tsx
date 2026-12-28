import { createContext, useCallback, useContext, useEffect, useRef, useState, type ComponentRef, type ReactNode } from 'react'
import { AppState, Dimensions, Platform, Pressable, StyleSheet, Text, View } from 'react-native'
import Constants from 'expo-constants'
import * as SecureStore from 'expo-secure-store'
import type { NotificationResponse } from 'expo-notifications'
import { Bell } from 'lucide-react-native'
import { api, errorText } from '../api/client'
import { getToken } from '../auth/token'
import { colors, font, radius } from '../theme'
import { InboxDropdown, type Anchor, type Notice } from './InboxDropdown'

type Summary = { unread: number; push_enabled: boolean }
type Page = Summary & { data: Notice[]; last_page: number }
const path = '/api/v1/notifications'
const android = Platform.OS === 'android' && Constants.expoConfig?.extra?.androidPush === true
const Inbox = createContext<{ count: number; open: (anchor?: Anchor) => void } | null>(null)

async function register(userId: number, ask: boolean) {
  const session = getToken()
  const key = 'events.push.' + userId
  if (!android || !session || (!ask && !(await SecureStore.getItemAsync(key)))) return false
  const notifications = await import('expo-notifications')
  await notifications.setNotificationChannelAsync('events', {
    name: 'Comunicados do SIGHosp',
    importance: notifications.AndroidImportance.DEFAULT,
  })
  let permission = await notifications.getPermissionsAsync()
  if (!permission.granted && ask && permission.canAskAgain) permission = await notifications.requestPermissionsAsync()
  if (!permission.granted) {
    if (getToken() === session) await api('/api/v1/push-device', { method: 'DELETE', softAuth: true })
    if (ask) throw new Error('Permita as notificações do SIGHosp nas configurações do Android.')
    return false
  }
  const projectId = Constants.easConfig?.projectId ?? Constants.expoConfig?.extra?.eas?.projectId
  const { data: token } = await notifications.getExpoPushTokenAsync({ projectId })
  if (getToken() !== session) return false
  await api('/api/v1/push-device', { method: 'PUT', body: JSON.stringify({ token }), softAuth: true })
  await SecureStore.setItemAsync(key, '1')
  return true
}

export function InboxProvider({ userId, children }: { userId: number; children: ReactNode }) {
  const [count, setCount] = useState(0)
  const [pushAvailable, setPushAvailable] = useState(false)
  const [enabled, setEnabled] = useState(false)
  const [open, setOpen] = useState(false)
  const [anchor, setAnchor] = useState<Anchor>()
  const [busy, setBusy] = useState(false)
  const [rows, setRows] = useState<Notice[]>([])
  const [next, setNext] = useState(0)
  const [error, setError] = useState('')

  const load = useCallback(async (page = 1) => {
    setBusy(true)
    setError('')
    try {
      const result = await api<Page>(path + '?page=' + page)
      setRows(old => page === 1 ? result.data : [...old, ...result.data.filter(n => !old.some(o => n.id === o.id))])
      setCount(result.unread)
      setPushAvailable(result.push_enabled)
      setNext(page < result.last_page ? page + 1 : 0)
    } catch (err) {
      setError(errorText(err))
    } finally {
      setBusy(false)
    }
  }, [])

  const show = useCallback((from?: Anchor) => {
    setAnchor(from)
    setOpen(true)
    void load()
  }, [load])

  useEffect(() => {
    let active = true
    const subscriptions: { remove: () => void }[] = []
    async function sync() {
      if (AppState.currentState !== 'active') return
      try {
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
        // Sem handler, o Android não exibe o push com o app aberto.
        n.setNotificationHandler({
          handleNotification: async () => ({ shouldShowBanner: true, shouldShowList: true, shouldPlaySound: false, shouldSetBadge: false }),
        })
        subscriptions.push(n.addNotificationResponseReceivedListener(receive))
        subscriptions.push(n.addNotificationReceivedListener(() => void sync()))
        subscriptions.push(n.addPushTokenListener(() => {
          void register(userId, false).then(setEnabled).catch(() => setEnabled(false))
        }))
        receive(n.getLastNotificationResponse())
      }).catch(() => setEnabled(false))
    }
    void sync()
    const timer = setInterval(sync, 90000)
    subscriptions.push(AppState.addEventListener('change', state => { if (state === 'active') void sync() }))
    return () => {
      active = false
      clearInterval(timer)
      subscriptions.forEach(subscription => subscription.remove())
    }
  }, [show, userId])

  useEffect(() => {
    if (!android || !pushAvailable) return
    const asked = 'events.push.asked.' + userId
    void SecureStore.getItemAsync(asked).then(async done => {
      try {
        setEnabled(await register(userId, !done))
      } catch {
        setEnabled(false)
      } finally {
        if (!done) await SecureStore.setItemAsync(asked, '1')
      }
    }).catch(() => setEnabled(false))
  }, [pushAvailable, userId])

  async function togglePush() {
    setBusy(true)
    setError('')
    try {
      if (enabled) {
        await api('/api/v1/push-device', { method: 'DELETE' })
        await SecureStore.deleteItemAsync('events.push.' + userId)
        setEnabled(false)
      } else {
        setEnabled(await register(userId, true))
      }
    } catch (err) {
      setError(errorText(err))
    } finally {
      setBusy(false)
    }
  }

  async function mark(id?: number) {
    try {
      const result = await api<Summary>(path + (id ? '/' + id + '/read' : '/read-all'), {
        method: 'PUT', body: id ? undefined : JSON.stringify({ through: rows[0]?.id }),
      })
      setCount(result.unread)
      setRows(old => old.map(n => (!id || n.id === id) ? { ...n, read_at: 'read' } : n))
    } catch (err) {
      setError(errorText(err))
    }
  }

  return (
    <Inbox.Provider value={{ count, open: show }}>
      {children}
      <InboxDropdown
        open={open}
        anchor={anchor}
        unread={count}
        rows={rows}
        busy={busy}
        error={error}
        hasMore={next > 0}
        push={android && pushAvailable ? { enabled, toggle: () => void togglePush() } : undefined}
        onClose={() => setOpen(false)}
        onRead={id => void mark(id)}
        onRetry={() => void load()}
        onMore={() => void load(next)}
      />
    </Inbox.Provider>
  )
}

export function InboxBell() {
  const inbox = useContext(Inbox)
  const ref = useRef<ComponentRef<typeof View>>(null)
  if (!inbox) return null
  return (
    <View ref={ref} collapsable={false}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={'Notificações, ' + inbox.count + ' não lidas'}
        onPress={() => ref.current?.measureInWindow((x, y, width, height) => inbox.open({ x, y, width, height, windowWidth: Dimensions.get('window').width }))}
        style={({ pressed }) => [styles.bell, pressed && styles.pressed]}
      >
        <Bell color={colors.onDark} size={22} />
        {inbox.count > 0 && <Text style={styles.badge}>{inbox.count > 99 ? '99+' : inbox.count}</Text>}
      </Pressable>
    </View>
  )
}

const styles = StyleSheet.create({
  bell: { width: 48, height: 48, alignItems: 'center', justifyContent: 'center', borderRadius: radius.lg },
  pressed: { backgroundColor: colors.darkLiftStrong },
  badge: { position: 'absolute', top: 1, right: 0, overflow: 'hidden', backgroundColor: colors.accent, color: colors.onAccent, textAlign: 'center', minWidth: 20, paddingHorizontal: 4, fontFamily: font.bold, fontSize: 12, borderRadius: 12 },
})
