import { useState, type ReactNode } from 'react'
import { Keyboard, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native'
import { ChevronDown, ChevronRight, X } from 'lucide-react-native'
import { BuscaIcon, RecorteIcon } from './SighospIcons'
import { LinearGradient } from 'expo-linear-gradient'
import { contentFrame, useLayout } from '../layout'
import { colors, font, radius, typography } from '../theme'
import { findLayout } from './ListFindRail'
import { CHIP_HIT_SLOP, ChoiceSheet, Field, PrimaryButton, Sheet, type Icon, type Option } from './ui'

export type ListFilter = {
  label: string
  icon: Icon
  text: string
  summary?: string
  textOnlyChip?: boolean
  direct?: boolean
  reset?: () => void
  picker: (open: boolean, close: () => void) => ReactNode
}

export function choiceFilter(
  label: string, icon: Icon, options: Option[], value: string, onChange: (next: string) => void,
): ListFilter {
  // O primeiro item de cada lista representa o estado inicial.
  const initial = options[0]
  return {
    label, icon,
    text: options.find((item) => item.value === value)?.label ?? label,
    reset: value !== initial.value ? () => onChange(initial.value) : undefined,
    picker: (open, close) => (
      <ChoiceSheet open={open} title={label} searchLabel={`Buscar ${label.toLocaleLowerCase('pt-BR')}`} options={options} value={value} onChange={onChange} onClose={close} />
    ),
  }
}

type Shortcut = {
  label: string
  icon: Icon
  count: number | null
  selected: boolean
  onPress: (timeStamp: number) => void
}

type Props<T> = {
  search: string
  placeholder: string
  searchLabel: string
  maxLength?: number
  onSearch: (text: string) => void
  onSubmit: (text: string) => void
  value: T
  defaults: T
  onApply: (next: T) => void
  fields: (value: T, change: (next: T) => void) => ListFilter[]
  shortcuts?: Shortcut[]
}

/** A faixa compacta edita uma cópia. A coluna atua diretamente na lista. */
export function ListFilters<T extends object>({
  search, placeholder, searchLabel, maxLength, onSearch, onSubmit,
  value, defaults, onApply, fields, shortcuts = [],
}: Props<T>) {
  const layout = useLayout()
  const { innerWidth, fontScale } = layout
  const { sidebar } = findLayout(layout)
  const [draft, setDraft] = useState<T | null>(null)
  const applied = fields(value, onApply)
  const count = applied.filter((field) => field.reset).length
  const summary = applied.filter((field) => field.direct || field.reset)
  const editing = draft ? fields(draft, (next) => setDraft((current) => current && next)) : applied
  const readableWidth = innerWidth / fontScale
  const shortSearch = sidebar ? fontScale > 1.1 : readableWidth < 300
  const stackActions = readableWidth < 200
  const searchBox = (
    <Field
      accessibilityLabel={searchLabel}
      icon={BuscaIcon}
      maxLength={maxLength}
      placeholder={shortSearch ? 'Buscar' : placeholder}
      returnKeyType="search"
      variant="search"
      value={search}
      onChangeText={onSearch}
      onClear={() => { onSearch(''); onSubmit('') }}
      onSubmitEditing={() => onSubmit(search.trim())}
    />
  )
  const links = (compact: boolean) => shortcuts.map(({ label, icon: Glyph, count, selected, onPress }) => (
    <Pressable
      key={label}
      accessibilityRole="button"
      accessibilityLabel={count == null ? label : `${label}, ${count.toLocaleString('pt-BR')}`}
      accessibilityState={{ selected }}
      hitSlop={compact ? CHIP_HIT_SLOP : undefined}
      style={({ pressed }) => [
        compact ? styles.shortcutChip : styles.shortcutCard,
        selected && (compact ? styles.shortcutChipOn : styles.shortcutCardOn),
        pressed && styles.pressed,
      ]}
      onPress={(event) => { Keyboard.dismiss(); onPress(event.timeStamp) }}
    >
      <Glyph size={compact ? 15 : 17} color={selected ? colors.navy : colors.accentDeep} strokeWidth={2.15} />
      <Text style={[styles.shortcutLabel, selected && styles.bold, !compact && styles.flex]}>{label}</Text>
      {count != null && <Text style={styles.total}>{count.toLocaleString('pt-BR')}</Text>}
    </Pressable>
  ))

  // Reinicia a rolagem ao mudar o recorte, inclusive ao trocar um nome longo por um curto.
  const stripKey = JSON.stringify([...summary.map(({ label, text }) => [label, text]), ...shortcuts.map(({ label, selected, count }) => [label, selected, count])])
  const controls = sidebar ? (
    <ScrollView
      contentContainerStyle={styles.columnBody}
      keyboardShouldPersistTaps="handled"
      showsVerticalScrollIndicator={false}
    >
      {searchBox}
      <View style={styles.stack}>{applied.map((field) => <FilterControl key={field.label} field={field} tone="column" />)}</View>
      {shortcuts.length > 0 && <><Text style={styles.heading}>Atalhos</Text><View style={styles.stack}>{links(false)}</View></>}
    </ScrollView>
  ) : (
    <>
      <View style={styles.toolbar}>
        <View style={styles.flex}>{searchBox}</View>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={count ? `Filtros, ${count} ${count === 1 ? 'ativo' : 'ativos'}` : 'Filtros'}
          accessibilityState={{ expanded: draft !== null }}
          style={({ pressed }) => [styles.trigger, count > 0 && styles.triggerOn, pressed && styles.pressed]}
          onPress={() => { Keyboard.dismiss(); setDraft(value) }}
        >
          <RecorteIcon size={18} color={count > 0 ? colors.onDark : colors.navy} strokeWidth={2.15} />
          <Text style={[styles.triggerLabel, count > 0 && styles.triggerLabelOn]}>Filtros</Text>
          {count > 0 && (
            <View style={styles.badge}>
              <Text style={styles.badgeText}>{count}</Text>
            </View>
          )}
        </Pressable>
      </View>
      {(summary.length > 0 || shortcuts.length > 0) && (
        <View style={[styles.strip, { marginHorizontal: -layout.gutter }]}>
          <ScrollView
            key={stripKey}
            horizontal
            keyboardShouldPersistTaps="handled"
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={[styles.stripBody, { paddingHorizontal: layout.gutter }]}
          >
            {summary.map((field) => <FilterControl key={field.label} field={field} compact />)}
            {links(true)}
          </ScrollView>
          <LinearGradient pointerEvents="none" colors={[colors.white, 'transparent']} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }} style={[styles.edge, { left: 0 }]} />
          <LinearGradient pointerEvents="none" colors={['transparent', colors.white]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }} style={[styles.edge, { right: 0 }]} />
        </View>
      )}
    </>
  )

  return (
    <>
      {controls}
      <Sheet
        title="Filtros"
        open={draft !== null}
        onClose={() => setDraft(null)}
        footer={
          <View style={[styles.footer, stackActions && styles.stacked]}>
            <PrimaryButton title="Limpar" label="Restaurar filtros iniciais" tone="soft" disabled={!editing.some((field) => field.reset)} onPress={() => setDraft(defaults)} />
            <PrimaryButton
              title={readableWidth < 280 ? 'Aplicar' : 'Aplicar filtros'}
              label="Aplicar filtros"
              style={!stackActions && styles.flex}
              onPress={() => {
                if (draft) onApply(draft)
                setDraft(null)
              }}
            />
          </View>
        }
      >
        <View style={styles.sheetStack}>{editing.map((field) => <FilterControl key={field.label} field={field} tone="sheet" />)}</View>
      </Sheet>
    </>
  )
}

