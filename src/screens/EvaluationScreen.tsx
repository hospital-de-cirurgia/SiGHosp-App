import { Fragment, memo, useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react'
import {
  Animated,
  Easing,
  Keyboard,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
  type ScrollViewInstance,
  type TextInputProps,
} from 'react-native'
import { FlashList, useRecyclingState, type FlashListRef, type ViewToken } from '@shopify/flash-list'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { ArrowRight, BadgeCheck, Building2, Check, CheckCircle2, ChevronDown, ChevronRight, ChevronUp, FilePenLine, FileText, Hash, Info, ListTodo, Plus, RefreshCw, Save, ShieldAlert, Trash2, User } from 'lucide-react-native'
import { cachedCatalog, loadCatalog } from '../api/catalog'
import { api, errorText, readData } from '../api/client'
import { cachedEvaluation, loadEvaluation, rememberEvaluation } from '../api/evaluationCache'
import { cachedForm, loadFormDetail } from '../api/formCache'
import { useAuth } from '../auth/AuthProvider'
import { can, PERMS } from '../auth/permissions'
import {
  CHECKBOX_ON,
  checkboxValues,
  isBooleanCheckbox,
  groupKeyOf,
  groupLabelOf,
  identificationFieldsOf,
  identificationLinesFromValues,
  niceName,
  optionLabels,
  questionList,
  upper,
  type Answer,
  type Evaluation,
  type EvaluationStatus,
  type FormModel,
  type IdentificationFieldDef,
  type Question,
  type Sector,
  isNoteQuestion,
} from '../api/types'
import { visibleQuestions } from '../api/visibility'
import { getRecentForms, hydrateRecentForms, rememberForm } from '../auth/recentForms'
import {
  AnswerButtons,
  OptionList,
  PendingSheet,
  QuestionBadge,
  SectionHeader,
  SectionTabs,
  ToneChip,
  answerLabel,
  answerTone,
  tallyOf,
  tap,
  type PendingItem,
  type SectionSummary,
} from '../components/answer'
import { DeleteEvaluationSheet } from '../components/DeleteEvaluationSheet'
import { SuccessMark } from '../components/SuccessMark'
import { FormPicker } from '../components/FormPicker'
import { SlideToAction } from '../components/SlideToAction'
import { FadeIn, PressableScale, ProgressBar, Skeleton } from '../components/motion'
import { AlertBox, Choice, Field, FooterBar, PrimaryButton, Sheet, TopBar } from '../components/ui'
import type { EvaluationParams } from '../navigation/types'
import { colors, font, motion, radius, shadowSoft } from '../theme'
import { createAnswerStore, type AnswerStore } from './answerStore'

type Props = {
  route: { params?: EvaluationParams }
  navigation: {
    replace: (screen: 'EvaluationEditor', params: EvaluationParams) => void
    setParams: (params: EvaluationParams) => void
    goBack: () => void
  }
}

type SavedSummary = { id: number; formId: number | null; form: string; kind: 'saved' | 'confirmed' }

type AnswerState = Record<number, string | string[]>
type Group = { key: string; name: string | null; slim: string | null; items: Question[]; scored: Question[] }

/** Cada linha da lista é um pedaço do cartão da seção: o cabeçalho ou uma pergunta. */
type Row =
  | { type: 'head'; key: string; group: Group; section: number; first: boolean; closed: boolean; riskLead: boolean }
  | { type: 'question'; key: string; group: Group; question: Question; itemIndex: number; top: boolean; bottom: boolean; first: boolean }

type RowLayout = { rows: Row[]; byQuestion: Map<number, number>; byGroup: Map<string, number> }

function emptyAnswers(questions: Question[]): AnswerState {
  const state: AnswerState = {}
  for (const question of questions) state[question.id] = question.input_type === 'checkbox' ? [] : ''
  return state
}

function contentStamp(evaluation: Evaluation): string {
  const answers = (evaluation.answers ?? [])
    .map((row) => `${row.question_id}:${Array.isArray(row.value) ? row.value.join(',') : (row.value ?? '')}`)
    .join('|')
  const identity = (evaluation.identification_values ?? []).map((row) => `${row.key ?? row.field_id}:${row.value ?? ''}`).join('|')
  return `${evaluation.status ?? ''}|${evaluation.starred ? 1 : 0}|${evaluation.confirmed ? 1 : 0}|${evaluation.form?.updated_at ?? ''}|${answers}|${identity}`
}

function withKnownQuestions(rows: FormModel[]): FormModel[] {
  return rows.map((form) => {
    const known = cachedForm(form.id)
    return known && known.updated_at === form.updated_at ? known : form
  })
}

function viewFromEvaluation(evaluation: Evaluation, detail: FormModel) {
  const nextValues: Record<string, string> = {}
  for (const row of evaluation.identification_values ?? []) {
    const key = row.key || identificationFieldsOf(detail).find((field) => field.id === row.field_id)?.key
    if (key && row.value != null) nextValues[key] = String(row.value)
  }
  for (const field of identificationFieldsOf(detail)) {
    if (nextValues[field.key]) continue
    if (field.maps_to === 'patient' && evaluation.patient_name) nextValues[field.key] = evaluation.patient_name
    if (field.maps_to === 'attendance' && evaluation.attendance_number) nextValues[field.key] = evaluation.attendance_number
    if (field.maps_to === 'sector' && evaluation.sector?.id) nextValues[field.key] = String(evaluation.sector.id)
  }
  const loaded = questionList(detail)
  const answers = emptyAnswers(loaded)
  for (const answer of evaluation.answers ?? []) {
    const question = loaded.find((item) => item.id === answer.question_id)
    if (!question) continue
    answers[question.id] = question.input_type === 'checkbox' ? checkboxValues(answer.value) : textValue(answer.value)
  }
  return {
    detail,
    formId: detail.id ? String(detail.id) : '',
    idValues: nextValues,
    answers,
    recordStatus: (evaluation.status === 'draft' ? 'draft' : 'saved') as EvaluationStatus,
  }
}

function serialize(question: Question, value: string | string[] | undefined): string | string[] | null {
  if (question.input_type === 'checkbox') {
    const items = Array.isArray(value) ? value : []
    return items.length ? items : null
  }
  const text = typeof value === 'string' ? value.trim() : ''
  return text === '' ? null : text
}

export function EvaluationScreen({ route, navigation }: Props) {
  const { user } = useAuth()
  const canManageEvaluations = can(user, PERMS.evaluationsManage)
  const evaluationId = route.params?.id
  const editing = typeof evaluationId === 'number'
  const seeded = editing && evaluationId ? cachedEvaluation(evaluationId) : null
  const seed = seeded?.form?.questions ? viewFromEvaluation(seeded, seeded.form) : null
  const catalogSeed = editing ? null : cachedCatalog()
  const [forms, setForms] = useState<FormModel[]>(() =>
    seed ? [seed.detail] : catalogSeed ? withKnownQuestions(catalogSeed.forms.filter((form) => form.active)) : [],
  )
  const [sectors, setSectors] = useState<Sector[]>(() => cachedCatalog()?.sectors ?? [])
  const [formId, setFormId] = useState(seed?.formId ?? '')
  const [idValues, setIdValues] = useState<Record<string, string>>(seed?.idValues ?? {})
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [busy, setBusy] = useState<'save' | 'draft' | 'delete' | 'confirm' | null>(null)
  const pending = busy !== null
  const [keyboardOpen, setKeyboardOpen] = useState(false)
  const keyboardOpenRef = useRef(false)
  keyboardOpenRef.current = keyboardOpen
  const [loading, setLoading] = useState(!seed && !catalogSeed)
  const [loadingForm, setLoadingForm] = useState(false)
  const [advancing, setAdvancing] = useState(false)
  const [deleteOpen, setDeleteOpen] = useState(false)
  const [saved, setSaved] = useState<SavedSummary | null>(null)
  const [recordStatus, setRecordStatus] = useState<EvaluationStatus | null>(seed?.recordStatus ?? (editing ? null : 'draft'))
  const [confirmed, setConfirmed] = useState(Boolean(seeded?.confirmed))
  const [advanced, setAdvanced] = useState(editing)
  const [picking, setPicking] = useState(Boolean(route.params?.pick) && !editing)
  const canDraft = recordStatus === 'draft' || (!editing && !saved)
  const [noteOpen, setNoteOpen] = useState<Record<number, boolean>>({})
  const [collapsed, setCollapsed] = useState<Record<string, boolean>>({})
  const [showErrors, setShowErrors] = useState(false)
  const [showIdErrors, setShowIdErrors] = useState(false)
  const [idTouched, setIdTouched] = useState<Record<string, boolean>>({})
  const [pendingOpen, setPendingOpen] = useState(false)
  const [pendingStrict, setPendingStrict] = useState(false)
  const [activeSection, setActiveSection] = useState(0)
  const [recentIds, setRecentIds] = useState<number[]>([])
  const [moreOpen, setMoreOpen] = useState(false)
  const [reviewOpen, setReviewOpen] = useState(false)
  const [expanded, setExpanded] = useState<Record<number, boolean>>({})
  const sectionTimer = useRef<ReturnType<typeof setTimeout> | null>(null)
  /** Até este instante a rolagem é nossa (salto por aba) e não deve trocar a seção ativa. */
  const sectionLock = useRef(0)
  const advanceTimer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const stepAdvanceTask = useRef<ReturnType<typeof setTimeout> | null>(null)
  const pendingScroll = useRef<number | null>(null)
  const storeRef = useRef<AnswerStore | null>(null)
  if (!storeRef.current) storeRef.current = createAnswerStore(seed?.answers ?? {})
  const store = storeRef.current
  const formIdRef = useRef(formId)
  formIdRef.current = formId
  const insets = useSafeAreaInsets()
  const scroller = useRef<ScrollViewInstance>(null)
  const list = useRef<FlashListRef<Row>>(null)
  const idStepY = useRef(0)
  const idCardY = useRef(0)
  const idFieldY = useRef<Record<string, number>>({})
  const selected = useMemo(() => forms.find((form) => String(form.id) === formId) ?? null, [forms, formId])
  const idFields = useMemo(() => identificationFieldsOf(selected), [selected])
  const asksAny = idFields.length > 0
  const missingFields = idFields.filter((field) => field.required && !String(idValues[field.key] ?? '').trim()).map((field) => field.key)
  const sectorField = idFields.find((field) => field.maps_to === 'sector' || field.options_source === 'sectors')
  const patientField = idFields.find((field) => field.maps_to === 'patient')
  const attendanceField = idFields.find((field) => field.maps_to === 'attendance')
  const sectorId = sectorField ? String(idValues[sectorField.key] ?? '') : ''
  const sectorName = sectors.find((sector) => String(sector.id) === sectorId)?.name ?? ''
  const patientName = patientField ? String(idValues[patientField.key] ?? '') : ''
  const attendanceNumber = attendanceField ? String(idValues[attendanceField.key] ?? '') : ''
  const questions = useMemo(
    () =>
      visibleQuestions(questionList(selected), selected?.visibility_rules, {
        sectorId: sectorId ? Number(sectorId) : null,
        sectorName,
      }),
    [selected, sectorId, sectorName],
  )

  function setIdValue(key: string, value: string) {
    setIdValues((current) => (current[key] === value ? current : { ...current, [key]: value }))
  }

  useEffect(() => {
    let active = true
    const hadCache = Boolean(editing && evaluationId && cachedEvaluation(evaluationId)?.form?.questions)
    async function load() {
      try {
        if (editing) {
          void hydrateRecentForms().then((recent) => {
            if (active) setRecentIds(recent)
          })
          const catalogTask = loadCatalog()
          const evaluation = await loadEvaluation(evaluationId)
          if (!active) return
          const detail = evaluation.form
          if (!detail?.questions) throw new Error('Formulário da avaliação indisponível.')
          setConfirmed(Boolean(evaluation.confirmed))
          const unchanged = Boolean(hadCache && seeded && contentStamp(evaluation) === contentStamp(seeded))
          if (!unchanged) {
            const view = viewFromEvaluation(evaluation, detail)
            setForms([view.detail])
            setFormId(view.formId)
            setIdValues(view.idValues)
            setRecordStatus(view.recordStatus)
            store.replace(view.answers)
          }
          setLoading(false)
          const catalog = await catalogTask
          if (!active) return
          const sectorRows = [...catalog.sectors]
          if (evaluation.sector && !sectorRows.some((sector) => sector.id === evaluation.sector?.id)) sectorRows.push(evaluation.sector)
          setSectors(sectorRows)
          return
        }

        const [recent, catalog] = await Promise.all([hydrateRecentForms(), loadCatalog()])
        if (!active) return
        const formRows = catalog.forms.filter((form) => form.active)
        setRecentIds(recent)
        setSectors(catalog.sectors)
        setForms(withKnownQuestions(formRows))
        const preset = route.params?.formId
        if (preset && formRows.some((form) => form.id === preset)) void changeForm(String(preset))
        else if (!formId) setPicking(true)
      } catch (caught) {
        if (active && !hadCache) setError(errorText(caught))
      } finally {
        if (active) setLoading(false)
      }
    }
    void load()
    return () => {
      active = false
    }
  }, [editing, evaluationId])

  useEffect(() => {
    const showEvent = Platform.OS === 'ios' ? 'keyboardWillShow' : 'keyboardDidShow'
    const hideEvent = Platform.OS === 'ios' ? 'keyboardWillHide' : 'keyboardDidHide'
    const show = Keyboard.addListener(showEvent, () => setKeyboardOpen(true))
    const hide = Keyboard.addListener(hideEvent, () => setKeyboardOpen(false))
    return () => {
      show.remove()
      hide.remove()
    }
  }, [])

  useEffect(() => {
    Keyboard.dismiss()
    scroller.current?.scrollTo({ y: 0, animated: false })
  }, [advanced])

  function clearStepAdvance() {
    if (stepAdvanceTask.current) {
      clearTimeout(stepAdvanceTask.current)
      stepAdvanceTask.current = null
    }
  }

  function openResponder() {
    if (advanced || advancing) return
    clearStepAdvance()
    // Sem atraso artificial: perguntas já estão no store; ir direto à etapa 2.
    setAdvancing(false)
    setAdvanced(true)
  }

  function goToStep(step: 1 | 2) {
    if (step === 1) {
      if (!advanced && !advancing) return
      clearStepAdvance()
      setAdvancing(false)
      setAdvanced(false)
      return
    }
    if (advanced || advancing) return
    setError('')
    if (missingFields.length) {
      setShowIdErrors(true)
      if (collapseOptionals) setMoreOpen(true)
      tap(true)
      return
    }
    openResponder()
  }

  function reveal(y: () => number) {
    setTimeout(() => scroller.current?.scrollTo({ y: Math.max(y() - 16, 0), animated: true }), keyboardOpenRef.current ? 60 : 320)
  }

  function revealField(key: string) {
    reveal(() => idStepY.current + idCardY.current + (idFieldY.current[key] ?? 0))
  }

  async function changeForm(nextId: string) {
    setFormId(nextId)
    if (!editing) setAdvanced(false)
    setIdValues({})
    setMoreOpen(false)
    setShowIdErrors(false)
    if (!nextId) {
      store.replace({})
      return
    }
    const numericId = Number(nextId)
    const known = cachedForm(numericId)

    function apply(detail: FormModel) {
      setForms((current) => current.map((form) => (form.id === detail.id ? detail : form)))
      store.replace(emptyAnswers(questionList(detail)))
      setCollapsed({})
      setShowErrors(false)
      void rememberForm(detail.id).then(() => setRecentIds(getRecentForms()))
      if (!editing && identificationFieldsOf(detail).length === 0) {
        setNotice('Indo direto às perguntas.')
        openResponder()
      }
    }

    if (known) {
      apply(known)
      void loadFormDetail(numericId)
        .then((fresh) => {
          if (fresh === known || formIdRef.current !== nextId) return
          setForms((current) => current.map((form) => (form.id === fresh.id ? fresh : form)))
          store.replace({ ...emptyAnswers(questionList(fresh)), ...store.all() })
        })
        .catch(() => undefined)
      return
    }

    setLoadingForm(true)
    try {
      apply(await loadFormDetail(numericId))
    } catch (caught) {
      setError(errorText(caught))
    } finally {
      setLoadingForm(false)
    }
  }

  const groups = useMemo(() => groupQuestions(questions), [questions])
  const answerTick = useSyncExternalStore(store.subscribeSummary, store.summary)
  const openKey = useMemo(() => visibilityKey(groups, store), [groups, answerTick, store])
  const counted = useMemo(() => {
    const next: Question[] = []
    for (const group of groups) {
      for (const question of riskItemsOpen(group.items, group.name, store)) {
        if (isNote(question) && !question.required) continue
        next.push(question)
      }
    }
    return next
  }, [groups, openKey, store])
  const layout = useMemo(() => rowsOf(groups, collapsed, store), [groups, collapsed, openKey, store])
  const layoutRef = useRef(layout)
  layoutRef.current = layout
  const groupsRef = useRef(groups)
  groupsRef.current = groups
  const countedRef = useRef(counted)
  countedRef.current = counted
  const collapsedRef = useRef(collapsed)
  collapsedRef.current = collapsed
  const numbers = useMemo(() => {
    const map: Record<number, number> = {}
    let index = 0
    for (const question of questions) {
      if (isNote(question)) continue
      index += 1
      map[question.id] = index
    }
    return map
  }, [questions])
  useEffect(() => {
    store.setQuestions(counted)
  }, [counted, store])

  function pendingItemsNow(): PendingItem[] {
    return counted
      .filter((question) => !isAnswered(question, store.get(question.id)))
      .map((question) => {
        const section = groupLabelOf(question)
        return {
          id: question.id,
          index: numbers[question.id] ?? 0,
          text: titleOf(question),
          section: section ? niceName(section) : null,
          required: question.required,
        }
      })
  }

  function validateOptions(): string | null {
    if (!selected) return 'Escolha o formulário.'
    const saved = store.all()
    for (const question of questions) {
      const value = serialize(question, saved[question.id])
      if ((question.input_type === 'select' || question.input_type === 'radio') && typeof value === 'string') {
        if (!optionLabels(question).includes(value)) return `Opção inválida para: ${titleOf(question)}`
      }
    }
    return null
  }

  function bodyFor(id: number | null, status: EvaluationStatus) {
    const identification: Record<string, string> = {}
    for (const field of idFields) {
      const value = String(idValues[field.key] ?? '').trim()
      if (value) identification[field.key] = value
    }
    const saved = store.all()
    return {
      ...(id ? {} : { form_id: selected?.id }),
      sector_id: sectorId ? Number(sectorId) : null,
      patient_name: patientName.trim() || null,
      attendance_number: attendanceNumber.trim() || null,
      identification,
      status,
      answers: questions
        .filter((question) => {
          const mates = questions.filter((item) => item.group_name === question.group_name)
          return riskItemsOpen(mates, question.group_name, store).some((item) => item.id === question.id)
        })
        .map((question) => ({ question_id: question.id, value: serialize(question, saved[question.id]) }))
        .filter((answer) => answer.value !== null),
    }
  }

  async function persist(status: EvaluationStatus): Promise<number> {
    if (editing) {
      await readData(`/api/v1/formularios/evaluations/${evaluationId}`, { method: 'PUT', body: JSON.stringify(bodyFor(evaluationId, status)) })
      return evaluationId
    }
    const created = await readData<Evaluation>('/api/v1/formularios/evaluations', { method: 'POST', body: JSON.stringify(bodyFor(null, status)) })
    return created.id
  }

  async function save() {
    const invalid = validateOptions()
    if (invalid) {
      setError(invalid)
      return
    }
    if (missingFields.length) {
      setShowIdErrors(true)
      if (collapseOptionals) setMoreOpen(true)
      setAdvanced(false)
      tap(true)
      return
    }
    if (store.summary().requiredPending) {
      setShowErrors(true)
      setPendingStrict(true)
      setPendingOpen(true)
      tap(true)
      return
    }
    Keyboard.dismiss()
    setError('')
    setReviewOpen(true)
  }

  async function saveDraft() {
    if (!selected || busy) return
    const invalid = validateOptions()
    if (invalid) {
      setError(invalid)
      return
    }
    Keyboard.dismiss()
    setBusy('draft')
    setError('')
    try {
      await persist('draft')
      tap(true)
      setRecordStatus('draft')
      navigation.goBack()
    } catch (caught) {
      setError(errorText(caught))
      setBusy(null)
    }
  }

  async function commit() {
    if (busy) return
    setBusy('save')
    setNotice('')
    try {
      const id = await persist('saved')
      tap(true)
      setRecordStatus('saved')
      setReviewOpen(false)
      setSaved({
        id,
        formId: selected?.id ?? null,
        form: niceName(selected?.name ?? ''),
        kind: 'saved',
      })
    } catch (caught) {
      setReviewOpen(false)
      setError(errorText(caught))
    } finally {
      setBusy(null)
    }
  }

  async function toggleConfirm() {
    if (!editing || !evaluationId || busy || recordStatus === 'draft') return
    const next = !confirmed
    setBusy('confirm')
    setConfirmed(next)
    setError('')
    setNotice('')
    try {
      const body = await api<{ data: Evaluation }>(`/api/v1/formularios/evaluations/${evaluationId}/confirm`, { method: 'POST' })
      const isConfirmed = Boolean(body.data.confirmed)
      setConfirmed(isConfirmed)
      const cached = cachedEvaluation(evaluationId)
      if (cached) rememberEvaluation({ ...cached, ...body.data, form: cached.form })
      tap(true)
      if (isConfirmed) {
        setSaved({
          id: evaluationId,
          formId: selected?.id ?? null,
          form: niceName(selected?.name ?? ''),
          kind: 'confirmed',
        })
      } else {
        setNotice('Confirmação desfeita')
      }
    } catch (caught) {
      setConfirmed(!next)
      setError(errorText(caught))
    } finally {
      setBusy(null)
    }
  }

  async function remove() {
    if (!editing || busy) return
    setBusy('delete')
    try {
      await api(`/api/v1/formularios/evaluations/${evaluationId}`, { method: 'DELETE' })
      navigation.goBack()
    } catch (caught) {
      setDeleteOpen(false)
      setError(errorText(caught))
      setBusy(null)
    }
  }

  const clearAdvance = useCallback(() => {
    if (advanceTimer.current) {
      clearTimeout(advanceTimer.current)
      advanceTimer.current = null
    }
    pendingScroll.current = null
  }, [])

  const activeRef = useRef(activeSection)
  activeRef.current = activeSection
  const listFade = useRef(new Animated.Value(1)).current
  const listShift = listFade.interpolate({ inputRange: [0, 1], outputRange: [10, 0] })

  const scrollListTo = useCallback((index: number, viewOffset: number, animated = true) => {
    const ref = list.current
    if (!ref) return
    const layout = ref.getLayout(index)
    if (layout?.isHeightMeasured) {
      ref.scrollToOffset({ offset: Math.max(layout.y + viewOffset, 0), animated })
      return
    }
    void ref.scrollToIndex({ index, animated: false, viewOffset })
  }, [])

  const scrollToQuestion = useCallback((id: number) => {
    const group = groupsRef.current.find((item) => item.items.some((question) => question.id === id))
    if (group && collapsedRef.current[group.key]) {
      setCollapsed((current) => ({ ...current, [group.key]: false }))
      setTimeout(() => scrollToQuestion(id), 60)
      return
    }
    const index = layoutRef.current.byQuestion.get(id)
    if (index === undefined) return
    scrollListTo(index, -8, true)
  }, [scrollListTo])

  const scrollToSection = useCallback((index: number) => {
    clearAdvance()
    const group = groupsRef.current.filter((item) => item.name)[index]
    if (!group) return
    const row = layoutRef.current.byGroup.get(group.key)
    if (row === undefined) return
    if (sectionTimer.current) {
      clearTimeout(sectionTimer.current)
      sectionTimer.current = null
    }
    sectionLock.current = Date.now() + 700
    activeRef.current = index
    setActiveSection(index)
    listFade.stopAnimation()
    Animated.timing(listFade, { toValue: 0, duration: 60, easing: Easing.out(Easing.quad), useNativeDriver: motion.native }).start(() => {
      sectionLock.current = Date.now() + 600
      scrollListTo(row, -12, false)
      requestAnimationFrame(() => {
        Animated.timing(listFade, { toValue: 1, duration: 240, easing: Easing.out(Easing.exp), useNativeDriver: motion.native }).start()
      })
    })
  }, [clearAdvance, listFade, scrollListTo])

  const onViewable = useRef(({ viewableItems }: { viewableItems: ViewToken<Row>[] }) => {
    if (Date.now() < sectionLock.current) return
    const top = viewableItems.find((token) => token.isViewable)?.item
    if (!top) return
    const all = groupsRef.current
    if (all.filter((group) => group.name).length < 2) return
    const at = all.findIndex((group) => group.key === top.group.key)
    const current = Math.max(all.slice(0, at + 1).filter((group) => group.name).length - 1, 0)
    if (current === activeRef.current) return
    if (sectionTimer.current) clearTimeout(sectionTimer.current)
    sectionTimer.current = setTimeout(() => {
      sectionTimer.current = null
      if (Date.now() < sectionLock.current) return
      setActiveSection(current)
    }, 80)
  }).current

  const releaseSectionLock = useCallback(() => {
    sectionLock.current = 0
  }, [])

  const answerQuestion = useCallback((question: Question, value: string | string[]) => {
    const previous = store.get(question.id)
    if (!store.set(question.id, value)) return
    if (question.input_type === 'checkbox' && !isAnswered(question, value)) {
      const group = groupsRef.current.find((item) => item.items.some((entry) => entry.id === question.id))
      if (group && riskGate(group.items, group.name)?.id === question.id) {
        for (const item of group.items) {
          if (item.id === question.id || item.input_type === 'text' || item.input_type === 'textarea') continue
          store.set(item.id, item.input_type === 'checkbox' ? [] : '')
        }
      }
    }
    if (!isChoice(question)) return
    const before = isAnswered(question, previous)
    if (before || !isAnswered(question, value)) {
      clearAdvance()
      return
    }
    const list = countedRef.current
    const order = list.findIndex((item) => item.id === question.id)
    const next = list.slice(order + 1).find((item) => !isAnswered(item, store.get(item.id)))
    if (!next) return
    clearAdvance()
    advanceTimer.current = setTimeout(() => {
      advanceTimer.current = null
      scrollToQuestion(next.id)
    }, 260)
  }, [clearAdvance, scrollToQuestion, store])

  const expandQuestion = useCallback((id: number, open: boolean) => {
    setExpanded((current) => (current[id] === open ? current : { ...current, [id]: open }))
  }, [])

  const toggleNote = useCallback((id: number) => {
    setNoteOpen((current) => ({ ...current, [id]: !current[id] }))
  }, [])

  const toggleGroup = useCallback((key: string) => {
    setCollapsed((current) => ({ ...current, [key]: !current[key] }))
  }, [])

  const revealQuestion = useCallback((questionId: number) => {
    setTimeout(() => {
      const index = layoutRef.current.byQuestion.get(questionId)
      if (index !== undefined) scrollListTo(index, -16)
    }, keyboardOpenRef.current ? 60 : 320)
  }, [scrollListTo])

  useEffect(
    () => () => {
      if (sectionTimer.current) clearTimeout(sectionTimer.current)
      if (advanceTimer.current) clearTimeout(advanceTimer.current)
      if (stepAdvanceTask.current) clearTimeout(stepAdvanceTask.current)
    },
    [],
  )

  const view = useMemo(() => ({ expanded, noteOpen, pending, showErrors }), [expanded, noteOpen, pending, showErrors])
  const renderRow = useCallback(
    ({ item }: { item: Row }) => {
      if (item.type === 'head') {
        return (
          <GroupHead
            closed={item.closed}
            first={item.first}
            group={item.group}
            riskLead={item.riskLead}
            section={item.section}
            showErrors={view.showErrors}
            store={store}
            onGateToggle={answerQuestion}
            onToggle={toggleGroup}
          />
        )
      }
      const id = item.question.id
      return (
        <QuestionSlot
          bottom={item.bottom}
          first={item.first}
          folded={view.expanded[id] === false}
          group={item.group}
          itemIndex={item.itemIndex}
          noted={Boolean(view.noteOpen[id])}
          number={numbers[id] ?? 0}
          pending={view.pending}
          question={item.question}
          showErrors={view.showErrors}
          store={store}
          top={item.top}
          onAnswer={answerQuestion}
          onExpand={expandQuestion}
          onReveal={revealQuestion}
          onToggleNote={toggleNote}
        />
      )
    },
    [answerQuestion, expandQuestion, numbers, revealQuestion, store, toggleGroup, toggleNote, view],
  )

  function fieldLabel(field: IdentificationFieldDef): string {
    return field.required ? field.label : `${field.label} (opcional)`
  }

  function touchId(key: string) {
    setIdTouched((current) => (current[key] ? current : { ...current, [key]: true }))
  }

  function fieldError(key: string): string | undefined {
    if (!missingFields.includes(key)) return undefined
    if (showIdErrors || idTouched[key]) return 'Obrigatório para salvar a avaliação.'
    return undefined
  }

  function sectorOptionsFor(field: IdentificationFieldDef): Sector[] {
    const allowedIds = selected?.sector_ids ?? []
    const optionIds = field.option_ids ?? []
    let rows = sectors
    if (allowedIds.length) rows = rows.filter((sector) => allowedIds.includes(sector.id) || String(sector.id) === idValues[field.key])
    if (optionIds.length) rows = rows.filter((sector) => optionIds.includes(sector.id) || String(sector.id) === idValues[field.key])
    return rows
  }

  function staticOptions(field: IdentificationFieldDef): { value: string; label: string }[] {
    return (field.options ?? []).map((option) => ({ value: String(option.value), label: upper(option.label || option.value) }))
  }

  const headerReady = Boolean(formId)
  const answering = advanced && !advancing && !loading && questions.length > 0
  const requiredId = idFields.filter((field) => field.required)
  const optionalId = idFields.filter((field) => !field.required)
  const collapseOptionals = requiredId.length > 0 && optionalId.length > 0
  const sectorLabel = upper(sectors.find((sector) => String(sector.id) === sectorId)?.name) || 'SEM SETOR'
  const identitySummary = idFields
    .map((field) => {
      const value = String(idValues[field.key] ?? '').trim()
      if (!value) return ''
      if (field.maps_to === 'attendance' || field.key.includes('atendimento')) return `#${value}`
      if (field.options_source === 'sectors' || field.maps_to === 'sector') {
        return upper(sectors.find((sector) => String(sector.id) === value)?.name) || value
      }
      if (field.input_type === 'select') {
        return staticOptions(field).find((option) => option.value === value)?.label || value
      }
      return value
    })
    .filter(Boolean)
    .slice(0, 3)
    .join(' · ')
  const sheetPending = pendingOpen || reviewOpen ? pendingItemsNow() : []
  const sheetMissing = sheetPending.filter((item) => item.required)
  const answeredQuestions = reviewOpen ? counted.filter((question) => isAnswered(question, store.get(question.id))) : []
  const overall = tallyOf(answeredQuestions.map((question) => (isChoice(question) ? String(store.get(question.id)) : '')))
  const nonConform = answeredQuestions.filter((question) => isChoice(question) && answerTone(String(store.get(question.id))) === 'no')
  const reviewIdentity = idFields.map((field) => {
    const value = String(idValues[field.key] ?? '').trim()
    let shown = value
    if (field.options_source === 'sectors' || field.maps_to === 'sector') {
      shown = value ? upper(sectors.find((sector) => String(sector.id) === value)?.name) || value : ''
    } else if (field.input_type === 'select') {
      shown = staticOptions(field).find((option) => option.value === value)?.label || value
    }
    return { key: field.key, label: field.label, value: shown }
  })

  function jumpFromReview(id: number) {
    setReviewOpen(false)
    setTimeout(() => scrollToQuestion(id), 260)
  }

  const startTitle =
    !headerReady
      ? 'Escolha o formulário'
      : missingFields.length > 0
        ? 'Complete a identificação'
        : 'Continuar'
  const formLabel = selected?.name ? niceName(selected.name) : null
  const kicker = formLabel
    ? formLabel
    : attendanceNumber.trim()
      ? `Atendimento ${attendanceNumber.trim()}`
      : editing
        ? 'Em edição'
        : 'SIGHosp · Formulários'
  const title = editing ? 'Continuar avaliação' : 'Nova avaliação'
  const canConfirm = editing && recordStatus === 'saved'
  const questionActions = canManageEvaluations ? (
    <View style={styles.footerActions}>
      <RequiredHint store={store} />
      <View style={styles.footerActionsRow}>
        {editing ? (
          <PrimaryButton
            disabled={pending}
            icon={Trash2}
            label="Excluir avaliação"
            size="lg"
            title=""
            tone="dangerSoft"
            onPress={() => setDeleteOpen(true)}
          />
        ) : null}
        {canConfirm ? (
          <PrimaryButton
            disabled={pending}
            icon={BadgeCheck}
            label={confirmed ? 'Desfazer confirmação' : 'Confirmar avaliação'}
            loading={busy === 'confirm'}
            size="lg"
            style={styles.footerSecondary}
            title={confirmed ? 'Confirmada' : 'Confirmar'}
            tone="okSoft"
            onPress={() => void toggleConfirm()}
          />
        ) : null}
        {canDraft ? (
          <PrimaryButton
            disabled={pending || !selected}
            icon={FilePenLine}
            label="Salvar rascunho"
            loading={busy === 'draft'}
            size="lg"
            style={styles.footerSecondary}
            title="Rascunho"
            tone="soft"
            onPress={() => void saveDraft()}
          />
        ) : null}
        <PrimaryButton
          disabled={pending || !selected}
          icon={Save}
          label="Salvar avaliação"
          loading={busy === 'save'}
          size="lg"
          style={styles.footerPrimary}
          title="Salvar"
          tone="solid"
          onPress={() => void save()}
        />
      </View>
    </View>
  ) : (
    <RequiredHint store={store} />
  )

  return (
    <View style={styles.screen}>
      <TopBar
        kicker={kicker}
        title={title}
        onBack={() => {
          if (advanced || advancing) goToStep(1)
          else navigation.goBack()
        }}
      >
        <Stepper current={advanced || advancing ? 2 : 1} disabled={loading || loadingForm || advancing || !headerReady || pending} onSelect={goToStep} />
      </TopBar>

      <KeyboardAvoidingView behavior="padding" style={styles.flex}>
        {advanced && !loading && !advancing ? (
          <LiveProgress
            activeSection={activeSection}
            groups={groups}
            identity={identitySummary}
            store={store}
            total={counted.length}
            onPending={() => {
              setPendingStrict(false)
              setPendingOpen(true)
            }}
            onSelectSection={scrollToSection}
          />
        ) : null}

        {answering ? (
          <Animated.View style={[styles.listWrap, { opacity: listFade, transform: [{ translateY: listShift }] }]}>
            <FlashList
              ref={list}
              contentContainerStyle={keyboardOpen ? styles.listKeyboard : styles.list}
              data={layout.rows}
              drawDistance={700}
              extraData={view}
              getItemType={rowType}
              keyExtractor={rowKey}
              keyboardDismissMode="on-drag"
              keyboardShouldPersistTaps="handled"
              renderItem={renderRow}
              showsVerticalScrollIndicator={false}
              viewabilityConfig={VIEWABILITY}
              onScrollBeginDrag={releaseSectionLock}
              onViewableItemsChanged={onViewable}
              ListFooterComponent={
                error || notice ? (
                  <View style={styles.listFooter}>
                    {error ? <AlertBox tone="error" message={error} /> : null}
                    {notice ? <AlertBox tone="ok" message={notice} /> : null}
                  </View>
                ) : null
              }
            />
          </Animated.View>
        ) : (
        <ScrollView
          ref={scroller}
          style={styles.flex}
          contentContainerStyle={[(advanced || advancing) ? styles.questions : styles.step, keyboardOpen && styles.keyboardSpace]}
          keyboardDismissMode="on-drag"
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          {loading || advancing ? (
            <FadeIn key="step-advance" duration={motion.fast}>
              <LoadingState advanced={advanced || advancing} />
            </FadeIn>
          ) : !advanced ? (
            <FadeIn
              key="step-1"
              duration={motion.fast}
              onLayout={(event) => {
                idStepY.current = event.nativeEvent.layout.y
              }}
            >
              <Text style={styles.stepLead}>Escolha o modelo e identifique o atendimento.</Text>

              <View style={styles.setupCard}>
                <Text style={styles.setupLabel}>Formulário</Text>
                {headerReady ? (
                  <PressableScale disabled={editing} scaleTo={0.985} style={styles.formPick} onPress={() => setPicking(true)}>
                    <View style={styles.formPickIcon}>
                      <FileText color={colors.navy} size={18} strokeWidth={2} />
                    </View>
                    <View style={styles.accentCopy}>
                      <Text numberOfLines={2} style={styles.formName}>{upper(selected?.name ?? '')}</Text>
                      {loadingForm ? (
                        <Skeleton height={10} style={styles.metaSkeleton} width={72} />
                      ) : (
                        <Text style={styles.formMeta}>
                          {counted.length} pergunta{counted.length === 1 ? '' : 's'}
                        </Text>
                      )}
                    </View>
                    {!editing ? <RefreshCw color={colors.muted} size={16} strokeWidth={2} /> : null}
                  </PressableScale>
                ) : (
                  <PressableScale disabled={editing} scaleTo={0.985} style={styles.pickBox} onPress={() => setPicking(true)}>
                    <View style={styles.formPickIcon}>
                      <FileText color={colors.muted} size={18} strokeWidth={2} />
                    </View>
                    <Text style={styles.pickText}>Selecionar formulário</Text>
                    <ChevronDown color={colors.muted} size={18} strokeWidth={2} />
                  </PressableScale>
                )}

              {headerReady && loadingForm ? <IdSkeleton /> : null}

              {headerReady && !loadingForm && asksAny ? (
                <FadeIn
                  delay={40}
                  duration={motion.fast}
                  style={styles.idBlock}
                  onLayout={(event) => {
                    idCardY.current = event.nativeEvent.layout.y
                  }}
                >
                  <View style={styles.idHead}>
                    <Text style={styles.setupLabel}>Identificação</Text>
                    <Text style={styles.idHint}>Campos pedidos por este modelo</Text>
                  </View>

                  {idFields.map((field) => {
                    if (collapseOptionals && !field.required && !moreOpen) return null
                    const value = idValues[field.key] ?? ''
                    const isSector = field.options_source === 'sectors' || field.maps_to === 'sector'
                    const Glyph = field.maps_to === 'attendance' ? Hash : field.maps_to === 'patient' ? User : isSector ? Building2 : Hash
                    return (
                      <View
                        key={field.key}
                        onLayout={(event) => {
                          idFieldY.current[field.key] = event.nativeEvent.layout.y
                        }}
                      >
                        {field.input_type === 'select' || isSector ? (
                          <Choice
                            disabled={pending}
                            error={fieldError(field.key)}
                            icon={Glyph}
                            label={fieldLabel(field)}
                            placeholder={field.placeholder || 'Selecione…'}
                            required={field.required}
                            value={value}
                            onChange={(next) => {
                              touchId(field.key)
                              setIdValue(field.key, next)
                            }}
                            options={
                              isSector
                                ? [{ value: '', label: 'SEM SETOR' }, ...sectorOptionsFor(field).map((sector) => ({ value: String(sector.id), label: upper(sector.name) }))]
                                : [{ value: '', label: 'Selecione…' }, ...staticOptions(field)]
                            }
                          />
                        ) : (
                          <Field
                            autoCapitalize={field.maps_to === 'patient' ? 'words' : 'none'}
                            editable={!pending}
                            error={fieldError(field.key)}
                            icon={Glyph}
                            keyboardType={field.input_type === 'number' || field.maps_to === 'attendance' ? 'number-pad' : 'default'}
                            label={fieldLabel(field)}
                            maxLength={field.input_type === 'textarea' ? 2000 : 255}
                            multiline={field.input_type === 'textarea'}
                            placeholder={field.placeholder || field.label}
                            required={field.required}
                            value={value}
                            onBlur={() => touchId(field.key)}
                            onChangeText={(next) => setIdValue(field.key, next)}
                            onFocus={() => revealField(field.key)}
                          />
                        )}
                      </View>
                    )
                  })}

                  {collapseOptionals ? (
                    <PressableScale style={styles.moreToggle} onPress={() => setMoreOpen((current) => !current)}>
                      {moreOpen ? <ChevronUp color={colors.navy} size={16} strokeWidth={2.25} /> : <ChevronDown color={colors.navy} size={16} strokeWidth={2.25} />}
                      <Text style={styles.moreToggleText}>{moreOpen ? 'Ocultar opcionais' : 'Mais dados'}</Text>
                    </PressableScale>
                  ) : null}
                </FadeIn>
              ) : null}
              {headerReady && !loadingForm && !asksAny ? (
                <FadeIn delay={40} duration={motion.fast} style={styles.noFields}>
                  <Info color={colors.muted} size={15} strokeWidth={2} />
                  <Text style={styles.noFieldsText}>Este modelo não pede identificação. Você pode seguir para as respostas.</Text>
                </FadeIn>
              ) : null}
              </View>
            </FadeIn>
          ) : (
            <Text style={styles.emptyQuestions}>Este formulário ainda não tem perguntas.</Text>
          )}
          {error ? <AlertBox tone="error" message={error} /> : null}
          {notice ? <AlertBox tone="ok" message={notice} /> : null}
        </ScrollView>
        )}

        {keyboardOpen || advancing ? null : (
          <FooterBar>
            {!advanced ? (
              <PrimaryButton
                disabled={!headerReady || loading}
                icon={ArrowRight}
                iconEnd
                loading={loadingForm}
                size="lg"
                style={styles.fullButton}
                title={loadingForm ? 'Carregando…' : startTitle}
                onPress={() => goToStep(2)}
              />
            ) : (
              questionActions
            )}
          </FooterBar>
        )}
      </KeyboardAvoidingView>

      <FormPicker
        forms={forms}
        loading={loading}
        open={picking && !editing && !saved}
        recentIds={recentIds}
        value={formId}
        onChange={(value) => {
          setPicking(false)
          void changeForm(value)
        }}
        onClose={() => setPicking(false)}
      />

      <PendingSheet
        items={pendingStrict ? sheetMissing : sheetPending}
        open={pendingOpen}
        requiredOnly={pendingStrict}
        onClose={() => setPendingOpen(false)}
        onJump={(id) => {
          setPendingOpen(false)
          setTimeout(() => scrollToQuestion(id), 240)
        }}
      />

      <DeleteEvaluationSheet
        busy={busy === 'delete'}
        details={identificationLinesFromValues(idFields, idValues, sectors)}
        formName={selected?.name}
        open={deleteOpen}
        onClose={() => setDeleteOpen(false)}
        onConfirm={() => void remove()}
      />

      <Sheet open={reviewOpen} title="Está tudo certo?" onClose={() => busy !== 'save' && setReviewOpen(false)}>
        <Text style={styles.intentText}>Confira o resumo antes de salvar{editing ? ' as alterações' : ' a avaliação'}.</Text>

        <View style={styles.reviewCard}>
          <Text numberOfLines={2} style={styles.reviewForm}>
            {upper(selected?.name)}
          </Text>
          {reviewIdentity.map((item) => (
            <View key={item.key} style={styles.reviewLine}>
              <Text style={styles.reviewKey}>{item.label}</Text>
              <Text numberOfLines={1} style={[styles.reviewValue, !item.value && styles.reviewEmpty]}>
                {item.value || 'Não informado'}
              </Text>
            </View>
          ))}
        </View>

        <View style={styles.reviewStats}>
          <View style={styles.reviewStat}>
            <Text style={styles.reviewStatValue}>
              {store.summary().answered}/{counted.length}
            </Text>
            <Text style={styles.reviewStatLabel}>respondidas</Text>
          </View>
          <View style={[styles.reviewStat, styles.reviewStatOk]}>
            <Text style={[styles.reviewStatValue, { color: colors.ok }]}>{overall.yes}</Text>
            <Text style={styles.reviewStatLabel}>sim</Text>
          </View>
          <View style={[styles.reviewStat, overall.no > 0 && styles.reviewStatNo]}>
            <Text style={[styles.reviewStatValue, overall.no > 0 && { color: colors.danger }]}>{overall.no}</Text>
            <Text style={styles.reviewStatLabel}>não</Text>
          </View>
          <View style={styles.reviewStat}>
            <Text style={[styles.reviewStatValue, { color: colors.muted }]}>{overall.na}</Text>
            <Text style={styles.reviewStatLabel}>N/A</Text>
          </View>
        </View>

        {nonConform.length ? (
          <View style={styles.reviewBlock}>
            <Text style={styles.reviewBlockTitle}>Respostas "Não" · confira se estão corretas</Text>
            {nonConform.map((question) => (
              <Pressable key={question.id} style={({ pressed }) => [styles.reviewRow, pressed && styles.reviewRowPressed]} onPress={() => jumpFromReview(question.id)}>
                <View style={styles.reviewIndexNo}>
                  <Text style={styles.reviewIndexNoText}>{numbers[question.id]}</Text>
                </View>
                <Text numberOfLines={2} style={styles.reviewRowText}>
                  {titleOf(question)}
                </Text>
                <ToneChip label={String(store.get(question.id) ?? '')} />
              </Pressable>
            ))}
          </View>
        ) : null}

        {sheetPending.length ? (
          <View style={styles.reviewBlock}>
            <Text style={styles.reviewBlockTitle}>Sem resposta · {sheetPending.length === 1 ? 'será salva em branco' : `${sheetPending.length} serão salvas em branco`}</Text>
            {sheetPending.map((item) => (
              <Pressable key={item.id} style={({ pressed }) => [styles.reviewRow, pressed && styles.reviewRowPressed]} onPress={() => jumpFromReview(item.id)}>
                <View style={styles.reviewIndex}>
                  <Text style={styles.reviewIndexText}>{item.index}</Text>
                </View>
                <Text numberOfLines={2} style={styles.reviewRowText}>
                  {item.text}
                </Text>
                <ChevronRight color={colors.faint} size={16} strokeWidth={2} />
              </Pressable>
            ))}
          </View>
        ) : (
          <View style={styles.reviewAllDone}>
            <CheckCircle2 color={colors.ok} size={16} strokeWidth={2.25} />
            <Text style={styles.reviewAllDoneText}>Todas as perguntas foram respondidas.</Text>
          </View>
        )}

        <PrimaryButton disabled={busy === 'save'} style={styles.reviewBack} title="Voltar e revisar" tone="soft" onPress={() => setReviewOpen(false)} />
        <SlideToAction
          disabled={busy === 'delete'}
          label="Deslize para finalizar"
          loading={busy === 'save'}
          loadingLabel="Salvando…"
          resetKey={!reviewOpen}
          style={styles.reviewSlide}
          onConfirm={() => commit()}
        />
      </Sheet>

      {saved ? (
        <SavedScreen
          editing={editing}
          summary={saved}
          onExit={() => navigation.goBack()}
          onNew={() => navigation.replace('EvaluationEditor', saved.formId ? { formId: saved.formId } : { pick: true })}
          onOther={() => navigation.replace('EvaluationEditor', { pick: true })}
        />
      ) : null}
    </View>
  )
}

function SavedScreen({
  summary,
  editing,
  onNew,
  onOther,
  onExit,
}: {
  summary: SavedSummary
  editing: boolean
  onNew: () => void
  onOther: () => void
  onExit: () => void
}) {
  const insets = useSafeAreaInsets()
  const enter = 480
  const title =
    summary.kind === 'confirmed' ? 'Avaliação confirmada' : editing ? 'Alterações salvas' : 'Avaliação salva'
  const subtitle =
    summary.kind === 'confirmed'
      ? `${summary.form} · já aparece com o selo de confirmada na lista`
      : summary.form
  return (
    <Modal statusBarTranslucent animationType="fade" visible onRequestClose={onExit}>
      <View style={[styles.savedScreen, { paddingTop: insets.top + 24, paddingBottom: Math.max(insets.bottom, 16) + 8 }]}>
        <View style={styles.savedBody}>
          <SuccessMark />
          <FadeIn delay={enter} duration={motion.slow}>
            <Text style={styles.savedTitle}>{title}</Text>
            <Text numberOfLines={3} style={styles.savedForm}>
              {subtitle}
            </Text>
          </FadeIn>
        </View>

        <FadeIn delay={enter + 80} duration={motion.slow} style={styles.savedActions}>
          <PrimaryButton icon={Plus} size="lg" title="Nova avaliação" tone="solid" onPress={onNew} />
          <PrimaryButton icon={RefreshCw} title="Outro formulário" tone="soft" onPress={onOther} />
          <PrimaryButton title="Concluir" tone="ghost" onPress={onExit} />
        </FadeIn>
      </View>
    </Modal>
  )
}

const STEPS = [
  { step: 1 as const, label: 'Identificar' },
  { step: 2 as const, label: 'Responder' },
]

function Stepper({ current, disabled, onSelect }: { current: 1 | 2; disabled?: boolean; onSelect: (step: 1 | 2) => void }) {
  const progress = useRef(new Animated.Value(current === 2 ? 1 : 0)).current
  useEffect(() => {
    Animated.timing(progress, { toValue: current === 2 ? 1 : 0, duration: motion.base, easing: Easing.bezier(0.22, 1, 0.36, 1), useNativeDriver: false }).start()
  }, [current, progress])
  const width = progress.interpolate({ inputRange: [0, 1], outputRange: ['0%', '100%'] })
  return (
    <View accessibilityRole="tablist" style={styles.stepper}>
      {STEPS.map((item, index) => {
        const done = item.step < current
        const active = item.step === current
        return (
          <Fragment key={item.step}>
            {index > 0 ? (
              <View style={styles.stepLine}>
                <Animated.View style={[styles.stepLineFill, { width }]} />
              </View>
            ) : null}
            <Pressable
              accessibilityLabel={`Etapa ${item.step}: ${item.label}`}
              accessibilityRole="tab"
              accessibilityState={{ selected: active, disabled }}
              disabled={disabled || active}
              hitSlop={8}
              style={styles.stepItem}
              onPress={() => onSelect(item.step)}
            >
              <View style={[styles.stepCircle, (done || active) && styles.stepCircleOn]}>
                {done ? <Check color={colors.navy} size={13} strokeWidth={3} /> : <Text style={[styles.stepNumber, active && styles.stepNumberOn]}>{item.step}</Text>}
              </View>
              <Text style={[styles.stepLabel, (done || active) && styles.stepLabelOn]}>{item.label}</Text>
            </Pressable>
          </Fragment>
        )
      })}
    </View>
  )
}

function IdSkeleton() {
  return (
    <View style={styles.idBlock}>
      <Skeleton height={11} width={90} />
      <Skeleton height={10} style={styles.skeletonSmallGap} width={160} />
      {[0, 1].map((row) => (
        <View key={row} style={styles.skeletonField}>
          <Skeleton height={10} width={90} />
          <Skeleton height={52} radius={radius.lg} style={styles.skeletonSmallGap} />
        </View>
      ))}
    </View>
  )
}

function LoadingState({ advanced }: { advanced: boolean }) {
  if (advanced) {
    return (
      <View accessibilityLabel="Carregando perguntas" style={styles.responderSkeleton}>
        <View style={styles.progressStrip}>
          <View style={styles.progressMeta}>
            <Skeleton height={13} width={72} />
            <Skeleton height={11} style={styles.skeletonSmallGap} width={148} />
          </View>
          <Skeleton height={32} radius={radius.pill} width={52} />
        </View>
        <Skeleton height={8} radius={4} />
        <View style={styles.skeletonTabs}>
          <Skeleton height={34} radius={radius.pill} width={108} />
          <Skeleton height={34} radius={radius.pill} width={96} />
          <Skeleton height={34} radius={radius.pill} width={88} />
        </View>

        {[0, 1, 2].map((card) => (
          <View key={card} style={styles.questionSkeletonCard}>
            <Skeleton height={11} width={58} />
            <Skeleton height={16} style={styles.skeletonGap} width="94%" />
            <Skeleton height={14} style={styles.skeletonSmallGap} width="68%" />
            <View style={styles.skeletonRow}>
              {[0, 1, 2].map((slot) => (
                <Skeleton key={slot} height={48} radius={14} width="31%" />
              ))}
            </View>
          </View>
        ))}
      </View>
    )
  }
  return (
    <View style={styles.setupCard}>
      <Skeleton height={11} width={90} />
      <Skeleton height={64} radius={radius.lg} style={styles.skeletonGap} />
      <IdSkeleton />
    </View>
  )
}

function isNote(question: Question): boolean {
  return isNoteQuestion(question)
}

function isChoice(question: Question): boolean {
  return question.input_type === 'select' || question.input_type === 'radio'
}

/** 2–3 opções: AnswerButtons escolhe trilho segmentado (texto curto) ou cards. */
function isButtons(question: Question): boolean {
  if (!isChoice(question)) return false
  const labels = optionLabels(question)
  return labels.length >= 2 && labels.length <= 3
}

function isAnswered(question: Question, value: string | string[] | undefined): boolean {
  if (question.input_type === 'checkbox') return Array.isArray(value) && value.length > 0
  return typeof value === 'string' && value.trim() !== ''
}

/** Blocos "Gerenciamento de Risco – …" (Flebite, Broncoaspiração, Nutricional, Alergia). */
function isRiskBlock(name: string | null | undefined): boolean {
  return /^gerenciamento de riscos?\b/i.test((name ?? '').trim())
}

/** Portão de identificação do risco (checkbox sem opções no bloco). */
function isRiskGate(question: Question): boolean {
  return isRiskBlock(question.group_name) && isBooleanCheckbox(question)
}

function riskGate(items: Question[], name: string | null | undefined): Question | undefined {
  if (!isRiskBlock(name)) return undefined
  return items.find((item) => isRiskGate(item))
}

/**
 * Em cada bloco de risco: só o check de identificação fica visível.
 * Ao marcar, abrem os itens vinculados daquele bloco (conforme / não conforme / N/A).
 */
function riskItemsOpen(items: Question[], name: string | null | undefined, store: AnswerStore): Question[] {
  const gate = riskGate(items, name)
  if (!gate) return items
  if (isAnswered(gate, store.get(gate.id))) return items
  return items.filter((item) => isRiskGate(item) || item.input_type === 'text' || item.input_type === 'textarea')
}

/** Portão de risco: um toque revela as perguntas do bloco (switch animado, sem Toggle aninhado). */
function RiskGateSwitch({
  title,
  required,
  on,
  disabled,
  missing,
  onToggle,
}: {
  title: string
  required: boolean
  on: boolean
  disabled?: boolean
  missing?: boolean
  onToggle: () => void
}) {
  const progress = useRef(new Animated.Value(on ? 1 : 0)).current
  useEffect(() => {
    Animated.spring(progress, { toValue: on ? 1 : 0, speed: 26, bounciness: 5, useNativeDriver: motion.native }).start()
  }, [on, progress])
  const thumbX = progress.interpolate({ inputRange: [0, 1], outputRange: [0, 22] })

  return (
    <PressableScale
      accessibilityHint={on ? 'Desative para ocultar as perguntas deste risco' : 'Ative para mostrar as perguntas deste risco'}
      accessibilityLabel={title}
      accessibilityRole="switch"
      accessibilityState={{ checked: on, disabled: Boolean(disabled) }}
      disabled={disabled}
      scaleTo={0.985}
      style={[styles.riskGate, on && styles.riskGateOn, missing && styles.riskGateMissing]}
      onPress={onToggle}
    >
      <View style={[styles.riskGateWell, on && styles.riskGateWellOn]}>
        {on ? (
          <Check color={colors.white} size={18} strokeWidth={2.75} />
        ) : (
          <ShieldAlert color={colors.navy} size={18} strokeWidth={2.2} />
        )}
      </View>
      <View style={styles.riskGateCopy}>
        <View style={[styles.riskBadge, on && styles.riskBadgeOn]}>
          <Text style={[styles.riskBadgeText, on && styles.riskBadgeTextOn]}>{on ? 'Ativo' : 'Risco'}</Text>
        </View>
        <Text style={[styles.riskGateTitle, on && styles.riskGateTitleOn]}>
          {title}
          {required ? <Text style={styles.star}> *</Text> : null}
        </Text>
        <Text style={[styles.riskGateMeta, on && styles.riskGateMetaOn]}>
          {on ? 'Perguntas liberadas — responda abaixo' : 'Toque para mostrar as perguntas'}
        </Text>
      </View>
      <View pointerEvents="none" style={styles.riskSwitchTrack}>
        <Animated.View style={[styles.riskSwitchFill, { opacity: progress }]} />
        <Animated.View style={[styles.riskSwitchThumb, { transform: [{ translateX: thumbX }] }]} />
      </View>
    </PressableScale>
  )
}

/** Só muda quando um portão de risco abre ou fecha itens. Cada resposta comum não reconstrói a lista. */
function visibilityKey(groups: Group[], store: AnswerStore): string {
  let key = ''
  for (const group of groups) {
    key += group.key
    key += ':'
    for (const question of riskItemsOpen(group.items, group.name, store)) {
      key += question.id
      key += ','
    }
    key += '|'
  }
  return key
}

function groupQuestions(questions: Question[]): Group[] {
  const groups: Group[] = []
  for (const question of questions) {
    const name = question.group_name?.trim() || null
    const slim = question.group_name_slim?.trim() || null
    const key = groupKeyOf(name) || 'geral'
    const last = groups[groups.length - 1]
    const lastKey = groupKeyOf(last?.name) || 'geral'
    if (last && lastKey === key) last.items.push(question)
    else groups.push({ key: `${groups.length}-${key}`, name, slim, items: [question], scored: [] })
  }
  for (const group of groups) group.scored = group.items.filter((question) => !isNote(question) || question.required)
  return groups
}

function rowsOf(groups: Group[], collapsed: Record<string, boolean>, store: AnswerStore): RowLayout {
  const rows: Row[] = []
  const byQuestion = new Map<number, number>()
  const byGroup = new Map<string, number>()
  let section = 0
  let riskLeadDone = false
  groups.forEach((group, groupIndex) => {
    const first = groupIndex === 0
    const closed = Boolean(group.name && collapsed[group.key])
    byGroup.set(group.key, rows.length)
    if (group.name) {
      section += 1
      const riskLead = isRiskBlock(group.name) && !riskLeadDone
      if (riskLead) riskLeadDone = true
      rows.push({ type: 'head', key: `h-${group.key}`, group, section, first, closed, riskLead })
    }
    if (closed) return
    const visible = riskItemsOpen(group.items, group.name, store)
    // Portão de risco vive no cabeçalho do grupo — não repete como pergunta.
    const gate = riskGate(group.items, group.name)
    const listed = gate ? visible.filter((question) => question.id !== gate.id) : visible
    listed.forEach((question, itemIndex) => {
      byQuestion.set(question.id, rows.length)
      rows.push({
        type: 'question',
        key: `q-${question.id}`,
        group,
        question,
        itemIndex,
        top: !group.name && itemIndex === 0,
        bottom: itemIndex === listed.length - 1,
        first,
      })
    })
  })
  return { rows, byQuestion, byGroup }
}

/**
 * Tipos por desenho e quantidade de opções: a célula reciclada recebe outra pergunta
 * com a mesma árvore e o React só troca textos, sem montar nem desmontar opções.
 */
function rowType(row: Row): string {
  if (row.type === 'head') return 'head'
  const question = row.question
  if (isNote(question)) return 'note'
  const count = optionLabels(question).length
  if (isButtons(question)) return `buttons:${count}`
  if (isChoice(question)) return count > 10 ? 'select' : `list:${count}`
  if (question.input_type === 'checkbox') return `check:${count}`
  return `input:${question.input_type}`
}

const titleCache = new WeakMap<Question, string>()

function titleOf(question: Question): string {
  let title = titleCache.get(question)
  if (title === undefined) {
    title = upper(question.text)
    titleCache.set(question, title)
  }
  return title
}

function rowKey(row: Row): string {
  return row.key
}

const VIEWABILITY = { itemVisiblePercentThreshold: 10, minimumViewTime: 60 }

function textValue(value: Answer['value']): string {
  return typeof value === 'string' ? value : ''
}

function LiveProgress({
  store,
  total,
  identity,
  groups,
  activeSection,
  onPending,
  onSelectSection,
}: {
  store: AnswerStore
  total: number
  identity: string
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
          done: countDone(riskItemsOpen(group.scored, group.name, store), store),
          total: riskItemsOpen(group.scored, group.name, store).length,
        })),
    [groups, store, summary],
  )
  const progress = summary.total ? summary.answered / summary.total : 0
  return (
    <View style={styles.progressWrap}>
      <View style={styles.progressStrip}>
        <View style={styles.progressMeta}>
          <Text style={styles.progressCount}>
            {summary.answered} de {total}
          </Text>
          {identity ? (
            <Text numberOfLines={1} style={styles.progressIdentity}>
              {identity}
            </Text>
          ) : null}
        </View>
        {summary.pending ? (
          <PressableScale accessibilityLabel={`${summary.pending} pendências`} scaleTo={0.95} style={styles.pendingButton} onPress={onPending}>
            <ListTodo color={colors.body} size={14} strokeWidth={2.25} />
            <Text style={styles.pendingButtonText}>{summary.pending}</Text>
          </PressableScale>
        ) : null}
      </View>
      <View style={styles.progressBarWrap}>
        <ProgressBar height={8} value={progress} />
      </View>
      {sections.length > 1 ? (
        <View style={styles.tabsWrap}>
          <SectionTabs active={activeSection} sections={sections} onSelect={onSelectSection} />
        </View>
      ) : null}
    </View>
  )
}

