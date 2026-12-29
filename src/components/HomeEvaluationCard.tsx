import { memo, useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { Pressable, StyleSheet, Text, useWindowDimensions, View } from 'react-native'
import { Gesture, GestureDetector } from 'react-native-gesture-handler'
import Animated, {
  cancelAnimation,
  Easing,
  Extrapolation,
  interpolate,
  withDelay,
  withSequence,
  withSpring,
  withTiming,
  useAnimatedStyle,
  useSharedValue,
} from 'react-native-reanimated'
import { scheduleOnRN } from 'react-native-worklets'
import * as Haptics from 'expo-haptics'
import { BadgeCheck, Star, StarOff, UserRound } from 'lucide-react-native'
import { identificationFieldsOf, identificationOf, upper, type Evaluation, type IdentificationFieldDef } from '../api/types'
import { FadeIn, useReduceMotion } from './motion'
import { colors, font, listSurface, radius, typography } from '../theme'

/** Fração da largura do card que arma a ação ao soltar. */
const ARM_RATIO = 0.38
/** Espaço reservado ao ícone antes de ele passar a acompanhar a borda do card. */
const ICON_ZONE = 84
const FLING_VELOCITY_PX = 900
const FLING_MIN = 56
const FALLBACK_WIDTH = 360
const EASE_OUT = Easing.bezier(0.23, 1, 0.32, 1)
const SETTLE_SPRING = { duration: 360, dampingRatio: 0.85, overshootClamping: true }

function fireSelectionHaptic() {
  void Haptics.selectionAsync().catch(() => undefined)
}

function fireCommitHaptic() {
  void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(() => undefined)
}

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
  const textScale = Math.max(1, useWindowDimensions().fontScale)
  const x = useSharedValue(0)
  const armed = useSharedValue(0)
  const armedFlag = useSharedValue(false)
  const origin = useSharedValue(0)
  const cardWidth = useSharedValue(FALLBACK_WIDTH)
  const locked = useSharedValue(false)
  const canStar = swipeEnabled && Boolean(onStar)
  const canConfirm = swipeEnabled && Boolean(onConfirm) && item.status !== 'draft'
  const canStarSV = useSharedValue(canStar)
  const canConfirmSV = useSharedValue(canConfirm)
  const onPressRef = useRef(onPress)

  useEffect(() => {
    onPressRef.current = onPress
    canStarSV.set(canStar)
    canConfirmSV.set(canConfirm)
  }, [canConfirm, canConfirmSV, canStar, canStarSV, onPress])

  useEffect(() => {
    locked.set(false)
    armedFlag.set(false)
    origin.set(0)
    cancelAnimation(x)
    cancelAnimation(armed)
    x.set(0)
    armed.set(0)
  }, [item.id, x, armed, armedFlag, locked, origin])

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
  const reduceMotion = useReduceMotion()
  const pop = useSharedValue(1)
  const spin = useSharedValue(0)
  const burst = useSharedValue(0)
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
    if (reduceMotion) {
      pop.set(1)
      spin.set(0)
      burst.set(0)
      return
    }

    pop.set(marking ? 0.4 : 1)
    spin.set(marking ? -1 : 0)
    burst.set(0)
    if (marking) {
      pop.set(
        withDelay(
          240,
          withSequence(
            withSpring(1.28, { damping: 7, stiffness: 320, mass: 0.6 }),
            withSpring(1, { damping: 12, stiffness: 260 }),
          ),
        ),
      )
      spin.set(withDelay(240, withSpring(0, { damping: 9, stiffness: 200 })))
      burst.set(withDelay(240, withTiming(1, { duration: 520, easing: Easing.out(Easing.cubic) })))
    } else {
      pop.set(
        withDelay(
          240,
          withSequence(
            withTiming(0.78, { duration: 110, easing: Easing.out(Easing.quad) }),
            withSpring(1, { damping: 14, stiffness: 260 }),
          ),
        ),
      )
    }
    return () => {
      cancelAnimation(pop)
      cancelAnimation(spin)
      cancelAnimation(burst)
    }
  }, [item.id, starred, confirmed, pop, spin, burst, reduceMotion])

  const popStyle = useAnimatedStyle(() => ({
    transform: [
      { scale: pop.get() },
      { rotate: `${interpolate(spin.get(), [-1, 0], [-40, 0])}deg` },
    ],
  }))
  const burstStyle = useAnimatedStyle(() => ({
    opacity: interpolate(burst.get(), [0, 0.15, 1], [0, 0.9, 0]),
    transform: [{ scale: interpolate(burst.get(), [0, 1], [0.9, 1.6]) }],
  }))
  const when = activityWhen(item.created_at)
  const bed = bedCode(item)
  const customFields = customIdentification(item)
  const author = item.author?.name?.trim() || null
  const sectorInMeta = Boolean(sector && patient)
  const swipeable = canStar || canConfirm
  const customSlot = (typography.meta.lineHeight * 2 + typography.label.lineHeight * 2) * textScale + 16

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

  const runAction = useCallback((kind: 'star' | 'confirm') => {
    if (kind === 'star') onStar?.()
    else onConfirm?.()
    setTimeout(() => {
      origin.set(0)
      armedFlag.set(false)
      armed.set(withTiming(0, { duration: 140, easing: EASE_OUT }))
      x.set(
        withSpring(0, SETTLE_SPRING, (finished) => {
          if (finished) locked.set(false)
        }),
      )
    }, 120)
  }, [armed, armedFlag, locked, onConfirm, onStar, origin, x])

  const pan = useMemo(
    () =>
      Gesture.Pan()
        .activeOffsetX([-14, 14])
        .failOffsetY([-10, 10])
        .onStart(() => {
          'worklet'
          if (locked.get()) return
          cancelAnimation(x)
          origin.set(x.get())
        })
        .onUpdate((event) => {
          'worklet'
          if (locked.get()) return
          const full = cardWidth.get()
          let next = origin.get() + event.translationX
          if (!canStarSV.get() && next > 0) next = 0
          if (!canConfirmSV.get() && next < 0) next = 0
          next = Math.max(-full, Math.min(full, next))
          x.set(next)
          const isArmed = Math.abs(next) >= full * ARM_RATIO
          if (isArmed !== armedFlag.get()) {
            armedFlag.set(isArmed)
            armed.set(withTiming(isArmed ? 1 : 0, { duration: 140, easing: EASE_OUT }))
            if (isArmed) scheduleOnRN(fireSelectionHaptic)
          }
        })
        .onEnd((event) => {
          'worklet'
          if (locked.get()) return
          const value = x.get()
          const full = cardWidth.get()
          const arm = full * ARM_RATIO
          const vx = event.velocityX
          const commitStar = canStarSV.get() && value > 0 && (value >= arm || (vx > FLING_VELOCITY_PX && value > FLING_MIN))
          const commitConfirm = canConfirmSV.get() && value < 0 && (value <= -arm || (vx < -FLING_VELOCITY_PX && value < -FLING_MIN))
          if (commitStar || commitConfirm) {
            locked.set(true)
            const kind = commitStar ? 'star' : 'confirm'
            const edge = commitStar ? full : -full
            scheduleOnRN(fireCommitHaptic)
            x.set(
              withTiming(edge, { duration: 170, easing: EASE_OUT }, (finished) => {
                if (finished) scheduleOnRN(runAction, kind)
              }),
            )
            return
          }
          origin.set(0)
          armedFlag.set(false)
          armed.set(withTiming(0, { duration: 140, easing: EASE_OUT }))
          x.set(withSpring(0, { ...SETTLE_SPRING, velocity: vx }))
        }),
    [armed, armedFlag, canConfirmSV, canStarSV, cardWidth, locked, origin, runAction, x],
  )

  const cardSlideStyle = useAnimatedStyle(() => ({
    transform: [{ translateX: x.get() }],
  }))
  const starLayerStyle = useAnimatedStyle(() => ({
    opacity: interpolate(x.get(), [0, 1], [0, 1], Extrapolation.CLAMP),
  }))
  const confirmLayerStyle = useAnimatedStyle(() => ({
    opacity: interpolate(x.get(), [-1, 0], [1, 0], Extrapolation.CLAMP),
  }))
  const armedStyle = useAnimatedStyle(() => ({
    opacity: armed.get(),
  }))
  const starSlotStyle = useAnimatedStyle(() => {
    const w = cardWidth.get()
    const follow = Math.max(0, w - ICON_ZONE)
    return {
      opacity: interpolate(x.get(), [0, 28, ICON_ZONE], [0, 0.4, 1], Extrapolation.CLAMP),
      transform: [
        { translateX: interpolate(x.get(), [0, ICON_ZONE, w], [0, 0, follow], Extrapolation.CLAMP) },
        { scale: interpolate(armed.get(), [0, 1], [0.9, 1.14]) },
      ],
    }
  })
  const confirmSlotStyle = useAnimatedStyle(() => {
    const w = cardWidth.get()
    const follow = Math.max(0, w - ICON_ZONE)
    return {
      opacity: interpolate(x.get(), [-ICON_ZONE, -28, 0], [1, 0.4, 0], Extrapolation.CLAMP),
      transform: [
        { translateX: interpolate(x.get(), [-w, -ICON_ZONE, 0], [-follow, 0, 0], Extrapolation.CLAMP) },
        { scale: interpolate(armed.get(), [0, 1], [0.9, 1.14]) },
      ],
    }
  })
  const StarGlyph = starred ? StarOff : Star

  const headline = attendance || title
  // Com atendimento na pílula, o paciente (ou o setor) continua sendo o título do cartão.
  const subject = attendance ? patient || sector : null
  const context = (attendance ? patient : sectorInMeta) ? sector : null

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
            <Text numberOfLines={2} style={[styles.title, styles.titleSlot, !patient && !sector && styles.titleMuted]}>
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
        </View>

        {subject ? (
          <Text numberOfLines={2} style={[styles.title, styles.subject]}>
            {subject}
          </Text>
        ) : null}
        {context ? (
          <Text numberOfLines={2} style={styles.meta}>
            {context}
          </Text>
        ) : null}

        <View style={styles.formIdentity}>
          <Text numberOfLines={3} style={[styles.formFoot, styles.formIdentityName]}>
            {form ?? ' '}
          </Text>
        </View>
        <View
          accessibilityLabel={customFields.length ? 'Identificação adicional' : undefined}
          style={[styles.customFields, { minHeight: customSlot }]}
        >
          {customFields.map(({ label, value }) => (
            <View key={label} style={styles.customField}>
              <Text numberOfLines={2} style={styles.customFieldLabel}>{label}</Text>
              <Text numberOfLines={2} style={styles.customFieldValue}>{value}</Text>
            </View>
          ))}
        </View>
        {author || when ? (
          <View style={styles.footer}>
            {author ? (
              <View style={styles.author}>
                <View accessible={false} style={styles.authorMark}>
                  <UserRound color={colors.navy} size={16} strokeWidth={1.5} />
                </View>
                <Text numberOfLines={1} style={styles.authorName}>{author}</Text>
              </View>
            ) : null}
            {when ? <Text style={styles.time}>{when}</Text> : null}
          </View>
        ) : null}
      </View>

      <View style={styles.trailing}>
        <View style={styles.trailingTop}>
          <Text accessibilityLabel={`Avaliação número ${item.id}`} style={styles.evaluationId}>#{item.id}</Text>
          {confirmed && !draft ? (
            <View accessible accessibilityLabel="Avaliação confirmada" style={styles.confirmTag}>
              <BadgeCheck color={colors.ok} size={18} strokeWidth={1.5} />
            </View>
          ) : null}
          {starred ? (
            <Animated.View style={[styles.statusMark, popStyle]}>
              {burstTone === 'star' ? <Animated.View pointerEvents="none" style={[styles.burst, burstStyle]} /> : null}
              <Star color={colors.gold} fill={colors.gold} size={14} strokeWidth={2.15} />
            </Animated.View>
          ) : null}
        </View>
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
          style={({ pressed }) => [styles.card, styles.cardFill, selected && styles.cardSelected, pressed && styles.cardPressed]}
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
        style={[styles.shell, styles.cardFill]}
        onLayout={(event) => {
          const next = Math.round(event.nativeEvent.layout.width)
          if (next > 0) cardWidth.set(next)
        }}
      >
        {canStar ? (
          <Animated.View pointerEvents="none" style={[styles.layer, styles.starBase, starLayerStyle]}>
            <Animated.View style={[StyleSheet.absoluteFill, styles.starStrong, armedStyle]} />
            <Animated.View style={[styles.actionSlot, starSlotStyle]}>
              <StarGlyph color={colors.navy} fill={starred ? 'transparent' : colors.navy} size={22} strokeWidth={1.5} />
              <Text style={[styles.actionLabel, styles.actionLabelOnAccent]}>{starred ? 'Tirar estrela' : 'Estrela'}</Text>
            </Animated.View>
          </Animated.View>
        ) : null}
        {canConfirm ? (
          <Animated.View pointerEvents="none" style={[styles.layer, styles.confirmBase, confirmLayerStyle]}>
            <Animated.View style={[StyleSheet.absoluteFill, styles.confirmStrong, armedStyle]} />
            <Animated.View style={[styles.actionSlot, confirmSlotStyle]}>
              <BadgeCheck color={colors.white} size={22} strokeWidth={1.5} />
              <Text style={styles.actionLabel}>{confirmed ? 'Desfazer' : 'Confirmar'}</Text>
            </Animated.View>
          </Animated.View>
        ) : null}

        <GestureDetector gesture={pan}>
          <Animated.View style={[styles.cardFill, cardSlideStyle]}>
            <Pressable
              accessibilityHint="Abre a avaliação. Deslize para a direita para estrela, para a esquerda para confirmar"
              accessibilityLabel={a11yLabel}
              accessibilityRole="button"
              accessibilityState={{ selected }}
              style={({ pressed }) => [styles.card, styles.cardFill, selected && styles.cardSelected, pressed && styles.cardPressed]}
              onPress={() => {
                if (locked.get() || Math.abs(x.get()) > 2) return
                onPressRef.current()
              }}
            >
              {body}
            </Pressable>
          </Animated.View>
        </GestureDetector>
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
  starBase: { backgroundColor: colors.warnSoft, justifyContent: 'flex-start' },
  starStrong: { backgroundColor: colors.gold },
  confirmBase: { backgroundColor: colors.okStrong, justifyContent: 'flex-end' },
  confirmStrong: { backgroundColor: colors.okStrong },
  actionSlot: {
    width: ICON_ZONE,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
  },
  actionLabel: { color: colors.white, fontFamily: font.semibold, fontSize: typography.micro.fontSize, letterSpacing: 0.1 },
  actionLabelOnAccent: { color: colors.navy },
  card: {
    ...listSurface,
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 8,
    minHeight: 88,
    paddingVertical: 14,
    paddingHorizontal: 16,
  },
  cardFill: { flexGrow: 1, alignSelf: 'stretch' },
  cardPressed: { opacity: 0.92 },
  cardSelected: { borderColor: colors.navy, borderWidth: 1.5, backgroundColor: colors.white },
  burst: {
    position: 'absolute',
    width: 18,
    height: 18,
    borderRadius: 9,
    borderWidth: 2,
    borderColor: colors.gold,
  },
  confirmTag: { width: 28, height: 28, marginHorizontal: 0, alignItems: 'center', justifyContent: 'center', borderRadius: radius.pill, backgroundColor: colors.okSoft },
  trailingTop: { alignItems: 'flex-end', gap: 8 },
  trailing: { alignSelf: 'stretch', alignItems: 'flex-end', justifyContent: 'space-between', paddingLeft: 2, paddingTop: 2 },
  time: { color: colors.muted, fontFamily: font.medium, ...typography.meta, fontVariant: ['tabular-nums'] },
  copy: { flexGrow: 1, flexShrink: 1, minWidth: 0 },
  titleRow: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 8 },
  title: { flexShrink: 1, minWidth: 0, color: colors.navy, fontFamily: font.semibold, ...typography.itemTitle },
  titleSlot: { flexBasis: '100%' },
  bed: {
    flexDirection: 'row',
    alignItems: 'center',
    flexShrink: 1,
    maxWidth: '100%',
    gap: 4,
    backgroundColor: colors.white,
    borderRadius: radius.pill,
    paddingVertical: 2,
    paddingLeft: 8,
    paddingRight: 8,
    minHeight: 28,
  },
  bedLabel: { flexShrink: 1, color: colors.muted, fontFamily: font.medium, fontSize: typography.meta.fontSize },
  bedValue: { flexShrink: 1, color: colors.navy, fontFamily: font.semibold, fontSize: typography.meta.fontSize, fontVariant: ['tabular-nums'] },
  statusMark: { width: 28, height: 28, borderRadius: radius.pill, backgroundColor: colors.warnSoft, alignItems: 'center', justifyContent: 'center' },
  titleMuted: { color: colors.body, fontFamily: font.semibold },
  draftTag: { minHeight: 28, justifyContent: 'center', paddingHorizontal: 9, borderRadius: radius.pill, backgroundColor: colors.warnSoft },
  draftMark: { color: colors.warn, fontFamily: font.semibold, fontSize: typography.meta.fontSize },
  marks: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 8, marginTop: 4 },
  mark: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    maxWidth: '100%',
    backgroundColor: colors.white,
    borderRadius: radius.pill,
    paddingVertical: 2,
    paddingHorizontal: 8,
    minHeight: 28,
  },
  markLabel: { flexShrink: 1, color: colors.muted, fontFamily: font.medium, fontSize: typography.meta.fontSize },
  markValue: { flexShrink: 1, color: colors.navy, fontFamily: font.semibold, fontSize: typography.meta.fontSize, fontVariant: ['tabular-nums'] },
  subject: { marginTop: 8 },
  meta: { color: colors.muted, fontFamily: font.medium, ...typography.secondary, marginTop: 2 },
  formFoot: { color: colors.muted, fontFamily: font.regular, ...typography.meta, marginTop: 5 },
  customFields: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'flex-start', gap: 0, marginTop: 10, paddingVertical: 8, borderTopWidth: StyleSheet.hairlineWidth, borderBottomWidth: StyleSheet.hairlineWidth, borderColor: colors.lineSoft },
  customField: { flexGrow: 1, flexShrink: 1, flexBasis: 112, minWidth: 0, gap: 2, paddingHorizontal: 8, paddingVertical: 3, justifyContent: 'flex-start' },
  customFieldLabel: { color: colors.muted, fontFamily: font.medium, ...typography.meta },
  customFieldValue: { color: colors.ink, fontFamily: font.semibold, ...typography.label },
  formIdentity: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'baseline', columnGap: 8, rowGap: 4 },
  formIdentityName: { flexGrow: 1, flexShrink: 1, flexBasis: 160 },
  evaluationId: { color: colors.muted, fontFamily: font.semibold, fontSize: typography.meta.fontSize, fontVariant: ['tabular-nums'], marginLeft: 'auto' },
  footer: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', columnGap: 8, rowGap: 6, marginTop: 'auto', paddingTop: 8, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.lineSoft },
  author: { flexDirection: 'row', alignItems: 'center', gap: 8, maxWidth: '100%', minHeight: 28, paddingRight: 8, paddingLeft: 2, borderRadius: radius.pill, backgroundColor: colors.white },
  authorMark: { width: 28, height: 28, borderRadius: radius.pill, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.navySoft },
  authorName: { flexShrink: 1, color: colors.ink, fontFamily: font.semibold, ...typography.meta },
})
