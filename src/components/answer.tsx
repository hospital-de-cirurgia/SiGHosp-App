import { memo, useEffect, useRef, type ComponentType, type ReactNode } from 'react'
import { Platform, Pressable, ScrollView, StyleSheet, Text, View, type ScrollViewInstance } from 'react-native'
import * as Haptics from 'expo-haptics'
import { AlertCircle, Check, ChevronDown, ChevronRight, CircleCheck, Minus, X } from 'lucide-react-native'
import { configuredIndicatorTone, niceName, optionTone, type IndicatorTone, type OptionTone, type Question } from '../api/types'
import { PressableScale } from './motion'
import { Sheet } from './ui'
import { colors, font, radius, shadowSoft, typography } from '../theme'
import { useLayout } from '../layout'

export type AnswerTone = OptionTone

const toneCache = new Map<string, AnswerTone>()
const labelCache = new Map<string, string>()

export function answerTone(label: string): AnswerTone {
  let tone = toneCache.get(label)
  if (tone === undefined) {
    tone = optionTone(label)
    toneCache.set(label, tone)
  }
  return tone
}

export function answerLabel(label: string): string {
  let shown = labelCache.get(label)
  if (shown === undefined) {
    shown = niceName(label).toLocaleUpperCase('pt-BR')
    labelCache.set(label, shown)
  }
  return shown
}

export function tap(strong = false) {
  if (Platform.OS === 'web') return
  void Haptics.impactAsync(strong ? Haptics.ImpactFeedbackStyle.Medium : Haptics.ImpactFeedbackStyle.Light).catch(() => undefined)
}

const TONE: Record<AnswerTone, { fill: string; ink: string; text: string }> = {
  yes: { fill: colors.ok, ink: colors.ok, text: colors.white },
  no: { fill: colors.danger, ink: colors.danger, text: colors.white },
  na: { fill: colors.muted, ink: colors.muted, text: colors.white },
  neutral: { fill: colors.navy, ink: colors.navy, text: colors.white },
}

const SOFT: Record<AnswerTone, { bg: string; ink: string }> = {
  yes: { bg: colors.okSoft, ink: colors.okStrong },
  no: { bg: colors.dangerSoft, ink: colors.danger },
  na: { bg: colors.fill, ink: colors.muted },
  neutral: { bg: colors.fill, ink: colors.navy },
}

function ToneIcon({ tone, color, size = 16 }: { tone: AnswerTone; color: string; size?: number }) {
  if (tone === 'yes') return <Check color={color} size={size} strokeWidth={2.75} />
  if (tone === 'no') return <X color={color} size={size} strokeWidth={2.75} />
  if (tone === 'na') return <Minus color={color} size={size} strokeWidth={2.75} />
  return null
}

/** Marca de Sim/Não/N/A feita com views: nas listas longas custa bem menos que um ícone SVG. */
function Glyph({ tone, color }: { tone: AnswerTone; color: string }) {
  if (tone === 'yes') return <View style={[styles.glyphCheck, { borderColor: color }]} />
  if (tone === 'no') {
    return (
      <View style={styles.glyphBox}>
        <View style={[styles.glyphBar, styles.glyphTilt, { backgroundColor: color }]} />
        <View style={[styles.glyphBar, styles.glyphTiltBack, { backgroundColor: color }]} />
      </View>
    )
  }
  if (tone === 'na') return <View style={[styles.glyphBar, { backgroundColor: color }]} />
  return <View style={[styles.neutralDot, { backgroundColor: color }]} />
}

export function ToneChip({ label }: { label: string }) {
  const tone = answerTone(label)
  const palette = SOFT[tone]
  return (
    <View style={[styles.chip, { backgroundColor: palette.bg }]}>
      <ToneIcon color={palette.ink} size={13} tone={tone} />
      <Text style={[styles.chipText, { color: palette.ink }]}>{answerLabel(label)}</Text>
    </View>
  )
}

export type Tally = { yes: number; no: number; na: number; other: number }

export function tallyOf(values: string[]): Tally {
  const tally: Tally = { yes: 0, no: 0, na: 0, other: 0 }
  for (const value of values) {
    const tone = answerTone(value)
    if (tone === 'neutral') tally.other += 1
    else tally[tone] += 1
  }
  return tally
}

