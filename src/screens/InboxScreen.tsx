import { useMemo, useState } from 'react'
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { BarChart3, Bell, CheckCheck, Download, Megaphone } from 'lucide-react-native'
import emptyBellAnimation from '../../assets/animations/notification-bell-empty.json'
import { FadeIn, PressableScale, Skeleton } from '../components/motion'
import { PullRefreshControl } from '../components/PullRefreshIndicator'
import { AlertBox, BackButton, EmptyState, PrimaryButton, useStatusBar, type Icon } from '../components/ui'
import { contentFrame, useLayout } from '../layout'
import { colors, font, radius, shadowSoft, typography } from '../theme'

export type Notice = {
  id: number
  type: string
  code?: string | null
  title: string
  body: string
  published_at: string
  month: string | null
  read_at: string | null
}

type Props = {
  unread: number
  rows: Notice[]
  busy: boolean
  error: string
  hasMore: boolean
  onClose: () => void
  onRead: (id?: number) => void
  onRetry: () => void
  onMore: () => void
}

type NoticeStyle = { icon: Icon; bg: string; color: string }

function dayLabel(value: string) {
  const date = new Date(value)
  const today = new Date()
  const days = Math.round((new Date(today.toDateString()).getTime() - new Date(date.toDateString()).getTime()) / 86400000)
  if (days === 0) return 'Hoje'
  if (days === 1) return 'Ontem'
  return date.toLocaleDateString('pt-BR', {
    day: '2-digit',
    month: 'short',
    year: date.getFullYear() === today.getFullYear() ? undefined : 'numeric',
  })
}

function clock(value: string) {
  return new Date(value).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })
}

function noticeStyle(item: Notice): NoticeStyle {
  const code = item.code ?? ''
  if (code.startsWith('dashboards.')) {
    return { icon: BarChart3, bg: colors.accentSoft, color: colors.accent }
  }
  if (code.startsWith('system.update')) {
    return { icon: Download, bg: colors.okSoft, color: colors.okStrong }
  }
  const key = item.type.toLowerCase()
  if (key.includes('indicador')) {
    return { icon: BarChart3, bg: colors.accentSoft, color: colors.accent }
  }
  if (key.includes('comunicado')) {
    return { icon: Megaphone, bg: colors.navySoft, color: colors.navy }
  }
  return { icon: Bell, bg: colors.navySoft, color: colors.navy }
}

function groupsOf(rows: Notice[]) {
  const groups: { day: string; items: Notice[] }[] = []
  for (const item of rows) {
    const day = dayLabel(item.published_at)
    const last = groups[groups.length - 1]
    if (!last || last.day !== day) groups.push({ day, items: [item] })
    else last.items.push(item)
  }
  return groups
}

