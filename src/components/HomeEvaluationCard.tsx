import { memo, useEffect, useRef, useState, type ReactNode } from 'react'
import { Animated, Easing, PanResponder, Pressable, StyleSheet, Text, View } from 'react-native'
import * as Haptics from 'expo-haptics'
import { BadgeCheck, ChevronRight, ClipboardCheck, Star, StarOff } from 'lucide-react-native'
import { identificationOf, upper, type Evaluation } from '../api/types'
import { FadeIn } from './motion'
import { colors, font, radius, shadowSoft } from '../theme'

/** Fração da largura do card que arma a ação ao soltar. */
const ARM_RATIO = 0.38
/** Espaço reservado ao ícone antes de ele passar a acompanhar a borda do card. */
const ICON_ZONE = 84
const FLING_VELOCITY = 0.9
const FLING_MIN = 56
const FALLBACK_WIDTH = 360

function activityWhen(value: string | null | undefined): string {
  if (!value) return '—'
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return '—'
  const time = date.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })
  const now = new Date()
  const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime()
  if (date.getTime() >= startOfToday) return `Hoje • ${time}`
  if (date.getTime() >= startOfToday - 24 * 60 * 60 * 1000) return `Ontem • ${time}`
  const day = date
    .toLocaleDateString('pt-BR', { day: '2-digit', month: 'short' })
    .replace('.', '')
    .replace(/\s+de\s+/i, ' ')
  return `${day} • ${time}`
}

type CardProps = {
  item: Evaluation
  selected?: boolean
  delay?: number
  /** Em listas longas a entrada animada por item custa mais do que entrega. */
  enter?: boolean
  onPress: () => void
  onStar?: () => void
  onConfirm?: () => void
  swipeEnabled?: boolean
}

/** Callbacks são lidos por ref, então só dados visíveis disparam novo render. */
function sameCard(prev: CardProps, next: CardProps): boolean {
  return (
    prev.item === next.item &&
    prev.selected === next.selected &&
    prev.delay === next.delay &&
    prev.enter === next.enter &&
    prev.swipeEnabled === next.swipeEnabled &&
    Boolean(prev.onStar) === Boolean(next.onStar) &&
    Boolean(prev.onConfirm) === Boolean(next.onConfirm)
  )
}