function Ring({ value, on, complete }: { value: number; on: boolean; complete: boolean }) {
  const track = on ? 'rgba(255,255,255,0.28)' : colors.line
  const tint = complete ? (on ? colors.white : colors.ok) : on ? colors.white : colors.navy
  const fill = Math.min(Math.max(value, 0), 1)
  return (
    <View style={[styles.ring, { borderColor: track }]}>
      {complete ? (
        <View style={[styles.ringDot, { backgroundColor: tint }]} />
      ) : (
        <View style={[styles.ringTrack, { backgroundColor: track }]}>
          <View style={[styles.ringFill, { flex: Math.max(fill, 0.0001), backgroundColor: tint }]} />
          {fill < 1 ? <View style={{ flex: Math.max(1 - fill, 0.0001) }} /> : null}
        </View>
      )}
    </View>
  )
}

function fitsInRow(labels: string[]): boolean {
  // Só lado a lado quando o texto cabe (ex.: Sim / Não / N/A).
  if (labels.length !== 2 && labels.length !== 3) return false
  const shown = labels.map((label) => answerLabel(label))
  const longest = Math.max(...shown.map((label) => label.length))
  return labels.length === 3 ? longest <= 4 : longest <= 8
}

/** Card de opção (Conforme / Não conforme / N/A e listas curtas). */
function ChoiceCard({
  label,
  active,
  disabled,
  onPress,
}: {
  label: string
  active: boolean
  disabled?: boolean
  onPress: () => void
}) {
  const tone = answerTone(label)
  const soft = SOFT[tone]
  const solid = TONE[tone]
  return (
    <PressableScale
      accessibilityLabel={answerLabel(label)}
      accessibilityRole="radio"
      accessibilityState={{ checked: active, disabled }}
      disabled={disabled}
      scaleTo={0.985}
      style={[
        styles.choiceCard,
        active && { backgroundColor: soft.bg, borderColor: soft.ink },
        active && styles.choiceCardOn,
        disabled && styles.choiceDisabled,
      ]}
      onPress={onPress}
    >
      <View style={[styles.choiceWell, { backgroundColor: active ? solid.fill : soft.bg }]}>
        <Glyph color={active ? colors.white : soft.ink} tone={tone} />
      </View>
      <Text style={[styles.choiceCardText, active && { color: soft.ink, fontFamily: font.semibold }]} numberOfLines={2}>
        {answerLabel(label)}
      </Text>
      <View style={[styles.choiceRadio, active && { borderColor: soft.ink, backgroundColor: soft.ink }]}>
        {active ? <Check color={colors.white} size={12} strokeWidth={3} /> : null}
      </View>
    </PressableScale>
  )
}

function SegmentedAnswer({
  label,
  active,
  disabled,
  onPress,
}: {
  label: string
  active: boolean
  disabled?: boolean
  onPress: () => void
}) {
  const tone = answerTone(label)
  const soft = SOFT[tone]
  const solid = TONE[tone]
  return (
    <PressableScale
      accessibilityLabel={answerLabel(label)}
      accessibilityRole="radio"
      accessibilityState={{ checked: active, disabled }}
      disabled={disabled}
      scaleTo={0.97}
      style={[
        styles.segment,
        active && { backgroundColor: colors.white, borderColor: soft.ink },
        active && styles.segmentOn,
        disabled && styles.choiceDisabled,
      ]}
      onPress={onPress}
    >
      <View style={[styles.segmentGlyph, active ? { backgroundColor: solid.fill } : styles.segmentGlyphIdle]}>
        <Glyph color={active ? colors.white : soft.ink} tone={tone} />
      </View>
      <Text style={[styles.segmentText, active && { color: soft.ink, fontFamily: font.semibold }]} numberOfLines={1}>
        {answerLabel(label)}
      </Text>
    </PressableScale>
  )
}

/** As opções de conformidade usam o texto cadastrado, não atalhos Sim/Não/N/A. */
export function isIconChoice(_labels: string[]): boolean {
  return false
}

