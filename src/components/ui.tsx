import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { useFocusEffect } from '@react-navigation/native'
import { setStatusBarStyle } from 'expo-status-bar'
import {
  ActivityIndicator,
  Animated,
  Easing,
  FlatList,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
  useWindowDimensions,
  type StyleProp,
  type TextInputProps,
  type ViewStyle,
} from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { AlertCircle, Check, CheckCircle2, ChevronDown, ChevronLeft, Inbox, type LucideIcon } from 'lucide-react-native'
import { FadeIn, PressableScale, Skeleton, stagger } from './motion'
import { useLayout } from '../layout'
import { colors, font, motion, radius, shadowSoft, shadowStrong } from '../theme'

export type Icon = LucideIcon

export function useStatusBar(style: 'light' | 'dark') {
  useFocusEffect(
    useCallback(() => {
      setStatusBarStyle(style, true)
    }, [style]),
  )
}

export function AlertBox({ tone, message }: { tone: 'error' | 'ok'; message: string }) {
  const Glyph = tone === 'ok' ? CheckCircle2 : AlertCircle
  return (
    <FadeIn>
      <View accessibilityRole="alert" style={[styles.alert, tone === 'ok' ? styles.alertOk : styles.alertError]}>
        <Glyph color={tone === 'ok' ? colors.ok : colors.danger} size={18} strokeWidth={2} />
        <Text style={[styles.alertText, { color: tone === 'ok' ? colors.ok : colors.danger }]}>{message}</Text>
      </View>
    </FadeIn>
  )
}

export function ScreenHeading({ title, kicker, hint, action }: { title: string; kicker?: string; hint?: string; action?: ReactNode }) {
  return (
    <FadeIn style={styles.headingBlock}>
      <View style={styles.headingRow}>
        <View style={styles.headingCopy}>
          {kicker ? <Text style={styles.kicker}>{kicker}</Text> : null}
          <Text style={styles.heading}>{title}</Text>
        </View>
        {action}
      </View>
      {hint ? <Text style={styles.hint}>{hint}</Text> : null}
    </FadeIn>
  )
}

export function TopBar({ title, kicker, onBack, right, children }: { title: string; kicker?: string; onBack: () => void; right?: ReactNode; children?: ReactNode }) {
  const insets = useSafeAreaInsets()
  useStatusBar('light')
  return (
    <View style={[styles.topBar, { paddingTop: insets.top + 8 }]}>
      <View style={styles.topBarGlow} />
      <View style={styles.topBarInner}>
        <View style={styles.topBarNav}>
          <PressableScale accessibilityLabel="Voltar" hitSlop={10} onPress={onBack} style={styles.back}>
            <ChevronLeft color={colors.white} size={20} strokeWidth={2.25} />
          </PressableScale>
          <View style={styles.topBarNavRight}>{right}</View>
        </View>
        <View style={styles.topBarCopy}>
          {kicker ? (
            <Text numberOfLines={1} style={styles.topKicker}>
              {kicker}
            </Text>
          ) : null}
          <Text accessibilityRole="header" numberOfLines={2} style={styles.topTitle}>
            {title}
          </Text>
        </View>
        {children ? <View style={styles.topBarBelow}>{children}</View> : null}
      </View>
    </View>
  )
}

export function Field({
  label,
  required,
  hint,
  error,
  icon: Glyph,
  variant = 'card',
  style,
  onFocus,
  onBlur,
  ...props
}: { label?: string; required?: boolean; hint?: string; error?: string; icon?: Icon; variant?: 'card' | 'fill' | 'plain' } & TextInputProps) {
  const [focused, setFocused] = useState(false)
  const message = error || hint
  return (
    <View style={styles.field}>
      {label ? <Label required={required} text={label} /> : null}
      <View
        style={[
          styles.box,
          variantStyle(variant),
          focused && !error && styles.boxFocus,
          error ? styles.boxError : null,
          props.multiline && styles.boxMulti,
        ]}
      >
        {Glyph ? <Glyph color={error ? colors.danger : focused ? colors.navy : colors.faint} size={18} strokeWidth={2} /> : null}
        <TextInput
          accessibilityHint={error}
          placeholderTextColor={colors.faint}
          style={[styles.input, props.multiline && styles.inputMulti, style]}
          onBlur={(event) => {
            setFocused(false)
            onBlur?.(event)
          }}
          onFocus={(event) => {
            setFocused(true)
            onFocus?.(event)
          }}
          {...props}
        />
      </View>
      {message ? <Text style={[styles.fieldHint, error ? styles.fieldError : null]}>{message}</Text> : null}
    </View>
  )
}