export function InboxScreen({ unread, rows, busy, error, hasMore, onClose, onRead, onRetry, onMore }: Props) {
  const insets = useSafeAreaInsets()
  const layout = useLayout()
  const [expanded, setExpanded] = useState<number>()
  const frame = {
    ...contentFrame(layout),
    maxWidth: Math.min(layout.contentMax, 560) + (layout.leading ?? 0),
  }
  const groups = useMemo(() => groupsOf(rows), [rows])
  const allToday = rows.length > 0 && groups.length === 1 && groups[0].day === 'Hoje'
  useStatusBar('dark')

  return (
    <View style={styles.page}>
      <View style={[styles.bar, { paddingTop: insets.top + 4 }]}>
        <View style={frame}>
          <View style={styles.barRow}>
            <View style={styles.backHit}>
              <BackButton onPress={onClose} />
            </View>
            <Text accessibilityRole="header" style={styles.barTitle}>Avisos</Text>
            {unread > 0 && rows.length > 0 ? (
              <PressableScale
                accessibilityRole="button"
                accessibilityLabel="Marcar todos os avisos como lidos"
                disabled={busy}
                style={styles.mark}
                onPress={() => onRead()}
              >
                <CheckCheck size={18} color={colors.accent} strokeWidth={2.2} />
                <Text style={styles.markText}>Marcar lidos</Text>
              </PressableScale>
            ) : (
              <View style={styles.back} />
            )}
          </View>
        </View>
      </View>

      <ScrollView
        contentContainerStyle={{ paddingBottom: Math.max(insets.bottom, 16) + 24 }}
        refreshControl={<PullRefreshControl align="viewport" refreshing={busy && rows.length > 0} onRefresh={onRetry} />}
        showsVerticalScrollIndicator={false}
      >
        <View style={frame}>
          {rows.length ? (
            <Text style={[styles.status, unread > 0 && styles.statusUnread]}>
              {unread > 0 ? `${unread} ${unread === 1 ? 'aviso não lido' : 'avisos não lidos'}` : 'Tudo lido'}
            </Text>
          ) : null}

          {error ? (
            <View style={styles.alert}>
              <AlertBox tone="error" message={error} />
              <PrimaryButton title="Tentar novamente" tone="soft" onPress={onRetry} />
            </View>
          ) : null}

          {busy && !rows.length ? (
            <View accessibilityLabel="Buscando avisos" style={styles.group}>
              {[0, 1, 2].map((i) => (
                <View key={i}>
                  <View style={styles.row}>
                    <Skeleton width={40} height={40} radius={20} />
                    <View style={styles.skeletonCopy}>
                      <Skeleton width="58%" height={15} />
                      <Skeleton width="86%" height={12} />
                    </View>
                  </View>
                  {i < 2 ? <View style={styles.divider} /> : null}
                </View>
              ))}
            </View>
          ) : null}

          {!busy && !error && !rows.length ? (
            <EmptyState
              icon={Bell}
              lottie={emptyBellAnimation}
              message="Nenhum aviso"
              hint="Comunicados, indicadores publicados e atualizações do aplicativo aparecem aqui."
            />
          ) : null}

          {rows.length ? (
            <FadeIn duration={160} from={8}>
              {groups.map((group, groupIndex) => (
                <View key={group.day}>
                  {allToday ? null : (
                    <Text accessibilityRole="header" style={[styles.day, groupIndex > 0 && styles.dayLater]}>
                      {group.day}
                    </Text>
                  )}
                  <View style={styles.group}>
                    {group.items.map((item, index) => {
                      const visible = expanded === item.id
                      const unreadItem = !item.read_at
                      const { icon: Glyph, bg, color } = noticeStyle(item)
                      const preview = item.body.trim()
                      const competencia = item.month ? `${item.month.slice(5)}/${item.month.slice(0, 4)}` : null
                      const showCompetencia = Boolean(
                        visible && competencia && !item.title.includes(competencia) && !item.body.includes(competencia),
                      )
                      const last = index === group.items.length - 1
                      return (
                        <View key={item.id}>
                          <Pressable
                            accessibilityRole="button"
                            accessibilityState={{ expanded: visible }}
                            accessibilityLabel={`${item.title}, ${item.type}, ${group.day}, ${clock(item.published_at)}${unreadItem ? ', aviso não lido' : ''}`}
                            android_ripple={{ color: colors.navySoft }}
                            style={({ pressed }) => [
                              styles.row,
                              unreadItem && styles.rowUnread,
                              pressed && styles.rowPressed,
                            ]}
                            onPress={() => setExpanded(visible ? undefined : item.id)}
                          >
                            <View style={[styles.well, { backgroundColor: bg }]}>
                              <Glyph color={color} size={19} strokeWidth={1.9} />
                              {unreadItem ? (
                                <View accessible={false} importantForAccessibility="no" style={styles.dot} />
                              ) : null}
                            </View>
                            <View style={styles.copy}>
                              <View style={styles.cardTop}>
                                <Text numberOfLines={2} style={[styles.cardTitle, unreadItem && styles.cardTitleUnread]}>
                                  {item.title}
                                </Text>
                                <Text style={[styles.time, unreadItem && styles.timeUnread]}>
                                  {clock(item.published_at)}
                                </Text>
                              </View>
                              {preview ? (
                                <Text numberOfLines={visible ? undefined : 2} style={styles.body}>
                                  {preview}
                                </Text>
                              ) : (
                                <Text numberOfLines={1} style={styles.body}>
                                  {item.type}
                                </Text>
                              )}
                              {showCompetencia ? (
                                <Text style={styles.meta}>Competência {competencia}</Text>
                              ) : null}
                            </View>
                          </Pressable>
                          {visible && unreadItem ? (
                            <Pressable
                              accessibilityRole="button"
                              accessibilityLabel="Marcar como lido"
                              onPress={() => onRead(item.id)}
                              style={({ pressed }) => [
                                styles.markOne,
                                unreadItem && styles.rowUnread,
                                pressed && styles.rowPressed,
                              ]}
                            >
                              <Text style={styles.markOneText}>Marcar como lido</Text>
                            </Pressable>
                          ) : null}
                          {!last ? <View style={styles.divider} /> : null}
                        </View>
                      )
                    })}
                  </View>
                </View>
              ))}
            </FadeIn>
          ) : null}

          {hasMore && rows.length ? (
            <Pressable
              accessibilityRole="button"
              disabled={busy}
              onPress={onMore}
              style={({ pressed }) => [styles.more, pressed && styles.rowPressed]}
            >
              <Text style={styles.markText}>{busy ? 'Buscando avisos…' : 'Carregar mais'}</Text>
            </Pressable>
          ) : null}
        </View>
      </ScrollView>
    </View>
  )
}