export function ListResultBar({ label, status, onClear }: {
  label?: string
  status?: ReactNode
  onClear?: () => void
}) {
  const layout = useLayout()
  return (
    <View style={[styles.results, contentFrame(layout)]}>
      {status ? <View>{status}</View> : label && <Text accessibilityLiveRegion="polite" style={styles.resultsLabel}>{label}</Text>}
      {onClear && (
        <Pressable
          accessibilityRole="button"
          style={({ pressed }) => [styles.clear, pressed && styles.pressed]}
          onPress={() => { Keyboard.dismiss(); onClear() }}
        >
          <Text style={styles.bold}>Limpar filtros</Text>
        </Pressable>
      )}
    </View>
  )
}

function FilterControl({ field, compact = false, tone = 'sheet' }: { field: ListFilter; compact?: boolean; tone?: 'sheet' | 'column' }) {
  const { label, text, icon: Glyph, reset, picker } = field
  const [open, setOpen] = useState(false)
  const Arrow = compact ? ChevronDown : ChevronRight
  const active = Boolean(reset)
  return (
    <View style={compact ? styles.chip : [styles.card, tone === 'column' ? styles.cardColumn : styles.cardSheet, active && styles.cardOn]}>
      {compact && <View pointerEvents="none" style={[styles.chipFill, active && styles.chipActive]} />}
      <Pressable
        accessibilityLabel={`${label}, ${text}`}
        accessibilityRole="button"
        accessibilityState={{ expanded: open }}
        accessibilityHint={compact ? 'Toque para alterar' : undefined}
        style={({ pressed }) => [styles.select, compact ? styles.small : styles.flex, compact && reset && styles.withReset, pressed && styles.pressed]}
        onPress={() => { Keyboard.dismiss(); setOpen(true) }}
      >
        {(!compact || !field.textOnlyChip) && <Glyph size={compact ? 15 : 18} color={compact && active ? colors.onDark : colors.navy} strokeWidth={2.15} />}
        <View style={compact ? styles.chipCopy : styles.flex}>
          {!compact && <Text style={styles.caption}>{label}</Text>}
          <Text numberOfLines={compact ? 1 : undefined} style={compact ? [styles.bold, active && styles.activeText] : styles.value}>
            {compact ? field.summary ?? text : text}
          </Text>
        </View>
        {!reset && <Arrow size={16} color={compact && active ? colors.onDarkMuted : colors.muted} />}
      </Pressable>
      {reset && (
        <Pressable
          accessibilityLabel={`Remover ${text}, ${label}`}
          accessibilityRole="button"
          style={({ pressed }) => [styles.reset, compact && styles.resetCompact, pressed && styles.pressed]}
          onPress={() => { Keyboard.dismiss(); reset() }}
        >
          <View style={compact ? styles.resetInline : styles.resetCircle}>
            {compact ? <View pointerEvents="none" style={styles.resetInlineRule} /> : null}
            <X size={16} strokeWidth={2.4} color={compact ? colors.onDark : colors.navy} />
          </View>
        </Pressable>
      )}
      {picker(open, () => setOpen(false))}
    </View>
  )
}