export type Option = { value: string; label: string; hint?: string }

export function Choice({
  label,
  value,
  options,
  onChange,
  disabled,
  required,
  hint,
  error,
  icon: Glyph,
  variant = 'card',
  title,
  placeholder = 'Selecione',
}: {
  label?: string
  value: string
  options: Option[]
  onChange: (value: string) => void
  disabled?: boolean
  required?: boolean
  hint?: string
  error?: string
  icon?: Icon
  variant?: 'card' | 'fill' | 'plain' | 'chip'
  title?: string
  placeholder?: string
}) {
  const [open, setOpen] = useState(false)
  const current = options.find((option) => option.value === value)
  const empty = !current || current.value === ''
  const chip = variant === 'chip'
  const chipOn = chip && !empty
  const message = error || hint
  const ink = chipOn ? colors.white : error ? colors.danger : colors.navy
  return (
    <View style={[styles.field, chip && styles.fieldChip]}>
      {label && !chip ? <Label required={required} text={label} /> : null}
      <PressableScale
        accessibilityRole="button"
        accessibilityState={{ selected: chipOn }}
        disabled={disabled}
        scaleTo={0.97}
        style={[chip ? styles.boxChip : styles.box, chip ? null : variantStyle(variant), chipOn && styles.boxChipOn, !chip && error ? styles.boxError : null, disabled && styles.disabled]}
        onPress={() => setOpen(true)}
      >
        {Glyph ? <Glyph color={ink} size={chip ? 14 : 18} strokeWidth={2.15} /> : null}
        <Text numberOfLines={1} style={[chip ? styles.chipText : styles.choiceText, chipOn && styles.chipTextOn, empty && !chipOn && styles.placeholder]}>
          {current?.label ?? placeholder}
        </Text>
        <ChevronDown color={chipOn ? colors.white : colors.muted} size={chip ? 14 : 18} strokeWidth={2.15} />
      </PressableScale>
      {message ? <Text style={[styles.fieldHint, error ? styles.fieldError : null]}>{message}</Text> : null}
      <Sheet open={open} scroll={options.length <= 16} title={title ?? label ?? 'Selecione'} onClose={() => setOpen(false)}>
        {options.length > 16 ? (
          <ChoiceList options={options} value={value} onPick={(next) => { onChange(next); setOpen(false) }} />
        ) : (
          options.map((option) => {
            const selected = option.value === value
            return (
              <Pressable
                key={option.value || 'empty'}
                style={({ pressed }) => [styles.sheetItem, selected && styles.sheetItemOn, pressed && styles.sheetItemPressed]}
                onPress={() => {
                  onChange(option.value)
                  setOpen(false)
                }}
              >
                <View style={styles.sheetCopy}>
                  <Text style={[styles.sheetText, selected && styles.sheetTextOn]}>{option.label}</Text>
                  {option.hint ? <Text style={styles.sheetHint}>{option.hint}</Text> : null}
                </View>
                {selected ? (
                  <View style={styles.sheetCheck}>
                    <Check color={colors.white} size={14} strokeWidth={3} />
                  </View>
                ) : null}
              </Pressable>
            )
          })
        )}
      </Sheet>
    </View>
  )
}

function ChoiceList({ options, value, onPick }: { options: Option[]; value: string; onPick: (value: string) => void }) {
  const [query, setQuery] = useState('')
  const filtered = useMemo(() => {
    const term = query.trim().toLocaleLowerCase('pt-BR')
    if (!term) return options
    return options.filter((option) => option.label.toLocaleLowerCase('pt-BR').includes(term))
  }, [options, query])
  return (
    <View style={styles.choiceList}>
      <Field placeholder="Buscar" value={query} variant="fill" onChangeText={setQuery} />
      <FlatList
        style={styles.choiceListFill}
        data={filtered}
        keyExtractor={(option) => option.value || 'empty'}
        keyboardShouldPersistTaps="handled"
        initialNumToRender={14}
        windowSize={7}
        renderItem={({ item }) => {
          const selected = item.value === value
          return (
            <Pressable
              style={({ pressed }) => [styles.sheetItem, selected && styles.sheetItemOn, pressed && styles.sheetItemPressed]}
              onPress={() => onPick(item.value)}
            >
              <View style={styles.sheetCopy}>
                <Text style={[styles.sheetText, selected && styles.sheetTextOn]}>{item.label}</Text>
                {item.hint ? <Text style={styles.sheetHint}>{item.hint}</Text> : null}
              </View>
              {selected ? (
                <View style={styles.sheetCheck}>
                  <Check color={colors.white} size={14} strokeWidth={3} />
                </View>
              ) : null}
            </Pressable>
          )
        }}
      />
    </View>
  )
}

