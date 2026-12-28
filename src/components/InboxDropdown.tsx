import { useEffect, useState } from 'react'
import { Animated, Easing, Modal, Pressable, ScrollView, StyleSheet, Text, View, useWindowDimensions } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { BellOff, CheckCheck, ChevronDown, ChevronUp } from 'lucide-react-native'
import { colors, font, motion, radius, shadowStrong, typography } from '../theme'
import { Skeleton, Toggle, useReduceMotion } from './motion'

export type Notice = {
  id: number
  type: string
  title: string
  body: string
  published_at: string
  month: string | null
  read_at: string | null
}

/** Posição do sino na janela; o dropdown se alinha a ele. */
export type Anchor = { x: number; y: number; width: number; height: number; windowWidth: number }

type Props = {
  open: boolean
  anchor?: Anchor
  unread: number
  rows: Notice[]
  busy: boolean
  error: string
  hasMore: boolean
  push?: { enabled: boolean; toggle: () => void }
  onClose: () => void
  onRead: (id?: number) => void
  onRetry: () => void
  onMore: () => void
}

function when(value: string) {
  const date = new Date(value)
  const today = new Date()
  const days = Math.round((new Date(today.toDateString()).getTime() - new Date(date.toDateString()).getTime()) / 86400000)
  const time = date.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })
  if (days === 0) return 'Hoje, ' + time
  if (days === 1) return 'Ontem, ' + time
  return date.toLocaleDateString('pt-BR', { day: '2-digit', month: 'short', year: date.getFullYear() === today.getFullYear() ? undefined : 'numeric' })
}

export function InboxDropdown({ open, anchor, unread, rows, busy, error, hasMore, push, onClose, onRead, onRetry, onMore }: Props) {
  const { width, height } = useWindowDimensions()
  const insets = useSafeAreaInsets()
  const reduce = useReduceMotion()
  const [mounted, setMounted] = useState(open)
  const [progress] = useState(() => new Animated.Value(0))
  const [expanded, setExpanded] = useState<number>()

  if (open && !mounted) {
    setMounted(true)
    setExpanded(undefined)
  }

  useEffect(() => {
    if (!mounted) return
    Animated.timing(progress, {
      toValue: open ? 1 : 0,
      duration: reduce ? 0 : open ? 200 : 120,
      easing: open ? Easing.bezier(0.16, 1, 0.3, 1) : Easing.in(Easing.cubic),
      useNativeDriver: motion.native,
    }).start(({ finished }) => {
      if (finished && !open) setMounted(false)
    })
  }, [mounted, open, progress, reduce])

  if (!mounted) return null

  // Girar a tela invalida a medida do sino: o painel vai para o canto superior direito.
  const bell = anchor?.windowWidth === width ? anchor : undefined
  const phone = width < 560
  const top = bell ? bell.y + bell.height + 6 : insets.top + 72
  const right = phone ? 12 : Math.max(12, bell ? width - bell.x - bell.width - 8 : 16)
  const panelWidth = phone ? width - 24 : 400

  return (
    <Modal
      transparent
      statusBarTranslucent
      navigationBarTranslucent
      animationType="none"
      supportedOrientations={['portrait', 'landscape']}
      onRequestClose={onClose}
    >
      <Pressable accessibilityLabel="Fechar notificações" style={StyleSheet.absoluteFill} onPress={onClose} />
      <Animated.View
        accessibilityViewIsModal
        style={[
          styles.panel,
          { top, right, width: panelWidth, maxHeight: Math.min(600, height - top - insets.bottom - 12), opacity: progress },
          !reduce && {
            transformOrigin: 'top right',
            transform: [
              { translateY: progress.interpolate({ inputRange: [0, 1], outputRange: [-8, 0] }) },
              { scale: progress.interpolate({ inputRange: [0, 1], outputRange: [0.96, 1] }) },
            ],
          },
        ]}
      >
        <View style={styles.header}>
          <View style={styles.heading}>
            <Text accessibilityRole="header" style={styles.title}>Notificações</Text>
            <Text style={styles.meta}>{unread > 0 ? `${unread} ${unread === 1 ? 'não lida' : 'não lidas'}` : 'Tudo em dia'}</Text>
          </View>
          {unread > 0 && rows.length > 0 ? (
            <Pressable accessibilityRole="button" disabled={busy} onPress={() => onRead()} style={({ pressed }) => [styles.action, pressed && styles.pressed]}>
              <CheckCheck size={17} color={colors.navy} />
              <Text style={styles.actionText}>Marcar todas como lidas</Text>
            </Pressable>
          ) : null}
        </View>

        <ScrollView style={styles.list} bounces={false}>
          {error ? (
            <View style={styles.error}>
              <Text accessibilityRole="alert" style={styles.errorText}>{error}</Text>
              <Pressable accessibilityRole="button" onPress={onRetry} style={styles.retry}>
                <Text style={styles.actionText}>Tentar novamente</Text>
              </Pressable>
            </View>
          ) : null}

          {busy && !rows.length ? (
            <View accessibilityLabel="Buscando avisos">
              {[0, 1, 2].map(i => (
                <View key={i} style={[styles.skeleton, i > 0 && styles.divided]}>
                  <Skeleton width="38%" height={11} />
                  <Skeleton width="80%" height={14} />
                </View>
              ))}
            </View>
          ) : null}

          {!busy && !error && !rows.length ? (
            <View style={styles.empty}>
              <BellOff size={24} color={colors.muted} />
              <Text style={styles.emptyText}>Você ainda não recebeu avisos.</Text>
            </View>
          ) : null}

          {rows.map((item, index) => {
            const visible = expanded === item.id
            const unreadItem = !item.read_at
            const Arrow = visible ? ChevronUp : ChevronDown
            return (
              <View key={item.id} style={[index > 0 && styles.divided, unreadItem && styles.unreadRow]}>
                <Pressable
                  accessibilityRole="button"
                  accessibilityState={{ expanded: visible }}
                  accessibilityHint={unreadItem ? 'Não lida' : undefined}
                  style={({ pressed }) => [styles.item, pressed && styles.pressed]}
                  onPress={() => {
                    setExpanded(visible ? undefined : item.id)
                    if (!visible && unreadItem) onRead(item.id)
                  }}
                >
                  <View style={[styles.dot, unreadItem && styles.dotUnread]} />
                  <View style={styles.heading}>
                    <Text numberOfLines={1} style={styles.meta}>{item.type} · {when(item.published_at)}</Text>
                    <Text numberOfLines={visible ? undefined : 2} style={[styles.itemTitle, unreadItem && styles.itemTitleUnread]}>{item.title}</Text>
                  </View>
                  <Arrow size={18} color={colors.muted} />
                </Pressable>
                {visible ? (
                  <View style={styles.body}>
                    {item.month ? <Text style={styles.meta}>Competência {item.month.split('-').reverse().join('/')}</Text> : null}
                    <Text selectable style={styles.bodyText}>{item.body}</Text>
                  </View>
                ) : null}
              </View>
            )
          })}

          {hasMore && rows.length ? (
            <Pressable accessibilityRole="button" disabled={busy} onPress={onMore} style={({ pressed }) => [styles.more, styles.divided, pressed && styles.pressed]}>
              <Text style={styles.actionText}>{busy ? 'Buscando avisos…' : 'Carregar mais'}</Text>
            </Pressable>
          ) : null}
        </ScrollView>

        {push ? (
          <View style={styles.footer}>
            <Text style={styles.footerText}>Push neste aparelho</Text>
            <Toggle label="Push neste aparelho" value={push.enabled} disabled={busy} onChange={push.toggle} />
          </View>
        ) : null}
      </Animated.View>
    </Modal>
  )
}

