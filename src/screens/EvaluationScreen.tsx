import { Fragment, useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react'
import {
  Animated,
  Easing,
  Keyboard,
  KeyboardAvoidingView,
  LayoutAnimation,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  Text,
  View,
  type ScrollViewInstance,
} from 'react-native'
import { FlashList, type FlashListRef, type ViewToken } from '@shopify/flash-list'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { BadgeCheck, Building2, CheckCircle2, ChevronDown, ChevronRight, ChevronUp, FileText, Hash, Info, MoreHorizontal, Trash2, User } from 'lucide-react-native'
import { cachedCatalog, loadCatalog } from '../api/catalog'
import { errorText } from '../api/client'
import { cachedEvaluation, loadEvaluation } from '../api/evaluationCache'
import { deleteEvaluation, saveEvaluation, toggleEvaluationConfirmation } from '../api/evaluationMutations'
import { cachedForm, loadFormDetail } from '../api/formCache'
import { useAuth } from '../auth/AuthProvider'
import { can, PERMS } from '../auth/permissions'
import {
  configuredIndicatorTone,
  groupLabelOf,
  identificationFieldsOf,
  identificationLinesFromValues,
  niceName,
  optionLabels,
  plural,
  questionList,
  upper,
  type Evaluation,
  type ConformitySummary,
  type EvaluationStatus,
  type FormModel,
  type IdentificationFieldDef,
  type Question,
  type Sector,
} from '../api/types'
import { visibleQuestions } from '../api/visibility'
import { getRecentForms, hydrateRecentForms, rememberForm } from '../auth/recentForms'
import {
  PendingSheet,
  answerLabel,
  answerTone,
  tap,
  type PendingItem,
} from '../components/answer'
import { ConfirmationActions, ConfirmationSummary } from '../components/Confirmation'
import { DeleteEvaluationSheet } from '../components/DeleteEvaluationSheet'
import { useLayout } from '../layout'
import { notifyEvaluationSaved } from '../components/EvaluationSavedNotice'
import { QuestionIcon } from '../components/QuestionIcon'
import { ValidationFeedback } from '../components/ValidationFeedback'
import { ConformitySummaryCard } from '../components/ConformitySummaryCard'
import { FormPicker } from '../components/FormPicker'
import { IdentificationDateField, identificationDateError } from '../components/IdentificationDateField'
import { FadeIn, PressableScale, Skeleton, useReduceMotion } from '../components/motion'
import { AlertBox, Choice, Field, FooterBar, PrimaryButton, Sheet, TopBar } from '../components/ui'
import type { EvaluationParams } from '../navigation/types'
import { colors, motion, radius } from '../theme'
import { createAnswerStore, type AnswerStore } from '../features/evaluation/answerStore'
import {
  contentStamp,
  emptyAnswers,
  groupQuestions,
  isAnswered,
  isChoice,
  isNote,
  isRiskGate,
  riskGate,
  riskItemsOpen,
  rowKey,
  rowsOf,
  rowType,
  serialize,
  titleOf,
  visibilityKey,
  VIEWABILITY,
  type Row,
} from '../features/evaluation/model'
import { withKnownQuestions, viewFromEvaluation } from '../features/evaluation/data'
import { GroupHead, LiveProgress, QuestionSlot, RequiredHint } from '../features/evaluation/QuestionPresentation'
import { styles, PROGRESS_RING_SIZE, EVALUATION_CONTENT_MAX } from '../features/evaluation/styles'

type Props = {
  route: { params?: EvaluationParams }
  navigation: {
    replace: (screen: 'EvaluationEditor', params: EvaluationParams) => void
    setParams: (params: EvaluationParams) => void
    goBack: () => void
    getParent?: () => { getState?: () => { index: number; routes: { name: string }[] } } | undefined
  }
}

type SavedSummary = { id: number; formId: number | null; form: string; sector: string; completedAt: string; kind: 'saved' | 'confirmed'; conformity?: ConformitySummary | null }

function evaluationListBackLabel(navigation: Props['navigation']) {
  const parent = navigation.getParent?.()
  const state = parent?.getState?.()
  const tab = state?.routes[state.index]?.name
  if (tab === 'Inicio') return 'Início'
  if (tab === 'Avaliacoes') return 'Avaliações'
  if (tab === 'Rascunhos') return 'Rascunhos'
  if (tab === 'Formularios') return 'Formulários'
  return undefined
}

export function EvaluationScreen({ route, navigation }: Props) {
  const reduceMotion = useReduceMotion()
  const viewport = useLayout()
  const tabletActions = viewport.isTablet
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
  const [loading, setLoading] = useState(!seed && !catalogSeed)
  const [loadingForm, setLoadingForm] = useState(false)
  const [advancing, setAdvancing] = useState(false)
  const [deleteOpen, setDeleteOpen] = useState(false)
  const [moreActionsOpen, setMoreActionsOpen] = useState(false)
  const [saved, setSaved] = useState<SavedSummary | null>(null)
  const [recordStatus, setRecordStatus] = useState<EvaluationStatus | null>(seed?.recordStatus ?? (editing ? null : 'draft'))
  const [confirmed, setConfirmed] = useState(Boolean(seeded?.confirmed))
  const [advanced, setAdvanced] = useState(editing)
  const [picking, setPicking] = useState(Boolean(route.params?.pick) && !editing)
  const canDraft = recordStatus === 'draft' || (!editing && !saved)
  const [noteOpen, setNoteOpen] = useState<Record<number, boolean>>({})
  const [collapsed, setCollapsed] = useState<Record<string, boolean>>({})
  const [focusedQuestionId, setFocusedQuestionId] = useState<number | null>(null)
  const [questionView, setQuestionView] = useState<'accordion' | 'expanded' | null>(null)
  const [showErrors, setShowErrors] = useState(false)
  const [showIdErrors, setShowIdErrors] = useState(false)
  const [idTouched, setIdTouched] = useState<Record<string, boolean>>({})
  const [pendingOpen, setPendingOpen] = useState(false)
  const [pendingStrict, setPendingStrict] = useState(false)
  const [activeSection, setActiveSection] = useState(0)
  const [recentIds, setRecentIds] = useState<number[]>([])
  const [moreOpen, setMoreOpen] = useState(false)
  const [reviewOpen, setReviewOpen] = useState(false)
  const [riskToDisable, setRiskToDisable] = useState<Question | null>(null)
  const sectionTimer = useRef<ReturnType<typeof setTimeout> | null>(null)
  /** Até este instante a rolagem é nossa (salto por aba) e não deve trocar a seção ativa. */
  const sectionLock = useRef(0)
  const advanceTimer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const stepAdvanceTask = useRef<ReturnType<typeof setTimeout> | null>(null)
  const pendingScroll = useRef<number | null>(null)
  const [store] = useState<AnswerStore>(() => createAnswerStore(seed?.answers ?? {}))
  const formIdRef = useRef(formId)
  const seededRef = useRef(seeded)
  const presetFormIdRef = useRef(route.params?.formId)
  const changeFormRef = useRef<(nextId: string) => Promise<void>>(async () => undefined)
  const scroller = useRef<ScrollViewInstance>(null)
  const list = useRef<FlashListRef<Row>>(null)
  const questionOffsets = useRef(new Map<number, number>())
  const recordQuestionOffset = useCallback((id: number, offset: number) => {
    questionOffsets.current.set(id, offset)
  }, [])
  const idStepY = useRef(0)
  const idCardY = useRef(0)
  const idFieldY = useRef<Record<string, number>>({})
  const selected = useMemo(() => forms.find((form) => String(form.id) === formId) ?? null, [forms, formId])
  const safetyChecklist = selected?.presentation === 'safety_checklist'
  const questionAccordion = (questionView ?? 'expanded') === 'accordion'
  const idFields = useMemo(() => identificationFieldsOf(selected), [selected])
  const asksAny = idFields.length > 0
  const missingFields = idFields.filter((field) => (field.required && !String(idValues[field.key] ?? '').trim()) || identificationDateError(field.input_type, String(idValues[field.key] ?? '').trim())).map((field) => field.key)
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
    keyboardOpenRef.current = keyboardOpen
  }, [keyboardOpen])
  useEffect(() => {
    formIdRef.current = formId
    seededRef.current = seeded
    presetFormIdRef.current = route.params?.formId
  }, [formId, route.params?.formId, seeded])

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
          const cached = seededRef.current
          const unchanged = Boolean(hadCache && cached && contentStamp(evaluation) === contentStamp(cached))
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
        const preset = presetFormIdRef.current
        if (preset && formRows.some((form) => form.id === preset)) void changeFormRef.current(String(preset))
        else if (!formIdRef.current) setPicking(true)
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
  }, [editing, evaluationId, store])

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
      revealField(missingFields[0])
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
    setFocusedQuestionId(null)
    if (!editing) setAdvanced(false)
    setIdValues({})
    setIdTouched({})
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
  const lastRiskGroupKey = useMemo(
    () => [...groups].reverse().find((group) => group.groupType === 'risk')?.key,
    [groups],
  )
  const answerTick = useSyncExternalStore(store.subscribeSummary, store.summary)
  const openKey = useMemo(() => `${answerTick.answered}:${answerTick.pending}:${visibilityKey(groups, store)}`, [groups, answerTick, store])
  const counted = useMemo(() => {
    void openKey
    const next: Question[] = []
    for (const group of groups) {
      for (const question of riskItemsOpen(group.items, store)) {
        if (isNote(question) && !question.required) continue
        next.push(question)
      }
    }
    return next
  }, [groups, openKey, store])
  const layout = useMemo(() => {
    void openKey
    return rowsOf(groups, collapsed, store, safetyChecklist)
  }, [groups, collapsed, openKey, safetyChecklist, store])
  const layoutRef = useRef(layout)
  const groupsRef = useRef(groups)
  const countedRef = useRef(counted)
  const focusedQuestion = useMemo(() => {
    if (focusedQuestionId === -1) return null
    if (focusedQuestionId !== null && layout.rows.some((row) => row.type === 'question' && row.question.id === focusedQuestionId)) return focusedQuestionId
    void answerTick
    return counted.find((question) => !isAnswered(question, store.get(question.id)))?.id ?? null
  }, [answerTick, counted, focusedQuestionId, layout.rows, store])
  const collapsedRef = useRef(collapsed)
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
  const questionNumbers = useMemo(() => {
    const map: Record<number, number> = {}
    questions.forEach((question, index) => { map[question.id] = index + 1 })
    return map
  }, [questions])
  useEffect(() => {
    store.setQuestions(counted)
  }, [counted, store])
  useEffect(() => {
    layoutRef.current = layout
    groupsRef.current = groups
    countedRef.current = counted
    collapsedRef.current = collapsed
  }, [collapsed, counted, groups, layout])
  useEffect(() => {
    changeFormRef.current = changeForm
  })

  function pendingItemsNow(): PendingItem[] {
    return counted
      .filter((question) => !isAnswered(question, store.get(question.id)))
      .map((question) => {
        const section = groupLabelOf(question)
        return {
          id: question.id,
          index: numbers[question.id] ?? 0,
          text: titleOf(question),
          icon_url: question.icon_url,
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
          return riskItemsOpen(mates, store).some((item) => item.id === question.id)
        })
        .map((question) => ({ question_id: question.id, value: serialize(question, saved[question.id]) }))
        .filter((answer) => answer.value !== null),
    }
  }

  async function persist(status: EvaluationStatus): Promise<Evaluation> {
    return saveEvaluation(editing ? evaluationId ?? null : null, bodyFor(editing ? evaluationId ?? null : null, status))
  }

  function reviewAnswers() {
    const invalid = validateOptions()
    if (invalid) {
      setError(invalid)
      return
    }
    if (missingFields.length) {
      setShowIdErrors(true)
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
      const result = await persist('saved')
      const id = result.id
      tap(true)
      setRecordStatus('saved')
      setConfirmed(Boolean(result.confirmed))
      setReviewOpen(false)
      if (editing) {
        notifyEvaluationSaved(id)
        navigation.goBack()
        return
      }
      setSaved({
        id,
        formId: selected?.id ?? null,
        form: upper(selected?.name),
        sector: sectors.find((sector) => String(sector.id) === sectorId)?.name ?? '',
        kind: 'saved',
        conformity: result.conformity,
        completedAt: new Date().toISOString(),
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
      const updated = await toggleEvaluationConfirmation(evaluationId)
      const isConfirmed = Boolean(updated.confirmed)
      setConfirmed(isConfirmed)
      tap(true)
      if (isConfirmed) {
        setSaved({
          id: evaluationId,
          formId: selected?.id ?? null,
          form: upper(selected?.name),
          sector: sectors.find((sector) => String(sector.id) === sectorId)?.name ?? '',
          kind: 'confirmed',
          conformity: updated.conformity,
          completedAt: new Date().toISOString(),
        })
      } else {
        setNotice('Confirmação desfeita')
      }
      setMoreActionsOpen(false)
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
      await deleteEvaluation(evaluationId)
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
  const [listFade] = useState(() => new Animated.Value(1))
  const listShift = listFade.interpolate({ inputRange: [0, 1], outputRange: [10, 0] })
  useEffect(() => {
    activeRef.current = activeSection
  }, [activeSection])

  const scrollListTo = useCallback((index: number, viewOffset: number, animated = true) => {
    const ref = list.current
    if (!ref) return
    const layout = ref.getLayout(index)
    if (layout?.isHeightMeasured) {
      ref.scrollToOffset({ offset: Math.max(layout.y + viewOffset, 0), animated })
      return
    }
    void ref.scrollToIndex({ index, animated: false, viewOffset: -viewOffset })
  }, [])

  const scrollToQuestionRef = useRef<(id: number) => void>(() => undefined)
  const scrollToQuestion = useCallback((id: number) => {
    if (questionAccordion) setFocusedQuestionId(id)
    const group = groupsRef.current.find((item) => item.items.some((question) => question.id === id))
    if (group && collapsedRef.current[group.key]) {
      setCollapsed((current) => ({ ...current, [group.key]: false }))
      setTimeout(() => scrollToQuestionRef.current(id), 60)
      return
    }
    const index = layoutRef.current.byQuestion.get(id)
    if (index === undefined) return
    scrollListTo(index, (questionOffsets.current.get(id) ?? 0) - 8, true)
  }, [questionAccordion, scrollListTo])
  useEffect(() => {
    scrollToQuestionRef.current = scrollToQuestion
  }, [scrollToQuestion])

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

  const [onViewable] = useState(() => ({ viewableItems }: { viewableItems: ViewToken<Row>[] }) => {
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
  })

  const releaseSectionLock = useCallback(() => {
    sectionLock.current = 0
  }, [])

  const answerQuestion = useCallback((question: Question, value: string | string[], confirmedRiskClear = false) => {
    const previous = store.get(question.id)
    let linkedAnswers: Question[] = []
    if (safetyChecklist && isRiskGate(question) && isAnswered(question, value) && !isAnswered(question, previous)
      && !reduceMotion && Platform.OS !== 'web' && list.current) {
      list.current.prepareForLayoutAnimationRender()
      LayoutAnimation.configureNext({
        duration: motion.fast,
        create: { type: LayoutAnimation.Types.easeOut, property: LayoutAnimation.Properties.opacity },
        update: { type: LayoutAnimation.Types.easeInEaseOut },
      })
    }
    if (question.input_type === 'checkbox' && !isAnswered(question, value)) {
      const group = groupsRef.current.find((item) => item.items.some((entry) => entry.id === question.id))
      if (group && riskGate(group.items)?.id === question.id) {
        linkedAnswers = group.items.filter((item) =>
          item.id !== question.id && item.input_type !== 'text' && item.input_type !== 'textarea',
        )
        if (safetyChecklist && !confirmedRiskClear && linkedAnswers.some((item) => isAnswered(item, store.get(item.id)))) {
          setRiskToDisable(question)
          return
        }
      }
    }
    if (!store.set(question.id, value)) return
    for (const item of linkedAnswers) {
      store.set(item.id, item.input_type === 'checkbox' ? [] : '')
    }
    if (isRiskGate(question) && isAnswered(question, value) && !isAnswered(question, previous)) {
      clearAdvance()
      advanceTimer.current = setTimeout(() => {
        advanceTimer.current = null
        const group = groupsRef.current.find((item) => item.items.some((entry) => entry.id === question.id))
        const next = group && riskItemsOpen(group.items, store).find((item) => item.id !== question.id)
        if (next) scrollToQuestion(next.id)
      }, 260)
      return
    }
    if (!isChoice(question)) return
    const before = isAnswered(question, previous)
    if (before || !isAnswered(question, value)) {
      clearAdvance()
      return
    }
    const orderedQuestions = countedRef.current
    const order = orderedQuestions.findIndex((item) => item.id === question.id)
    const next = orderedQuestions.slice(order + 1).find((item) => !isAnswered(item, store.get(item.id)))
    if (questionAccordion) setFocusedQuestionId(next?.id ?? -1)
    if (!next) return
    clearAdvance()
    advanceTimer.current = setTimeout(() => {
      advanceTimer.current = null
      scrollToQuestion(next.id)
    }, 260)
  }, [clearAdvance, questionAccordion, reduceMotion, safetyChecklist, scrollToQuestion, store])

  const toggleNote = useCallback((id: number) => {
    setNoteOpen((current) => ({ ...current, [id]: !current[id] }))
  }, [])

  const toggleGroup = useCallback((key: string) => {
    setCollapsed((current) => ({ ...current, [key]: !current[key] }))
  }, [])

  const revealQuestion = useCallback((questionId: number) => {
    setTimeout(() => {
      const index = layoutRef.current.byQuestion.get(questionId)
      if (index !== undefined) scrollListTo(index, (questionOffsets.current.get(questionId) ?? 0) - 16)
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

  const toggleQuestionFocus = useCallback((id: number) => {
    clearAdvance()
    Keyboard.dismiss()
    setFocusedQuestionId(focusedQuestion === id ? -1 : id)
  }, [clearAdvance, focusedQuestion])
  const view = useMemo(() => ({ focusedQuestion, noteOpen, pending, showErrors, questionAccordion }), [focusedQuestion, noteOpen, pending, showErrors, questionAccordion])
  const renderRow = useCallback(
    ({ item }: { item: Row }) => {
      if (item.type === 'head') {
        return (
          <GroupHead
            closed={item.closed}
            first={item.first}
            group={item.group}
            riskLead={item.riskLead}
            onQuestionOffset={recordQuestionOffset}
            riskLast={lastRiskGroupKey === item.group.key}
            safetyChecklist={safetyChecklist}
            section={item.section}
            showErrors={view.showErrors}
            pending={view.pending}
            reduceMotion={reduceMotion}
            accordion={view.questionAccordion}
            focusedQuestion={view.focusedQuestion}
            noteOpen={view.noteOpen}
            questionNumbers={questionNumbers}
            store={store}
            onGateToggle={answerQuestion}
            onAnswer={answerQuestion}
            onReveal={revealQuestion}
            onToggleFocus={toggleQuestionFocus}
            onToggleNote={toggleNote}
            onToggle={toggleGroup}
          />
        )
      }
      const id = item.question.id
      return (
        <QuestionSlot
          accordion={view.questionAccordion}
          bottom={item.bottom}
          first={item.first}
          focused={view.focusedQuestion === id}
          group={item.group}
          itemIndex={item.itemIndex}
          noted={Boolean(view.noteOpen[id])}
          pending={view.pending}
          question={item.question}
          questionNumber={questionNumbers[id] ?? item.itemIndex + 1}
          reduceMotion={reduceMotion}
          safetyChecklist={safetyChecklist}
          showErrors={view.showErrors}
          store={store}
          top={item.top}
          onAnswer={answerQuestion}
          onReveal={revealQuestion}
          onToggleFocus={toggleQuestionFocus}
          onToggleNote={toggleNote}
        />
      )
    },
    [answerQuestion, lastRiskGroupKey, questionNumbers, recordQuestionOffset, reduceMotion, revealQuestion, safetyChecklist, store, toggleGroup, toggleNote, toggleQuestionFocus, view],
  )

  function fieldLabel(field: IdentificationFieldDef): string {
    return field.required ? field.label : `${field.label} (opcional)`
  }

  function touchId(key: string) {
    setIdTouched((current) => (current[key] ? current : { ...current, [key]: true }))
  }

  function fieldError(key: string): string | undefined {
    const field = idFields.find((item) => item.key === key)
    const dateError = field && identificationDateError(field.input_type, String(idValues[key] ?? ''))
    if (dateError && (showIdErrors || idTouched[key])) return dateError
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
    const options = (field.options ?? []).map((option) => ({ value: String(option.value), label: upper(option.label || option.value) }))
    const current = idValues[field.key]
    if (current && !options.some((option) => option.value === current)) options.push({ value: current, label: upper(current) })
    return options
  }

  const headerReady = Boolean(formId)
  const answering = advanced && !advancing && !loading && questions.length > 0
  const requiredId = idFields.filter((field) => field.required)
  const optionalId = idFields.filter((field) => !field.required)
  const collapseOptionals = optionalId.length > 0
  const recentForms = useMemo(() => {
    const byId = new Map(forms.map((form) => [form.id, form]))
    return recentIds.flatMap((id) => {
      const form = byId.get(id)
      return form?.active ? [form] : []
    }).slice(0, 3)
  }, [forms, recentIds])
  const bedMark =
    idFields
      .map((field) => {
        const name = `${field.key} ${field.label ?? ''}`.toLowerCase()
        if (!name.includes('leito')) return ''
        return String(idValues[field.key] ?? '').trim()
      })
      .find(Boolean) ?? ''
  const sheetPending = pendingOpen || reviewOpen ? pendingItemsNow() : []
  const sheetMissing = sheetPending.filter((item) => item.required)
  const nonConform = reviewOpen ? counted.flatMap((question) => {
    const value = store.get(question.id)
    if (!isChoice(question) || typeof value !== 'string' || !value.trim() || question.generates_indicator === false) return []
    const tone = question.generates_indicator === true ? configuredIndicatorTone(question, value) : answerTone(value)
    return tone === 'no' ? [{ question, label: answerLabel(value) }] : []
  }) : []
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

  const formLabel = upper(selected?.name)
  const identifying = !advanced && !advancing
  const title = editing ? 'Continuar avaliação' : 'Nova avaliação'
  const answeringKicker = formLabel || (attendanceNumber.trim()
    ? `Atendimento ${attendanceNumber.trim()}`
    : editing ? 'Em edição' : 'SIGHosp · Formulários')
  const canConfirm = editing && recordStatus === 'saved'
  function showRequiredPending() {
    setPendingStrict(true)
    setPendingOpen(true)
  }
  const wideActions = tabletActions && viewport.width >= (editing && canDraft ? 620 : 440) * Math.max(1, viewport.fontScale)
  const questionActions = canManageEvaluations ? (
    <View style={styles.footerActions}>
      <RequiredHint hideCompleted={tabletActions} store={store} showErrors={showErrors} onPending={showRequiredPending} disabled={pending} />
      <View style={[styles.footerActions, wideActions && styles.footerActionsWide]}>
        {editing || canDraft ? (
          <View style={[styles.footerActionsRow, wideActions && styles.footerSecondaryGroup]}>
            {editing ? (
              <PrimaryButton
                disabled={pending}
                icon={MoreHorizontal}
                label="Mais ações"
                size="md"
                style={[wideActions ? styles.footerCompactSecondary : styles.footerSecondary]}
                title="Mais ações"
                tone="soft"
                onPress={() => setMoreActionsOpen(true)}
              />
            ) : null}
            {canDraft ? (
              <PrimaryButton
                disabled={pending || !selected}
                label={busy === 'draft' ? 'Salvando rascunho' : 'Salvar rascunho'}
                loading={busy === 'draft'}
                size="md"
                style={[wideActions ? styles.footerCompactSecondary : styles.footerSecondary]}
                title={busy === 'draft' ? 'Salvando…' : 'Salvar rascunho'}
                tone="soft"
                onPress={() => void saveDraft()}
              />
            ) : null}
          </View>
        ) : null}
        <PrimaryButton
          disabled={pending || !selected}
          size="lg"
          style={[wideActions && styles.footerPrimaryWide]}
          title="Revisar respostas"
          onPress={reviewAnswers}
        />
      </View>
    </View>
  ) : (
    <RequiredHint hideCompleted={tabletActions} store={store} showErrors={showErrors} onPending={showRequiredPending} disabled={pending} />
  )

  return (
    <View style={styles.screen}>
      <TopBar
        contentMaxWidth={tabletActions ? EVALUATION_CONTENT_MAX - 32 : 720}
        variant="navy"
        kicker={identifying ? title : answeringKicker}
        title={identifying ? 'Identificar' : 'Responder'}
        backLabel={identifying ? evaluationListBackLabel(navigation) : 'Identificar'}
        right={<EvaluationStepProgress step={identifying ? 1 : 2} />}
        onBack={() => {
          if (advanced || advancing) goToStep(1)
          else navigation.goBack()
        }}
      />

      <KeyboardAvoidingView behavior="padding" style={styles.flex}>
        {advanced && !loading && !advancing ? (
          <LiveProgress
            compact={viewport.isTablet}
            activeSection={activeSection}
            groups={groups}
            attendance={attendanceNumber.trim()}
            bed={bedMark}
            ward={upper(sectorName)}
            store={store}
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
              ListHeaderComponent={
                <View style={styles.viewToolbar}>
                  <View style={styles.viewToolbarHeading}>
                    <Text accessibilityRole="header" style={styles.viewTitle}>Perguntas</Text>
                    <Text style={styles.viewHint}>* Resposta obrigatória</Text>
                  </View>
                  <View accessibilityRole="radiogroup" accessibilityLabel="Visualização das perguntas" style={styles.viewSegments}>
                    {([
                      { value: 'accordion', label: 'Uma por vez', Icon: ChevronDown },
                      { value: 'expanded', label: 'Todas abertas', Icon: FileText },
                    ] as const).map(({ value, label, Icon }) => {
                      const active = questionAccordion === (value === 'accordion')
                      return (
                        <Pressable
                          key={value}
                          accessibilityRole="radio"
                          accessibilityLabel={label}
                          accessibilityState={{ checked: active }}
                          hitSlop={4}
                          style={({ pressed }) => [styles.viewSegment, active && styles.viewSegmentActive, pressed && styles.viewSegmentPressed]}
                          onPress={() => {
                            if (active) return
                            clearAdvance()
                            Keyboard.dismiss()
                            setQuestionView(value)
                          }}
                        >
                          <Icon accessible={false} color={active ? colors.navy : colors.muted} size={17} strokeWidth={2} />
                          <Text style={[styles.viewSegmentText, active && styles.viewSegmentTextActive]}>{label}</Text>
                        </Pressable>
                      )
                    })}
                  </View>
                </View>
              }
              ListFooterComponent={
                error || notice || (tabletActions && canManageEvaluations) ? (
                  <View style={styles.listFooter}>
                    {error ? <AlertBox tone="error" message={error} /> : null}
                    {notice ? <AlertBox tone="ok" message={notice} /> : null}
                    {tabletActions ? <View style={styles.inlineActions}>{questionActions}</View> : null}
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
              <Text accessibilityRole="header" style={styles.setupLabel}>Formulário</Text>
              {headerReady ? (
                <PressableScale
                  accessibilityLabel={editing ? formLabel : `${formLabel}. Trocar formulário`}
                  accessibilityRole={editing ? undefined : 'button'}
                  disabled={editing || loadingForm}
                  scaleTo={0.985}
                  style={styles.formPick}
                  onPress={() => setPicking(true)}
                >
                  <View style={styles.formPickIcon}>
                    <FileText color={colors.navy} size={18} strokeWidth={2} />
                  </View>
                  <View style={styles.accentCopy}>
                    <Text numberOfLines={2} style={styles.formName}>{formLabel}</Text>
                    {loadingForm ? (
                      <Skeleton height={10} style={styles.metaSkeleton} width={72} />
                    ) : (
                      <Text style={styles.formMeta}>
                        {counted.length} pergunta{counted.length === 1 ? '' : 's'}
                      </Text>
                    )}
                  </View>
                  {!editing ? <Text style={styles.formAction}>Trocar</Text> : null}
                </PressableScale>
              ) : (
                <PressableScale accessibilityRole="button" disabled={editing} scaleTo={0.985} style={styles.formPick} onPress={() => setPicking(true)}>
                  <View style={styles.formPickIcon}>
                    <FileText color={colors.muted} size={18} strokeWidth={2} />
                  </View>
                  <Text style={styles.pickText}>Ver todos os formulários</Text>
                  <ChevronRight color={colors.navy} size={18} strokeWidth={2} />
                </PressableScale>
              )}

              {!headerReady && !editing && recentForms.length > 0 ? (
                <View style={styles.recentBlock}>
                  <Text accessibilityRole="header" style={styles.setupLabel}>Formulários recentes</Text>
                  <View style={styles.recentList}>
                    {recentForms.map((form) => (
                      <PressableScale
                        key={form.id}
                        accessibilityRole="button"
                        scaleTo={0.985}
                        style={styles.recentRow}
                        onPress={() => void changeForm(String(form.id))}
                      >
                        <Text numberOfLines={2} style={[styles.formName, styles.accentCopy]}>{upper(form.name)}</Text>
                        <ChevronRight color={colors.muted} size={16} strokeWidth={2} />
                      </PressableScale>
                    ))}
                  </View>
                </View>
              ) : null}

              {headerReady && loadingForm ? <IdSkeleton /> : null}

              {headerReady && !loadingForm && asksAny ? (
                <FadeIn
                  key={formId}
                  from={6}
                  duration={motion.fast}
                  style={styles.idBlock}
                  onLayout={(event) => {
                    idCardY.current = event.nativeEvent.layout.y
                  }}
                >
                  <Text accessibilityRole="header" style={styles.idHeading}>Identificação</Text>

                  {(collapseOptionals ? [...requiredId, ...optionalId] : idFields).map((field) => {
                    const optional = collapseOptionals && !field.required
                    const value = idValues[field.key] ?? ''
                    const isSector = field.options_source === 'sectors' || field.maps_to === 'sector'
                    const Glyph = field.maps_to === 'attendance' ? Hash : field.maps_to === 'patient' ? User : isSector ? Building2 : Hash
                    return (
                      <Fragment key={field.key}>
                        {optional && field === optionalId[0] ? (
                          <PressableScale
                            accessibilityRole="button"
                            accessibilityState={{ expanded: moreOpen }}
                            style={styles.moreToggle}
                            onPress={() => setMoreOpen((current) => !current)}
                          >
                            <Text style={styles.moreToggleText}>Dados opcionais</Text>
                            {moreOpen ? <ChevronUp color={colors.navy} size={16} strokeWidth={2.25} /> : <ChevronDown color={colors.navy} size={16} strokeWidth={2.25} />}
                          </PressableScale>
                        ) : null}
                        {!optional || moreOpen ? (
                          <FadeIn
                            from={optional ? 4 : 0}
                            duration={optional ? motion.fast : 0}
                            onLayout={(event) => {
                              idFieldY.current[field.key] = event.nativeEvent.layout.y
                            }}
                          >
                            {field.input_type === 'date' || field.input_type === 'datetime' ? (
                              <IdentificationDateField withTime={field.input_type === 'datetime'} label={fieldLabel(field)} value={value} error={fieldError(field.key)} disabled={pending} onChange={(next) => { touchId(field.key); setIdValue(field.key, next) }} />
                            ) : field.input_type === 'select' || isSector ? (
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
                                placeholder={field.placeholder || undefined}
                                required={field.required}
                                value={value}
                                onBlur={() => touchId(field.key)}
                                onChangeText={(next) => setIdValue(field.key, next)}
                                onFocus={() => revealField(field.key)}
                              />
                            )}
                          </FadeIn>
                        ) : null}
                      </Fragment>
                    )
                  })}
                </FadeIn>
              ) : null}
              {headerReady && !loadingForm && !asksAny ? (
                <FadeIn delay={40} duration={motion.fast} style={styles.noFields}>
                  <Info color={colors.muted} size={15} strokeWidth={2} />
                  <Text style={styles.noFieldsText}>Este modelo não pede identificação. Você pode seguir para as respostas.</Text>
                </FadeIn>
              ) : null}
            </FadeIn>
          ) : (
            <Text style={styles.emptyQuestions}>Este formulário ainda não tem perguntas.</Text>
          )}
          {error ? <AlertBox tone="error" message={error} /> : null}
          {notice ? <AlertBox tone="ok" message={notice} /> : null}
        </ScrollView>
        )}

        {keyboardOpen || advancing || (tabletActions && answering) || (!advanced && !headerReady) ? null : (
          <FooterBar>
            {!advanced ? (
              <View style={styles.footerActions}>
              {!loadingForm && idFields.length > 0 ? (
                <ValidationFeedback
                  message={missingFields.length
                    ? `${missingFields.length === 1 ? '1 campo precisa' : `${missingFields.length} campos precisam`} de preenchimento ou correção`
                    : 'Identificação pronta para continuar'}
                  tone={missingFields.length ? (showIdErrors ? 'error' : 'info') : 'success'}
                  action={missingFields.length ? {
                    label: 'Revisar identificação',
                    onPress: () => { setShowIdErrors(true); revealField(missingFields[0]) },
                    disabled: pending,
                  } : undefined}
                />
              ) : null}
              <PrimaryButton
                disabled={!headerReady || loading}
                loading={loadingForm}
                size="lg"
                style={[styles.fullButton, tabletActions && styles.tabletContinue]}
                title={loadingForm ? 'Carregando…' : 'Responder'}
                onPress={() => goToStep(2)}
              />
              </View>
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

      <Sheet open={moreActionsOpen} title="Mais ações" onClose={() => setMoreActionsOpen(false)}>
        {canConfirm ? (
          <View>
            <View style={styles.moreActionStatus}>
              <View accessible={false} accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={styles.moreActionStatusIcon}>
                <BadgeCheck color={colors.navy} size={24} strokeWidth={1.8} />
              </View>
              <View style={styles.moreActionCopy}>
                <Text style={styles.moreActionCaption}>Status da avaliação</Text>
                <Text accessibilityLiveRegion="polite" style={styles.moreActionStatusTitle}>{busy === 'confirm' ? 'Atualizando…' : confirmed ? 'Confirmada' : 'Não confirmada'}</Text>
              </View>
            </View>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={busy === 'confirm' ? 'Atualizando confirmação' : confirmed ? 'Desfazer confirmação' : 'Confirmar avaliação'}
              accessibilityState={{ disabled: pending, busy: busy === 'confirm' }}
              disabled={pending}
              style={({ pressed }) => [styles.moreActionRow, pressed && styles.moreActionPressed, pending && styles.moreActionDisabled]}
              onPress={() => void toggleConfirm()}
            >
              <View accessible={false} accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={styles.moreActionIcon}>
                <CheckCircle2 color={colors.navy} size={22} strokeWidth={1.8} />
              </View>
              <View style={styles.moreActionCopy}>
                <Text style={styles.moreActionTitle}>{busy === 'confirm' ? 'Atualizando…' : confirmed ? 'Desfazer confirmação' : 'Confirmar avaliação'}</Text>
                <Text style={styles.moreActionHint}>{confirmed ? 'Voltar ao status não confirmado.' : 'Marcar esta avaliação como confirmada.'}</Text>
              </View>
            </Pressable>
          </View>
        ) : null}
        {editing && canManageEvaluations ? (
          <View style={canConfirm ? styles.moreActionDivider : undefined}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Excluir avaliação"
              accessibilityHint="Abre a confirmação de exclusão"
              accessibilityState={{ disabled: pending }}
              disabled={pending}
              style={({ pressed }) => [styles.moreActionRow, pressed && styles.moreActionDangerPressed, pending && styles.moreActionDisabled]}
              onPress={() => { setMoreActionsOpen(false); setDeleteOpen(true) }}
            >
              <View accessible={false} accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={[styles.moreActionIcon, styles.moreActionDangerIcon]}>
                <Trash2 color={colors.danger} size={22} strokeWidth={1.8} />
              </View>
              <View style={styles.moreActionCopy}>
                <Text style={[styles.moreActionTitle, styles.moreActionDangerTitle]}>Excluir avaliação</Text>
                <Text style={styles.moreActionHint}>Remover da lista e dos totais.</Text>
              </View>
            </Pressable>
          </View>
        ) : null}
      </Sheet>

      <Sheet
        open={Boolean(riskToDisable)}
        title="Desativar bloco de risco"
        onClose={() => setRiskToDisable(null)}
        footer={
          <ConfirmationActions
            confirmLabel="Desativar e limpar"
            cancelLabel="Manter respostas"
            busy={false}
            destructive
            onClose={() => setRiskToDisable(null)}
            onConfirm={() => {
              if (!riskToDisable) return
              answerQuestion(riskToDisable, [], true)
              setRiskToDisable(null)
            }}
          />
        }
      >
        <View style={styles.reviewCard}>
          {riskToDisable && (
            <ConfirmationSummary details={[{ label: 'Bloco', value: riskToDisable.group_name || riskToDisable.text }]} />
          )}
          <Text style={styles.intentText}>As respostas vinculadas a este bloco serão removidas.</Text>
        </View>
      </Sheet>

      <Sheet
        open={reviewOpen}
        title="Revisar respostas"
        onClose={() => busy !== 'save' && setReviewOpen(false)}
        footer={
          <ConfirmationActions
            confirmLabel={busy === 'save' ? 'Salvando avaliação' : 'Salvar avaliação'}
            cancelLabel="Editar respostas"
            busy={busy === 'save'}
            disabled={pending}
            onClose={() => setReviewOpen(false)}
            onConfirm={() => void commit()}
          />
        }
      >
        <View style={styles.reviewCard}>
          <ConfirmationSummary details={[
            { label: 'Formulário', value: selected?.name || 'Não informado' },
            { label: 'Respondidas', value: store.summary().answered + ' de ' + counted.length },
          ]} />
        </View>

        {reviewIdentity.length ? (
          <View style={styles.reviewBlock}>
            <Text accessibilityRole="header" style={styles.reviewBlockTitle}>Identificação</Text>
            {reviewIdentity.map((item) => (
              <View key={item.key} style={styles.reviewLine}>
                <Text style={styles.reviewKey}>{item.label}</Text>
                <Text style={[styles.reviewValue, !item.value && styles.reviewEmpty]}>{item.value || 'Não informado'}</Text>
              </View>
            ))}
          </View>
        ) : null}

        {nonConform.length ? (
          <View style={styles.reviewBlock}>
            <Text accessibilityRole="header" style={styles.reviewBlockTitle}>Respostas que merecem atenção</Text>
            {nonConform.map(({ question, label }) => (
              <Pressable accessibilityRole="button" accessibilityHint="Abre a pergunta para edição" key={question.id} style={({ pressed }) => [styles.reviewRow, pressed && styles.reviewRowPressed]} onPress={() => jumpFromReview(question.id)}>
                <View style={styles.reviewIndexNo}>
                  <Text style={styles.reviewIndexNoText}>{numbers[question.id]}</Text>
                </View>
                <QuestionIcon size={26} uri={question.icon_url} />
                <View style={styles.reviewRowCopy}>
                  <Text style={styles.reviewRowText}>{question.text.trim()}</Text>
                  <Text style={styles.reviewAnswer}>{label}</Text>
                </View>
                <ChevronRight color={colors.muted} size={16} strokeWidth={2} />
              </Pressable>
            ))}
          </View>
        ) : null}

        {sheetPending.length ? (
          <View style={styles.reviewBlock}>
            <Text accessibilityRole="header" style={styles.reviewBlockTitle}>Itens sem resposta</Text>
            <Text style={styles.reviewSummary}>{plural(sheetPending.length, 'item será salvo em branco', 'itens serão salvos em branco')}</Text>
            {sheetPending.map((item) => (
              <Pressable accessibilityRole="button" accessibilityHint="Abre a pergunta para edição" key={item.id} style={({ pressed }) => [styles.reviewRow, pressed && styles.reviewRowPressed]} onPress={() => jumpFromReview(item.id)}>
                <View style={styles.reviewIndex}>
                  <Text style={styles.reviewIndexText}>{item.index}</Text>
                </View>
                <QuestionIcon size={26} uri={item.icon_url} />
                <View style={styles.reviewRowCopy}><Text style={styles.reviewRowText}>{item.text}</Text></View>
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
      </Sheet>

      {saved ? (
        <SavedScreen
          editing={editing}
          summary={saved}
          onExit={() => navigation.goBack()}
          onNew={() => navigation.replace('EvaluationEditor', saved.formId ? { formId: saved.formId } : { pick: true })}
        />
      ) : null}
    </View>
  )
}

function SavedScreen({
  summary,
  editing,
  onNew,
  onExit,
}: {
  summary: SavedSummary
  editing: boolean
  onNew: () => void
  onExit: () => void
}) {
  const insets = useSafeAreaInsets()
  const reduceMotion = useReduceMotion()
  const { isTablet, height } = useLayout()
  const title = summary.kind === 'confirmed'
    ? 'Avaliação confirmada'
    : editing ? 'Alterações salvas' : 'Avaliação salva'

  return (
    <Modal transparent statusBarTranslucent animationType={reduceMotion ? 'none' : 'fade'} visible onRequestClose={onExit}>
      <View style={[styles.savedOverlay, isTablet && styles.savedOverlayTablet, { paddingTop: insets.top + 16 }]}>
        <Pressable
          accessibilityLabel="Concluir e fechar confirmação"
          accessibilityRole="button"
          onPress={onExit}
          style={styles.savedBackdrop}
        />
        <View
          accessibilityViewIsModal
          style={[
            styles.savedPanel,
            isTablet && styles.savedPanelTablet,
            { maxHeight: height - insets.top - 32, paddingBottom: isTablet ? 24 : Math.max(insets.bottom, 16) + 8 },
          ]}
        >
          {!isTablet ? <View accessible={false} style={styles.savedHandle} /> : null}
          <ScrollView bounces={false} showsVerticalScrollIndicator={false} contentContainerStyle={styles.savedPanelContent}>
            <View style={styles.savedHeading}>
              <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={styles.savedCheck}>
                <CheckCircle2 color={colors.navy} size={24} strokeWidth={2} />
              </View>
              <View style={styles.savedCopy}>
                <Text accessibilityRole="header" accessibilityLiveRegion="polite" style={styles.savedTitle}>{title}</Text>
              </View>
            </View>
            <View style={styles.savedFormDetails}>
              <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={styles.savedFormIcon}>
                <FileText color={colors.navy} size={20} strokeWidth={1.8} />
              </View>
              <View style={styles.savedFormCopy}>
                <Text style={styles.savedForm}>{summary.form}</Text>
                <View style={styles.savedFormRow}>
                  <Text selectable accessibilityLabel={`ID da avaliação: ${summary.id}`} style={styles.savedIdBadge}>#{summary.id}</Text>
                  <Text style={styles.savedReference}>
                    {summary.kind === 'confirmed' ? 'Confirmada' : 'Salva'} às {new Date(summary.completedAt).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}
                  </Text>
                </View>
              </View>
            </View>
            <ConformitySummaryCard summary={summary.conformity} />
            <View style={styles.savedActions}>
              <PrimaryButton size="lg" title="Avaliar novamente" label="Iniciar nova avaliação com o mesmo formulário" onPress={onNew} />
              <PrimaryButton title="Concluir" tone="ghost" onPress={onExit} />
            </View>
          </ScrollView>
        </View>
      </View>
    </Modal>
  )
}
function EvaluationStepProgress({ step }: { step: 1 | 2 }) {
  const label = `Etapa ${step} de 2`
  return (
    <View accessible accessibilityLabel={label} style={styles.identificationProgress}>
      <Text style={styles.identificationProgressLabel}>{label}</Text>
      <View style={styles.identificationProgressTrack}>
        <View style={[styles.identificationProgressSegment, styles.identificationProgressActive]} />
        <View style={[styles.identificationProgressSegment, step === 2 && styles.identificationProgressActive]} />
      </View>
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
          <Skeleton height={PROGRESS_RING_SIZE} radius={26} width={PROGRESS_RING_SIZE} />
          <View style={styles.progressMeta}>
            <Skeleton height={13} width={88} />
            <Skeleton height={11} style={styles.skeletonSmallGap} width={68} />
          </View>
          <Skeleton height={32} radius={radius.pill} width={52} />
        </View>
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
    <View>
      <Skeleton height={13} width={90} />
      <Skeleton height={64} radius={radius.lg} style={styles.skeletonGap} />
      <IdSkeleton />
    </View>
  )
}