export function Sheet({ open, title, onClose, children, scroll = true }: { open: boolean; title: string; onClose: () => void; children: ReactNode; scroll?: boolean }) {
  const [mounted, setMounted] = useState(open)
  const progress = useRef(new Animated.Value(0)).current
  const { height } = useWindowDimensions()
  const layout = useLayout()
  const insets = useSafeAreaInsets()
  const dialog = layout.isTablet

  useEffect(() => {
    if (open) {
      setMounted(true)
      Animated.spring(progress, { toValue: 1, speed: 16, bounciness: 3, useNativeDriver: motion.native }).start()
    } else if (mounted) {
      Animated.timing(progress, { toValue: 0, duration: motion.fast + 40, easing: Easing.in(Easing.cubic), useNativeDriver: motion.native }).start(() => setMounted(false))
    }
  }, [mounted, open, progress])

  if (!mounted) return null
  const translateY = progress.interpolate({ inputRange: [0, 1], outputRange: [height * 0.6, 0] })
  const sheetHeight = height * (dialog ? 0.8 : 0.78)
  return (
    <Modal transparent animationType="none" visible onRequestClose={onClose}>
      <View style={[styles.sheetRoot, dialog && styles.sheetRootDialog]}>
        <Animated.View style={[styles.backdrop, { opacity: progress }]}>
          <Pressable accessibilityLabel="Fechar" style={StyleSheet.absoluteFill} onPress={onClose} />
        </Animated.View>
        <Animated.View
          style={[
            styles.sheet,
            dialog && styles.sheetDialog,
            scroll ? { maxHeight: sheetHeight } : { height: sheetHeight },
            { paddingBottom: dialog ? 22 : insets.bottom + 16, transform: [{ translateY }] },
          ]}
        >
          {dialog ? null : <View style={styles.grabber} />}
          <Text style={[styles.sheetTitle, dialog && styles.sheetTitleDialog]}>{title}</Text>
          {scroll ? <ScrollView bounces={false} style={styles.sheetList}>{children}</ScrollView> : <View style={styles.sheetBody}>{children}</View>}
        </Animated.View>
      </View>
    </Modal>
  )
}

export function Card({ children, onPress, style, delay = 0 }: { children: ReactNode; onPress?: () => void; style?: StyleProp<ViewStyle>; delay?: number }) {
  return (
    <FadeIn delay={delay}>
      {onPress ? (
        <PressableScale style={[layout.card, style]} onPress={onPress}>
          {children}
        </PressableScale>
      ) : (
        <View style={[layout.card, style]}>{children}</View>
      )}
    </FadeIn>
  )
}

export type ButtonTone = 'solid' | 'soft' | 'ghost' | 'inverse' | 'danger' | 'ok' | 'okSoft' | 'dangerSoft'

function buttonInk(tone: ButtonTone): string {
  if (tone === 'solid' || tone === 'danger' || tone === 'ok') return colors.white
  if (tone === 'dangerSoft') return colors.danger
  if (tone === 'okSoft') return colors.ok
  return colors.navy
}