export const HomeEvaluationCard = memo(function HomeEvaluationCard({
  item,
  delay = 0,
  enter = true,
  onPress,
  onStar,
  onConfirm,
  swipeEnabled = false,
  selected = false,
}: CardProps) {
  const x = useRef(new Animated.Value(0)).current
  const armed = useRef(new Animated.Value(0)).current
  const [swiping, setSwiping] = useState(false)
  const [width, setWidth] = useState(FALLBACK_WIDTH)
  const onPressRef = useRef(onPress)
  onPressRef.current = onPress
  const widthRef = useRef(FALLBACK_WIDTH)
  const armedRef = useRef(false)
  const origin = useRef(0)
  const last = useRef(0)
  const dragging = useRef(false)
  const locked = useRef(false)
  const onStarRef = useRef(onStar)
  const onConfirmRef = useRef(onConfirm)
  const canStar = swipeEnabled && Boolean(onStar)
  const canConfirm = swipeEnabled && Boolean(onConfirm) && item.status !== 'draft'
  const canStarRef = useRef(canStar)
  const canConfirmRef = useRef(canConfirm)
  onStarRef.current = onStar
  onConfirmRef.current = onConfirm
  canStarRef.current = canStar
  canConfirmRef.current = canConfirm

  useEffect(() => {
    locked.current = false
    dragging.current = false
    armedRef.current = false
    origin.current = 0
    last.current = 0
    x.setValue(0)
    armed.setValue(0)
    setSwiping(false)
  }, [item.id, x, armed])

  const patient = item.patient_name?.trim() || null
  const form = item.form?.name?.trim() || null
  const sector = item.sector?.name ? upper(item.sector.name) : null
  const asksPatient = identificationOf(item.form).patient !== 'off'
  const asksAttendance = identificationOf(item.form).attendance !== 'off'
  const attendance = asksAttendance ? item.attendance_number?.trim() || null : null
  // Título = quem/onde; formulário fica no rodapé muted para não competir.
  const title = patient || sector || (asksPatient ? 'Paciente não informado' : 'Avaliação')
  const draft = item.status === 'draft'
  const starred = Boolean(item.starred)
  const confirmed = Boolean(item.confirmed)
  const pop = useRef(new Animated.Value(1)).current
  const spin = useRef(new Animated.Value(0)).current
  const burst = useRef(new Animated.Value(0)).current
  const prevMark = useRef({ id: item.id, starred, confirmed })
  const [burstTone, setBurstTone] = useState<'star' | 'confirm'>('star')

  useEffect(() => {
    const prev = prevMark.current
    prevMark.current = { id: item.id, starred, confirmed }
    if (prev.id !== item.id) return
    const starChanged = prev.starred !== starred
    const confirmChanged = prev.confirmed !== confirmed
    if (!starChanged && !confirmChanged) return
    const marking = starChanged ? starred : confirmed
    setBurstTone(starChanged ? 'star' : 'confirm')

    pop.setValue(marking ? 0.4 : 1)
    spin.setValue(marking ? -1 : 0)
    burst.setValue(0)
    const run = marking
      ? Animated.parallel([
          Animated.sequence([
            Animated.spring(pop, { toValue: 1.28, damping: 7, stiffness: 320, mass: 0.6, useNativeDriver: true }),
            Animated.spring(pop, { toValue: 1, damping: 12, stiffness: 260, useNativeDriver: true }),
          ]),
          Animated.spring(spin, { toValue: 0, damping: 9, stiffness: 200, useNativeDriver: true }),
          Animated.timing(burst, { toValue: 1, duration: 520, easing: Easing.out(Easing.cubic), useNativeDriver: true }),
        ])
      : Animated.sequence([
          Animated.timing(pop, { toValue: 0.78, duration: 110, easing: Easing.out(Easing.quad), useNativeDriver: true }),
          Animated.spring(pop, { toValue: 1, damping: 14, stiffness: 260, useNativeDriver: true }),
        ])
    const timer = setTimeout(() => run.start(), 240)
    return () => {
      clearTimeout(timer)
      run.stop()
    }
  }, [item.id, starred, confirmed, pop, spin, burst])

  const popScale = pop
  const popRotate = spin.interpolate({ inputRange: [-1, 0], outputRange: ['-40deg', '0deg'] })
  const burstScale = burst.interpolate({ inputRange: [0, 1], outputRange: [0.9, 1.6] })
  const burstOpacity = burst.interpolate({ inputRange: [0, 0.15, 1], outputRange: [0, 0.9, 0] })
  const when = activityWhen(item.created_at)
  const sectorInMeta = Boolean(sector && patient)
  const swipeable = canStar || canConfirm

  const a11yLabel = [
    title,
    draft ? 'Rascunho' : 'Salva',
    starred ? 'Com estrela' : null,
    confirmed ? 'Confirmada' : null,
    sectorInMeta ? sector : null,
    attendance ? `Atendimento ${attendance}` : asksAttendance ? 'Sem atendimento' : null,
    form,
    when,
  ]
    .filter(Boolean)
    .join(', ')

  const setArmed = useRef((next: boolean) => {
    if (armedRef.current === next) return
    armedRef.current = next
    if (next) void Haptics.selectionAsync().catch(() => undefined)
    Animated.timing(armed, {
      toValue: next ? 1 : 0,
      duration: 140,
      easing: Easing.out(Easing.quad),
      useNativeDriver: true,
    }).start()
  }).current

  const settle = useRef((after?: () => void) => {
    origin.current = 0
    last.current = 0
    setArmed(false)
    Animated.spring(x, {
      toValue: 0,
      damping: 22,
      stiffness: 260,
      mass: 0.9,
      useNativeDriver: true,
    }).start(() => {
      locked.current = false
      after?.()
    })
  }).current

  const commit = useRef((kind: 'star' | 'confirm') => {
    if (locked.current) return
    locked.current = true
    const edge = kind === 'star' ? widthRef.current : -widthRef.current
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(() => undefined)
    Animated.timing(x, {
      toValue: edge,
      duration: 170,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: true,
    }).start(() => {
      if (kind === 'star') onStarRef.current?.()
      else onConfirmRef.current?.()
      setTimeout(() => settle(), 120)
    })
  }).current

  const pan = useRef(
    PanResponder.create({
      onStartShouldSetPanResponder: () => false,
      onMoveShouldSetPanResponder: (_, g) => {
        if (locked.current) return false
        const horizontal = Math.abs(g.dx) > 14 && Math.abs(g.dx) > Math.abs(g.dy) * 1.8
        if (!horizontal) return false
        if (g.dx > 0 && !canStarRef.current) return false
        if (g.dx < 0 && !canConfirmRef.current) return false
        return true
      },
      onPanResponderTerminationRequest: () => !dragging.current,
      onPanResponderGrant: () => {
        dragging.current = true
        setSwiping(true)
        x.stopAnimation((value) => {
          const current = typeof value === 'number' ? value : last.current
          origin.current = current
          last.current = current
        })
      },
      onPanResponderMove: (_, g) => {
        if (locked.current) return
        const full = widthRef.current
        let next = origin.current + g.dx
        if (!canStarRef.current && next > 0) next = 0
        if (!canConfirmRef.current && next < 0) next = 0
        next = Math.max(-full, Math.min(full, next))
        last.current = next
        x.setValue(next)
        setArmed(Math.abs(next) >= full * ARM_RATIO)
      },
      onPanResponderRelease: (_, g) => {
        dragging.current = false
        if (locked.current) return
        const value = last.current
        const arm = widthRef.current * ARM_RATIO
        if (canStarRef.current && value > 0 && (value >= arm || (g.vx > FLING_VELOCITY && value > FLING_MIN))) {
          commit('star')
          return
        }
        if (canConfirmRef.current && value < 0 && (value <= -arm || (g.vx < -FLING_VELOCITY && value < -FLING_MIN))) {
          commit('confirm')
          return
        }
        settle()
      },
      onPanResponderTerminate: () => {
        dragging.current = false
        if (!locked.current) settle()
      },
    }),
  ).current

  const follow = Math.max(0, width - ICON_ZONE)
  const starLayer = x.interpolate({ inputRange: [0, 1], outputRange: [0, 1], extrapolate: 'clamp' })
  const confirmLayer = x.interpolate({ inputRange: [-1, 0], outputRange: [1, 0], extrapolate: 'clamp' })
  const starIconX = x.interpolate({
    inputRange: [0, ICON_ZONE, width],
    outputRange: [0, 0, follow],
    extrapolate: 'clamp',
  })
  const confirmIconX = x.interpolate({
    inputRange: [-width, -ICON_ZONE, 0],
    outputRange: [-follow, 0, 0],
    extrapolate: 'clamp',
  })
  const starIconIn = x.interpolate({ inputRange: [0, 28, ICON_ZONE], outputRange: [0, 0.4, 1], extrapolate: 'clamp' })
  const confirmIconIn = x.interpolate({ inputRange: [-ICON_ZONE, -28, 0], outputRange: [1, 0.4, 0], extrapolate: 'clamp' })
  const iconScale = armed.interpolate({ inputRange: [0, 1], outputRange: [0.9, 1.14] })
  const StarGlyph = starred ? StarOff : Star

  const body = (
    <>
      <View accessible={false} importantForAccessibility="no" style={styles.avatarWrap}>
        <Animated.View pointerEvents="none" style={[styles.burst, burstTone === 'confirm' && styles.burstConfirm, { opacity: burstOpacity, transform: [{ scale: burstScale }] }]} />
        <Animated.View style={[styles.avatar, draft && styles.avatarDraft, starred && styles.avatarStarred, confirmed && !starred && styles.avatarConfirmed, { transform: [{ scale: popScale }, { rotate: popRotate }] }]}>
          {starred ? (
            <Star color={colors.gold} fill={colors.gold} size={18} strokeWidth={2.15} />
          ) : (
            <ClipboardCheck color={draft ? colors.warn : confirmed ? colors.ok : colors.navy} size={18} strokeWidth={2.15} />
          )}
        </Animated.View>
        {confirmed && !draft ? (
          <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={styles.confirmBadge}>
            <BadgeCheck color={colors.white} size={10} strokeWidth={2.6} />
          </View>
        ) : null}
      </View>

      <View accessible={false} importantForAccessibility="no" style={styles.copy}>
        <View style={styles.titleRow}>
          <Text numberOfLines={1} style={[styles.title, !patient && !sector && styles.titleMuted]}>
            {title}
          </Text>
          {draft ? <Text style={styles.draftMark}>Rascunho</Text> : null}
        </View>

        <Text numberOfLines={1} style={styles.meta}>
          {[sectorInMeta ? sector : null, asksAttendance ? (attendance ? `Atend. ${attendance}` : 'Sem atendimento') : null, when]
            .filter(Boolean)
            .join(' · ')}
        </Text>

        {form ? (
          <Text numberOfLines={1} style={styles.formFoot}>
            {form}
          </Text>
        ) : null}
      </View>

      <ChevronRight color={colors.faint} size={18} strokeWidth={2.2} />
    </>
  )

  const Wrap = enter ? FadeIn : Plain

  if (!swipeable) {
    return (
      <Wrap delay={delay}>
        <Pressable
          accessibilityHint="Abre a avaliação"
          accessibilityLabel={a11yLabel}
          accessibilityRole="button"
          accessibilityState={{ selected }}
          style={({ pressed }) => [styles.card, styles.cardShadow, selected && styles.cardSelected, pressed && styles.cardPressed]}
          onPress={() => onPressRef.current()}
        >
          {body}
        </Pressable>
      </Wrap>
    )
  }

  return (
    <Wrap delay={delay}>
      <View
        style={styles.shell}
        onLayout={(event) => {
          const next = Math.round(event.nativeEvent.layout.width)
          if (next > 0 && next !== widthRef.current) {
            widthRef.current = next
            setWidth(next)
          }
        }}
      >
        {canStar && swiping ? (
          <Animated.View pointerEvents="none" style={[styles.layer, styles.starBase, { opacity: starLayer }]}>
            <Animated.View style={[StyleSheet.absoluteFill, styles.starStrong, { opacity: armed }]} />
            <Animated.View style={[styles.actionSlot, { opacity: starIconIn, transform: [{ translateX: starIconX }, { scale: iconScale }] }]}>
              <StarGlyph color={colors.white} fill={starred ? 'transparent' : colors.white} size={22} strokeWidth={2.2} />
              <Text style={styles.actionLabel}>{starred ? 'Tirar estrela' : 'Estrela'}</Text>
            </Animated.View>
          </Animated.View>
        ) : null}
        {canConfirm && swiping ? (
          <Animated.View pointerEvents="none" style={[styles.layer, styles.confirmBase, { opacity: confirmLayer }]}>
            <Animated.View style={[StyleSheet.absoluteFill, styles.confirmStrong, { opacity: armed }]} />
            <Animated.View style={[styles.actionSlot, { opacity: confirmIconIn, transform: [{ translateX: confirmIconX }, { scale: iconScale }] }]}>
              <BadgeCheck color={colors.white} size={22} strokeWidth={2.2} />
              <Text style={styles.actionLabel}>{confirmed ? 'Desfazer' : 'Confirmar'}</Text>
            </Animated.View>
          </Animated.View>
        ) : null}

        <Animated.View style={[styles.fore, { transform: [{ translateX: x }] }]} {...pan.panHandlers}>
          <Pressable
            accessibilityHint="Abre a avaliação. Deslize para a direita para estrela, para a esquerda para confirmar"
            accessibilityLabel={a11yLabel}
            accessibilityRole="button"
            accessibilityState={{ selected }}
            style={[styles.card, selected && styles.cardSelected]}
            onPress={() => {
              if (dragging.current || locked.current || Math.abs(last.current) > 2) return
              onPressRef.current()
            }}
          >
            {body}
          </Pressable>
        </Animated.View>
      </View>
    </Wrap>
  )
}, sameCard)