function RequiredHint({ store }: { store: AnswerStore }) {
  const summary = useSyncExternalStore(store.subscribeSummary, store.summary)
  if (!summary.requiredPending) return null
  return (
    <View style={styles.savedHintRow}>
      <View style={styles.savedHintDot} />
      <Text numberOfLines={1} style={styles.savedHint}>
        {summary.requiredPending} obrigatória{summary.requiredPending === 1 ? '' : 's'} pendente{summary.requiredPending === 1 ? '' : 's'}
      </Text>
    </View>
  )
}

function countDone(scored: Question[], store: AnswerStore): number {
  let done = 0
  for (const question of scored) if (isAnswered(question, store.get(question.id))) done += 1
  return done
}

function useGroupDone(store: AnswerStore, scored: Question[]): number {
  const read = useCallback(() => countDone(scored, store), [scored, store])
  return useSyncExternalStore(store.subscribeSummary, read)
}

const GroupHead = memo(function GroupHead({
  store,
  group,
  section,
  first,
  closed,
  riskLead,
  showErrors,
  onToggle,
  onGateToggle,
}: {
  store: AnswerStore
  group: Group
  section: number
  first: boolean
  closed: boolean
  riskLead: boolean
  showErrors: boolean
  onToggle: (key: string) => void
  onGateToggle: (question: Question, value: string | string[]) => void
}) {
  const gate = riskGate(group.items, group.name)
  if (gate) {
    return (
      <RiskGroupHead
        first={first}
        gate={gate}
        group={group}
        sectionLead={riskLead}
        showErrors={showErrors}
        store={store}
        onGateToggle={onGateToggle}
      />
    )
  }

  const visible = riskItemsOpen(group.scored, group.name, store)
  const done = useGroupDone(store, visible)
  const complete = visible.length > 0 && done === visible.length
  return (
    <View style={[styles.card, styles.cardTop, !first && styles.cardGap, closed && styles.cardBottom, complete && styles.cardDone]}>
      <SectionHeader
        collapsed={closed}
        done={done}
        groupKey={group.key}
        index={section}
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
  showErrors,
  onGateToggle,
}: {
  store: AnswerStore
  group: Group
  gate: Question
  first: boolean
  sectionLead: boolean
  showErrors: boolean
  onGateToggle: (question: Question, value: string | string[]) => void
}) {
  const subscribe = useCallback((listener: () => void) => store.subscribeQuestion(gate.id, listener), [gate.id, store])
  const read = useCallback(() => store.get(gate.id), [gate.id, store])
  const value = useSyncExternalStore(subscribe, read)
  const on = isAnswered(gate, value)
  const missing = showErrors && Boolean(gate.required) && !on
  const title = niceName(group.slim || group.name)

  return (
    <View style={[styles.card, styles.cardTop, !first && styles.cardGap, !on && styles.cardBottom]}>
      {sectionLead ? (
        <View style={styles.riskSectionLead}>
          <ShieldAlert color={colors.navy} size={16} strokeWidth={2.2} />
          <Text style={styles.riskSectionLeadText}>Gerenciamento de Riscos</Text>
        </View>
      ) : null}
      <View style={styles.trailItem}>
        <RiskGateSwitch
          missing={missing}
          on={on}
          required={Boolean(gate.required)}
          title={title}
          onToggle={() => onGateToggle(gate, on ? [] : [CHECKBOX_ON])}
        />
        {missing ? <Text style={styles.missingText}>Resposta obrigatória</Text> : null}
      </View>
    </View>
  )
})