export function AnswerIcons({ labels, value, disabled, onChange }: { labels: string[]; value: string; disabled?: boolean; onChange: (value: string) => void }) {
  return (
    <View accessibilityRole="radiogroup" style={styles.iconAnswers}>
      {labels.map((label, index) => {
        const active = value === label
        const tone = answerTone(label)
        const soft = SOFT[tone]
        const solid = TONE[tone]
        return (
          <View key={index} style={styles.iconChoice}>
            <Pressable
              accessibilityLabel={answerLabel(label)}
              accessibilityRole="radio"
              accessibilityState={{ checked: active, disabled }}
              disabled={disabled}
              hitSlop={4}
              style={({ pressed }) => [
                styles.iconAnswer,
                active ? { backgroundColor: solid.fill, borderColor: solid.fill } : styles.iconAnswerIdle,
                pressed && styles.answerPressed,
              ]}
              onPress={() => {
                tap(tone === 'no')
                onChange(active ? '' : label)
              }}
            >
              <Glyph color={active ? colors.white : soft.ink} tone={tone} />
            </Pressable>
            <Text style={[styles.iconCaption, active && { color: soft.ink }]}>{answerLabel(label)}</Text>
          </View>
        )
      })}
    </View>
  )
}

type ChoiceProps = { labels: string[]; value: string; disabled?: boolean; resetKey?: string | number; onChange: (value: string) => void }

function pick(label: string, value: string, onChange: (value: string) => void) {
  tap(answerTone(label) === 'no')
  onChange(value === label ? '' : label)
}

/** 2–3 opções curtas: trilho segmentado. Senão: cards empilhados. */
export function AnswerButtons({ labels, value, disabled, onChange }: ChoiceProps) {
  const row = fitsInRow(labels)
  if (row) {
    return (
      <View accessibilityRole="radiogroup" style={styles.segmentTrack}>
        {labels.map((label, index) => (
          <SegmentedAnswer
            key={index}
            active={value === label}
            disabled={disabled}
            label={label}
            onPress={() => pick(label, value, onChange)}
          />
        ))}
      </View>
    )
  }
  return (
    <View accessibilityRole="radiogroup" style={styles.options}>
      {labels.map((label, index) => (
        <ChoiceCard
          key={index}
          active={value === label}
          disabled={disabled}
          label={label}
          onPress={() => pick(label, value, onChange)}
        />
      ))}
    </View>
  )
}

export function RadioAnswers({ labels, value, disabled, onChange, indicatorQuestion }: ChoiceProps & {
  indicatorQuestion?: Question
}) {
  const { innerWidth, fontScale } = useLayout()
  const inline = innerWidth >= 320 && fontScale <= 1.3 && fitsInRow(labels)
  return (
    <View accessibilityRole="radiogroup" style={[styles.checklistOptions, inline && styles.checklistInline]}>
      {labels.map((label, index) => {
        const active = value === label
        const nonConform = indicatorQuestion
          ? configuredIndicatorTone(indicatorQuestion, label) === 'no'
          : answerTone(label) === 'no'
        const ink = nonConform ? colors.danger : colors.navy
        const fill = nonConform ? colors.dangerSoft : colors.navySoft
        const text = label.trim().toUpperCase() === 'N/A' ? 'N/A' : answerLabel(label)
        return (
          <PressableScale
            key={index}
            accessibilityRole="radio"
            accessibilityState={{ checked: active, disabled }}
            disabled={disabled}
            scaleTo={0.98}
            style={[
              styles.checklistOption,
              inline && styles.checklistSegment,
              active && { borderColor: ink, backgroundColor: fill },
              disabled && styles.choiceDisabled,
            ]}
            onPress={() => {
              tap(nonConform)
              onChange(active ? '' : label)
            }}
          >
            <View style={[styles.checklistRadio, active && { borderColor: ink }]}>
              {active ? <View style={[styles.checklistRadioDot, { backgroundColor: ink }]} /> : null}
            </View>
            <Text style={[styles.checklistOptionText, active && { color: ink, fontFamily: font.semibold }]}>{text}</Text>
          </PressableScale>
        )
      })}
    </View>
  )
}

export function AnswerIndicator({ tone }: { tone: IndicatorTone | null }) {
  if (tone !== 'yes' && tone !== 'no') return null
  const nonConform = tone === 'no'
  return (
    <View accessibilityRole="text" accessibilityLabel={nonConform ? 'Resultado: não conforme' : 'Resultado: conforme'} style={[styles.answerIndicator, nonConform && styles.answerIndicatorNo]}>
      {nonConform
        ? <AlertCircle accessible={false} color={colors.danger} size={18} strokeWidth={1.5} />
        : <CircleCheck accessible={false} color={colors.ok} size={18} strokeWidth={1.5} />}
      <Text style={[styles.answerIndicatorText, nonConform && styles.answerIndicatorTextNo]}>
        {nonConform ? 'Não conforme' : 'Conforme'}
      </Text>
    </View>
  )
}

