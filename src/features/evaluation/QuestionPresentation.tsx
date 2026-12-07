import { memo, useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react'
import { Animated, Easing, Pressable, Text, TextInput, View, type TextInputProps } from 'react-native'
import Svg, { Circle } from 'react-native-svg'
import { Check, ChevronDown, Plus, ShieldAlert } from 'lucide-react-native'
import { useRecyclingState } from '@shopify/flash-list'
import {
  CHECKBOX_ON,
  configuredIndicatorTone,
  isBooleanCheckbox,
  niceName,
  optionLabels,
  plural,
  upper,
  type Question,
} from '../../api/types'
import type { AnswerStore } from './answerStore'
import type { Group } from './model'
import {
  countDone,
  isAnswered,
  isButtons,
  isChoice,
  isNote,
  isRiskGroup,
  isRiskGate,
  riskGate,
  riskItemsOpen,
  titleOf,
} from './model'
import {
  AnswerIndicator,
  RadioAnswers,
  SectionHeader,
  SectionTabs,
  answerLabel,
  answerTone,
  tap,
  type SectionSummary,
} from '../../components/answer'
import { IdMarks } from '../../components/HomeEvaluationCard'
import { QuestionIcon } from '../../components/QuestionIcon'
import { ValidationFeedback } from '../../components/ValidationFeedback'
import { PressableScale, useReduceMotion } from '../../components/motion'
import { Choice, MultipleChoice } from '../../components/ui'
import { goalNumber } from '../../api/dashboards'
import { goalIcon } from '../../goalIcon'
import { colors, motion } from '../../theme'
import { styles, PROGRESS_RING_CIRCUMFERENCE, PROGRESS_RING_RADIUS, PROGRESS_RING_SIZE } from './styles'

function RiskGateSwitch({
  title,
  iconUrl,
  required,
  on,
  disabled,
  missing,
  checklist = false,
  onToggle,
}: {
  title: string
  iconUrl?: string | null
  required: boolean
  on: boolean
  disabled?: boolean
  missing?: boolean
  checklist?: boolean
  onToggle: () => void
}) {
  const reduceMotion = useReduceMotion()
  const progress = useRef(new Animated.Value(on ? 1 : 0)).current
  useEffect(() => {
    const target = on ? 1 : 0
    if (reduceMotion) {
      progress.setValue(target)
      return
    }
    const animation = Animated.spring(progress, { toValue: target, speed: 26, bounciness: 5, useNativeDriver: motion.native })
    animation.start()
    return () => animation.stop()
  }, [checklist, on, progress, reduceMotion])
  const thumbX = progress.interpolate({ inputRange: [0, 1], outputRange: [0, 22] })

  return (
    <PressableScale
      accessibilityHint={on ? 'Desative para ocultar as perguntas deste risco' : 'Ative para mostrar as perguntas deste risco'}
      accessibilityLabel={title}
      accessibilityRole="switch"
      accessibilityState={{ checked: on, disabled: Boolean(disabled) }}
      disabled={disabled}
      scaleTo={0.985}
      style={[styles.riskGate, on && !checklist && styles.riskGateOn, checklist && styles.checklistRiskGate, missing && styles.riskGateMissing]}
      onPress={onToggle}
    >
      {!checklist ? <View style={[styles.riskGateWell, on && styles.riskGateWellOn]}>
        {on ? (
          <Check color={colors.white} size={18} strokeWidth={2.75} />
        ) : (
          <ShieldAlert color={colors.navy} size={18} strokeWidth={2.2} />
        )}
      </View> : null}
      <QuestionIcon size={30} uri={iconUrl} />
      <View style={styles.riskGateCopy}>
        {!checklist ? <View style={[styles.riskBadge, on && styles.riskBadgeOn]}>
          <Text style={[styles.riskBadgeText, on && styles.riskBadgeTextOn]}>{on ? 'Ativo' : 'Risco'}</Text>
        </View> : null}
        <Text style={[styles.riskGateTitle, on && styles.riskGateTitleOn]}>
          {title}
          {required ? <Text style={styles.star}> *</Text> : null}
        </Text>
        {!checklist ? <Text style={[styles.riskGateMeta, on && styles.riskGateMetaOn]}>
          {on ? 'Perguntas liberadas — responda abaixo' : 'Toque para mostrar as perguntas'}
        </Text> : null}
      </View>
      <View pointerEvents="none" style={styles.riskSwitchTrack}>
        <Animated.View style={[styles.riskSwitchFill, { opacity: progress }]} />
        <Animated.View style={[styles.riskSwitchThumb, { transform: [{ translateX: thumbX }] }]} />
      </View>
    </PressableScale>
  )
}

/** Só muda quando um portão de risco abre ou fecha itens. Cada resposta comum não reconstrói a lista. */
export function LiveProgress({
  store,
  compact = false,
  attendance,
  bed,
  ward,
  groups,
  activeSection,
  onPending,
  onSelectSection,
}: {
  store: AnswerStore
  compact?: boolean
  attendance: string
  bed: string
  ward: string
  groups: Group[]
  activeSection: number
  onPending: () => void
  onSelectSection: (index: number) => void
}) {
  const summary = useSyncExternalStore(store.subscribeSummary, store.summary)
  const sections = useMemo<SectionSummary[]>(
    () =>
      groups
        .filter((group) => group.name)
        .map((group) => ({
          key: group.key,
          name: niceName(group.slim || group.name),
          done: countDone(riskItemsOpen(group.scored, store), store),
          total: riskItemsOpen(group.scored, store).length,
        })),
    [groups, store, summary],
  )
  const progress = summary.total ? summary.answered / summary.total : 0
  const progressPercent = Math.round(progress * 100)
  return (
    <View style={styles.progressDock}>
      <View style={[styles.progressWrap, compact && styles.progressWrapCompact]}>
        <View style={[styles.responseProgressCard, compact && styles.responseProgressCardCompact]}>
          <View style={styles.progressStrip}>
            <View
              accessibilityLabel={`${summary.answered} de ${summary.total} respondidas, ${progressPercent}%`}
              accessibilityRole="progressbar"
              accessibilityValue={{ min: 0, max: 100, now: progressPercent }}
              style={styles.progressRing}
            >
              <Svg height={PROGRESS_RING_SIZE} style={styles.progressRingSvg} viewBox={`0 0 ${PROGRESS_RING_SIZE} ${PROGRESS_RING_SIZE}`} width={PROGRESS_RING_SIZE}>
                <Circle
                  cx={PROGRESS_RING_SIZE / 2}
                  cy={PROGRESS_RING_SIZE / 2}
                  fill="none"
                  r={PROGRESS_RING_RADIUS}
                  stroke={colors.line}
                  strokeWidth={4}
                />
                <Circle
                  cx={PROGRESS_RING_SIZE / 2}
                  cy={PROGRESS_RING_SIZE / 2}
                  fill="none"
                  r={PROGRESS_RING_RADIUS}
                  stroke={colors.navy}
                  strokeDasharray={`${PROGRESS_RING_CIRCUMFERENCE} ${PROGRESS_RING_CIRCUMFERENCE}`}
                  strokeDashoffset={PROGRESS_RING_CIRCUMFERENCE * (1 - progress)}
                  strokeLinecap="round"
                  strokeWidth={4}
                />
              </Svg>
              <Text style={styles.progressRingPercent}>{progressPercent}%</Text>
            </View>
            <View style={styles.progressMeta}>
              <Text style={styles.progressCount}>{summary.answered} de {summary.total}</Text>
              <Text style={styles.progressLabel}>respondidas</Text>
            </View>
            {summary.pending ? (
              <PressableScale accessibilityRole="button" accessibilityLabel={`Ver ${plural(summary.pending, 'pergunta sem resposta', 'perguntas sem resposta')}`} scaleTo={0.97} style={styles.pendingButton} onPress={onPending}>
                <Text style={styles.pendingButtonText}>{plural(summary.pending, 'pendência', 'pendências')}</Text>
              </PressableScale>
            ) : null}
          </View>
          <IdMarks attendance={attendance} bed={bed} ward={ward} />
        </View>
        {sections.length > 1 ? (
          <View style={styles.tabsWrap}>
            <SectionTabs active={activeSection} sections={sections} onSelect={onSelectSection} />
          </View>
        ) : null}
      </View>
    </View>
  )
}

export function RequiredHint({ store, showErrors, onPending, disabled, hideCompleted = false }: { store: AnswerStore; showErrors: boolean; onPending: () => void; disabled?: boolean; hideCompleted?: boolean }) {
  const summary = useSyncExternalStore(store.subscribeSummary, store.summary)
  if (!summary.total) return null
  const count = summary.requiredPending
  if (hideCompleted && count === 0) return null
  return (
    <ValidationFeedback
      message={count ? `${count === 1 ? 'Falta responder 1 pergunta obrigatória' : `Faltam responder ${count} perguntas obrigatórias`}` : 'Nenhuma resposta obrigatória pendente'}
      tone={count ? (showErrors ? 'error' : 'info') : 'success'}
      action={count ? { label: 'Ver pendências', onPress: onPending, disabled } : undefined}
    />
  )
}

function useGroupDone(store: AnswerStore, scored: Question[]): number {
  const read = useCallback(() => countDone(scored, store), [scored, store])
  return useSyncExternalStore(store.subscribeSummary, read)
}

export const GroupHead = memo(function GroupHead({
  store,
  group,
  section,
  first,
  closed,
  riskLead,
  riskLast,
  onQuestionOffset,
  safetyChecklist,
  showErrors,
  pending,
  reduceMotion,
  accordion,
  focusedQuestion,
  noteOpen,
  questionNumbers,
  onToggle,
  onGateToggle,
  onAnswer,
  onReveal,
  onToggleFocus,
  onToggleNote,
}: {
  store: AnswerStore
  group: Group
  section: number
  first: boolean
  closed: boolean
  riskLead: boolean
  riskLast: boolean
  onQuestionOffset: (id: number, offset: number) => void
  safetyChecklist: boolean
  showErrors: boolean
  pending: boolean
  reduceMotion: boolean
  accordion: boolean
  focusedQuestion: number | null
  noteOpen: Record<number, boolean>
  questionNumbers: Record<number, number>
  onToggle: (key: string) => void
  onGateToggle: (question: Question, value: string | string[]) => void
  onAnswer: (question: Question, value: string | string[]) => void
  onReveal: (questionId: number) => void
  onToggleFocus: (questionId: number) => void
  onToggleNote: (id: number) => void
}) {
  const gate = riskGate(group.items)
  if (gate) {
    return (
      <RiskGroupHead
        first={first}
        gate={gate}
        group={group}
        safetyChecklist={safetyChecklist}
        sectionLead={riskLead}
        sectionLast={riskLast}
        onQuestionOffset={onQuestionOffset}
        showErrors={showErrors}
        pending={pending}
        reduceMotion={reduceMotion}
        accordion={accordion}
        focusedQuestion={focusedQuestion}
        noteOpen={noteOpen}
        questionNumbers={questionNumbers}
        store={store}
        onGateToggle={onGateToggle}
        onAnswer={onAnswer}
        onReveal={onReveal}
        onToggleFocus={onToggleFocus}
        onToggleNote={onToggleNote}
      />
    )
  }

  const visible = riskItemsOpen(group.scored, store)
  const done = useGroupDone(store, visible)
  const goalLabel = group.slim || group.name || ''
  const number = goalNumber({ short: goalLabel, name: goalLabel })
  const GoalGlyph = number ? goalIcon({ short: `Meta ${number}`, name: goalLabel }) : undefined
  return (
    <View style={[styles.card, styles.cardTop, closed ? styles.cardBottom : null, !first && styles.cardGap]}>
      <SectionHeader
        compact
        collapsed={closed}
        done={done}
        groupKey={group.key}
        index={section}
        leadingIcon={GoalGlyph}
        name={niceName(group.name)}
        total={visible.length}
        onToggle={onToggle}
      />
    </View>
  )
})

/** Cabeçalho = portão: título curto do risco; seção-pai “Gerenciamento de Riscos” só no primeiro. */
const RiskGroupHead = memo(function RiskGroupHead({
  store,
  group,
  gate,
  first,
  sectionLead,
  sectionLast,
  onQuestionOffset,
  safetyChecklist,
  showErrors,
  pending,
  reduceMotion,
  accordion,
  focusedQuestion,
  noteOpen,
  questionNumbers,
  onGateToggle,
  onAnswer,
  onReveal,
  onToggleFocus,
  onToggleNote,
}: {
  store: AnswerStore
  group: Group
  gate: Question
  first: boolean
  sectionLead: boolean
  sectionLast: boolean
  onQuestionOffset: (id: number, offset: number) => void
  safetyChecklist: boolean
  showErrors: boolean
  pending: boolean
  reduceMotion: boolean
  accordion: boolean
  focusedQuestion: number | null
  noteOpen: Record<number, boolean>
  questionNumbers: Record<number, number>
  onGateToggle: (question: Question, value: string | string[]) => void
  onAnswer: (question: Question, value: string | string[]) => void
  onReveal: (questionId: number) => void
  onToggleFocus: (questionId: number) => void
  onToggleNote: (id: number) => void
}) {
  const subscribe = useCallback((listener: () => void) => store.subscribeQuestion(gate.id, listener), [gate.id, store])
  const read = useCallback(() => store.get(gate.id), [gate.id, store])
  const value = useSyncExternalStore(subscribe, read)
  const on = isAnswered(gate, value)
  const missing = showErrors && Boolean(gate.required) && !on
  const title = niceName(group.slim || group.name)
  const positions = useRef({ shell: 0, card: 0, children: new Map<number, number>() })
  const reportOffset = (id: number, y: number) => {
    positions.current.children.set(id, y)
    onQuestionOffset(id, positions.current.shell + positions.current.card + y)
  }
  const reportChildOffsets = () => {
    for (const [id, y] of positions.current.children) {
      onQuestionOffset(id, positions.current.shell + positions.current.card + y)
    }
  }

  return (
    <>
      {sectionLead ? (
        <View style={[styles.riskSectionLead, !first && styles.cardGap]}>
          <ShieldAlert accessible={false} color={colors.navy} size={20} strokeWidth={2} />
          <View style={styles.flex}>
            <Text accessibilityRole="header" style={styles.riskSectionLeadText}>Gerenciamento de riscos</Text>
            <Text style={styles.riskSectionHint}>Ative os riscos para preencher os detalhes.</Text>
          </View>
        </View>
      ) : null}
      <View onLayout={(event) => { positions.current.shell = event.nativeEvent.layout.y; reportChildOffsets() }} style={[styles.riskSectionShell, sectionLast && styles.riskSectionEnd]}>
       <View onLayout={(event) => { positions.current.card = event.nativeEvent.layout.y; reportChildOffsets() }} style={styles.riskSubcard}>
        <View style={safetyChecklist ? styles.checklistRiskHead : styles.trailItem}>
          <RiskGateSwitch
            checklist={safetyChecklist}
            disabled={pending}
            iconUrl={gate.icon_url}
            missing={missing}
            on={on}
            required={Boolean(gate.required)}
            title={title}
            onToggle={() => onGateToggle(gate, on ? [] : [CHECKBOX_ON])}
          />
          {missing ? <Text style={styles.missingText}>Resposta obrigatória</Text> : null}
        </View>
        {riskItemsOpen(group.items, store).filter((question) => question.id !== gate.id).map((note, index, notes) => (
          <QuestionSlot
            key={note.id}
            accordion={accordion}
            bottom={index === notes.length - 1}
            embedded
            onQuestionOffset={reportOffset}
            first={false}
            focused={focusedQuestion === note.id}
            group={group}
            itemIndex={index}
            noted={Boolean(noteOpen[note.id])}
            pending={pending}
            question={note}
            questionNumber={questionNumbers[note.id] ?? index + 1}
            reduceMotion={reduceMotion}
            safetyChecklist={safetyChecklist}
            showErrors={showErrors}
            store={store}
            top={false}
            onAnswer={onAnswer}
            onReveal={onReveal}
            onToggleFocus={onToggleFocus}
            onToggleNote={onToggleNote}
          />
        ))}
       </View>
      </View>
    </>
  )
})

export const QuestionSlot = memo(function QuestionSlot({
  store,
  question,
  questionNumber,
  group,
  itemIndex,
  top,
  bottom,
  first,
  pending,
  showErrors,
  safetyChecklist,
  reduceMotion,
  focused,
  accordion,
  noted,
  embedded = false,
  onQuestionOffset,
  onAnswer,
  onReveal,
  onToggleFocus,
  onToggleNote,
}: {
  store: AnswerStore
  question: Question
  questionNumber: number
  group: Group
  itemIndex: number
  top: boolean
  bottom: boolean
  first: boolean
  pending: boolean
  showErrors: boolean
  safetyChecklist: boolean
  reduceMotion: boolean
  focused: boolean
  accordion: boolean
  noted: boolean
  embedded?: boolean
  onQuestionOffset?: (id: number, offset: number) => void
  onAnswer: (question: Question, value: string | string[]) => void
  onReveal: (questionId: number) => void
  onToggleFocus: (questionId: number) => void
  onToggleNote: (id: number) => void
}) {
  const id = question.id
  const subscribe = useCallback((listener: () => void) => store.subscribeQuestion(id, listener), [id, store])
  const read = useCallback(() => store.slot(id), [id, store])
  const snap = useSyncExternalStore(subscribe, read)
  const value = snap.value
  const answered = isAnswered(question, value)
  const missing = showErrors && question.required && !answered
  const riskChild = isRiskGroup(group.groupType) && !isRiskGate(question)
  const summary = compactAnswer(question, value)
  const bodyOpacity = useRef(new Animated.Value(!accordion || focused ? 1 : 0)).current
  useEffect(() => {
    bodyOpacity.stopAnimation()
    if (!accordion) {
      bodyOpacity.setValue(1)
      return
    }
    if (reduceMotion || !focused) {
      bodyOpacity.setValue(focused ? 1 : 0)
      return
    }
    bodyOpacity.setValue(0)
    const animation = Animated.timing(bodyOpacity, {
      toValue: 1,
      duration: motion.fast,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: motion.native,
    })
    animation.start()
    return () => animation.stop()
  }, [accordion, bodyOpacity, focused, reduceMotion])
  const answerBody = (
    <>
      <QuestionField
        answered={answered}
        disabled={pending}
        missing={missing}
        noteOpen={!accordion || noted || (isNote(question) && answered)}
        question={question}
        safetyChecklist={safetyChecklist}
        showPrompt={!accordion}
        value={value}
        onChange={onAnswer}
        onReveal={onReveal}
        onToggleNote={onToggleNote}
      />
    </>
  )
  return (
    <View onLayout={onQuestionOffset ? (event) => onQuestionOffset(question.id, event.nativeEvent.layout.y) : undefined} style={[
      embedded ? null : accordion ? styles.accordionCard : styles.card,
      accordion && itemIndex > 0 && styles.accordionCardSectionGap,
      accordion && Boolean(group.name) && itemIndex === 0 && styles.accordionCardJoined,
      accordion && focused && styles.accordionCardFocused,
      !accordion && top && styles.cardTop,
      !accordion && top && !first && styles.cardGap,
      !accordion && bottom && styles.cardBottom,
      embedded && styles.embeddedReset,
    ]}>
      {accordion ? (
        <PressableScale
          accessibilityLabel={`Pergunta ${questionNumber}${question.required ? ', obrigatória' : ''}. ${titleOf(question)}${summary ? `. Resposta: ${summary}` : '. Sem resposta'}`}
          accessibilityRole="button"
          accessibilityState={{ expanded: focused, disabled: pending }}
          disabled={pending}
          scaleTo={0.99}
          style={[styles.accordionHead, focused && styles.accordionHeadFocused]}
          onPress={() => onToggleFocus(question.id)}
        >
          <View style={[styles.questionStatus, answered ? styles.questionStatusDone : focused ? styles.questionStatusOpen : styles.questionStatusPending]}>
            {answered ? <Check color={colors.navy} size={16} strokeWidth={2.5} /> : <Text style={[styles.questionStatusText, focused && styles.questionStatusTextOpen]}>{questionNumber}</Text>}
          </View>
          <QuestionIcon size={28} uri={question.icon_url} />
          <View style={styles.accordionCopy}>
            <Text style={styles.accordionTitle}>
              {question.text.trim()}{question.required ? <Text style={styles.star}> *</Text> : null}
            </Text>
            {!focused && summary ? <Text numberOfLines={2} style={styles.accordionAnswer}>{summary}</Text> : null}
            {!focused && !summary && !missing ? <Text style={styles.accordionPrompt}>Toque para responder</Text> : null}
            {!focused && missing ? <Text style={styles.missingText}>Resposta obrigatória</Text> : null}
          </View>
          <ChevronDown color={focused ? colors.navy : colors.muted} size={19} strokeWidth={2.2} style={!focused && styles.accordionChevronClosed} />
        </PressableScale>
      ) : null}
      <Animated.View
        accessibilityElementsHidden={accordion && !focused}
        importantForAccessibility={accordion && !focused ? 'no-hide-descendants' : 'auto'}
        pointerEvents={accordion && !focused ? 'none' : 'auto'}
        style={[
          accordion
            ? [styles.accordionBody, riskChild && styles.accordionRiskBody]
            : embedded ? styles.riskEmbeddedBody : [styles.trailItem, Boolean(group.name) || itemIndex > 0 ? styles.trailItemRuled : null, riskChild && (isNote(question) ? styles.riskNoteItem : styles.trailItemRiskChild)],
          { opacity: bodyOpacity },
          accordion && !focused && styles.accordionBodyHidden,
        ]}
      >
        {answerBody}
      </Animated.View>
    </View>
  )
})

function compactAnswer(question: Question, value: string | string[] | undefined): string {
  if (isNote(question)) return typeof value === 'string' ? value.trim() : ''
  if (Array.isArray(value)) {
    if (isBooleanCheckbox(question)) return value.includes(CHECKBOX_ON) ? 'SIM' : ''
    return value.map((item) => upper(answerLabel(optionLabels(question).find((label) => label === item) ?? item))).join(', ')
  }
  if (typeof value !== 'string' || !value.trim()) return ''
  return isChoice(question) ? upper(answerLabel(value)) : value.trim()
}

const ANSWER_FORMAT: Partial<Record<Question['input_type'], string>> = {
  date: 'Formato: dd/mm/aaaa',
  time: 'Formato: hh:mm',
  datetime: 'Formato: dd/mm/aaaa hh:mm',
}

function AnswerInput({ style, onFocus, onBlur, value, onChangeText, commitOnBlur, ...props }: TextInputProps & { commitOnBlur?: boolean }) {
  const [focused, setFocused] = useState(false)
  const [local, setLocal] = useState(typeof value === 'string' ? value : '')
  const valueText = typeof value === 'string' ? value : ''
  useEffect(() => {
    if (!focused) setLocal(valueText)
  }, [valueText, focused])
  return (
    <TextInput
      placeholderTextColor={colors.muted}
      {...props}
      style={[styles.area, focused && styles.areaFocus, style]}
      value={commitOnBlur ? local : value}
      onBlur={(event) => {
        setFocused(false)
        if (commitOnBlur && local !== valueText) onChangeText?.(local)
        onBlur?.(event)
      }}
      onChangeText={(next) => {
        if (commitOnBlur) setLocal(next)
        else onChangeText?.(next)
      }}
      onFocus={(event) => {
        setFocused(true)
        onFocus?.(event)
      }}
    />
  )
}

function keyboardFor(type: Question['input_type']): TextInputProps['keyboardType'] {
  if (type === 'number') return 'numeric'
  if (type === 'date' || type === 'time' || type === 'datetime') return 'numbers-and-punctuation'
  return 'default'
}

const QuestionField = memo(function QuestionField({
  question,
  value,
  answered,
  missing,
  disabled,
  noteOpen,
  safetyChecklist,
  showPrompt,
  onToggleNote,
  onChange,
  onReveal,
}: {
  question: Question
  value: string | string[] | undefined
  answered: boolean
  missing: boolean
  disabled: boolean
  noteOpen: boolean
  safetyChecklist: boolean
  showPrompt: boolean
  onToggleNote: (id: number) => void
  onChange: (question: Question, value: string | string[]) => void
  onReveal: (questionId: number) => void
}) {
  const [blurred, setBlurred] = useRecyclingState(false, [question.id])
  const text = typeof value === 'string' ? value : ''
  const selected = Array.isArray(value) ? value : []
  const labels = optionLabels(question)
  const choice = isChoice(question)
  const indicatorTone = safetyChecklist || !choice ? null : configuredIndicatorTone(question, text)
  const questionLabel = question.text.trim()
  const showMissing = missing || (blurred && question.required && !answered)

  function markBlur() {
    if (question.required) setBlurred(true)
  }

  function commit(next: string | string[]) {
    markBlur()
    onChange(question, next)
  }

  if (isNote(question)) {
    return (
      <View style={styles.question}>
        {noteOpen ? (
          <View>
            <View style={styles.noteHead}>
              <QuestionIcon size={28} uri={question.icon_url} />
              <Text style={styles.noteTitle}>{safetyChecklist ? upper(question.text) : 'OBSERVAÇÃO'}</Text>
            </View>
            <AnswerInput
              commitOnBlur
              editable={!disabled}
              multiline
              accessibilityLabel={`Observação: ${titleOf(question)}`}
              placeholder="Descreva o que foi observado"
              style={safetyChecklist ? styles.checklistNoteArea : undefined}
              value={text}
              onBlur={markBlur}
              onChangeText={(next) => onChange(question, next)}
              onFocus={() => onReveal(question.id)}
            />
          </View>
        ) : (
          <PressableScale accessibilityRole="button" disabled={disabled} scaleTo={0.98} style={safetyChecklist ? styles.checklistNoteAdd : styles.noteAdd} onPress={() => onToggleNote(question.id)}>
            {!safetyChecklist ? <Plus color={colors.navy} size={15} strokeWidth={2.25} /> : null}
            <Text style={styles.noteLink}>ADICIONAR OBSERVAÇÃO</Text>
          </PressableScale>
        )}
      </View>
    )
  }

  const riskGateField = isRiskGate(question)
  const gateOn = selected.includes(CHECKBOX_ON)

  if (riskGateField) {
    return (
      <View style={[styles.question, styles.questionInCard]}>
        <RiskGateSwitch
          checklist={safetyChecklist}
          disabled={disabled}
          iconUrl={question.icon_url}
          missing={showMissing}
          on={gateOn}
          required={Boolean(question.required)}
          title={titleOf(question)}
          onToggle={() => {
            tap()
            commit(gateOn ? [] : [CHECKBOX_ON])
          }}
        />
        {showMissing ? <Text style={styles.missingText}>Resposta obrigatória</Text> : null}
      </View>
    )
  }

  return (
    <View style={[styles.question, styles.questionInCard]}>
      {showPrompt ? (
        <View style={styles.questionHead}>
          <QuestionIcon size={30} uri={question.icon_url} />
          <View style={styles.questionCopy}>
            <Text style={styles.questionText}>
              {questionLabel}
              {question.required ? <Text style={styles.star}> *</Text> : null}
            </Text>
          </View>
        </View>
      ) : null}
      <View style={styles.answerArea}>
        {choice && labels.length > 0 && labels.length <= 10 ? (
          <RadioAnswers
            disabled={disabled}
            indicatorQuestion={safetyChecklist ? undefined : question}
            labels={labels}
            value={text}
            onChange={commit}
          />
        ) : null}
        {choice && labels.length > 10 ? (
          <View style={styles.inlineChoice}>
            <Choice
              disabled={disabled}
              error={showMissing ? 'Resposta obrigatória' : undefined}
              title={safetyChecklist ? titleOf(question) : questionLabel}
              value={text}
              variant="fill"
              onChange={commit}
              options={[{ value: '', label: 'SELECIONE...' }, ...labels.map((label) => ({ value: label, label: upper(answerLabel(label)) }))]}
            />
          </View>
        ) : null}
        <AnswerIndicator tone={indicatorTone} />
        {question.input_type === 'textarea' || question.input_type === 'text' ? (
          <AnswerInput
            accessibilityLabel={questionLabel}
            commitOnBlur
            editable={!disabled}
            keyboardType={keyboardFor(question.input_type)}
            multiline={question.input_type === 'textarea'}
            returnKeyType={question.input_type === 'text' ? 'done' : undefined}
            style={[question.input_type === 'text' ? styles.line : undefined, showMissing && styles.lineError]}
            value={text}
            onBlur={markBlur}
            onChangeText={(next) => onChange(question, next)}
            onFocus={() => onReveal(question.id)}
          />
        ) : null}
        {question.input_type === 'number' || ANSWER_FORMAT[question.input_type] ? (
          <>
            <AnswerInput
              accessibilityHint={ANSWER_FORMAT[question.input_type]}
              accessibilityLabel={questionLabel}
              commitOnBlur
              editable={!disabled}
              keyboardType={keyboardFor(question.input_type)}
              returnKeyType="done"
              style={[styles.line, !safetyChecklist && styles.shortAnswer, showMissing && styles.lineError]}
              value={text}
              onBlur={markBlur}
              onChangeText={(next) => onChange(question, next)}
              onFocus={() => onReveal(question.id)}
            />
            {ANSWER_FORMAT[question.input_type] ? (
              <Text style={styles.answerFormat}>{ANSWER_FORMAT[question.input_type]}</Text>
            ) : null}
          </>
        ) : null}
        {question.input_type === 'checkbox' && !safetyChecklist && labels.length > 10 ? (
          <MultipleChoice
            key={question.id}
            disabled={disabled}
            options={labels.map((label) => ({ value: label, label: upper(answerLabel(label)) }))}
            title={questionLabel}
            values={selected}
            onChange={commit}
          />
        ) : null}
        {question.input_type === 'checkbox' && (safetyChecklist || labels.length <= 10) ? (
          <View style={styles.checks}>
            {isBooleanCheckbox(question) ? (
              <>
                <Text style={styles.checkHint}>Marque se se aplica</Text>
                <PressableScale
                  accessibilityLabel={titleOf(question)}
                  accessibilityRole="checkbox"
                  accessibilityState={{ checked: gateOn, disabled }}
                  disabled={disabled}
                  scaleTo={0.98}
                  style={[styles.check, !safetyChecklist && styles.standardCheck, gateOn && (safetyChecklist ? styles.checkOn : styles.standardCheckOn)]}
                  onPress={() => {
                    tap()
                    commit(gateOn ? [] : [CHECKBOX_ON])
                  }}
                >
                  <View style={[styles.box, !safetyChecklist && styles.standardCheckBox, gateOn && styles.boxOn]}>{gateOn ? <Check color={colors.white} size={12} strokeWidth={3} /> : null}</View>
                  <Text style={[styles.checkText, gateOn && styles.checkTextOn]}>Sim</Text>
                </PressableScale>
              </>
            ) : (
              <>
                <Text style={styles.checkHint}>Marque todas que se aplicam</Text>
                {labels.map((label, index) => {
                  const on = selected.includes(label)
                  return (
                    <PressableScale
                      key={index}
                      accessibilityRole="checkbox"
                      accessibilityState={{ checked: on, disabled }}
                      disabled={disabled}
                      scaleTo={0.98}
                      style={[styles.check, !safetyChecklist && styles.standardCheck, on && (safetyChecklist ? styles.checkOn : styles.standardCheckOn)]}
                      onPress={() => {
                        tap()
                        commit(on ? selected.filter((item) => item !== label) : [...selected, label])
                      }}
                    >
                      <View style={[styles.box, !safetyChecklist && styles.standardCheckBox, on && styles.boxOn]}>{on ? <Check color={colors.white} size={12} strokeWidth={3} /> : null}</View>
                      <Text style={[styles.checkText, on && styles.checkTextOn]}>{upper(answerLabel(label))}</Text>
                    </PressableScale>
                  )
                })}
                {selected.length ? (
                  <Text style={styles.checkCount}>
                    {selected.length} selecionada{selected.length === 1 ? '' : 's'}
                  </Text>
                ) : null}
              </>
            )}
          </View>
        ) : null}
        {showMissing ? <Text style={styles.missingText}>Resposta obrigatória</Text> : null}
      </View>
    </View>
  )
})