const QuestionSlot = memo(function QuestionSlot({
  store,
  question,
  group,
  itemIndex,
  top,
  bottom,
  first,
  number,
  pending,
  showErrors,
  folded,
  noted,
  onAnswer,
  onExpand,
  onReveal,
  onToggleNote,
}: {
  store: AnswerStore
  question: Question
  group: Group
  itemIndex: number
  top: boolean
  bottom: boolean
  first: boolean
  number: number
  pending: boolean
  showErrors: boolean
  folded: boolean
  noted: boolean
  onAnswer: (question: Question, value: string | string[]) => void
  onExpand: (id: number, open: boolean) => void
  onReveal: (questionId: number) => void
  onToggleNote: (id: number) => void
}) {
  const id = question.id
  const subscribe = useCallback((listener: () => void) => store.subscribeQuestion(id, listener), [id, store])
  const read = useCallback(() => store.slot(id), [id, store])
  const snap = useSyncExternalStore(subscribe, read)
  const value = snap.value
  const answered = isAnswered(question, value)
  const tone = isChoice(question) && answered ? answerTone(String(value)) : 'neutral'
  const dense = isChoice(question) && answered && folded
  const missing = showErrors && question.required && !answered
  const riskChild = isRiskBlock(group.name) && !isRiskGate(question) && !isNote(question)
  return (
    <View style={[styles.card, top && styles.cardTop, top && !first && styles.cardGap, bottom && styles.cardBottom]}>
      <View
        style={[
          styles.trailItem,
          (Boolean(group.name) || itemIndex > 0) && styles.trailItemRuled,
          riskChild && styles.trailItemRiskChild,
          snap.current && !answered && styles.trailItemCurrent,
          missing && styles.trailItemMissing,
          answered && tone === 'no' && styles.trailItemNo,
        ]}
      >
        {dense ? (
          <Pressable
            accessibilityHint="Toque para alterar"
            accessibilityRole="button"
            style={({ pressed }) => [styles.trailDense, pressed && styles.trailDensePressed]}
            onPress={() => {
              tap()
              onExpand(id, true)
            }}
          >
            <Text style={styles.trailDenseText}>{titleOf(question)}</Text>
            <Text style={[styles.trailAnswer, { color: tone === 'yes' ? colors.ok : tone === 'no' ? colors.danger : tone === 'na' ? colors.navy : colors.ink }]}>
              {answerLabel(String(value))}
            </Text>
          </Pressable>
        ) : (
          <QuestionField
            answered={answered}
            compact={false}
            current={snap.current}
            disabled={pending}
            hideIndex
            missing={missing}
            noteOpen={noted || (isNote(question) && answered)}
            number={number}
            question={question}
            value={value}
            onChange={onAnswer}
            onExpand={onExpand}
            onReveal={onReveal}
            onToggleNote={onToggleNote}
          />
        )}
      </View>
    </View>
  )
})

