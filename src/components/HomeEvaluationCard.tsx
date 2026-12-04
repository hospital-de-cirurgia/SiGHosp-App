import { memo, useEffect, useRef, useState, type ReactNode } from 'react'
import { Animated, Easing, PanResponder, Pressable, StyleSheet, Text, View } from 'react-native'
import * as Haptics from 'expo-haptics'
import { BadgeCheck, ChevronRight, Star, StarOff, UserRound } from 'lucide-react-native'
import { identificationFieldsOf, identificationOf, initials, upper, type Evaluation, type IdentificationFieldDef } from '../api/types'
import { FadeIn } from './motion'
import { colors, font, listSurface, radius } from '../theme'

/** Fração da largura do card que arma a ação ao soltar. */
const ARM_RATIO = 0.38
/** Espaço reservado ao ícone antes de ele passar a acompanhar a borda do card. */
const ICON_ZONE = 84
const FLING_VELOCITY = 0.9
const FLING_MIN = 56
const FALLBACK_WIDTH = 360

function isBed(field: IdentificationFieldDef): boolean {
  return field.key.toLowerCase().includes('leito') || (field.label ?? '').toLowerCase().includes('leito')
}

/** Só o código do leito. Avaliador continua no formulário, fora do card. */
function bedCode(item: Evaluation): string {
  const stored = new Map(
    (item.identification_values ?? []).map((row) => [row.key ?? '', String(row.value ?? '').trim()]),
  )
  const fields = [...(item.form?.identification_fields ?? [])].sort((a, b) => (a.position ?? 0) - (b.position ?? 0))
  for (const field of fields) {
    if (!isBed(field)) continue
    const raw = stored.get(field.key) ?? ''
    if (raw) return raw
  }
  return ''
}

function customIdentification(item: Evaluation): { label: string; value: string }[] {
  const fields = identificationFieldsOf(item.form)
  if (!fields.length || !item.identification_values?.length) return []
  const values = new Map(item.identification_values.map((row) => [row.key ?? '', String(row.value ?? '').trim()]))
  const result: { label: string; value: string }[] = []
  for (const field of fields) {
    if (field.maps_to || field.options_source === 'sectors' || isBed(field)) continue
    const raw = values.get(field.key)
    if (!raw) continue
    const value = field.input_type === 'select'
      ? field.options?.find((option) => option.value === raw)?.label ?? raw
      : field.input_type === 'date'
        ? raw.match(/^(\d{4})-(\d{2})-(\d{2})$/)?.slice(1).reverse().join('/') ?? raw
        : raw
    result.push({ label: field.label.trim() || 'Campo', value })
    if (result.length === 2) break
  }
  return result
}

function IdMark({ label, value }: { label: string; value: string }) {
  return (
    <View style={styles.mark}>
      <Text style={styles.markLabel}>{label}</Text>
      <Text numberOfLines={1} style={styles.markValue}>
        {value}
      </Text>
    </View>
  )
}

/** Identificação em badges no card e na faixa da avaliação. */
export function IdMarks({ attendance, bed, ward }: {
  attendance?: string | null
  bed?: string | null
  ward?: string | null
}) {
  if (!attendance && !bed && !ward) return null
  return (
    <View style={styles.marks}>
      {attendance ? <IdMark label="Atend." value={attendance} /> : null}
      {bed ? <IdMark label="Leito" value={bed} /> : null}
      {ward ? <IdMark label="Ala" value={ward} /> : null}
    </View>
  )
}