const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: colors.fill },
  bar: { backgroundColor: colors.fill, paddingBottom: 4 },
  barRow: { flexDirection: 'row', alignItems: 'center', gap: 0 },
  backHit: { marginLeft: -12 },
  back: { width: 48, height: 48, alignItems: 'center', justifyContent: 'center' },
  barTitle: {
    flex: 1,
    color: colors.ink,
    fontFamily: font.semibold,
    fontSize: typography.itemTitle.fontSize,
  },
  mark: {
    minHeight: 48,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingHorizontal: 10,
    borderRadius: radius.md,
  },
  markText: { color: colors.accent, fontFamily: font.semibold, fontSize: typography.label.fontSize },
  markOne: {
    minHeight: 44,
    justifyContent: 'center',
    paddingLeft: 68,
    paddingRight: 16,
    paddingBottom: 6,
  },
  markOneText: { color: colors.accent, fontFamily: font.semibold, fontSize: typography.meta.fontSize },
  status: {
    color: colors.muted,
    fontFamily: font.medium,
    fontSize: typography.meta.fontSize,
    marginTop: 6,
    marginBottom: 12,
    marginLeft: 4,
  },
  statusUnread: { color: colors.accent, fontFamily: font.semibold },
  alert: { gap: 12, marginBottom: 16 },
  day: {
    color: colors.muted,
    fontFamily: font.semibold,
    fontSize: typography.meta.fontSize,
    marginLeft: 4,
    marginBottom: 8,
  },
  dayLater: { marginTop: 18 },
  group: {
    backgroundColor: colors.white,
    borderRadius: radius.lg,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.line,
    marginBottom: 12,
    overflow: 'hidden',
    ...shadowSoft,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 12,
    minHeight: 72,
    paddingHorizontal: 16,
    paddingVertical: 14,
  },
  rowUnread: { backgroundColor: 'rgba(0, 102, 204, 0.04)' },
  divider: {
    height: StyleSheet.hairlineWidth,
    backgroundColor: colors.lineSoft,
    marginLeft: 68,
  },
  rowPressed: { backgroundColor: colors.fill },
  well: {
    width: 40,
    height: 40,
    borderRadius: radius.pill,
    backgroundColor: colors.navySoft,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  dot: {
    position: 'absolute',
    top: -1,
    right: -1,
    width: 11,
    height: 11,
    borderRadius: 5.5,
    backgroundColor: colors.accent,
    borderWidth: 2,
    borderColor: colors.white,
  },
  copy: { flex: 1, minWidth: 0, gap: 3 },
  cardTop: { flexDirection: 'row', alignItems: 'flex-start', gap: 10 },
  cardTitle: {
    flex: 1,
    minWidth: 0,
    color: colors.body,
    fontFamily: font.medium,
    ...typography.secondary,
  },
  cardTitleUnread: { color: colors.ink, fontFamily: font.semibold },
  time: {
    color: colors.muted,
    fontFamily: font.regular,
    fontSize: typography.micro.fontSize,
    fontVariant: ['tabular-nums'],
    marginTop: 3,
    flexShrink: 0,
  },
  timeUnread: { color: colors.accent, fontFamily: font.semibold },
  body: { color: colors.muted, fontFamily: font.regular, ...typography.meta },
  meta: { color: colors.muted, fontFamily: font.medium, fontSize: typography.micro.fontSize, marginTop: 2 },
  skeletonCopy: { flex: 1, gap: 8, paddingTop: 4 },
  more: { minHeight: 48, alignItems: 'center', justifyContent: 'center', marginTop: 4, borderRadius: radius.md },
})