export function OptionList({ labels, value, disabled, onChange }: ChoiceProps) {
  return (
    <View accessibilityRole="radiogroup" style={styles.options}>
      {labels.map((label, index) => (
        <ChoiceCard
          key={index}
          active={value === label}
          disabled={disabled}
          label={label}
          onPress={() => pick(label, value, onChange)}
        />
      ))}
    </View>
  )
}

export function QuestionBadge({ index, answered, missing }: { index: number; answered: boolean; missing: boolean }) {
  return (
    <View style={[styles.badge, missing && styles.badgeMissing]}>
      <Text style={[styles.badgeText, missing && styles.badgeTextMissing]}>{index}</Text>
      {answered ? (
        <View pointerEvents="none" style={styles.badgeDone}>
          <Check color={colors.white} size={13} strokeWidth={3} />
        </View>
      ) : null}
    </View>
  )
}

export type SectionSummary = { key: string; name: string; done: number; total: number }

export const SectionTabs = memo(function SectionTabs({
  sections,
  active,
  onSelect,
}: {
  sections: SectionSummary[]
  active: number
  onSelect: (index: number) => void
}) {
  const scroller = useRef<ScrollViewInstance>(null)
  const offsets = useRef<number[]>([])
  useEffect(() => {
    const x = offsets.current[active]
    if (typeof x === 'number') scroller.current?.scrollTo({ x: Math.max(x - 24, 0), animated: true })
  }, [active])
  return (
    <ScrollView ref={scroller} horizontal contentContainerStyle={styles.tabs} showsHorizontalScrollIndicator={false}>
      {sections.map((section, index) => {
        const on = index === active
        const complete = section.total > 0 && section.done === section.total
        return (
          <Pressable
            key={section.key}
            accessibilityLabel={`${section.name}, ${section.done} de ${section.total}`}
            accessibilityRole="tab"
            accessibilityState={{ selected: on }}
            onLayout={(event) => {
              offsets.current[index] = event.nativeEvent.layout.x
            }}
            style={({ pressed }) => [styles.tab, on && styles.tabOn, pressed && styles.tabPressed]}
            onPress={() => {
              tap()
              onSelect(index)
            }}
          >
            <Ring complete={complete} on={on} value={section.total ? section.done / section.total : 0} />
            <Text numberOfLines={1} style={[styles.tabText, on && styles.tabTextOn]}>
              {section.name}
            </Text>
            <Text style={[styles.tabCount, on && styles.tabCountOn]}>
              {section.done}/{section.total}
            </Text>
          </Pressable>
        )
      })}
    </ScrollView>
  )
})

export const SectionHeader = memo(function SectionHeader({
  groupKey,
  index,
  name,
  done,
  total,
  collapsed,
  compact = false,
  leadingIcon: LeadingIcon,
  onToggle,
}: {
  groupKey: string
  index: number
  name: string
  done: number
  total: number
  collapsed: boolean
  compact?: boolean
  leadingIcon?: ComponentType<{ size?: number }>
  onToggle: (key: string) => void
}) {
  const complete = total > 0 && done === total
  const progress = total > 0 ? done / total : 0
  if (compact) {
    return (
      <Pressable
        accessibilityRole="button"
        accessibilityState={{ expanded: !collapsed }}
        style={({ pressed }) => [styles.checklistSection, pressed && styles.answerPressed]}
        onPress={() => onToggle(groupKey)}
      >
        {LeadingIcon ? <View style={styles.checklistSectionIcon}><LeadingIcon size={28} /></View> : null}
        <Text style={styles.checklistSectionName}>{name}</Text>
        {total > 0 ? <Text style={styles.checklistSectionCount}>{done} de {total}</Text> : null}
        <View style={collapsed && styles.sectionChevronClosed}>
          <ChevronDown color={colors.navy} size={16} strokeWidth={1.5} />
        </View>
      </Pressable>
    )
  }
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ expanded: !collapsed }}
      style={styles.sectionHead}
      onPress={() => onToggle(groupKey)}
    >
      <View style={styles.sectionRow}>
        <View style={[styles.sectionIndex, complete && styles.sectionIndexDone]}>
          {complete ? <Check color={colors.white} size={14} strokeWidth={3} /> : <Text style={styles.sectionIndexText}>{index}</Text>}
        </View>
        <View style={styles.sectionCopy}>
          <Text style={styles.sectionName}>{name}</Text>
          <Text style={[styles.sectionMeta, complete && styles.sectionMetaDone]}>
            {complete ? 'Concluída' : `${done} de ${total}`}
          </Text>
        </View>
        <View style={[styles.sectionChevron, collapsed && styles.sectionChevronClosed]}>
          <ChevronDown color={colors.navy} size={16} strokeWidth={1.5} />
        </View>
      </View>
      {total > 0 ? (
        <View style={styles.sectionProgress}>
          <View style={styles.sectionTrack}>
            <View style={[styles.sectionFill, { flex: Math.max(progress, 0.0001) }, complete && styles.sectionFillDone]} />
            {progress < 1 ? <View style={{ flex: Math.max(1 - progress, 0.0001) }} /> : null}
          </View>
        </View>
      ) : null}
    </Pressable>
  )
})