function activityWhen(value: string | null | undefined): string | null {
  if (!value) return null
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return null
  const time = date.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })
  const day = date.toLocaleDateString('pt-BR', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  })
  return `${day}, ${time}`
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
  const form = upper(item.form?.name) || null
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
  const bed = bedCode(item)
  const customFields = customIdentification(item)
  const author = item.author?.name?.trim() || null
  const sectorInMeta = Boolean(sector && patient)
  const swipeable = canStar || canConfirm

  const a11yLabel = [
    `Avaliação ${item.id}`,
    title,
    draft ? 'Rascunho' : 'Salva',
    starred ? 'Com estrela' : null,
    confirmed ? 'Confirmada' : null,
    sectorInMeta ? sector : null,
    attendance ? `Atendimento ${attendance}` : asksAttendance ? 'Sem atendimento' : null,
    bed ? `Leito ${bed}` : null,
    form,
    author ? `por ${author}` : null,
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

  const headline = attendance || title
  const context: string[] = []
  if (attendance && patient) context.push(patient)
  if (attendance && sector) context.push(sector)
  else if (!attendance && sectorInMeta && sector) context.push(sector)

  const body = (
    <>
      <View accessible={false} importantForAccessibility="no" style={styles.copy}>
        <View style={styles.titleRow}>
          {attendance ? (
            <View style={styles.bed}>
              <Text style={styles.bedLabel}>Atendimento</Text>
              <Text numberOfLines={1} style={styles.bedValue}>{attendance}</Text>
            </View>
          ) : (
            <Text numberOfLines={2} style={[styles.title, !patient && !sector && styles.titleMuted]}>
              {headline}
            </Text>
          )}
          {bed ? (
            <View style={styles.bed}>
              <Text style={styles.bedLabel}>Leito</Text>
              <Text numberOfLines={1} style={styles.bedValue}>{bed}</Text>
            </View>
          ) : null}
          {draft ? <View style={styles.draftTag}><Text style={styles.draftMark}>Rascunho</Text></View> : null}
          {confirmed && !draft ? (
            <View accessible accessibilityLabel="Avaliação confirmada" style={styles.confirmTag}>
              <BadgeCheck color={colors.ok} size={18} strokeWidth={2.2} />
            </View>
          ) : null}
          {starred ? (
            <Animated.View style={[styles.statusMark, { transform: [{ scale: popScale }, { rotate: popRotate }] }]}>
              {burstTone === 'star' ? <Animated.View pointerEvents="none" style={[styles.burst, { opacity: burstOpacity, transform: [{ scale: burstScale }] }]} /> : null}
              <Star color={colors.gold} fill={colors.gold} size={14} strokeWidth={2.15} />
            </Animated.View>
          ) : null}
        </View>

        {context.length ? (
          <Text numberOfLines={2} style={styles.meta}>
            {context.join(' · ')}
          </Text>
        ) : null}

        <View style={styles.formIdentity}>
          {form ? (
            <Text numberOfLines={2} style={[styles.formFoot, styles.formIdentityName]}>
              {form}
            </Text>
          ) : null}
        </View>
        {customFields.length ? (
          <View accessibilityLabel="Identificação adicional" style={styles.customFields}>
            {customFields.map(({ label, value }) => (
              <View key={label} style={styles.customField}>
                <Text numberOfLines={1} style={styles.customFieldLabel}>{label}</Text>
                <Text numberOfLines={1} style={styles.customFieldValue}>{value}</Text>
              </View>
            ))}
          </View>
        ) : null}
        {author || when ? (
          <View style={styles.footer}>
            {author ? (
              <View style={styles.author}>
                <View accessible={false} style={styles.authorMark}>
                  <UserRound color={colors.navy} size={16} strokeWidth={2.2} />
                </View>
                <Text numberOfLines={2} style={styles.authorName}>{author}</Text>
              </View>
            ) : null}
            {when ? <Text style={styles.time}>{when}</Text> : null}
          </View>
        ) : null}
      </View>

      <View style={styles.trailing}>
        <Text accessibilityLabel={`Avaliação número ${item.id}`} style={styles.evaluationId}>#{item.id}</Text>
        <ChevronRight color={colors.muted} size={16} strokeWidth={2.2} />
      </View>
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
          style={({ pressed }) => [styles.card, selected && styles.cardSelected, pressed && styles.cardPressed]}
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

        <Animated.View style={{ transform: [{ translateX: x }] }} {...pan.panHandlers}>
          <Pressable
            accessibilityHint="Abre a avaliação. Deslize para a direita para estrela, para a esquerda para confirmar"
            accessibilityLabel={a11yLabel}
            accessibilityRole="button"
            accessibilityState={{ selected }}
            style={({ pressed }) => [styles.card, selected && styles.cardSelected, pressed && styles.cardPressed]}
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
  card: {
    ...listSurface,
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 10,
    minHeight: 88,
    paddingVertical: 14,
    paddingHorizontal: 14,
  },
  cardPressed: { opacity: 0.92 },
  cardSelected: { borderColor: colors.navy, borderWidth: 1.5, backgroundColor: colors.navyMist },
  burst: {
    position: 'absolute',
    width: 18,
    height: 18,
    borderRadius: 9,
    borderWidth: 2,
    borderColor: colors.gold,
  },
  confirmTag: { width: 28, height: 28, marginHorizontal: 0, alignItems: 'center', justifyContent: 'center', borderRadius: radius.pill, backgroundColor: colors.okSoft },
  trailing: { alignSelf: 'stretch', alignItems: 'flex-end', justifyContent: 'space-between', paddingLeft: 2, paddingTop: 2 },
  time: { color: colors.muted, fontFamily: font.medium, fontSize: 12, lineHeight: 17, fontVariant: ['tabular-nums'] },
  copy: { flex: 1, minWidth: 0 },
  titleRow: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 6 },
  title: { flexShrink: 1, minWidth: 0, color: colors.navy, fontFamily: font.semibold, fontSize: 17, lineHeight: 23 },
  bed: {
    flexDirection: 'row',
    alignItems: 'center',
    flexShrink: 1,
    maxWidth: '100%',
    gap: 4,
    backgroundColor: colors.navyMist,
    borderRadius: radius.pill,
    paddingVertical: 2,
    paddingLeft: 8,
    paddingRight: 8,
    minHeight: 28,
  },
  bedLabel: { flexShrink: 1, color: colors.muted, fontFamily: font.medium, fontSize: 12, lineHeight: 16 },
  bedValue: { flexShrink: 1, color: colors.navy, fontFamily: font.semibold, fontSize: 13, lineHeight: 18, fontVariant: ['tabular-nums'] },
  statusMark: { width: 28, height: 28, borderRadius: radius.pill, backgroundColor: colors.warnSoft, alignItems: 'center', justifyContent: 'center' },
  titleMuted: { color: colors.body, fontFamily: font.semibold },
  draftTag: { minHeight: 28, justifyContent: 'center', paddingHorizontal: 9, borderRadius: radius.pill, backgroundColor: colors.warnSoft },
  draftMark: { color: colors.warn, fontFamily: font.semibold, fontSize: 12, lineHeight: 16 },
  marks: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 6, marginTop: 4 },
  mark: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    maxWidth: '100%',
    backgroundColor: colors.navyMist,
    borderRadius: radius.pill,
    paddingVertical: 2,
    paddingHorizontal: 8,
    minHeight: 28,
  },
  markLabel: { flexShrink: 1, color: colors.muted, fontFamily: font.medium, fontSize: 12, lineHeight: 16 },
  markValue: { flexShrink: 1, color: colors.navy, fontFamily: font.semibold, fontSize: 13, lineHeight: 18, fontVariant: ['tabular-nums'] },
  meta: { color: colors.body, fontFamily: font.medium, fontSize: 14, lineHeight: 20, marginTop: 6 },
  formFoot: { color: colors.muted, fontFamily: font.regular, fontSize: 13, lineHeight: 19, marginTop: 5 },
  customFields: { flexDirection: 'row', flexWrap: 'wrap', gap: 0, marginTop: 10, paddingVertical: 8, borderTopWidth: StyleSheet.hairlineWidth, borderBottomWidth: StyleSheet.hairlineWidth, borderColor: colors.lineSoft },
  customField: { flexGrow: 1, flexShrink: 1, flexBasis: 112, minWidth: 0, gap: 2, paddingHorizontal: 8, paddingVertical: 3 },
  customFieldLabel: { color: colors.muted, fontFamily: font.medium, fontSize: 12, lineHeight: 16 },
  customFieldValue: { color: colors.ink, fontFamily: font.semibold, fontSize: 14, lineHeight: 19 },
  formIdentity: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'baseline', columnGap: 8, rowGap: 4 },
  formIdentityName: { flexGrow: 1, flexShrink: 1, flexBasis: 160 },
  evaluationId: { color: colors.muted, fontFamily: font.semibold, fontSize: 12, lineHeight: 16, fontVariant: ['tabular-nums'], marginLeft: 'auto' },
  footer: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', columnGap: 8, rowGap: 6, marginTop: 9, paddingTop: 8, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.lineSoft },
  author: { flexDirection: 'row', alignItems: 'center', gap: 6, maxWidth: '100%', minHeight: 28, paddingRight: 8, paddingLeft: 2, borderRadius: radius.pill, backgroundColor: colors.navyMist },
  authorMark: { width: 28, height: 28, borderRadius: radius.pill, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.navySoft },
  authorInitials: { color: colors.white, fontFamily: font.bold, fontSize: 11, lineHeight: 14 },
  authorName: { flexShrink: 1, color: colors.ink, fontFamily: font.semibold, fontSize: 13, lineHeight: 18 },
})