const PLACEHOLDER: Partial<Record<Question['input_type'], string>> = {
  number: '0',
  date: 'dd/mm/aaaa',
  time: 'hh:mm',
  datetime: 'dd/mm/aaaa hh:mm',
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
      placeholderTextColor={colors.faint}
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
  number,
  value,
  answered,
  compact,
  current,
  missing,
  disabled,
  noteOpen,
  minimal = false,
  hideIndex = false,
  onExpand,
  onToggleNote,
  onChange,
  onReveal,
}: {
  question: Question
  number: number
  value: string | string[] | undefined
  answered: boolean
  compact: boolean
  current: boolean
  onExpand: (id: number, open: boolean) => void
  missing: boolean
  disabled: boolean
  noteOpen: boolean
  minimal?: boolean
  hideIndex?: boolean
  onToggleNote: (id: number) => void
  onChange: (question: Question, value: string | string[]) => void
  onReveal: (questionId: number) => void
}) {
  const [blurred, setBlurred] = useRecyclingState(false, [question.id])
  const text = typeof value === 'string' ? value : ''
  const selected = Array.isArray(value) ? value : []
  const labels = optionLabels(question)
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
              <Text style={styles.noteTitle}>Observação</Text>
              {!disabled && !text.trim() ? (
                <Pressable accessibilityLabel="Remover observação" hitSlop={8} onPress={() => onToggleNote(question.id)}>
                  <Text style={styles.noteCancel}>Cancelar</Text>
                </Pressable>
              ) : null}
            </View>
            <AnswerInput
              commitOnBlur
              editable={!disabled}
              multiline
              placeholder="Descreva o que foi observado"
              value={text}
              onBlur={markBlur}
              onChangeText={(next) => onChange(question, next)}
              onFocus={() => onReveal(question.id)}
            />
          </View>
        ) : (
          <PressableScale disabled={disabled} scaleTo={0.98} style={styles.noteAdd} onPress={() => onToggleNote(question.id)}>
            <Plus color={colors.navy} size={15} strokeWidth={2.25} />
            <Text style={styles.noteLink}>Adicionar observação</Text>
          </PressableScale>
        )}
      </View>
    )
  }

  if (compact) {
    return (
      <Pressable
        accessibilityHint="Toque para alterar a resposta"
        accessibilityLabel={`${titleOf(question)}: ${answerLabel(text)}`}
        accessibilityRole="button"
        disabled={disabled}
        style={({ pressed }) => [styles.compact, pressed && styles.compactPressed]}
        onPress={() => {
          tap()
          onExpand(question.id, true)
        }}
      >
        <Text numberOfLines={2} style={styles.compactText}>
          {titleOf(question)}
        </Text>
        <ToneChip label={text} />
      </Pressable>
    )
  }

  const riskGateField = isRiskGate(question)
  const gateOn = selected.includes(CHECKBOX_ON)

  if (riskGateField) {
    return (
      <View style={[styles.question, hideIndex && styles.questionInCard, showMissing && !hideIndex && styles.questionMissing]}>
        <RiskGateSwitch
          disabled={disabled}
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
    <View style={[styles.question, hideIndex && styles.questionInCard, showMissing && !hideIndex && styles.questionMissing, minimal && styles.questionMinimal]}>
      <View style={styles.questionHead}>
        {minimal || hideIndex ? null : <QuestionBadge answered={answered} index={number} missing={showMissing} />}
        <View style={styles.questionCopy}>
          <Text style={[styles.questionText, minimal && styles.questionTextFocus]}>
            {titleOf(question)}
            {question.required ? <Text style={styles.star}> *</Text> : null}
          </Text>
        </View>
        {!minimal && !hideIndex && answered && isChoice(question) ? (
          <Pressable accessibilityLabel="Recolher pergunta" hitSlop={10} style={styles.collapse} onPress={() => onExpand(question.id, false)}>
            <ChevronUp color={colors.muted} size={16} strokeWidth={2.25} />
          </Pressable>
        ) : null}
      </View>
      <View style={[styles.answerArea, (minimal || hideIndex) && styles.answerAreaMinimal]}>
        {isButtons(question) ? <AnswerButtons disabled={disabled} labels={labels} resetKey={question.id} value={text} onChange={commit} /> : null}
        {isChoice(question) && !isButtons(question) && labels.length <= 10 ? (
          <OptionList disabled={disabled} labels={labels} resetKey={question.id} value={text} onChange={commit} />
        ) : null}
        {isChoice(question) && labels.length > 10 ? (
          <View style={styles.inlineChoice}>
            <Choice
              disabled={disabled}
              error={showMissing ? 'Resposta obrigatória' : undefined}
              title={titleOf(question)}
              value={text}
              variant="fill"
              onChange={commit}
              options={[{ value: '', label: 'Selecione...' }, ...labels.map((label) => ({ value: label, label: answerLabel(label) }))]}
            />
          </View>
        ) : null}
        {question.input_type === 'textarea' || question.input_type === 'text' ? (
          <AnswerInput
            commitOnBlur
            editable={!disabled}
            keyboardType={keyboardFor(question.input_type)}
            multiline={question.input_type === 'textarea'}
            placeholder="Digite a resposta"
            returnKeyType={question.input_type === 'text' ? 'done' : undefined}
            style={[question.input_type === 'text' ? styles.line : undefined, showMissing && styles.lineError]}
            value={text}
            onBlur={markBlur}
            onChangeText={(next) => onChange(question, next)}
            onFocus={() => onReveal(question.id)}
          />
        ) : null}
        {PLACEHOLDER[question.input_type] ? (
          <AnswerInput
            commitOnBlur
            editable={!disabled}
            keyboardType={keyboardFor(question.input_type)}
            placeholder={PLACEHOLDER[question.input_type]}
            returnKeyType="done"
            style={[styles.line, showMissing && styles.lineError]}
            value={text}
            onBlur={markBlur}
            onChangeText={(next) => onChange(question, next)}
            onFocus={() => onReveal(question.id)}
          />
        ) : null}
        {question.input_type === 'checkbox' ? (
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
                  style={[styles.check, gateOn && styles.checkOn]}
                  onPress={() => {
                    tap()
                    commit(gateOn ? [] : [CHECKBOX_ON])
                  }}
                >
                  <View style={[styles.box, gateOn && styles.boxOn]}>{gateOn ? <Check color={colors.white} size={12} strokeWidth={3} /> : null}</View>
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
                      style={[styles.check, on && styles.checkOn]}
                      onPress={() => {
                        tap()
                        commit(on ? selected.filter((item) => item !== label) : [...selected, label])
                      }}
                    >
                      <View style={[styles.box, on && styles.boxOn]}>{on ? <Check color={colors.white} size={12} strokeWidth={3} /> : null}</View>
                      <Text style={[styles.checkText, on && styles.checkTextOn]}>{answerLabel(label)}</Text>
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

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.page },
  flex: { flex: 1 },
  stepper: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  stepItem: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  stepCircle: { width: 26, height: 26, borderRadius: 13, borderWidth: 1.5, borderColor: 'rgba(255,255,255,0.32)', alignItems: 'center', justifyContent: 'center' },
  stepCircleOn: { backgroundColor: colors.white, borderColor: colors.white },
  stepNumber: { color: colors.onDarkMuted, fontFamily: font.bold, fontSize: 12 },
  stepNumberOn: { color: colors.navy },
  stepLabel: { color: colors.onDarkMuted, fontFamily: font.semibold, fontSize: 13 },
  stepLabelOn: { color: colors.white, fontFamily: font.bold },
  stepLine: { flex: 1, height: 2, borderRadius: 1, backgroundColor: 'rgba(255,255,255,0.18)', overflow: 'hidden', minWidth: 24 },
  stepLineFill: { height: '100%', backgroundColor: colors.white },
  keyboardSpace: { paddingBottom: 120 },
  skeletonField: { marginTop: 14 },
  skeletonSmallGap: { marginTop: 8 },
  step: { width: '100%', maxWidth: 880, alignSelf: 'center', paddingHorizontal: 20, paddingTop: 18, paddingBottom: 28 },
  questions: { width: '100%', maxWidth: 880, alignSelf: 'center', paddingHorizontal: 16, paddingTop: 12, paddingBottom: 32 },
  stepLead: { color: colors.body, fontFamily: font.medium, fontSize: 15, lineHeight: 22, marginBottom: 16 },
  setupCard: {
    backgroundColor: colors.white,
    borderRadius: radius.xl,
    padding: 18,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.line,
    ...shadowSoft,
  },
  setupLabel: { color: colors.ink, fontFamily: font.bold, fontSize: 13, letterSpacing: -0.1, marginBottom: 10 },
  formPick: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    backgroundColor: colors.fill,
    borderRadius: radius.lg,
    padding: 14,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.line,
  },
  formPickIcon: {
    width: 40,
    height: 40,
    borderRadius: 14,
    backgroundColor: colors.white,
    alignItems: 'center',
    justifyContent: 'center',
  },
  accentCopy: { flex: 1, minWidth: 0 },
  formName: { color: colors.ink, fontFamily: font.bold, fontSize: 14, lineHeight: 19, letterSpacing: 0.15 },
  formMeta: { color: colors.muted, fontFamily: font.medium, marginTop: 3, fontSize: 12, lineHeight: 16 },
  pickBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    backgroundColor: colors.fill,
    borderRadius: radius.lg,
    paddingHorizontal: 12,
    paddingVertical: 10,
    minHeight: 64,
    borderWidth: 1.5,
    borderStyle: 'dashed',
    borderColor: colors.line,
  },
  pickText: { flex: 1, color: colors.muted, fontFamily: font.semibold, fontSize: 15 },
  metaSkeleton: { marginTop: 8 },
  idBlock: {
    marginTop: 18,
    paddingTop: 16,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.lineSoft,
    gap: 2,
  },
  idHead: { marginBottom: 8 },
  idHint: { color: colors.muted, fontFamily: font.medium, fontSize: 12, marginTop: -4, marginBottom: 8 },
  fieldError: { color: colors.danger, fontFamily: font.semibold, fontSize: 12, marginTop: 6 },
  lineError: { borderColor: colors.danger, backgroundColor: colors.dangerSoft },
  moreToggle: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, minHeight: 42, marginTop: 4 },
  moreToggleText: { color: colors.navy, fontFamily: font.bold, fontSize: 13 },
  noFields: { flexDirection: 'row', alignItems: 'flex-start', gap: 8, backgroundColor: colors.fill, borderRadius: radius.lg, padding: 14, marginTop: 16 },
  noFieldsText: { flex: 1, color: colors.body, fontFamily: font.medium, fontSize: 13, lineHeight: 19 },
  progressWrap: { width: '100%', maxWidth: 880, alignSelf: 'center', paddingHorizontal: 16, paddingTop: 12, zIndex: 2 },
  progressStrip: { flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 8 },
  progressMeta: { flex: 1, minWidth: 0 },
  progressBarWrap: { marginBottom: 4 },
  progressCount: { color: colors.ink, fontFamily: font.bold, fontSize: 13, letterSpacing: -0.2 },
  progressIdentity: { color: colors.muted, fontFamily: font.medium, fontSize: 12, marginTop: 2 },
  layoutToggle: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    padding: 3,
    borderRadius: radius.pill,
    backgroundColor: colors.fill,
  },
  layoutChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    minHeight: 28,
    paddingHorizontal: 10,
    borderRadius: radius.pill,
  },
  layoutChipOn: { backgroundColor: colors.navy },
  layoutChipText: { color: colors.body, fontFamily: font.bold, fontSize: 12 },
  layoutChipTextOn: { color: colors.white },
  pendingButton: { flexDirection: 'row', alignItems: 'center', gap: 5, backgroundColor: colors.fill, borderRadius: radius.pill, paddingHorizontal: 11, paddingVertical: 7, minHeight: 32 },
  pendingButtonText: { color: colors.body, fontFamily: font.bold, fontSize: 12 },
  tabsWrap: { marginTop: 8 },
  focusStage: { gap: 12 },
  focusSection: { color: colors.muted, fontFamily: font.medium, fontSize: 13 },
  focusCard: {
    backgroundColor: colors.white,
    borderRadius: 24,
    paddingHorizontal: 20,
    paddingTop: 22,
    paddingBottom: 18,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.line,
  },
  focusNav: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 },
  focusNavBtn: {
    width: 44,
    height: 44,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 14,
    backgroundColor: colors.white,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.line,
  },
  focusNavBtnDisabled: { opacity: 0.35 },
  focusNavMeta: {
    color: colors.muted,
    fontFamily: font.medium,
    fontSize: 13,
    fontVariant: ['tabular-nums'],
  },
  listWrap: { flex: 1, width: '100%', maxWidth: 880, alignSelf: 'center' },
  list: { paddingHorizontal: 16, paddingTop: 12, paddingBottom: 28 },
  listKeyboard: { paddingHorizontal: 16, paddingTop: 12, paddingBottom: 120 },
  listFooter: { marginTop: 16 },
  card: { backgroundColor: colors.white, borderLeftWidth: 1, borderRightWidth: 1, borderColor: colors.line, overflow: 'hidden' },
  cardTop: { borderTopWidth: 1, borderTopLeftRadius: 16, borderTopRightRadius: 16 },
  cardBottom: { borderBottomWidth: 1, borderBottomLeftRadius: 16, borderBottomRightRadius: 16 },
  cardGap: { marginTop: 16 },
  cardDone: { borderColor: colors.ok },
  trailItem: { paddingHorizontal: 14, paddingVertical: 14 },
  trailItemRuled: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.line },
  trailItemRiskChild: { paddingLeft: 22, backgroundColor: colors.navyMist },
  trailItemCurrent: { backgroundColor: colors.fill },
  trailItemMissing: { backgroundColor: colors.dangerSoft },
  trailItemNo: { backgroundColor: '#fdf6f5' },
  riskSectionLead: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 16,
    paddingTop: 14,
    paddingBottom: 4,
  },
  riskSectionLeadText: { color: colors.navy, fontFamily: font.bold, fontSize: 14, letterSpacing: -0.2 },
  riskGate: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    minHeight: 76,
    backgroundColor: colors.white,
    borderRadius: radius.lg,
    paddingHorizontal: 14,
    paddingVertical: 14,
    borderWidth: 1.5,
    borderColor: colors.line,
  },
  riskGateOn: { backgroundColor: colors.navySoft, borderColor: colors.navy, ...shadowSoft },
  riskGateMissing: { borderColor: colors.danger },
  riskGateWell: {
    width: 44,
    height: 44,
    borderRadius: 14,
    backgroundColor: colors.navySoft,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  riskGateWellOn: { backgroundColor: colors.navy },
  riskGateCopy: { flex: 1, minWidth: 0, gap: 4 },
  riskBadge: {
    alignSelf: 'flex-start',
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 999,
    backgroundColor: colors.fill,
  },
  riskBadgeOn: { backgroundColor: colors.navy },
  riskBadgeText: { color: colors.muted, fontFamily: font.bold, fontSize: 10, letterSpacing: 0.4, textTransform: 'uppercase' },
  riskBadgeTextOn: { color: colors.white },
  riskGateTitle: { color: colors.ink, fontFamily: font.bold, fontSize: 16, lineHeight: 21 },
  riskGateTitleOn: { color: colors.navy },
  riskGateMeta: { color: colors.muted, fontFamily: font.medium, fontSize: 13, lineHeight: 18 },
  riskGateMetaOn: { color: colors.navy },
  riskSwitchTrack: {
    width: 52,
    height: 32,
    borderRadius: 16,
    backgroundColor: colors.line,
    padding: 3,
    justifyContent: 'center',
    flexShrink: 0,
    overflow: 'hidden',
  },
  riskSwitchFill: {
    ...StyleSheet.absoluteFill,
    backgroundColor: colors.navy,
    borderRadius: 16,
  },
  riskSwitchThumb: {
    width: 26,
    height: 26,
    borderRadius: 13,
    backgroundColor: colors.white,
    shadowColor: '#000',
    shadowOpacity: 0.18,
    shadowRadius: 3,
    shadowOffset: { width: 0, height: 1 },
    elevation: 2,
  },
  trailDense: { gap: 8 },
  trailDensePressed: { opacity: 0.72 },
  trailDenseText: { color: colors.ink, fontFamily: font.semibold, fontSize: 14, lineHeight: 20, letterSpacing: 0.15 },
  trailAnswer: { fontFamily: font.bold, fontSize: 14, lineHeight: 20 },
  divider: { borderTopWidth: 1, borderTopColor: colors.lineSoft },
  question: { paddingVertical: 18 },
  questionInCard: { paddingVertical: 0 },
  questionMinimal: { paddingVertical: 0 },
  questionMissing: { backgroundColor: 'rgba(192,57,43,0.05)', marginHorizontal: -8, paddingHorizontal: 8, borderRadius: radius.md },
  questionHead: { flexDirection: 'row', alignItems: 'flex-start', gap: 12 },
  iconBelow: {
    alignItems: 'flex-end',
    gap: 6,
    marginTop: 12,
  },
  questionCopy: { flex: 1 },
  questionText: { color: colors.ink, fontFamily: font.semibold, fontSize: 16, lineHeight: 24, letterSpacing: 0.1 },
  questionTextFocus: { fontSize: 22, lineHeight: 30, letterSpacing: -0.3, fontFamily: font.bold },
  questionTextDone: { color: colors.body },
  answerArea: { paddingLeft: 38 },
  answerAreaMinimal: { paddingLeft: 0, marginTop: 12 },
  reviewCard: { backgroundColor: colors.fill, borderRadius: radius.lg, padding: 14, marginHorizontal: 4, marginBottom: 12, gap: 8 },
  reviewForm: { color: colors.navy, fontFamily: font.extrabold, fontSize: 14, lineHeight: 19, marginBottom: 2 },
  reviewLine: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  reviewKey: { width: 92, color: colors.muted, fontFamily: font.semibold, fontSize: 12 },
  reviewValue: { flex: 1, color: colors.ink, fontFamily: font.bold, fontSize: 13 },
  reviewEmpty: { color: colors.faint, fontFamily: font.medium },
  reviewStats: { flexDirection: 'row', gap: 8, marginHorizontal: 4, marginBottom: 14 },
  reviewStat: { flex: 1, alignItems: 'center', paddingVertical: 10, borderRadius: radius.md, backgroundColor: colors.fill },
  reviewStatOk: { backgroundColor: colors.okSoft },
  reviewStatNo: { backgroundColor: colors.dangerSoft },
  reviewStatValue: { color: colors.ink, fontFamily: font.extrabold, fontSize: 17 },
  reviewStatLabel: { color: colors.muted, fontFamily: font.semibold, fontSize: 11, marginTop: 2 },
  reviewBlock: { marginBottom: 12 },
  reviewBlockTitle: { color: colors.muted, fontFamily: font.bold, fontSize: 11, letterSpacing: 0.4, textTransform: 'uppercase', marginHorizontal: 4, marginBottom: 4 },
  reviewRow: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 10, paddingHorizontal: 4, borderRadius: radius.md },
  reviewRowPressed: { backgroundColor: colors.fill },
  reviewRowText: { flex: 1, color: colors.ink, fontFamily: font.medium, fontSize: 13, lineHeight: 18 },
  reviewIndex: { width: 24, height: 24, borderRadius: 12, backgroundColor: colors.fill, alignItems: 'center', justifyContent: 'center' },
  reviewIndexText: { color: colors.muted, fontFamily: font.bold, fontSize: 11 },
  reviewIndexNo: { width: 24, height: 24, borderRadius: 12, backgroundColor: colors.dangerSoft, alignItems: 'center', justifyContent: 'center' },
  reviewIndexNoText: { color: colors.danger, fontFamily: font.bold, fontSize: 11 },
  reviewAllDone: { flexDirection: 'row', alignItems: 'center', gap: 8, marginHorizontal: 4, marginBottom: 14 },
  reviewAllDoneText: { color: colors.ok, fontFamily: font.semibold, fontSize: 13 },
  reviewBack: { marginHorizontal: 4, marginBottom: 10 },
  reviewSlide: { marginHorizontal: 4, marginBottom: 4 },
  compact: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 12, marginHorizontal: -16, paddingHorizontal: 16 },
  compactPressed: { backgroundColor: colors.fill },
  compactText: { flex: 1, color: colors.body, fontFamily: font.semibold, fontSize: 15, lineHeight: 21 },
  collapse: { width: 28, height: 28, borderRadius: 9, backgroundColor: colors.fill, alignItems: 'center', justifyContent: 'center' },
  star: { color: colors.danger },
  missingText: { color: colors.danger, fontFamily: font.semibold, fontSize: 12, marginTop: 8 },
  inlineChoice: { marginTop: 12, marginBottom: -16 },
  noteAdd: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, minHeight: 40, borderRadius: 12, backgroundColor: colors.fill },
  noteHead: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  noteTitle: { flex: 1, color: colors.navy, fontFamily: font.bold, fontSize: 13 },
  noteCancel: { color: colors.muted, fontFamily: font.semibold, fontSize: 12 },
  noteLink: { color: colors.navy, fontFamily: font.semibold, fontSize: 13 },
  area: { minHeight: 96, borderRadius: radius.md, borderWidth: 1.5, borderColor: 'transparent', paddingHorizontal: 14, paddingVertical: 12, textAlignVertical: 'top', backgroundColor: colors.fill, color: colors.ink, fontFamily: font.medium, fontSize: 15, lineHeight: 21, marginTop: 12 },
  areaFocus: { borderColor: colors.navy, backgroundColor: colors.white },
  line: { minHeight: 50, textAlignVertical: 'center' },
  checks: { gap: 10, marginTop: 12 },
  checkHint: { color: colors.muted, fontFamily: font.semibold, fontSize: 11, marginBottom: 2 },
  checkCount: { color: colors.navy, fontFamily: font.bold, fontSize: 11, marginTop: 2 },
  check: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    minHeight: 52,
    backgroundColor: colors.white,
    borderRadius: radius.lg,
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderWidth: 1.5,
    borderColor: colors.line,
  },
  checkOn: { backgroundColor: colors.navySoft, borderColor: colors.navy, ...shadowSoft },
  box: { width: 22, height: 22, borderRadius: 7, borderWidth: 1.5, borderColor: colors.line, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.white },
  boxOn: { backgroundColor: colors.navy, borderColor: colors.navy },
  checkText: { flex: 1, color: colors.ink, fontFamily: font.semibold, fontSize: 15, lineHeight: 21 },
  checkTextOn: { color: colors.navy, fontFamily: font.bold },
  emptyQuestions: { color: colors.muted, fontFamily: font.medium, textAlign: 'center', marginTop: 12 },
  intentText: { color: colors.body, fontFamily: font.medium, fontSize: 14, lineHeight: 21, marginBottom: 18, paddingHorizontal: 12 },
  fullButton: { width: '100%' },
  footerActions: { gap: 10 },
  footerActionsRow: { flexDirection: 'row', alignItems: 'stretch', gap: 8 },
  footerSecondary: { flex: 1, minWidth: 0 },
  footerPrimary: { flex: 1, minWidth: 0 },
  savedHintRow: { flexDirection: 'row', alignItems: 'center', gap: 6, alignSelf: 'center' },
  savedHintDot: { width: 6, height: 6, borderRadius: 3, backgroundColor: colors.danger },
  savedHint: { color: colors.danger, fontFamily: font.semibold, fontSize: 12 },
  savedScreen: { flex: 1, backgroundColor: colors.page, paddingHorizontal: 24 },
  savedBody: { flex: 1, width: '100%', maxWidth: 420, alignSelf: 'center', alignItems: 'center', justifyContent: 'center' },
  savedTitle: { color: colors.ink, fontFamily: font.extrabold, fontSize: 28, letterSpacing: -0.7, textAlign: 'center', marginTop: 22 },
  savedForm: { color: colors.muted, fontFamily: font.medium, fontSize: 15, lineHeight: 20, textAlign: 'center', marginTop: 6, paddingHorizontal: 12 },
  savedActions: { width: '100%', maxWidth: 420, alignSelf: 'center', gap: 10 },
  skeletonQuestion: { marginTop: 18 },
  skeletonRow: { flexDirection: 'row', justifyContent: 'space-between', marginTop: 12 },
  skeletonGap: { marginTop: 10 },
  responderSkeleton: { gap: 12, paddingTop: 4 },
  skeletonTabs: { flexDirection: 'row', gap: 8, marginTop: 10, marginBottom: 4 },
  questionSkeletonCard: {
    backgroundColor: colors.white,
    borderRadius: radius.lg,
    paddingHorizontal: 16,
    paddingVertical: 16,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.line,
    ...shadowSoft,
  },
})
