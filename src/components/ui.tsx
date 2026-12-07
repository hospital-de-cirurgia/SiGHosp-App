import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { useFocusEffect } from '@react-navigation/native'
import { setStatusBarStyle } from 'expo-status-bar'
import {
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
import { AlertCircle, Check, CheckCircle2, ChevronDown, ChevronLeft, Inbox, Plus, Search, X, type LucideIcon } from 'lucide-react-native'
import { afterUi, FadeIn, PressableScale, Skeleton, stagger } from './motion'
import { LoadingDots } from './LoadingDots'
import { useLayout } from '../layout'
import { colors, font, motion, radius, shadowSoft, shadowStrong } from '../theme'

export type Icon = LucideIcon

/** Tela no painel-cartão do tablet: status bar fica sobre a faixa navy de fora; o TopBar navy do detalhe continua azul. */
export const InPaneContext = createContext(false)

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

export function FieldMessage({ error, hint }: { error?: string; hint?: string }) {
  if (!error && !hint) return null
  return error ? (
    <View accessibilityRole="alert" style={styles.fieldMessage}>
      <AlertCircle accessible={false} color={colors.danger} size={16} strokeWidth={2} />
      <Text style={styles.fieldMessageText}>{error}</Text>
    </View>
  ) : <Text style={styles.fieldHint}>{hint}</Text>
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

export function TopBar({ title, kicker, onBack, right, children, variant = 'light', contentMaxWidth }: {
  title: string
  kicker?: string
  onBack: () => void
  right?: ReactNode
  children?: ReactNode
  variant?: 'light' | 'navy'
  contentMaxWidth?: number
}) {
  const insets = useSafeAreaInsets()
  const inPane = useContext(InPaneContext)
  const navy = variant === 'navy'
  useStatusBar(navy || inPane ? 'light' : 'dark')
  return (
    <View style={[styles.topBar, navy && styles.topBarNavy, inPane && navy && styles.topBarNavyInPane, { paddingTop: insets.top + 8 }]}>
      <View style={[styles.topBarInner, contentMaxWidth ? { maxWidth: contentMaxWidth } : null]}>
        <View style={styles.topBarNav}>
          <PressableScale accessibilityLabel="Voltar" accessibilityRole="button" hitSlop={4} onPress={onBack} style={[styles.back, navy && styles.backNavy]}>
            <ChevronLeft color={navy ? colors.white : colors.navy} size={20} strokeWidth={2.25} />
          </PressableScale>
          <View style={styles.topBarCopy}>
            {kicker ? (
              <Text numberOfLines={1} style={[styles.topKicker, navy && styles.topKickerNavy]}>
                {kicker}
              </Text>
            ) : null}
            <Text accessibilityRole="header" numberOfLines={2} style={[styles.topTitle, navy && styles.topTitleNavy]}>
              {title}
            </Text>
          </View>
          {right ? <View style={styles.topBarNavRight}>{right}</View> : null}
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
  onClear,
  ...props
}: { label?: string; required?: boolean; hint?: string; error?: string; icon?: Icon; variant?: 'card' | 'fill' | 'plain'; onClear?: () => void } & TextInputProps) {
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
          accessibilityHint={message}
          accessibilityLabel={label}
          placeholderTextColor={colors.muted}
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
        {onClear && props.value ? (
          <Pressable accessibilityLabel="Limpar busca" accessibilityRole="button" hitSlop={8} style={styles.clearField} onPress={onClear}>
            <X color={colors.muted} size={18} strokeWidth={2} />
          </Pressable>
        ) : null}
      </View>
      <FieldMessage error={error} hint={hint} />
    </View>
  )
}

export type Option = { value: string; label: string; hint?: string }
const SEARCHABLE_OPTION_THRESHOLD = 8
/** Chip visual de 36 com alvo de 48 (Android); só vertical, para não invadir o chip vizinho. */
export const CHIP_HIT_SLOP = { top: 6, bottom: 6 }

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
  const ink = error ? colors.danger : colors.navy
  const searchable = options.length > SEARCHABLE_OPTION_THRESHOLD
  return (
    <View style={[styles.field, chip && styles.fieldChip]}>
      {label && !chip ? <Label required={required} text={label} /> : null}
      <PressableScale
        accessibilityLabel={`${label ?? title ?? 'Selecionar'}: ${current?.label ?? placeholder}`}
        accessibilityHint="Abre a lista de opções"
        accessibilityRole="button"
        accessibilityState={{ selected: !empty, expanded: open, disabled }}
        disabled={disabled}
        hitSlop={chip ? CHIP_HIT_SLOP : undefined}
        scaleTo={0.97}
        style={[chip ? styles.boxChip : styles.choiceTrigger, chip ? null : variantStyle(variant), chipOn && styles.boxChipOn, error && (chip ? styles.boxChipError : styles.choiceError), disabled && styles.disabled]}
        onPress={() => setOpen(true)}
      >
        {Glyph ? <Glyph color={ink} size={chip ? 14 : 18} strokeWidth={2.15} /> : null}
        <Text numberOfLines={1} style={[chip ? styles.chipText : styles.choiceText, chipOn && styles.chipTextOn, empty && !chipOn && styles.placeholder]}>
          {current?.label ?? placeholder}
        </Text>
        <ChevronDown color={chipOn ? colors.navy : colors.muted} size={chip ? 14 : 18} strokeWidth={2.15} />
      </PressableScale>
      <FieldMessage error={error} hint={hint} />
      <Sheet open={open} scroll={!searchable} title={title ?? label ?? 'Selecione'} onClose={() => setOpen(false)}>
        {searchable ? (
          <ChoiceList options={options} selectedValues={[value]} onPick={(next) => { onChange(next); setOpen(false) }} />
        ) : (
          options.map((option) => {
            const selected = option.value === value
            return (
              <Pressable
                key={option.value || 'empty'}
                accessibilityRole="radio"
                accessibilityState={{ selected }}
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

export function MultipleChoice({ options, values, title, disabled, onChange, variant = 'card', icon: Glyph, placeholder }: {
  options: Option[]
  values: string[]
  title: string
  disabled?: boolean
  onChange: (values: string[]) => void
  variant?: 'card' | 'chip'
  icon?: Icon
  placeholder?: string
}) {
  const [open, setOpen] = useState(false)
  const selectedLabels = options.filter((option) => values.includes(option.value)).map((option) => option.label)
  const count = selectedLabels.length
  const summary = count ? `${count} ${count === 1 ? 'opção selecionada' : 'opções selecionadas'}` : 'Selecionar opções'
  const close = () => setOpen(false)
  const chip = variant === 'chip'
  const chipSummary = count ? (count === 1 ? selectedLabels[0] : `${count} selecionadas`) : (placeholder ?? summary)
  const sheet = (
    <Sheet open={open} scroll={false} title={title} onClose={close}>
      <ChoiceList
        multiple
        options={options}
        selectedValues={values}
        onPick={(next) => onChange(values.includes(next) ? values.filter((value) => value !== next) : [...values, next])}
      />
      <PrimaryButton title="Concluir seleção" onPress={close} />
    </Sheet>
  )

  return (
    <View style={chip ? styles.fieldChip : styles.multipleChoice}>
      <PressableScale
        accessibilityLabel={`${title}. ${summary}`}
        accessibilityRole="button"
        accessibilityState={{ disabled, expanded: open }}
        disabled={disabled}
        hitSlop={chip ? CHIP_HIT_SLOP : undefined}
        style={[chip ? styles.boxChip : styles.box, !chip && styles.boxFill, chip && count > 0 && styles.boxChipOn, disabled && styles.disabled]}
        onPress={() => setOpen(true)}
      >
        {Glyph ? <Glyph color={count ? colors.navy : colors.muted} size={chip ? 14 : 18} strokeWidth={2.15} /> : null}
        <Text numberOfLines={1} style={chip ? [styles.chipText, count > 0 && styles.chipTextOn] : styles.choiceText}>{chip ? chipSummary : summary}</Text>
        <ChevronDown color={count ? colors.navy : colors.muted} size={chip ? 14 : 18} strokeWidth={2.15} />
      </PressableScale>
      {count > 0 ? <Text numberOfLines={2} style={styles.fieldHint}>{selectedLabels.join(' · ')}</Text> : null}
      {sheet}
    </View>
  )
}

/**
 * Filtro de dashboard (filter chip): vazio fica tracejado com "+ Rótulo"; ativo mostra o valor e um ×
 * que limpa só esse filtro. A seleção é aplicada em lote no "Aplicar", depois que a folha fecha.
 */
export function FilterChip({ label, title, options, values, icon: Glyph, disabled, onChange }: {
  label: string
  title: string
  options: Option[]
  values: string[]
  icon?: Icon
  disabled?: boolean
  onChange: (values: string[]) => void
}) {
  const [open, setOpen] = useState(false)
  const [draft, setDraft] = useState(values)
  const pending = useRef<string[] | null>(null)
  const selected = options.filter((option) => values.includes(option.value)).map((option) => option.label)
  const count = selected.length
  const active = count > 0
  const unchanged = draft.length === values.length && draft.every((value) => values.includes(value))
  const show = () => {
    setDraft(values)
    pending.current = null
    setOpen(true)
  }
  return (
    <View style={[styles.filterChip, active ? styles.filterChipOn : styles.filterChipEmpty, disabled && styles.disabled]}>
      <PressableScale
        accessibilityHint="Abre as opções do filtro"
        accessibilityLabel={`${label}: ${active ? selected.join(', ') : 'todos'}`}
        accessibilityRole="button"
        accessibilityState={{ disabled, expanded: open }}
        disabled={disabled}
        hitSlop={CHIP_HIT_SLOP}
        scaleTo={0.96}
        style={[styles.filterChipMain, active && styles.filterChipMainOn]}
        onPress={show}
      >
        {active && Glyph ? <Glyph color={colors.navy} size={15} strokeWidth={2.2} /> : null}
        {active ? null : <Plus color={colors.muted} size={15} strokeWidth={2.4} />}
        <Text style={[styles.filterChipLabel, active && styles.filterChipLabelOn]}>{label}</Text>
        {active ? (
          <Text numberOfLines={1} style={styles.filterChipValue}>
            {count === 1 ? selected[0] : `${selected[0]} +${count - 1}`}
          </Text>
        ) : null}
      </PressableScale>
      {active ? (
        <Pressable
          accessibilityLabel={`Limpar filtro ${label}`}
          accessibilityRole="button"
          disabled={disabled}
          hitSlop={8}
          style={({ pressed }) => [styles.filterChipClear, pressed && styles.filterChipClearPressed]}
          onPress={() => afterUi(() => onChange([]))}
        >
          <X color={colors.navy} size={13} strokeWidth={2.8} />
        </Pressable>
      ) : null}
      <Sheet
        open={open}
        scroll={false}
        title={title}
        onClose={() => setOpen(false)}
        onClosed={() => {
          const next = pending.current
          pending.current = null
          if (next !== null) afterUi(() => onChange(next))
        }}
      >
        <ChoiceList
          multiple
          options={options}
          selectedValues={draft}
          onPick={(next) => setDraft((current) => (current.includes(next) ? current.filter((value) => value !== next) : [...current, next]))}
        />
        <View style={styles.filterSheetActions}>
          <PrimaryButton disabled={!draft.length} style={styles.filterSheetClear} title="Limpar" tone="soft" onPress={() => setDraft([])} />
          <PrimaryButton
            style={styles.filterSheetApply}
            title={draft.length ? 'Aplicar' : 'Mostrar todos'}
            onPress={() => {
              pending.current = unchanged ? null : [...draft]
              setOpen(false)
            }}
          />
        </View>
      </Sheet>
    </View>
  )
}

function ChoiceList({ options, selectedValues, onPick, multiple = false }: {
  options: Option[]
  selectedValues: string[]
  onPick: (value: string) => void
  multiple?: boolean
}) {
  const [query, setQuery] = useState('')
  const filtered = useMemo(() => {
    const term = query.trim().toLocaleLowerCase('pt-BR')
    if (!term) return options
    return options.filter((option) => option.label.toLocaleLowerCase('pt-BR').includes(term))
  }, [options, query])
  return (
    <View style={styles.choiceList}>
      <Field accessibilityLabel="Buscar opções" icon={Search} placeholder="Buscar opção" value={query} variant="fill" onChangeText={setQuery} />
      <FlatList
        style={styles.choiceListFill}
        data={filtered}
        keyExtractor={(option) => option.value || 'empty'}
        keyboardShouldPersistTaps="handled"
        initialNumToRender={14}
        windowSize={7}
        ListEmptyComponent={multiple ? <Text style={styles.fieldHint}>Nenhuma opção encontrada.</Text> : undefined}
        renderItem={({ item }) => {
          const selected = selectedValues.includes(item.value)
          return (
            <Pressable
              accessibilityRole={multiple ? 'checkbox' : 'radio'}
              accessibilityState={{ checked: selected }}
              style={({ pressed }) => [styles.sheetItem, selected && styles.sheetItemOn, pressed && styles.sheetItemPressed]}
              onPress={() => onPick(item.value)}
            >
              <View style={styles.sheetCopy}>
                <Text style={[styles.sheetText, selected && styles.sheetTextOn]}>{item.label}</Text>
                {item.hint ? <Text style={styles.sheetHint}>{item.hint}</Text> : null}
              </View>
              {selected || multiple ? (
                <View style={[styles.sheetCheck, multiple && styles.sheetCheckbox, !selected && styles.sheetCheckboxEmpty]}>
                  {selected ? <Check color={colors.white} size={14} strokeWidth={3} /> : null}
                </View>
              ) : null}
            </Pressable>
          )
        }}
      />
    </View>
  )
}

export function Sheet({ open, title, onClose, onClosed, children, footer, scroll = true }: {
  open: boolean
  title: string
  onClose: () => void
  /** Chamado quando a animação de saída termina; use para aplicar mudanças pesadas sem travar o fechamento. */
  onClosed?: () => void
  children: ReactNode
  footer?: ReactNode
  scroll?: boolean
}) {
  const [mounted, setMounted] = useState(open)
  const progress = useRef(new Animated.Value(0)).current
  const closedRef = useRef(onClosed)
  closedRef.current = onClosed
  const { height } = useWindowDimensions()
  const layout = useLayout()
  const insets = useSafeAreaInsets()
  const dialog = layout.isTablet

  useEffect(() => {
    if (open) {
      setMounted(true)
      Animated.spring(progress, { toValue: 1, speed: 16, bounciness: 3, useNativeDriver: motion.native }).start()
    } else if (mounted) {
      Animated.timing(progress, { toValue: 0, duration: motion.fast + 40, easing: Easing.in(Easing.cubic), useNativeDriver: motion.native }).start(() => {
        setMounted(false)
        closedRef.current?.()
      })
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
          <View style={styles.sheetTitleRow}>
            <Text style={[styles.sheetTitle, dialog && styles.sheetTitleDialog]}>{title}</Text>
            <PressableScale
              accessibilityLabel="Fechar seleção"
              accessibilityRole="button"
              hitSlop={4}
              scaleTo={0.96}
              style={styles.sheetClose}
              onPress={onClose}
            >
              <X color={colors.navy} size={18} strokeWidth={2.2} />
            </PressableScale>
          </View>
          {scroll ? <ScrollView bounces={false} style={styles.sheetList}>{children}</ScrollView> : <View style={styles.sheetBody}>{children}</View>}
          {footer ? <View style={styles.sheetFooter}>{footer}</View> : null}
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
  const glyph = Glyph ? (
    <Glyph color={textColor} size={size === 'sm' ? 16 : 18} strokeWidth={2.25} />
  ) : null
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
        <LoadingDots color={textColor} />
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
  topBar: { width: '100%', backgroundColor: colors.surfaceRaised, paddingHorizontal: 16, paddingBottom: 10, borderBottomWidth: 1, borderBottomColor: colors.line },
  topBarNavy: { backgroundColor: colors.navyDeep, borderBottomColor: colors.navyDeep, paddingBottom: 14 },
  topBarNavyInPane: { borderBottomWidth: 0, paddingBottom: 12 },
  topBarInner: { width: '100%', maxWidth: 720, alignSelf: 'center' },
  topBarNav: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  back: { width: 44, height: 44, borderRadius: radius.md, backgroundColor: colors.navigationSelected, alignItems: 'center', justifyContent: 'center' },
  backNavy: { backgroundColor: colors.navy },
  topBarNavRight: { minWidth: 40, alignItems: 'flex-end' },
  topBarCopy: { flex: 1, minWidth: 0 },
  topBarBelow: { width: '100%', marginTop: 8 },
  topKicker: { color: colors.muted, fontFamily: font.semibold, fontSize: 12 },
  topKickerNavy: { color: colors.brandGlow },
  topTitle: { color: colors.navy, fontFamily: font.extrabold, fontSize: 22, letterSpacing: -0.4, lineHeight: 26 },
  topTitleNavy: { color: colors.white },
  field: { marginBottom: 16 },
  clearField: { width: 32, height: 32, alignItems: 'center', justifyContent: 'center' },
  fieldChip: { minWidth: 0, maxWidth: '100%', marginBottom: 0 },
  label: { color: colors.muted, fontFamily: font.semibold, fontSize: 12, marginBottom: 8, letterSpacing: 0.2 },
  required: { color: colors.danger },
  fieldHint: { color: colors.muted, fontFamily: font.medium, fontSize: 12, marginTop: 8 },
  fieldMessage: { minHeight: 40, flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 8, paddingHorizontal: 10, paddingVertical: 8, borderRadius: radius.sm, backgroundColor: colors.dangerSoft },
  fieldMessageText: { flex: 1, color: colors.danger, fontFamily: font.semibold, fontSize: 13, lineHeight: 18 },
  box: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 56, borderRadius: radius.sm, paddingHorizontal: 12, borderWidth: 0, borderBottomWidth: 2, borderBottomColor: colors.line },
  boxCard: { backgroundColor: colors.white },
  boxFill: { backgroundColor: colors.white },
  boxPlain: { backgroundColor: colors.white },
  boxChip: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    gap: 6,
    minHeight: 44,
    minWidth: 0,
    maxWidth: '100%',
    paddingHorizontal: 12,
    borderRadius: radius.pill,
    backgroundColor: colors.white,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.line,
  },
  boxChipOn: { backgroundColor: colors.navigationSelected, borderColor: colors.brandGlow },
  boxChipError: { borderColor: colors.danger },
  choiceTrigger: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 52, borderRadius: radius.md, paddingHorizontal: 14, borderWidth: 1, borderColor: colors.line },
  choiceError: { borderColor: colors.danger },
  chipText: { flexShrink: 1, color: colors.body, fontFamily: font.semibold, fontSize: 13 },
  chipTextOn: { color: colors.navy, fontFamily: font.bold },
  filterChip: { flexDirection: 'row', alignItems: 'center', maxWidth: '100%', minHeight: 36, borderRadius: radius.pill, borderWidth: 1.5 },
  filterChipEmpty: { borderStyle: 'dashed', borderColor: colors.faint, backgroundColor: colors.white },
  filterChipOn: { borderColor: colors.navy, backgroundColor: colors.navySoft },
  filterChipMain: { flexDirection: 'row', alignItems: 'center', gap: 6, flexShrink: 1, minHeight: 36, paddingHorizontal: 12 },
  filterChipMainOn: { paddingRight: 6 },
  filterChipLabel: { color: colors.body, fontFamily: font.semibold, fontSize: 13.5 },
  filterChipLabelOn: { color: colors.muted },
  filterChipValue: { flexShrink: 1, color: colors.navy, fontFamily: font.bold, fontSize: 13.5 },
  filterChipClear: { width: 26, height: 26, borderRadius: 13, marginRight: 5, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.white },
  filterChipClearPressed: { opacity: 0.6 },
  filterSheetActions: { flexDirection: 'row', gap: 10, paddingTop: 10 },
  filterSheetClear: { flex: 1 },
  filterSheetApply: { flex: 2 },
  boxFocus: { borderBottomColor: colors.navy, backgroundColor: colors.white },
  boxError: { borderBottomColor: colors.danger, backgroundColor: colors.white },
  boxMulti: { alignItems: 'flex-start', paddingVertical: 12 },
  input: { flex: 1, color: colors.ink, fontFamily: font.medium, fontSize: 15, paddingVertical: 12, outlineStyle: 'none' } as never,
  inputMulti: { minHeight: 72, textAlignVertical: 'top', paddingVertical: 2 },
  choiceText: { flex: 1, color: colors.ink, fontFamily: font.semibold, fontSize: 16, lineHeight: 22 },
  placeholder: { color: colors.muted, fontFamily: font.medium },
  disabled: { opacity: 0.5 },
  busy: { opacity: 0.85 },
  sheetRoot: { flex: 1, justifyContent: 'flex-end' },
  sheetRootDialog: { justifyContent: 'center', paddingHorizontal: 32 },
  sheetDialog: { borderRadius: 28, maxWidth: 640, paddingHorizontal: 20, paddingTop: 22 },
  sheetTitleDialog: { fontSize: 22 },
  backdrop: { position: 'absolute', top: 0, right: 0, bottom: 0, left: 0, backgroundColor: 'rgba(14, 20, 40, 0.45)' },
  sheet: { width: '100%', maxWidth: 720, alignSelf: 'center', backgroundColor: colors.white, borderTopLeftRadius: 28, borderTopRightRadius: 28, paddingHorizontal: 12, paddingTop: 10, ...shadowStrong },
  grabber: { alignSelf: 'center', width: 40, height: 5, borderRadius: 3, backgroundColor: colors.line, marginBottom: 12 },
  sheetTitleRow: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 12, paddingBottom: 10 },
  sheetTitle: { flex: 1, color: colors.ink, fontFamily: font.display, fontSize: 20 },
  sheetClose: { width: 44, height: 44, borderRadius: radius.md, backgroundColor: colors.navyMist, alignItems: 'center', justifyContent: 'center' },
  sheetList: { flexGrow: 0 },
  sheetBody: { flex: 1, minHeight: 0 },
  sheetFooter: { flexShrink: 0, borderTopWidth: StyleSheet.hairlineWidth, borderColor: colors.line, paddingTop: 10 },
  choiceList: { flex: 1, minHeight: 0, gap: 8 },
  multipleChoice: { gap: 4 },
  choiceListFill: { flex: 1 },
  sheetItem: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 48, paddingVertical: 12, paddingHorizontal: 14, borderRadius: radius.md, marginBottom: 2 },
  sheetItemOn: { backgroundColor: colors.navySoft },
  sheetItemPressed: { backgroundColor: colors.fill },
  sheetCopy: { flex: 1 },
  sheetText: { color: colors.body, fontFamily: font.medium, fontSize: 15, lineHeight: 20 },
  sheetTextOn: { color: colors.navy, fontFamily: font.bold },
  sheetHint: { color: colors.muted, fontFamily: font.medium, fontSize: 12, marginTop: 2 },
  sheetCheck: { width: 22, height: 22, borderRadius: 11, backgroundColor: colors.navy, alignItems: 'center', justifyContent: 'center' },
  sheetCheckbox: { borderRadius: 5 },
  sheetCheckboxEmpty: { backgroundColor: colors.white, borderWidth: 1.5, borderColor: colors.fieldOutline },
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
    backgroundColor: colors.navyMist,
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