const styles = StyleSheet.create({
  columnBody: { gap: 8, paddingHorizontal: 12, paddingTop: 14, paddingBottom: 24 },
  results: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', minHeight: 36, columnGap: 8, paddingTop: 8, paddingBottom: 2 },
  resultsLabel: { color: colors.muted, fontFamily: font.semibold, ...typography.meta, fontVariant: ['tabular-nums'] },
  clear: { marginLeft: 'auto', minHeight: 48, justifyContent: 'center' },
  flex: { flex: 1, minWidth: 0 },
  toolbar: { flexDirection: 'row', alignItems: 'stretch', gap: 8 },
  trigger: {
    minWidth: 48,
    minHeight: 48,
    paddingHorizontal: 12,
    borderRadius: radius.md,
    backgroundColor: colors.fill,
    borderWidth: 1,
    borderColor: colors.line,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  triggerOn: { backgroundColor: colors.navy, borderColor: colors.navy },
  triggerLabel: { color: colors.navy, fontFamily: font.semibold, fontSize: typography.secondary.fontSize },
  triggerLabelOn: { color: colors.onDark },
  badge: {
    minWidth: 22,
    paddingHorizontal: 6,
    paddingVertical: 1,
    borderRadius: radius.pill,
    backgroundColor: colors.accentOnDark,
    alignItems: 'center',
    justifyContent: 'center',
  },
  badgeText: { fontVariant: ['tabular-nums'], color: colors.onAccentOnDark, fontFamily: font.semibold, fontSize: typography.meta.fontSize },
  strip: { minWidth: 0 },
  edge: { position: 'absolute', top: 0, bottom: 0, width: 12 },
  stripBody: { gap: 8, alignItems: 'center' },
  chip: { flexDirection: 'row', alignItems: 'center', minHeight: 48 },
  chipFill: { position: 'absolute', left: 0, right: 0, top: 0, bottom: 0, borderRadius: radius.pill, backgroundColor: colors.navySoft },
  chipActive: { backgroundColor: colors.navy },
  activeText: { color: colors.onDark },
  chipCopy: { maxWidth: 164 },
  stack: { gap: 8 },
  sheetStack: { gap: 8, paddingBottom: 8 },
  card: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
    borderColor: colors.line,
    borderRadius: radius.md,
    minHeight: 56,
  },
  cardColumn: { backgroundColor: colors.white },
  cardSheet: { backgroundColor: colors.surface },
  cardOn: { backgroundColor: colors.navigationSelected, borderColor: colors.accent },
  select: { flexDirection: 'row', gap: 8, alignItems: 'center', minHeight: 48, paddingHorizontal: 12, paddingVertical: 12 },
  small: { minWidth: 48, gap: 8, paddingHorizontal: 12, paddingVertical: 12 },
  withReset: { paddingRight: 0 },
  reset: { minHeight: 48, width: 48, alignItems: 'center', justifyContent: 'center' },
  resetCompact: { width: 48, height: 48 },
  resetInline: { width: 48, height: 48, alignItems: 'center', justifyContent: 'center' },
  resetInlineRule: { position: 'absolute', left: 0, top: 15, width: 1, height: 18, backgroundColor: colors.onDarkFaint },
  resetCircle: { width: 28, height: 28, borderRadius: radius.pill, backgroundColor: colors.white, alignItems: 'center', justifyContent: 'center' },
  caption: { color: colors.muted, fontFamily: font.medium, ...typography.meta },
  value: { fontVariant: ['tabular-nums'], color: colors.navy, fontFamily: font.semibold, ...typography.secondary },
  heading: { color: colors.navy, fontFamily: font.semibold, ...typography.section, marginTop: 6 },
  shortcutChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    minHeight: 48,
    paddingHorizontal: 12,
    borderRadius: radius.pill,
    backgroundColor: colors.white,
    borderWidth: 1,
    borderColor: colors.line,
  },
  shortcutChipOn: { backgroundColor: colors.navySoft, borderColor: colors.navy },
  shortcutCard: {
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: 48,
    paddingHorizontal: 12,
    gap: 8,
    backgroundColor: colors.white,
    borderWidth: 1,
    borderColor: colors.line,
    borderRadius: radius.md,
  },
  shortcutCardOn: { backgroundColor: colors.navigationSelected, borderColor: colors.accent },
  shortcutLabel: { color: colors.body, fontFamily: font.medium, fontSize: typography.label.fontSize },
  bold: { fontVariant: ['tabular-nums'], color: colors.navy, fontFamily: font.semibold, fontSize: typography.label.fontSize },
  total: { color: colors.navy, fontFamily: font.semibold, fontSize: typography.label.fontSize, fontVariant: ['tabular-nums'] },
  pressed: { opacity: 0.65 },
  footer: { flexDirection: 'row', gap: 8, paddingHorizontal: 4 },
  stacked: { flexDirection: 'column' },
})