export type PendingItem = { id: number; index: number; text: string; icon_url?: string | null; section: string | null; required: boolean }

export function PendingSheet({
  open,
  items,
  requiredOnly,
  onClose,
  onJump,
  footer,
}: {
  open: boolean
  items: PendingItem[]
  requiredOnly: boolean
  onClose: () => void
  onJump: (id: number) => void
  footer?: ReactNode
}) {
  const required = items.filter((item) => item.required).length
  return (
    <Sheet open={open} title={items.length ? 'Pendências' : 'Tudo respondido'} onClose={onClose}>
      {items.length ? (
        <View style={[styles.pendingIntro, requiredOnly && styles.pendingIntroAlert]}>
          <AlertCircle color={requiredOnly ? colors.danger : colors.navy} size={16} strokeWidth={1.5} />
          <Text style={[styles.pendingIntroText, requiredOnly && styles.pendingIntroTextAlert]}>
            {requiredOnly
              ? `Responda ${required === 1 ? 'a pergunta obrigatória' : `as ${required} perguntas obrigatórias`} para salvar.`
              : `${items.length} ${items.length === 1 ? 'pergunta sem resposta' : 'perguntas sem resposta'}${required ? ` · ${required} obrigatória${required === 1 ? '' : 's'}` : ''}.`}
          </Text>
        </View>
      ) : (
        <View style={styles.pendingDone}>
          <CircleCheck color={colors.navy} size={28} strokeWidth={1.5} />
          <Text style={styles.pendingDoneText}>Todas as perguntas foram respondidas.</Text>
        </View>
      )}
      {items.map((item) => (
        <Pressable key={item.id} style={styles.pendingRow} onPress={() => onJump(item.id)}>
          <View style={[styles.pendingIndex, item.required && styles.pendingIndexRequired]}>
            <Text style={[styles.pendingIndexText, item.required && styles.pendingIndexTextRequired]}>{item.index}</Text>
          </View>
          <View style={styles.pendingCopy}>
            {item.section ? <Text numberOfLines={1} style={styles.pendingSection}>{item.section}</Text> : null}
            <Text numberOfLines={2} style={styles.pendingText}>
              {item.text}
              {item.required ? <Text style={styles.star}> *</Text> : null}
            </Text>
          </View>
          <ChevronRight color={colors.faint} size={16} strokeWidth={1.5} />
        </Pressable>
      ))}
      {footer}
    </Sheet>
  )
}