function Plain({ children }: { children: ReactNode; delay?: number }) {
  return <>{children}</>
}

const styles = StyleSheet.create({
  shell: {
    position: 'relative',
    borderRadius: radius.lg,
    overflow: 'hidden',
    ...shadowSoft,
  },
  layer: {
    ...StyleSheet.absoluteFill,
    borderRadius: radius.lg,
    overflow: 'hidden',
    flexDirection: 'row',
    alignItems: 'center',
  },
  starBase: { backgroundColor: '#e8c46a', justifyContent: 'flex-start' },
  starStrong: { backgroundColor: colors.gold },
  confirmBase: { backgroundColor: colors.ok, justifyContent: 'flex-end' },
  confirmStrong: { backgroundColor: colors.ok },
  actionSlot: {
    width: ICON_ZONE,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
  },
  actionLabel: { color: colors.white, fontFamily: font.bold, fontSize: 11, letterSpacing: 0.1 },
  fore: {
    backgroundColor: colors.white,
    borderRadius: radius.lg,
  },
  card: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    minHeight: 76,
    backgroundColor: colors.white,
    borderRadius: radius.lg,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.line,
    paddingVertical: 14,
    paddingHorizontal: 14,
  },
  cardShadow: {
    ...shadowSoft,
  },
  cardPressed: { opacity: 0.92 },
  cardSelected: { borderColor: colors.navy, borderWidth: 1.5, backgroundColor: colors.navyMist },
  avatar: {
    width: 40,
    height: 40,
    borderRadius: 12,
    backgroundColor: colors.navySoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarDraft: { backgroundColor: colors.warnSoft },
  avatarStarred: { backgroundColor: '#fff8e8' },
  avatarConfirmed: { backgroundColor: colors.okSoft },
  avatarWrap: { width: 40, height: 40, alignItems: 'center', justifyContent: 'center' },
  burst: {
    position: 'absolute',
    width: 40,
    height: 40,
    borderRadius: 12,
    borderWidth: 2,
    borderColor: colors.gold,
  },
  burstConfirm: { borderColor: colors.ok },
  confirmBadge: {
    position: 'absolute',
    right: -3,
    bottom: -3,
    width: 18,
    height: 18,
    borderRadius: 9,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.ok,
    borderWidth: 2,
    borderColor: colors.white,
  },
  copy: { flex: 1, minWidth: 0 },
  titleRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  title: { flexShrink: 1, color: colors.ink, fontFamily: font.bold, fontSize: 15, lineHeight: 20 },
  titleMuted: { color: colors.body, fontFamily: font.semibold },
  draftMark: { color: colors.warn, fontFamily: font.semibold, fontSize: 11, lineHeight: 14 },
  meta: { color: colors.muted, fontFamily: font.medium, fontSize: 12, lineHeight: 16, marginTop: 3 },
  formFoot: {
    color: colors.muted,
    fontFamily: font.medium,
    fontSize: 12,
    lineHeight: 16,
    marginTop: 2,
  },
})