/** CTA do app: solid = ação principal; soft = secundária; ok/danger = estado; dangerSoft = destrutiva leve. */
export function PrimaryButton({
  title,
  onPress,
  disabled,
  icon: Glyph,
  iconEnd,
  tone = 'solid',
  size = 'md',
  style,
  label,
  loading,
}: {
  title: string
  label?: string
  onPress: () => void
  disabled?: boolean
  icon?: Icon
  iconEnd?: boolean
  tone?: ButtonTone
  size?: 'sm' | 'md' | 'lg'
  style?: StyleProp<ViewStyle>
  loading?: boolean
}) {
  const textColor = buttonInk(tone)
  const iconOnly = !title
  const glyph = Glyph ? <Glyph color={textColor} size={size === 'sm' ? 16 : 18} strokeWidth={2.25} /> : null
  return (
    <PressableScale
      accessibilityLabel={label ?? title}
      accessibilityRole="button"
      accessibilityState={{ busy: Boolean(loading), disabled: Boolean(disabled || loading) }}
      disabled={disabled || loading}
      style={[
        styles.button,
        styles[`button_${size}`],
        styles[`button_${tone}`],
        iconOnly && styles.buttonIconOnly,
        iconOnly && size === 'lg' && styles.buttonIconOnlyLg,
        disabled && !loading && styles.disabled,
        loading && styles.busy,
        style,
      ]}
      onPress={onPress}
    >
      {loading ? (
        <ActivityIndicator color={textColor} size="small" />
      ) : (
        <>
          {!iconEnd ? glyph : null}
          {title ? (
            <Text numberOfLines={1} style={[styles.buttonText, size === 'sm' && styles.buttonTextSm, { color: textColor }]}>
              {title}
            </Text>
          ) : null}
          {iconEnd ? glyph : null}
        </>
      )}
    </PressableScale>
  )
}

/** Rodapé de ação (salvar / continuar): barra branca compartilhada por editor e avaliação. */
export function FooterBar({ children }: { children: ReactNode }) {
  const insets = useSafeAreaInsets()
  return (
    <View style={[styles.footerBar, { paddingBottom: Math.max(insets.bottom, 14) }]}>
      <View style={styles.footerBarInner}>{children}</View>
    </View>
  )
}

export function IconTile({ icon: Glyph, tone = 'navy' }: { icon: Icon; tone?: 'navy' | 'soft' }) {
  return (
    <View style={[styles.tile, tone === 'navy' ? styles.tileNavy : styles.tileSoft]}>
      <Glyph color={tone === 'navy' ? colors.white : colors.navy} size={18} strokeWidth={2} />
    </View>
  )
}

export function EmptyState({ message, hint, icon: Glyph = Inbox }: { message: string; hint?: string; icon?: Icon }) {
  return (
    <FadeIn style={styles.empty}>
      <View style={styles.emptyIcon}>
        <Glyph color={colors.navy} size={22} strokeWidth={1.75} />
      </View>
      <Text style={styles.emptyText}>{message}</Text>
      {hint ? <Text style={styles.emptyHint}>{hint}</Text> : null}
    </FadeIn>
  )
}

export function SkeletonList({ count = 4, avatar = true }: { count?: number; avatar?: boolean }) {
  return (
    <View>
      {Array.from({ length: count }, (_, index) => (
        <FadeIn key={index} delay={stagger(index)}>
          <View style={[layout.card, styles.skeletonRow]}>
            {avatar ? <Skeleton height={44} radius={14} width={44} /> : null}
            <View style={styles.skeletonCopy}>
              <Skeleton height={14} width="62%" />
              <Skeleton height={11} style={styles.skeletonGap} width="40%" />
            </View>
            <Skeleton height={22} radius={11} width={64} />
          </View>
        </FadeIn>
      ))}
    </View>
  )
}

function Label({ text, required }: { text: string; required?: boolean }) {
  return (
    <Text style={styles.label}>
      {text}
      {required ? <Text style={styles.required}> *</Text> : null}
    </Text>
  )
}

function variantStyle(variant: 'card' | 'fill' | 'plain' | 'chip') {
  if (variant === 'fill') return styles.boxFill
  if (variant === 'plain') return styles.boxPlain
  return styles.boxCard
}

export const layout = StyleSheet.create({
  page: { flex: 1, backgroundColor: colors.page },
  content: {
    width: '100%',
    maxWidth: 720,
    alignSelf: 'center',
    paddingHorizontal: 20,
    paddingTop: 16,
    paddingBottom: 140,
  },
  card: {
    backgroundColor: colors.white,
    borderRadius: 20,
    padding: 16,
    marginBottom: 10,
    ...shadowSoft,
  },
})