const styles = StyleSheet.create({
  iconAnswers: { flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'flex-end', gap: 8, flexShrink: 0 },
  iconChoice: { width: 48, alignItems: 'center', gap: 4 },
  iconAnswer: {
    width: 40,
    height: 40,
    borderRadius: 14,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  iconAnswerIdle: { backgroundColor: colors.fill, borderColor: colors.line },
  iconCaption: { color: colors.muted, fontFamily: font.semibold, fontSize: typography.micro.fontSize, letterSpacing: 0.1, textAlign: 'center', lineHeight: typography.micro.lineHeight },
  answerPressed: { opacity: 0.88, transform: [{ scale: 0.98 }] },
  segmentTrack: {
    flexDirection: 'row',
    gap: 8,
    marginTop: 12,
    padding: 4,
    borderRadius: radius.lg,
    backgroundColor: colors.fill,
  },
  segment: {
    flex: 1,
    minWidth: 0,
    minHeight: 52,
    borderRadius: radius.md,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: 'transparent',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingHorizontal: 6,
    paddingVertical: 8,
  },
  segmentOn: { ...shadowSoft },
  segmentGlyph: {
    width: 26,
    height: 26,
    borderRadius: 13,
    alignItems: 'center',
    justifyContent: 'center',
  },
  segmentGlyphIdle: { backgroundColor: colors.white },
  segmentText: { color: colors.body, fontFamily: font.semibold, fontSize: typography.label.fontSize, textAlign: 'center' },
  options: { gap: 8, marginTop: 12 },
  checklistOptions: { gap: 8, marginTop: 4 },
  checklistInline: { flexDirection: 'row', gap: 8 },
  checklistOption: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    minHeight: 48,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.line,
    backgroundColor: colors.white,
  },
  checklistSegment: { flex: 1, minWidth: 0, justifyContent: 'center', paddingHorizontal: 6 },
  checklistOptionText: { flexShrink: 1, color: colors.ink, fontFamily: font.semibold, ...typography.secondary },
  checklistRadio: { width: 18, height: 18, flexShrink: 0, borderRadius: 9, borderWidth: 1.5, borderColor: colors.fieldOutline, alignItems: 'center', justifyContent: 'center' },
  checklistRadioDot: { width: 7, height: 7, borderRadius: 4 },
  answerIndicator: { alignSelf: 'flex-start', flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: colors.okSoft, borderRadius: radius.md, paddingHorizontal: 12, paddingVertical: 9, marginTop: 16, marginBottom: 4 },
  answerIndicatorNo: { backgroundColor: colors.dangerSoft },
  answerIndicatorText: { color: colors.okStrong, fontFamily: font.semibold, fontSize: typography.meta.fontSize },
  answerIndicatorTextNo: { color: colors.danger },
  checklistSection: { minHeight: 48, flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 16, paddingVertical: 12 },
  checklistSectionIcon: { width: 38, height: 38, borderRadius: 12, backgroundColor: colors.navyMist, alignItems: 'center', justifyContent: 'center' },
  checklistSectionName: { flex: 1, color: colors.navy, fontFamily: font.semibold, ...typography.label },
  checklistSectionCount: { color: colors.muted, fontFamily: font.semibold, fontSize: typography.meta.fontSize, fontVariant: ['tabular-nums'] },
  choiceCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    minHeight: 56,
    borderRadius: radius.lg,
    borderWidth: 1.5,
    borderColor: colors.line,
    paddingHorizontal: 12,
    paddingVertical: 12,
    width: '100%',
    backgroundColor: colors.white,
  },
  choiceCardOn: { ...shadowSoft },
  choiceDisabled: { opacity: 0.45 },
  choiceWell: {
    width: 36,
    height: 36,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  choiceCardText: {
    flex: 1,
    flexShrink: 1,
    color: colors.ink,
    fontFamily: font.semibold,
    ...typography.secondary,
  },
  choiceRadio: {
    width: 22,
    height: 22,
    borderRadius: 11,
    borderWidth: 1.5,
    borderColor: colors.line,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
    backgroundColor: colors.white,
  },
  neutralDot: { width: 6, height: 6, borderRadius: 3 },
  glyphCheck: { width: 6, height: 11, borderRightWidth: 2.5, borderBottomWidth: 2.5, marginTop: -3, transform: [{ rotate: '45deg' }] },
  glyphBox: { width: 12, height: 12, alignItems: 'center', justifyContent: 'center' },
  glyphBar: { width: 12, height: 2.5, borderRadius: 1.25 },
  glyphTilt: { position: 'absolute', transform: [{ rotate: '45deg' }] },
  glyphTiltBack: { position: 'absolute', transform: [{ rotate: '-45deg' }] },
  badge: { width: 26, height: 26, borderRadius: 13, borderWidth: 1.5, borderColor: colors.line, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.white },
  badgeMissing: { borderColor: colors.danger, backgroundColor: colors.dangerSoft },
  badgeText: { color: colors.muted, fontFamily: font.semibold, fontSize: typography.micro.fontSize },
  badgeTextMissing: { color: colors.danger },
  badgeDone: { position: 'absolute', top: -1.5, right: -1.5, bottom: -1.5, left: -1.5, borderRadius: 13, backgroundColor: colors.navy, alignItems: 'center', justifyContent: 'center' },
  tabs: { gap: 8, paddingHorizontal: 16, paddingBottom: 2 },
  tab: { flexDirection: 'row', alignItems: 'center', gap: 8, height: 34, maxWidth: 220, paddingHorizontal: 12, borderRadius: radius.pill, backgroundColor: colors.fill },
  tabPressed: { opacity: 0.72 },
  tabOn: { backgroundColor: colors.navy },
  tabText: { color: colors.body, fontFamily: font.semibold, fontSize: typography.meta.fontSize, flexShrink: 1 },
  tabTextOn: { color: colors.white },
  tabCount: { color: colors.muted, fontFamily: font.semibold, fontSize: typography.micro.fontSize },
  tabCountOn: { color: 'rgba(255,255,255,0.75)' },
  sectionHead: { paddingHorizontal: 16, paddingVertical: 14 },
  sectionRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  sectionIndex: { width: 32, height: 32, borderRadius: 11, backgroundColor: colors.fill, alignItems: 'center', justifyContent: 'center' },
  sectionIndexDone: { backgroundColor: colors.ok },
  sectionIndexText: { color: colors.navy, fontFamily: font.semibold, fontSize: typography.meta.fontSize },
  sectionCopy: { flex: 1 },
  sectionName: { color: colors.ink, fontFamily: font.semibold, ...typography.itemTitle },
  sectionMeta: { color: colors.muted, fontFamily: font.medium, ...typography.meta, marginTop: 2 },
  sectionMetaDone: { color: colors.okStrong },
  sectionChevron: { width: 30, height: 30, borderRadius: 10, backgroundColor: colors.fill, alignItems: 'center', justifyContent: 'center' },
  sectionChevronClosed: { transform: [{ rotate: '-90deg' }] },
  sectionProgress: { marginTop: 12 },
  sectionTrack: { flexDirection: 'row', height: 4, borderRadius: 2, overflow: 'hidden', backgroundColor: colors.lineSoft },
  sectionFill: { backgroundColor: colors.navy, borderRadius: 2 },
  sectionFillDone: { backgroundColor: colors.ok },
  chip: { flexDirection: 'row', alignItems: 'center', gap: 4, maxWidth: '48%', paddingHorizontal: 10, paddingVertical: 6, borderRadius: radius.pill },
  chipText: { fontFamily: font.semibold, fontSize: typography.label.fontSize, flexShrink: 1 },
  ring: { width: 18, height: 18, borderRadius: 9, borderWidth: 1.5, alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
  ringDot: { width: 8, height: 8, borderRadius: 4 },
  ringTrack: { width: 10, height: 3, borderRadius: 1.5, flexDirection: 'row', overflow: 'hidden' },
  ringFill: { height: '100%', borderRadius: 1.5 },
  pendingIntro: { flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: colors.fill, borderRadius: radius.md, padding: 12, marginBottom: 8 },
  pendingIntroAlert: { backgroundColor: colors.dangerSoft },
  pendingIntroText: { flex: 1, color: colors.navy, fontFamily: font.semibold, ...typography.meta },
  pendingIntroTextAlert: { color: colors.danger },
  pendingDone: { alignItems: 'center', gap: 8, paddingVertical: 20 },
  pendingDoneText: { color: colors.body, fontFamily: font.semibold, fontSize: typography.label.fontSize },
  pendingRow: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 12, borderBottomWidth: 1, borderBottomColor: colors.lineSoft },
  pendingIndex: { width: 26, height: 26, borderRadius: 13, backgroundColor: colors.fill, alignItems: 'center', justifyContent: 'center' },
  pendingIndexRequired: { backgroundColor: colors.dangerSoft },
  pendingIndexText: { color: colors.muted, fontFamily: font.semibold, fontSize: typography.micro.fontSize },
  pendingIndexTextRequired: { color: colors.danger },
  pendingCopy: { flex: 1 },
  pendingSection: { color: colors.muted, fontFamily: font.semibold, fontSize: typography.micro.fontSize, marginBottom: 2 },
  pendingText: { color: colors.ink, fontFamily: font.semibold, ...typography.meta },
  star: { color: colors.danger },
})