const styles = StyleSheet.create({
  panel: { position: 'absolute', overflow: 'hidden', backgroundColor: colors.white, borderColor: colors.line, borderWidth: 1, borderRadius: radius.md, ...shadowStrong, elevation: 12 },
  header: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 8, paddingLeft: 18, paddingRight: 8, paddingVertical: 10, borderBottomWidth: 1, borderBottomColor: colors.line },
  heading: { flexShrink: 1, flexGrow: 1, gap: 2 },
  title: { color: colors.ink, fontFamily: font.bold, ...typography.section },
  meta: { color: colors.muted, fontFamily: font.semibold, ...typography.meta },
  action: { minHeight: 48, flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 10, borderRadius: radius.sm },
  actionText: { color: colors.navy, fontFamily: font.bold, ...typography.label },
  pressed: { backgroundColor: colors.navySoft },
  list: { flexGrow: 0, flexShrink: 1 },
  divided: { borderTopWidth: 1, borderTopColor: colors.line },
  unreadRow: { backgroundColor: colors.navyMist },
  item: { minHeight: 64, flexDirection: 'row', alignItems: 'flex-start', gap: 12, paddingHorizontal: 14, paddingVertical: 12 },
  dot: { width: 8, height: 8, borderRadius: 4, marginTop: 6 },
  dotUnread: { backgroundColor: colors.navy },
  itemTitle: { color: colors.body, fontFamily: font.medium, ...typography.secondary },
  itemTitleUnread: { color: colors.ink, fontFamily: font.bold },
  body: { gap: 8, paddingLeft: 34, paddingRight: 18, paddingBottom: 16 },
  bodyText: { color: colors.body, fontFamily: font.regular, ...typography.secondary },
  more: { minHeight: 48, alignItems: 'center', justifyContent: 'center' },
  skeleton: { gap: 8, paddingLeft: 34, paddingRight: 18, paddingVertical: 16 },
  empty: { alignItems: 'center', gap: 10, paddingHorizontal: 24, paddingVertical: 36 },
  emptyText: { color: colors.body, fontFamily: font.semibold, textAlign: 'center', ...typography.secondary },
  error: { margin: 10, padding: 12, gap: 4, borderRadius: radius.sm, backgroundColor: colors.dangerSoft },
  errorText: { color: colors.danger, fontFamily: font.semibold, ...typography.label },
  retry: { minHeight: 48, justifyContent: 'center', alignSelf: 'flex-start' },
  footer: { minHeight: 56, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12, paddingHorizontal: 18, borderTopWidth: 1, borderTopColor: colors.line, backgroundColor: colors.surface },
  footerText: { flexShrink: 1, color: colors.ink, fontFamily: font.semibold, ...typography.label },
})