const styles = StyleSheet.create({
  alert: { flexDirection: 'row', alignItems: 'center', gap: 10, borderRadius: radius.md, paddingVertical: 12, paddingHorizontal: 14, marginBottom: 12 },
  alertError: { backgroundColor: colors.dangerSoft },
  alertOk: { backgroundColor: colors.okSoft },
  alertText: { flex: 1, fontFamily: font.semibold, fontSize: 13, lineHeight: 18 },
  headingBlock: { marginBottom: 18 },
  headingRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  headingCopy: { flex: 1 },
  kicker: { color: colors.muted, fontFamily: font.bold, fontSize: 11, letterSpacing: 1.6, textTransform: 'uppercase', marginBottom: 4 },
  heading: { color: colors.ink, fontFamily: font.display, fontSize: 30, letterSpacing: -0.6 },
  hint: { color: colors.muted, fontFamily: font.medium, marginTop: 6, fontSize: 14, lineHeight: 20 },
  topBar: { width: '100%', backgroundColor: colors.navy, paddingHorizontal: 20, paddingBottom: 22, borderBottomLeftRadius: 28, borderBottomRightRadius: 28, overflow: 'hidden' },
  topBarGlow: { position: 'absolute', right: -80, top: -120, width: 260, height: 260, borderRadius: 130, backgroundColor: 'rgba(255,255,255,0.04)' },
  topBarInner: { width: '100%', maxWidth: 720, alignSelf: 'center' },
  topBarNav: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12, marginBottom: 14 },
  back: { width: 40, height: 40, borderRadius: 14, backgroundColor: 'rgba(255,255,255,0.12)', alignItems: 'center', justifyContent: 'center' },
  topBarNavRight: { minWidth: 40, alignItems: 'flex-end' },
  topBarCopy: { width: '100%' },
  topBarBelow: { width: '100%', marginTop: 16 },
  topKicker: { color: colors.brandGlow, fontFamily: font.semibold, fontSize: 13, letterSpacing: 0.2, marginBottom: 4 },
  topTitle: { color: colors.white, fontFamily: font.extrabold, fontSize: 28, letterSpacing: -0.8, lineHeight: 32 },
  field: { marginBottom: 16 },
  fieldChip: { marginBottom: 0 },
  label: { color: colors.muted, fontFamily: font.semibold, fontSize: 12, marginBottom: 8, letterSpacing: 0.2 },
  required: { color: colors.danger },
  fieldHint: { color: colors.muted, fontFamily: font.medium, fontSize: 12, marginTop: 8 },
  fieldError: { color: colors.danger, fontFamily: font.semibold },
  box: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 52, borderRadius: 16, paddingHorizontal: 16, borderWidth: 1.5, borderColor: 'transparent' },
  boxCard: { backgroundColor: colors.white, borderColor: colors.lineSoft, ...shadowSoft },
  boxFill: { backgroundColor: colors.fill },
  boxPlain: { backgroundColor: colors.white, borderColor: colors.line },
  boxChip: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    gap: 6,
    minHeight: 36,
    maxWidth: 220,
    paddingHorizontal: 12,
    borderRadius: radius.pill,
    backgroundColor: colors.white,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.line,
  },
  boxChipOn: { backgroundColor: colors.navy, borderColor: colors.navy },
  chipText: { flexShrink: 1, color: colors.body, fontFamily: font.semibold, fontSize: 13 },
  chipTextOn: { color: colors.white, fontFamily: font.bold },
  boxFocus: { borderColor: colors.navy, backgroundColor: colors.white },
  boxError: { borderColor: colors.danger, backgroundColor: colors.dangerSoft },
  boxMulti: { alignItems: 'flex-start', paddingVertical: 12 },
  input: { flex: 1, color: colors.ink, fontFamily: font.medium, fontSize: 15, paddingVertical: 12, outlineStyle: 'none' } as never,
  inputMulti: { minHeight: 72, textAlignVertical: 'top', paddingVertical: 2 },
  choiceText: { flex: 1, color: colors.ink, fontFamily: font.semibold, fontSize: 16, lineHeight: 22 },
  placeholder: { color: colors.faint, fontFamily: font.medium },
  disabled: { opacity: 0.5 },
  busy: { opacity: 0.85 },
  sheetRoot: { flex: 1, justifyContent: 'flex-end' },
  sheetRootDialog: { justifyContent: 'center', paddingHorizontal: 32 },
  sheetDialog: { borderRadius: 28, maxWidth: 640, paddingHorizontal: 20, paddingTop: 22 },
  sheetTitleDialog: { fontSize: 22, paddingBottom: 14 },
  backdrop: { position: 'absolute', top: 0, right: 0, bottom: 0, left: 0, backgroundColor: 'rgba(14, 20, 40, 0.45)' },
  sheet: { width: '100%', maxWidth: 720, alignSelf: 'center', backgroundColor: colors.white, borderTopLeftRadius: 28, borderTopRightRadius: 28, paddingHorizontal: 12, paddingTop: 10, ...shadowStrong },
  grabber: { alignSelf: 'center', width: 40, height: 5, borderRadius: 3, backgroundColor: colors.line, marginBottom: 12 },
  sheetTitle: { color: colors.ink, fontFamily: font.display, fontSize: 20, paddingHorizontal: 12, paddingBottom: 10 },
  sheetList: { flexGrow: 0 },
  sheetBody: { flex: 1, minHeight: 0 },
  choiceList: { flex: 1, minHeight: 0, gap: 8 },
  choiceListFill: { flex: 1 },
  sheetItem: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 14, paddingHorizontal: 14, borderRadius: radius.md, marginBottom: 2 },
  sheetItemOn: { backgroundColor: colors.navySoft },
  sheetItemPressed: { backgroundColor: colors.fill },
  sheetCopy: { flex: 1 },
  sheetText: { color: colors.body, fontFamily: font.medium, fontSize: 15, lineHeight: 20 },
  sheetTextOn: { color: colors.navy, fontFamily: font.bold },
  sheetHint: { color: colors.muted, fontFamily: font.medium, fontSize: 12, marginTop: 2 },
  sheetCheck: { width: 22, height: 22, borderRadius: 11, backgroundColor: colors.navy, alignItems: 'center', justifyContent: 'center' },
  button: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, borderRadius: radius.lg, paddingHorizontal: 16 },
  button_sm: { minHeight: 40, borderRadius: radius.md, paddingHorizontal: 12 },
  button_md: { minHeight: 48 },
  button_lg: { minHeight: 56, borderRadius: 20, paddingHorizontal: 18 },
  button_solid: { backgroundColor: colors.navy, ...shadowStrong, shadowOpacity: 0.22 },
  button_soft: { backgroundColor: colors.fill, borderWidth: 1.5, borderColor: colors.line },
  button_ghost: { backgroundColor: 'transparent' },
  button_inverse: { backgroundColor: colors.white },
  button_danger: { backgroundColor: colors.danger, ...shadowStrong, shadowOpacity: 0.18 },
  button_ok: { backgroundColor: colors.ok, ...shadowStrong, shadowOpacity: 0.18 },
  button_dangerSoft: { backgroundColor: colors.dangerSoft, borderWidth: 1.5, borderColor: colors.dangerSoft },
  button_okSoft: { backgroundColor: colors.okSoft, borderWidth: 1.5, borderColor: colors.okSoft },
  buttonIconOnly: { paddingHorizontal: 0, minWidth: 48 },
  buttonIconOnlyLg: { minWidth: 56 },
  buttonText: { fontFamily: font.bold, fontSize: 15, flexShrink: 1 },
  buttonTextSm: { fontSize: 13 },
  footerBar: {
    width: '100%',
    paddingHorizontal: 16,
    paddingTop: 12,
    backgroundColor: colors.white,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.line,
    ...shadowSoft,
    shadowOffset: { width: 0, height: -4 },
  },
  footerBarInner: { width: '100%', maxWidth: 840, alignSelf: 'center', gap: 10 },
  tile: { width: 44, height: 44, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
  tileNavy: { backgroundColor: colors.navy },
  tileSoft: { backgroundColor: colors.navySoft },
  empty: { alignItems: 'center', paddingVertical: 36, paddingHorizontal: 24, backgroundColor: colors.white, borderRadius: 20, ...shadowSoft },
  emptyIcon: { width: 52, height: 52, borderRadius: 18, backgroundColor: colors.navySoft, alignItems: 'center', justifyContent: 'center', marginBottom: 14 },
  emptyText: { color: colors.ink, fontFamily: font.bold, fontSize: 15, textAlign: 'center' },
  emptyHint: { color: colors.muted, fontFamily: font.medium, fontSize: 13, textAlign: 'center', marginTop: 6, lineHeight: 19 },
  skeletonRow: { flexDirection: 'row', alignItems: 'center', gap: 14 },
  skeletonCopy: { flex: 1 },
  skeletonGap: { marginTop: 8 },
})
