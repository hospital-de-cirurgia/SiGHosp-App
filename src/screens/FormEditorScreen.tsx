import { memo, useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { FlatList, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native'
import Animated, { scrollTo, useAnimatedRef } from 'react-native-reanimated'
import { scheduleOnUI } from 'react-native-worklets'
import Sortable from 'react-native-sortables'
import type { NativeStackScreenProps } from '@react-navigation/native-stack'
import {
  Building2,
  Check,
  ChevronDown,
  ChevronRight,
  ChevronUp,
  FolderOpen,
  GripVertical,
  ListTodo,
  Plus,
  RefreshCw,
  Save,
  Search,
  ShieldAlert,
  Trash2,
  Type,
  X,
} from 'lucide-react-native'
import { cachedCatalog, invalidateCatalog, loadCatalog } from '../api/catalog'
import { errorText, readData } from '../api/client'
import { cachedForm, loadFormDetail, rememberFormDetail } from '../api/formCache'
import {
  IDENTIFICATION_INPUT_TYPES,
  INPUT_TYPES,
  blankIdentificationField,
  choiceType,
  groupLabelOf,
  identificationFieldsOf,
  identificationPreview,
  niceName,
  optionTone,
  questionList,
  upper,
  orderFormQuestions,
  type FormModel,
  type FormPresentation,
  type FormVisibilityRule,
  type IdentificationFieldDef,
  type IdentificationInputType,
  type IndicatorTone,
  type InputType,
  type OptionTone,
  type Question,
  type QuestionGroupType,
  type Sector,
  type VisibilityEffect,
} from '../api/types'
import { useAuth } from '../auth/AuthProvider'
import { can, PERMS } from '../auth/permissions'
import { FadeIn, PressableScale, Skeleton, SlidingSegment, Toggle } from '../components/motion'
import { normalizeQuestionIconUrl, QuestionIcon } from '../components/QuestionIcon'
import { AlertBox, Choice, Field, FooterBar, PrimaryButton, Sheet, TopBar, layout } from '../components/ui'
import type { FormsStack } from '../navigation/types'
import { colors, font, radius, shadowSoft, typography } from '../theme'

type Props = NativeStackScreenProps<FormsStack, 'FormEditor'>
type EditorTab = 'modelo' | 'perguntas' | 'regras'

type DraftQuestion = {
  key: string
  id?: number
  text: string
  icon_url: string
  group_name: string | null
  group_name_slim: string | null
  group_type: QuestionGroupType
  input_type: InputType
  required: boolean
  active: boolean
  options: string[]
  generatesIndicator?: boolean | null
  optionIndicatorTones?: (IndicatorTone | null)[]
}

const INDICATOR_MODES = [
  { value: 'auto', label: 'Automático pelo texto' },
  { value: 'yes', label: 'Gerar indicador' },
  { value: 'no', label: 'Não gerar indicador' },
]

const INDICATOR_TONES: { value: IndicatorTone; label: string }[] = [
  { value: 'yes', label: 'Conforme' },
  { value: 'no', label: 'Não conforme' },
  { value: 'na', label: 'Fora do cálculo' },
]

function toDraftQuestion(question: Question): DraftQuestion {
  return {
    key: keyOf(),
    id: question.id,
    text: question.text,
    icon_url: question.icon_url ?? '',
    group_name: question.group_name ?? null,
    group_name_slim: question.group_name_slim ?? null,
    group_type: question.group_type ?? 'standard',
    input_type: question.input_type,
    required: question.required,
    active: question.active !== false,
    options: question.options?.length ? question.options.map((option) => option.label) : [''],
    generatesIndicator: question.generates_indicator,
    optionIndicatorTones: question.options?.map((option) => option.indicator_tone ?? null),
  }
}

type DraftRule = {
  key: string
  name: string
  effect: VisibilityEffect
  sectorIds: number[]
  questionIds: number[]
  /** Padrão legado (Centro Cirúrgico); se preenchido, salva como sector_pattern. */
  pattern?: string | null
}

const TAB_OPTIONS: EditorTab[] = ['modelo', 'perguntas', 'regras']
const TAB_LABEL: Record<EditorTab, string> = { modelo: 'Modelo', perguntas: 'Perguntas', regras: 'Regras' }
const GROUP_NONE = ''
const GROUP_NEW = '__new__'

function uniqueGroupNames(questions: DraftQuestion[]): string[] {
  const seen = new Set<string>()
  const names: string[] = []
  for (const question of questions) {
    const name = question.group_name?.trim()
    if (!name || seen.has(name)) continue
    seen.add(name)
    names.push(name)
  }
  return names.sort((a, b) => a.localeCompare(b, 'pt-BR'))
}

/** Rótulo curto do bloco de risco (slim ou sufixo após “Gerenciamento de Risco –”). */
function riskShortLabel(groupName: string | null | undefined, slim?: string | null): string {
  const fromSlim = slim?.trim()
  if (fromSlim) return niceName(fromSlim)
  const full = (groupName ?? '').trim()
  if (!full) return ''
  const stripped = full.replace(/^gerenciamento de riscos?\s*[–\-—:]\s*/i, '').trim()
  return niceName(stripped || full)
}

function groupChoiceLabel(name: string): string {
  return niceName(name)
}

function groupChoiceOptions(names: string[], current?: string | null): { value: string; label: string }[] {
  const seen = new Set(names)
  const list = [...names]
  const own = current?.trim()
  if (own && !seen.has(own)) list.push(own)
  list.sort(compareGroupLabels)
  return [
    { value: GROUP_NONE, label: 'Sem grupo' },
    ...list.map((name) => ({ value: name, label: groupChoiceLabel(name) })),
    { value: GROUP_NEW, label: 'Novo grupo…' },
  ]
}
const EFFECT_OPTIONS: { value: VisibilityEffect; label: string }[] = [
  { value: 'hide', label: 'Esconder' },
  { value: 'show_only', label: 'Mostrar só' },
]
const MAPS_OPTIONS: { value: string; label: string }[] = [
  { value: '', label: 'Nenhum (só neste form)' },
  { value: 'patient', label: 'Paciente (busca/lista)' },
  { value: 'sector', label: 'Setor (filtro)' },
  { value: 'attendance', label: 'Atendimento (busca)' },
]

const OPTION_WELL: Record<OptionTone, { bg: string; ink: string }> = {
  yes: { bg: colors.okSoft, ink: colors.okStrong },
  no: { bg: colors.dangerSoft, ink: colors.danger },
  na: { bg: colors.fill, ink: colors.muted },
  neutral: { bg: colors.navySoft, ink: colors.navy },
}

function keyOf(): string {
  return `${Date.now()}-${Math.random().toString(16).slice(2)}`
}

function blankRule(): DraftRule {
  return {
    key: keyOf(),
    name: '',
    effect: 'hide',
    sectorIds: [],
    questionIds: [],
    pattern: null,
  }
}

function rulesFromForm(rules: FormVisibilityRule[] | undefined): DraftRule[] {
  return (rules ?? []).map((rule) => ({
    key: keyOf(),
    name: rule.name,
    effect: rule.effect,
    sectorIds: rule.match_type === 'sector_in' ? [...(rule.match_value.sector_ids ?? [])] : [],
    questionIds: [...new Set((rule.question_ids ?? []).map((id) => Number(id)).filter((id) => id > 0))],
    pattern: rule.match_type === 'sector_pattern' ? rule.match_value.pattern ?? null : null,
  }))
}

function blankQuestion(input_type: InputType = 'text'): DraftQuestion {
  return {
    key: keyOf(),
    text: '',
    icon_url: '',
    group_name: null,
    group_name_slim: null,
    group_type: 'standard',
    input_type,
    required: false,
    active: true,
    options: choiceType(input_type) ? ['Conforme', 'Não conforme', 'Não se aplica'] : [''],
  }
}

/** Keep numbered goals first, then sort the remaining group labels alphabetically. */
function groupRank(label: string): [number, string] {
  const text = label.trim()
  const meta = text.match(/^meta\s*([\d.]+)/i)
  if (meta) return [0, meta[1]]
  return [1, text.toLocaleLowerCase('pt-BR')]
}

function compareGroupLabels(a: string, b: string): number {
  const left = groupRank(a)
  const right = groupRank(b)
  if (left[0] !== right[0]) return left[0] - right[0]
  return left[1].localeCompare(right[1], 'pt-BR', { numeric: true, sensitivity: 'base' })
}

/** Primeira pergunta da seção de riscos (para o título-pai único). */
function firstRiskQuestionKey(questions: DraftQuestion[]): string | null {
  return questions.find((question) => question.group_type === 'risk')?.key ?? null
}

function isRiskGate(question: Pick<DraftQuestion, 'group_type' | 'input_type' | 'options'>): boolean {
  if (question.group_type !== 'risk' || question.input_type !== 'checkbox') return false
  // No editor, checkbox sem opções vira ['']; portão = sem rótulos reais.
  return question.options.map((item) => item.trim()).filter(Boolean).length === 0
}

function typeLabel(value: InputType): string {
  return INPUT_TYPES.find((type) => type.value === value)?.label ?? value
}

export function FormEditorScreen({ route, navigation }: Props) {
  const formId = route.params.id
  const editing = typeof formId === 'number'
  const { user } = useAuth()
  const canManageForms = can(user, PERMS.formsManage)
  const [formReady, setFormReady] = useState(!editing)
  const canEditForm = canManageForms
  const [tab, setTab] = useState<EditorTab>(editing ? 'perguntas' : 'modelo')
  const [name, setName] = useState('')
  const [presentation, setPresentation] = useState<FormPresentation>('standard')
  const [sectorId, setSectorId] = useState('')
  const [allowedIds, setAllowedIds] = useState<number[]>([])
  const [sectorsOpen, setSectorsOpen] = useState(false)
  const [typeOpen, setTypeOpen] = useState(false)
  const [active, setActive] = useState(true)
  const [idFields, setIdFields] = useState<IdentificationFieldDef[]>([
    { ...blankIdentificationField(), key: 'attendance', label: 'Atendimento', maps_to: 'attendance', required: false },
    { ...blankIdentificationField(), key: 'patient', label: 'Paciente', maps_to: 'patient', required: false },
    { ...blankIdentificationField(), key: 'sector', label: 'Setor', input_type: 'select', options_source: 'sectors', maps_to: 'sector', required: false },
  ])
  const [questions, setQuestions] = useState<DraftQuestion[]>([blankQuestion('radio')])
  const [rules, setRules] = useState<DraftRule[]>([])
  const [expandedKey, setExpandedKey] = useState<string | null>(null)
  const [reordering, setReordering] = useState(false)
  const [expandedRuleKey, setExpandedRuleKey] = useState<string | null>(null)
  const [sectors, setSectors] = useState<Sector[]>(() => cachedCatalog()?.sectors ?? [])
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [pending, setPending] = useState(false)
  const [loading, setLoading] = useState(editing)
  const scrollableRef = useAnimatedRef<Animated.ScrollView>()
  const questionsRef = useRef(questions)
  useEffect(() => {
    questionsRef.current = questions
  }, [questions])

  useEffect(() => {
    loadCatalog()
      .then((catalog) => setSectors(catalog.sectors))
      .catch((caught) => setError(errorText(caught)))
  }, [])

  useEffect(() => {
    if (!editing) return
    let alive = true

    function applyForm(form: FormModel) {
      setName(form.name)
      setPresentation(form.presentation ?? 'standard')
      const allowed = form.sector_ids ?? []
      const defaultId = form.sector?.id
      setAllowedIds(allowed)
      setSectorId(defaultId && (allowed.length === 0 || allowed.includes(defaultId)) ? String(defaultId) : '')
      setActive(form.active)
      setIdFields(identificationFieldsOf(form).map((field) => ({ ...field, options: field.options ?? [], option_ids: field.option_ids ?? [] })))
      const loaded = questionList(form, { includeInactive: true })
      const next = loaded.length
        ? loaded.map(toDraftQuestion)
        : [blankQuestion('radio')]
      setQuestions(next)
      setRules(rulesFromForm(form.visibility_rules))
      setExpandedKey(null)
      setExpandedRuleKey(null)
    }

    const known = cachedForm(formId)
    if (known) {
      queueMicrotask(() => {
        if (!alive) return
        applyForm(known)
        setFormReady(true)
        setLoading(false)
      })
    }
    loadFormDetail(formId)
      .then((form) => {
        if (!alive) return
        if (form === known) {
          setFormReady(true)
          return
        }
        applyForm(form)
        setFormReady(true)
        if (known) setNotice('Este modelo mudou em outro aparelho. Carregamos a versão mais recente.')
      })
      .catch((caught) => {
        if (!alive) return
        if (!known) {
          setFormReady(false)
          setError(errorText(caught))
        }
      })
      .finally(() => {
        if (alive) setLoading(false)
      })
    return () => {
      alive = false
    }
  }, [editing, formId])

  const update = useCallback((key: string, patch: Partial<DraftQuestion>) => {
    setQuestions((current) =>
      current.map((question) => {
        if (question.key !== key) return question
        const next = { ...question, ...patch }
        if (patch.input_type && patch.input_type !== question.input_type) {
          if (patch.input_type !== 'radio' && patch.input_type !== 'select' && question.generatesIndicator != null) {
            next.generatesIndicator = null
            next.optionIndicatorTones = undefined
          }
          if (choiceType(patch.input_type) && !choiceType(question.input_type)) {
            next.options = ['Conforme', 'Não conforme', 'Não se aplica']
          } else if (!choiceType(patch.input_type)) {
            next.options = ['']
          }
        }
        return next
      }),
    )
  }, [])

  const setQuestionGroup = useCallback((key: string, groupName: string | null) => {
    const name = groupName?.trim() || null
    setQuestions((current) =>
      current.map((question) => {
        if (question.key !== key) return question
        if (!name) return { ...question, group_name: null, group_name_slim: null, group_type: 'standard' }
        const mate = current.find((item) => item.key !== key && item.group_name?.trim() === name && item.group_name_slim?.trim())
        return {
          ...question,
          group_name: name,
          group_name_slim: mate?.group_name_slim?.trim() || null,
          group_type: mate?.group_type ?? question.group_type,
        }
      }),
    )
  }, [])

  const setQuestionGroupType = useCallback((key: string, groupType: QuestionGroupType) => {
    setQuestions((current) => {
      const target = current.find((question) => question.key === key)
      const groupName = target?.group_name?.trim()
      return current.map((question) =>
        question.key === key || (groupName && question.group_name?.trim() === groupName)
          ? { ...question, group_type: groupType }
          : question,
      )
    })
  }, [])

  const moveQuestion = useCallback((key: string, direction: -1 | 1) => {
    setQuestions((current) => {
      const index = current.findIndex((question) => question.key === key)
      const target = index + direction
      if (index < 0 || target < 0 || target >= current.length) return current
      const next = [...current]
      const [item] = next.splice(index, 1)
      next.splice(target, 0, item)
      return next
    })
  }, [])

  const setQuestionActive = useCallback((key: string, active: boolean) => {
    setQuestions((current) => {
      const target = current.find((item) => item.key === key)
      if (!target) return current
      if (!active) {
        // Pergunta ainda não salva: pode sair da lista.
        if (!target.id) {
          const next = current.filter((item) => item.key !== key)
          return next.length ? next : current
        }
        const activeCount = current.filter((item) => item.active !== false).length
        if (activeCount <= 1) return current
      }
      return current.map((item) => (item.key === key ? { ...item, active } : item))
    })
    setExpandedKey(null)
  }, [])

  const toggleQuestion = useCallback((key: string) => {
    setExpandedKey((current) => (current === key ? null : key))
  }, [])

  const revealQuestion = useCallback((key: string) => {
    setTimeout(() => {
      const index = questionsRef.current.findIndex((question) => question.key === key)
      if (index < 0) return
      const y = Math.max(0, 120 + index * 96)
      scheduleOnUI((offset: number) => {
        'worklet'
        scrollTo(scrollableRef, 0, offset, true)
      }, y)
    }, 240)
  }, [scrollableRef])

  function addQuestion(input_type: InputType) {
    const question = blankQuestion(input_type)
    setQuestions((current) => [...current, question])
    setExpandedKey(question.key)
    setTypeOpen(false)
    setTab('perguntas')
    revealQuestion(question.key)
  }

  function toggleAllowed(id: number) {
    setAllowedIds((current) => {
      const next = current.includes(id) ? current.filter((item) => item !== id) : [...current, id]
      if (next.length && sectorId && !next.includes(Number(sectorId))) setSectorId('')
      return next
    })
  }

  const defaultSectors = allowedIds.length ? sectors.filter((sector) => allowedIds.includes(sector.id)) : sectors
  const allowedSummary = allowedIds.length
    ? sectors
        .filter((sector) => allowedIds.includes(sector.id))
        .map((sector) => upper(sector.name))
        .join(' · ')
    : 'Todos os setores'

  const idSummary = useMemo(
    () => identificationPreview({ identification_fields: idFields } as FormModel),
    [idFields],
  )

  function updateIdField(key: string, patch: Partial<IdentificationFieldDef>) {
    setIdFields((current) =>
      current.map((field) => {
        if (field.key !== key) return field
        const next = { ...field, ...patch }
        if (patch.maps_to === 'sector' || patch.options_source === 'sectors') {
          next.input_type = 'select'
          next.options_source = 'sectors'
        }
        if (patch.input_type && patch.input_type !== 'select' && next.options_source !== 'sectors') {
          next.options_source = null
          next.options = []
        }
        if (patch.input_type === 'select' && next.options_source !== 'sectors') {
          next.options_source = 'static'
          if (!next.options?.length) next.options = [{ value: '1', label: 'Opção 1' }]
        }
        return next
      }),
    )
  }

  function rulesPayload(): FormVisibilityRule[] {
    return rules.map((rule) => {
      const usePattern = Boolean(rule.pattern?.trim())
      return {
        name: rule.name.trim() || (rule.effect === 'show_only' ? 'Mostrar perguntas no setor' : 'Esconder perguntas no setor'),
        match_type: usePattern ? 'sector_pattern' : 'sector_in',
        match_value: usePattern ? { pattern: rule.pattern!.trim() } : { sector_ids: rule.sectorIds },
        effect: rule.effect,
        active: true,
        question_ids: [...new Set(rule.questionIds.map((id) => Number(id)).filter((id) => id > 0))],
      }
    })
  }

  function payload(includeQuestions: boolean) {
    return {
      name: name.trim(),
      presentation,
      sector_id: sectorId ? Number(sectorId) : null,
      sector_ids: allowedIds,
      active,
      identification_fields: idFields
        .filter((field) => field.label.trim())
        .map((field, index) => ({
          ...(field.id ? { id: field.id } : {}),
          key: field.key,
          label: field.label.trim(),
          input_type: field.input_type,
          required: field.required,
          position: index,
          col_size: field.col_size ?? 'col-md-4',
          placeholder: field.placeholder ?? null,
          icon: field.icon ?? null,
          options_source: field.maps_to === 'sector' ? 'sectors' : field.input_type === 'select' ? field.options_source || 'static' : null,
          option_ids: field.option_ids ?? [],
          options:
            field.input_type === 'select' && field.options_source !== 'sectors'
              ? (field.options ?? []).filter((option) => String(option.value).trim() && String(option.label).trim())
              : [],
          maps_to: field.maps_to ?? null,
        })),
      ...(includeQuestions
        ? {
            questions: orderFormQuestions(presentation, questions).map((question) => ({
              ...(question.id ? { id: question.id } : {}),
              text: question.text.trim(),
              icon_url: normalizeQuestionIconUrl(question.icon_url),
              group_name: question.group_name?.trim() || null,
              group_name_slim: question.group_name_slim?.trim() || null,
              group_type: question.group_type,
              input_type: question.input_type,
              required: question.required,
              active: question.active !== false,
              ...(question.generatesIndicator !== undefined ? { generates_indicator: question.generatesIndicator } : {}),
              ...(choiceType(question.input_type)
                ? {
                    options: question.options.flatMap((option, index) => {
                      const label = option.trim()
                      const tone = question.optionIndicatorTones?.[index]
                      return label ? [{ label, ...(question.generatesIndicator === true ? { indicator_tone: tone ?? null } : {}) }] : []
                    }),
                  }
                : {}),
            })),
          }
        : {}),
      ...(editing ? { visibility_rules: rulesPayload() } : {}),
    }
  }

  function validate(): string | null {
    if (!name.trim()) {
      setTab('modelo')
      return 'Informe o nome do formulário.'
    }
    if (questions.length === 0) {
      setTab('perguntas')
      return 'Inclua ao menos uma pergunta.'
    }
    if (!questions.some((question) => question.active !== false)) {
      setTab('perguntas')
      return 'Mantenha ao menos uma pergunta ativa.'
    }
    for (const [index, question] of questions.entries()) {
      if (question.icon_url.trim() && !normalizeQuestionIconUrl(question.icon_url)) {
        setTab('perguntas')
        setExpandedKey(question.key)
        revealQuestion(question.key)
        return `O link do ícone da pergunta ${index + 1} é inválido. Use uma URL HTTP ou HTTPS.`
      }
      if (question.generatesIndicator === true) {
        const options = question.options.flatMap((option, optionIndex) =>
          option.trim() ? [{ label: option.trim(), tone: question.optionIndicatorTones?.[optionIndex] }] : [],
        )
        if (options.some((option) => !option.tone)
          || !options.some((option) => option.tone === 'yes' || option.tone === 'no')) {
          setTab('perguntas')
          setExpandedKey(question.key)
          revealQuestion(question.key)
          return `Classifique todas as opções da pergunta ${index + 1} e inclua ao menos uma opção conforme ou não conforme.`
        }
      }
      if (question.active === false) continue
      if (!question.text.trim()) {
        setTab('perguntas')
        setExpandedKey(question.key)
        revealQuestion(question.key)
        return `Informe o texto da pergunta ${index + 1}.`
      }
      // Checkbox pode ser booleano (portão de risco) sem opções — igual à API (só radio/select exigem).
      if (
        (question.input_type === 'radio' || question.input_type === 'select') &&
        question.options.map((option) => option.trim()).filter(Boolean).length === 0
      ) {
        setTab('perguntas')
        setExpandedKey(question.key)
        revealQuestion(question.key)
        return `A pergunta ${index + 1} precisa de ao menos uma opção.`
      }
    }
    if (editing) {
      for (const [index, rule] of rules.entries()) {
        if (!rule.pattern?.trim() && rule.sectorIds.length === 0) {
          setTab('regras')
          setExpandedRuleKey(rule.key)
          return `A regra ${index + 1} precisa de ao menos um setor.`
        }
        if (rule.questionIds.length === 0) {
          setTab('regras')
          setExpandedRuleKey(rule.key)
          return `A regra ${index + 1} precisa de ao menos uma pergunta.`
        }
      }
    }
    return null
  }

  async function save() {
    if (!canEditForm) {
      setNotice('')
      setError(
        editing
          ? 'Editar exige a permissão Gerenciar formulários.'
          : 'Só quem gerencia formulários pode criar um modelo novo.',
      )
      return
    }
    setReordering(false)
    const invalid = validate()
    if (invalid) {
      setNotice('')
      setError(invalid)
      return
    }
    setPending(true)
    setError('')
    setNotice('')
    const path = editing ? `/api/v1/formularios/forms/${formId}` : '/api/v1/formularios/forms'
    const method = editing ? 'PUT' : 'POST'
    try {
      const saved = await readData<FormModel>(path, { method, body: JSON.stringify(payload(true)) })
      rememberFormDetail(saved)
      invalidateCatalog()
      if (!editing) navigation.replace('FormEditor', { id: saved.id })
      else {
        const loaded = questionList(saved, { includeInactive: true })
        setQuestions(loaded.map(toDraftQuestion))
        setRules(rulesFromForm(saved.visibility_rules))
        setNotice('Formulário atualizado.')
      }
    } catch (caught) {
      setError(errorText(caught))
    } finally {
      setPending(false)
    }
  }

  const showList = !loading && tab === 'perguntas'
  const count = questions.length
  const activeCount = questions.filter((question) => question.active !== false).length
  const groupNames = useMemo(() => uniqueGroupNames(questions), [questions])
  const groupBandKeys = useMemo(() => {
    const keys = new Set<string>()
    let previous: string | null = null
    for (const question of questions) {
      const name = question.group_name?.trim() || null
      if (name && name !== previous) keys.add(question.key)
      previous = name
    }
    return keys
  }, [questions])

  const riskParentKey = useMemo(() => firstRiskQuestionKey(questions), [questions])
  const showIndicator = presentation !== 'safety_checklist'

  const handleDragStart = useCallback(() => {
    setExpandedKey((current) => (current == null ? current : null))
  }, [])

  const handleDragEnd = useCallback(({ data }: { data: DraftQuestion[] }) => {
    setQuestions(data)
  }, [])

  const alerts = (
    <>
      {!canEditForm ? (
        <AlertBox
          tone="error"
          message={
            editing
              ? 'Este formulário está disponível apenas para consulta.'
              : 'Criar formulário exige a permissão Gerenciar formulários.'
          }
        />
      ) : null}
      {error ? <AlertBox tone="error" message={error} /> : null}
      {notice ? <AlertBox tone="ok" message={notice} /> : null}
    </>
  )

  const renderSortableQuestion = useCallback(
    ({ item, index }: { item: DraftQuestion; index: number }) => {
      const risk = item.group_type === 'risk'
      return (
        <QuestionRow
          activeCount={activeCount}
          count={count}
          gate={isRiskGate(item)}
          groupLabel={risk ? riskShortLabel(item.group_name, item.group_name_slim) : niceName(item.group_name)}
          groupNames={groupNames}
          index={index}
          open={!reordering && item.key === expandedKey}
          question={item}
          reordering={reordering}
          showIndicator={showIndicator}
          showGroup={groupBandKeys.has(item.key)}
          showRiskParent={item.key === riskParentKey}
          onMove={moveQuestion}
          onSetActive={setQuestionActive}
          onSetGroup={setQuestionGroup}
          onSetGroupType={setQuestionGroupType}
          onToggle={toggleQuestion}
          onUpdate={update}
        />
      )
    },
    [activeCount, count, expandedKey, groupBandKeys, groupNames, moveQuestion, reordering, riskParentKey, setQuestionActive, setQuestionGroup, setQuestionGroupType, showIndicator, toggleQuestion, update],
  )

  if (!canEditForm) {
    return (
      <View style={layout.page}>
        <TopBar variant="navy" title="Consultar formulário" backLabel="Formulários" onBack={() => navigation.goBack()} />
        <FlatList
          data={formReady && !loading && editing ? questions : []}
          keyExtractor={questionKey}
          contentContainerStyle={styles.content}
          ListHeaderComponent={(
            <View style={styles.stack}>
              {error ? <AlertBox tone="error" message={error} /> : null}
              {loading ? <Skeleton height={52} radius={16} /> : null}
              {formReady && editing ? (
                <View style={styles.block}>
                  <Text accessibilityRole="header" style={styles.blockTitle}>{name}</Text>
                  <Text style={styles.blockHint}>Somente consulta · {active ? 'Ativo' : 'Inativo'}</Text>
                  <Text style={styles.blockHint}>Identificação: {idSummary}.</Text>
                </View>
              ) : null}
              {!editing ? <AlertBox tone="error" message="Criar formulário exige a permissão Gerenciar formulários." /> : null}
            </View>
          )}
          renderItem={({ item, index }) => (
            <View style={styles.block}>
              <Text accessibilityRole="header" style={styles.blockTitle}>{index + 1}. {item.text}</Text>
              <Text style={styles.blockHint}>
                {typeLabel(item.input_type)} · {item.required ? 'Obrigatória' : 'Opcional'}{!item.active ? ' · Desativada' : ''}
              </Text>
              {item.options.filter((option) => option.trim()).map((option, optionIndex) => (
                <Text key={optionIndex} style={styles.blockHint}>{option}</Text>
              ))}
            </View>
          )}
        />
      </View>
    )
  }

  return (
    <View style={layout.page}>
      <TopBar variant="navy" title={editing ? 'Editar formulário' : 'Novo formulário'} backLabel="Formulários" onBack={() => navigation.goBack()} />

      <View style={styles.tabsWrap}>
        <SlidingSegment
          compact
          options={TAB_OPTIONS}
          value={tab}
            onChange={(next) => {
              setReordering(false)
              setTab(next)
            }}
          render={(option, on) => (
            <Text style={[styles.tabText, on && styles.tabTextOn]}>
              {TAB_LABEL[option]}
              {option === 'perguntas' ? ` · ${activeCount}` : ''}
              {option === 'regras' && editing ? ` · ${rules.length}` : ''}
            </Text>
          )}
        />
      </View>

      {loading && tab === 'perguntas' ? (
        <View style={styles.listWrap}>
          <View style={[styles.listContent, styles.questionsSkeleton]}>
            <Skeleton height={16} width={160} />
            <Skeleton height={12} width="88%" style={styles.gap} />
            {Array.from({ length: 5 }, (_, index) => (
              <View key={index} style={styles.questionSkeletonRow}>
                <Skeleton height={52} radius={16} width={44} />
                <Skeleton height={52} radius={16} style={styles.questionSkeletonMain} />
              </View>
            ))}
          </View>
        </View>
      ) : showList ? (
        <View style={styles.listWrap}>
          <Animated.ScrollView
            ref={scrollableRef}
            contentContainerStyle={styles.listContent}
            keyboardShouldPersistTaps="handled"
            showsVerticalScrollIndicator={false}
            style={styles.listFlex}
          >
            <View style={styles.listHead}>
              {alerts}
              <View style={styles.listMeta}>
                <View style={styles.listMetaCopy}>
                  <Text accessibilityRole="header" style={styles.listTitle}>Perguntas</Text>
                  <Text style={styles.listHint}>
                    {activeCount} ativa{activeCount === 1 ? '' : 's'}
                    {count > activeCount ? ` · ${count - activeCount} desativada${count - activeCount === 1 ? '' : 's'}` : ''}
                  </Text>
                </View>
                {canEditForm && count > 1 ? (
                  <PrimaryButton
                    disabled={pending}
                    title={reordering ? 'Concluir ordem' : 'Reordenar'}
                    tone={reordering ? 'solid' : 'soft'}
                    onPress={() => {
                      setExpandedKey(null)
                      setReordering((current) => !current)
                    }}
                  />
                ) : null}
              </View>
              {reordering ? <Text style={styles.listHint}>Arraste pela alça ou use as setas para mover as perguntas.</Text> : null}
            </View>

            <Sortable.Grid
              activationAnimationDuration={0}
              activeItemOpacity={1}
              activeItemScale={1}
              activeItemShadowOpacity={0}
              autoScrollActivationOffset={80}
              columns={1}
              customHandle
              data={questions}
              dragActivationDelay={0}
              dragActivationFailOffset={10}
              dropAnimationDuration={100}
              enableActiveItemSnap={false}
              inactiveItemOpacity={1}
              inactiveItemScale={1}
              itemEntering={null}
              itemExiting={null}
              itemsLayoutTransitionMode="reorder"
              keyExtractor={questionKey}
              overDrag="vertical"
              overflow="visible"
              renderItem={renderSortableQuestion}
              rowGap={0}
              scrollableRef={scrollableRef}
              sortEnabled={reordering && canEditForm && !pending}
              strategy="insert"
              onDragEnd={handleDragEnd}
              onDragStart={handleDragStart}
            />

            {!reordering ? (
              <PressableScale accessibilityRole="button" style={styles.addQuestion} onPress={() => setTypeOpen(true)}>
                <Text style={styles.addQuestionText}>Adicionar pergunta</Text>
              </PressableScale>
            ) : null}
          </Animated.ScrollView>
        </View>
      ) : (
      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
        {alerts}

        {loading ? (
          <View style={styles.skeletonBlock}>
            <Skeleton height={18} width={140} />
            <Skeleton height={52} radius={16} style={styles.gap} />
            <Skeleton height={52} radius={16} style={styles.gap} />
            <Skeleton height={120} radius={16} style={styles.gap} />
          </View>
        ) : null}

        {!loading && tab === 'modelo' ? (
          <FadeIn style={styles.stack}>
            <View style={styles.block}>
              <Text style={styles.blockTitle}>Dados do modelo</Text>
              <Field icon={Type} label="Nome" maxLength={255} placeholder="Ex: Checklist de admissão" value={name} variant="fill" onChangeText={setName} />
              <Choice
                label="Apresentação"
                title="Apresentação do formulário"
                value={presentation}
                variant="fill"
                options={[
                  { value: 'standard', label: 'PADRÃO' },
                  { value: 'safety_checklist', label: 'CHECKLIST DE SEGURANÇA' },
                ]}
                onChange={(value) => setPresentation(value === 'safety_checklist' ? 'safety_checklist' : 'standard')}
              />
              <Choice
                icon={Building2}
                label="Setor de referência"
                value={sectorId}
                variant="fill"
                onChange={setSectorId}
                options={[{ value: '', label: 'SEM SETOR' }, ...defaultSectors.map((sector) => ({ value: String(sector.id), label: upper(sector.name) }))]}
              />
              <ToggleRow hint="Disponível para novas avaliações" label="Ativo" value={active} onChange={setActive} />
            </View>

            <View style={styles.block}>
              <Text style={styles.blockTitle}>Identificação na avaliação</Text>
              <Text style={styles.blockHint}>Escolha os dados solicitados antes de responder. Campos atuais: {idSummary}.</Text>
              {idFields.map((field, index) => (
                <View key={field.key} style={[styles.idFieldCard, index > 0 && styles.modeRowGap]}>
                  <View style={styles.idFieldHead}>
                    <Text style={styles.modeLabel}>Campo {index + 1}</Text>
                    <PressableScale
                      accessibilityLabel="Remover campo"
                      accessibilityRole="button"
                      style={styles.optionRemove}
                      hitSlop={8}
                      onPress={() => setIdFields((current) => current.filter((item) => item.key !== field.key))}
                    >
                      <Trash2 color={colors.danger} size={16} strokeWidth={1.5} />
                    </PressableScale>
                  </View>
                  <Field
                    label="Rótulo"
                    placeholder="Ex: Leito"
                    value={field.label}
                    variant="fill"
                    onChangeText={(label) => updateIdField(field.key, { label })}
                  />
                  <Choice
                    label="Tipo"
                    value={field.input_type}
                    variant="fill"
                    onChange={(value) => updateIdField(field.key, { input_type: value as IdentificationInputType })}
                    options={IDENTIFICATION_INPUT_TYPES.map((type) => ({ value: type.value, label: type.label }))}
                  />
                  <Choice
                    label="Espelhar em"
                    value={field.maps_to ?? ''}
                    variant="fill"
                    onChange={(value) =>
                      updateIdField(field.key, {
                        maps_to: (value || null) as IdentificationFieldDef['maps_to'],
                        options_source: value === 'sector' ? 'sectors' : field.options_source,
                      })
                    }
                    options={MAPS_OPTIONS}
                  />
                  <ToggleRow hint="Exigir preenchimento para salvar" label="Obrigatório" value={field.required} onChange={(required) => updateIdField(field.key, { required })} />
                  {field.input_type === 'select' && field.options_source !== 'sectors' && field.maps_to !== 'sector' ? (
                    <Field
                      label="Opções (uma por linha: valor|rótulo)"
                      multiline
                      placeholder={'1|Manhã\n2|Tarde'}
                      value={(field.options ?? []).map((option) => `${option.value}|${option.label}`).join('\n')}
                      variant="fill"
                      onChangeText={(text) =>
                        updateIdField(field.key, {
                          options: text
                            .split('\n')
                            .map((line) => line.trim())
                            .filter(Boolean)
                            .map((line) => {
                              const [value, ...rest] = line.split('|')
                              const label = rest.join('|').trim() || value.trim()
                              return { value: value.trim(), label }
                            }),
                          options_source: 'static',
                        })
                      }
                    />
                  ) : null}
                </View>
              ))}
              <PressableScale
                scaleTo={0.98}
                style={styles.addIdField}
                onPress={() => setIdFields((current) => [...current, blankIdentificationField()])}
              >
                <Plus color={colors.navy} size={16} strokeWidth={2.4} />
                <Text style={styles.addIdFieldText}>Adicionar campo</Text>
              </PressableScale>
              {idFields.some((field) => field.maps_to === 'sector' || field.options_source === 'sectors') ? (
                <PressableScale scaleTo={0.985} style={styles.allowed} onPress={() => setSectorsOpen(true)}>
                  <Building2 color={colors.navy} size={16} strokeWidth={1.5} />
                  <View style={styles.allowedCopy}>
                    <Text style={styles.allowedLabel}>Setores na avaliação</Text>
                    <Text numberOfLines={2} style={styles.allowedValue}>
                      {allowedSummary}
                    </Text>
                  </View>
                  {allowedIds.length ? <Text style={styles.allowedCount}>{allowedIds.length}</Text> : null}
                  <ChevronRight color={colors.faint} size={16} strokeWidth={1.5} />
                </PressableScale>
              ) : null}
            </View>

            <PressableScale accessibilityRole="button" style={styles.jump} onPress={() => setTab('perguntas')}>
              <Text style={styles.jumpText}>Editar perguntas</Text>
            </PressableScale>
          </FadeIn>
        ) : null}

        {!loading && tab === 'regras' ? (
          <FadeIn style={styles.stack}>
            {!editing ? (
              <View style={styles.block}>
                <Text style={styles.blockTitle}>Regras por setor</Text>
                <Text style={styles.blockHint}>Salve o formulário primeiro para definir quando cada pergunta aparece.</Text>
              </View>
            ) : (
              <>
                <View style={styles.block}>
                  <Text accessibilityRole="header" style={styles.blockTitle}>Visibilidade por setor</Text>
                  <Text style={styles.blockHint}>Escolha em quais setores cada conjunto de perguntas aparece.</Text>
                </View>
                {rules.map((rule, index) => (
                  <RuleCard
                    key={rule.key}
                    index={index}
                    open={expandedRuleKey === rule.key}
                    questions={questions}
                    rule={rule}
                    sectors={sectors}
                    onRemove={() => {
                      setRules((current) => current.filter((item) => item.key !== rule.key))
                      setExpandedRuleKey(null)
                    }}
                    onToggle={() => setExpandedRuleKey((current) => (current === rule.key ? null : rule.key))}
                    onUpdate={(patch) => setRules((current) => current.map((item) => (item.key === rule.key ? { ...item, ...patch } : item)))}
                  />
                ))}
                <PressableScale
                  scaleTo={0.98}
                  style={styles.addQuestion}
                  onPress={() => {
                    const next = blankRule()
                    setRules((current) => [...current, next])
                    setExpandedRuleKey(next.key)
                  }}
                >
                  <Plus color={colors.navy} size={18} strokeWidth={1.5} />
                  <Text style={styles.addQuestionText}>Adicionar regra</Text>
                </PressableScale>
              </>
            )}
          </FadeIn>
        ) : null}

      </ScrollView>
      )}

      {canEditForm ? (
        <FooterBar>
          <PrimaryButton
            disabled={pending || loading}
            icon={Save}
            loading={pending}
            size="lg"
            title={pending ? 'Salvando…' : 'Salvar formulário'}
            tone="solid"
            onPress={() => void save()}
          />
        </FooterBar>
      ) : null}

      <SectorAvailabilitySheet
        allowedIds={allowedIds}
        open={sectorsOpen}
        sectors={sectors}
        onClear={() => setAllowedIds([])}
        onClose={() => setSectorsOpen(false)}
        onToggle={toggleAllowed}
      />

      <Sheet open={typeOpen} title="Tipo da pergunta" onClose={() => setTypeOpen(false)}>
        <Text style={styles.sheetHint}>Escolha o tipo. Você edita o texto e as opções em seguida.</Text>
        {INPUT_TYPES.map((type) => (
          <PressableScale accessibilityRole="button" accessibilityLabel={`Adicionar pergunta: ${type.label}`} key={type.value} style={styles.typePick} onPress={() => addQuestion(type.value)}>
            <View style={styles.typePickIcon}>
              <Plus color={colors.navy} size={16} strokeWidth={2.4} />
            </View>
            <Text style={styles.typePickText}>{type.label}</Text>
            <ChevronRight color={colors.faint} size={16} strokeWidth={1.5} />
          </PressableScale>
        ))}
      </Sheet>
    </View>
  )
}

function RuleCard({
  rule,
  index,
  open,
  sectors,
  questions,
  onToggle,
  onUpdate,
  onRemove,
}: {
  rule: DraftRule
  index: number
  open: boolean
  sectors: Sector[]
  questions: DraftQuestion[]
  onToggle: () => void
  onUpdate: (patch: Partial<DraftRule>) => void
  onRemove: () => void
}) {
  const [sectorsOpen, setSectorsOpen] = useState(false)
  const [questionsOpen, setQuestionsOpen] = useState(false)
  const savedQuestions = useMemo(
    () => questions.filter((question) => typeof question.id === 'number' && question.active !== false) as (DraftQuestion & { id: number })[],
    [questions],
  )
  const sectorNames = useMemo(
    () => sectors.filter((sector) => rule.sectorIds.includes(sector.id)).map((sector) => upper(sector.name)),
    [sectors, rule.sectorIds],
  )
  const summary = rule.pattern?.trim()
    ? `Centro Cirúrgico · ${rule.questionIds.length} pergunta${rule.questionIds.length === 1 ? '' : 's'}`
    : `${sectorNames.length ? sectorNames.slice(0, 2).join(' · ') : 'Sem setor'}${sectorNames.length > 2 ? ` +${sectorNames.length - 2}` : ''} · ${rule.questionIds.length} pergunta${rule.questionIds.length === 1 ? '' : 's'}`

  const toggleSector = useCallback(
    (id: number) => {
      onUpdate({
        pattern: null,
        sectorIds: rule.sectorIds.includes(id) ? rule.sectorIds.filter((item) => item !== id) : [...rule.sectorIds, id],
      })
    },
    [onUpdate, rule.sectorIds],
  )

  const toggleQuestion = useCallback(
    (id: number) => {
      onUpdate({
        questionIds: rule.questionIds.includes(id) ? rule.questionIds.filter((item) => item !== id) : [...rule.questionIds, id],
      })
    },
    [onUpdate, rule.questionIds],
  )

  const toggleQuestionGroup = useCallback(
    (ids: number[], select: boolean) => {
      if (select) {
        onUpdate({ questionIds: [...new Set([...rule.questionIds, ...ids])] })
        return
      }
      const drop = new Set(ids)
      onUpdate({ questionIds: rule.questionIds.filter((id) => !drop.has(id)) })
    },
    [onUpdate, rule.questionIds],
  )

  return (
    <View style={styles.block}>
      <Pressable accessibilityRole="button" accessibilityState={{ expanded: open }} style={({ pressed }) => [styles.ruleHead, pressed && styles.questionSummaryPressed]} onPress={onToggle}>
        <View style={styles.ruleHeadCopy}>
          <Text style={styles.modeLabel}>
            Regra {index + 1} · {rule.effect === 'show_only' ? 'Mostrar só' : 'Esconder'}
          </Text>
          <Text numberOfLines={2} style={styles.ruleSummary}>
            {rule.name.trim() || summary}
          </Text>
          {rule.name.trim() ? (
            <Text numberOfLines={1} style={styles.blockHint}>
              {summary}
            </Text>
          ) : null}
        </View>
        {open ? <ChevronUp color={colors.faint} size={18} strokeWidth={1.5} /> : <ChevronDown color={colors.faint} size={18} strokeWidth={1.5} />}
      </Pressable>

      {open ? (
        <View style={styles.ruleBody}>
          <Field
            label="Nome"
            placeholder="Ex: Centro Cirúrgico"
            value={rule.name}
            variant="fill"
            onChangeText={(name) => onUpdate({ name })}
          />
          <Choice
            label="Efeito"
            value={rule.effect}
            variant="fill"
            onChange={(value) => onUpdate({ effect: value as VisibilityEffect })}
            options={EFFECT_OPTIONS}
          />
          <View style={styles.ruleSection}>
            <Text style={styles.modeLabel}>Quando o setor for</Text>
            {rule.pattern?.trim() ? (
              <Text style={styles.blockHint}>Qualquer setor com “Centro Cirúrgico” no nome.</Text>
            ) : (
              <PressableScale scaleTo={0.985} style={styles.allowed} onPress={() => setSectorsOpen(true)}>
                <Building2 color={colors.navy} size={16} strokeWidth={1.5} />
                <View style={styles.allowedCopy}>
                  <Text style={styles.allowedLabel}>Setores da regra</Text>
                  <Text numberOfLines={2} style={styles.allowedValue}>
                    {sectorNames.length ? sectorNames.join(' · ') : 'Toque para escolher'}
                  </Text>
                </View>
                {rule.sectorIds.length ? <Text style={styles.allowedCount}>{rule.sectorIds.length}</Text> : null}
                <ChevronRight color={colors.faint} size={16} strokeWidth={1.5} />
              </PressableScale>
            )}
          </View>
          <View style={styles.ruleSection}>
            <Text style={styles.modeLabel}>{rule.effect === 'show_only' ? 'Perguntas que ficam' : 'Perguntas que somem'}</Text>
            {savedQuestions.length === 0 ? (
              <Text style={styles.blockHint}>As perguntas precisam estar salvas para entrar na regra.</Text>
            ) : (
              <PressableScale scaleTo={0.985} style={styles.allowed} onPress={() => setQuestionsOpen(true)}>
                <ListTodo color={colors.navy} size={16} strokeWidth={1.5} />
                <View style={styles.allowedCopy}>
                  <Text style={styles.allowedLabel}>Perguntas da regra</Text>
                  <Text numberOfLines={2} style={styles.allowedValue}>
                    {rule.questionIds.length
                      ? `${rule.questionIds.length} selecionada${rule.questionIds.length === 1 ? '' : 's'}`
                      : 'Toque para escolher'}
                  </Text>
                </View>
                {rule.questionIds.length ? <Text style={styles.allowedCount}>{rule.questionIds.length}</Text> : null}
                <ChevronRight color={colors.faint} size={16} strokeWidth={1.5} />
              </PressableScale>
            )}
          </View>
          <PressableScale style={styles.ruleRemove} onPress={onRemove}>
            <Trash2 color={colors.danger} size={16} strokeWidth={1.5} />
            <Text style={styles.ruleRemoveText}>Remover regra</Text>
          </PressableScale>
        </View>
      ) : null}

      <SectorAvailabilitySheet
        allowedIds={rule.sectorIds}
        open={sectorsOpen}
        sectors={sectors}
        title="Setores da regra"
        hint="A regra vale quando a avaliação estiver em um destes setores."
        clearLabel="Nenhum setor"
        doneLabel={(count) => (count ? `Usar ${count} setor${count === 1 ? '' : 'es'}` : 'Fechar')}
        onClear={() => onUpdate({ pattern: null, sectorIds: [] })}
        onClose={() => setSectorsOpen(false)}
        onToggle={toggleSector}
      />

      <RuleQuestionSheet
        open={questionsOpen}
        questions={savedQuestions}
        selectedIds={rule.questionIds}
        onClose={() => setQuestionsOpen(false)}
        onToggle={toggleQuestion}
        onToggleGroup={toggleQuestionGroup}
      />
    </View>
  )
}

type RuleQuestionListRow =
  | { type: 'header'; key: string; title: string; ids: number[]; gate?: boolean }
  | { type: 'question'; key: string; id: number; text: string }

const RuleQuestionRow = memo(function RuleQuestionRow({
  id,
  text,
  selected,
  onToggle,
}: {
  id: number
  text: string
  selected: boolean
  onToggle: (id: number) => void
}) {
  return (
    <Pressable
      accessibilityRole="checkbox"
      accessibilityState={{ checked: selected }}
      style={({ pressed }) => [styles.sectorRow, pressed && styles.sectorRowPressed]}
      onPress={() => onToggle(id)}
    >
      <View style={[styles.checkBox, selected && styles.checkBoxOn]}>{selected ? <Check color={colors.white} size={12} strokeWidth={3} /> : null}</View>
      <Text style={[styles.sectorName, selected && styles.sectorNameOn]}>{text}</Text>
    </Pressable>
  )
})

const RuleGroupHeader = memo(function RuleGroupHeader({
  title,
  ids,
  selectedCount,
  gate,
  onToggleGroup,
}: {
  title: string
  ids: number[]
  selectedCount: number
  gate?: boolean
  onToggleGroup: (ids: number[], select: boolean) => void
}) {
  const allOn = selectedCount === ids.length && ids.length > 0
  const childCount = gate ? Math.max(0, ids.length - 1) : ids.length
  return (
    <Pressable
      accessibilityRole="checkbox"
      accessibilityState={{ checked: allOn }}
      style={({ pressed }) => [styles.ruleGroupHeader, pressed && styles.sectorRowPressed]}
      onPress={() => onToggleGroup(ids, !allOn)}
    >
      <View style={[styles.checkBox, allOn && styles.checkBoxOn]}>{allOn ? <Check color={colors.white} size={12} strokeWidth={3} /> : null}</View>
      <View style={styles.ruleQuestionCopy}>
        <View style={styles.ruleGroupTitleRow}>
          <Text style={styles.ruleGroupTitle}>{title}</Text>
          {gate ? (
            <View style={styles.ruleGateBadge}>
              <Text style={styles.ruleGateBadgeText}>Check</Text>
            </View>
          ) : null}
        </View>
        <Text style={styles.ruleGroupMeta}>
          {gate
            ? `${selectedCount}/${ids.length} · portão + ${childCount} pergunta${childCount === 1 ? '' : 's'} · toque para ${allOn ? 'limpar' : 'marcar'}`
            : `${selectedCount}/${ids.length} · toque para ${allOn ? 'limpar' : 'marcar'} o grupo`}
        </Text>
      </View>
    </Pressable>
  )
})

function RuleQuestionSheet({
  open,
  questions,
  selectedIds,
  onClose,
  onToggle,
  onToggleGroup,
}: {
  open: boolean
  questions: (DraftQuestion & { id: number })[]
  selectedIds: number[]
  onClose: () => void
  onToggle: (id: number) => void
  onToggleGroup: (ids: number[], select: boolean) => void
}) {
  const [query, setQuery] = useState('')
  const [sheetOpen, setSheetOpen] = useState(open)
  if (open !== sheetOpen) {
    setSheetOpen(open)
    if (!open) setQuery('')
  }
  const selected = useMemo(() => new Set(selectedIds), [selectedIds])
  const rows = useMemo(() => {
    const term = query.trim().toLocaleLowerCase('pt-BR')
    const filtered = term
      ? questions.filter((question) => {
          const hay = `${question.group_name ?? ''} ${question.text}`.toLocaleLowerCase('pt-BR')
          return hay.includes(term)
        })
      : questions

    const groups = new Map<string, { title: string; items: (DraftQuestion & { id: number })[] }>()
    for (const question of filtered) {
      const title = groupLabelOf(question) || 'Geral'
      const key = title.toLocaleLowerCase('pt-BR')
      const bucket = groups.get(key) ?? { title, items: [] }
      bucket.items.push(question)
      groups.set(key, bucket)
    }

    // Meta 1→2→… (natural); outros grupos depois. Ignora position legado fora de ordem.
    const ordered = [...groups.entries()].sort((a, b) => compareGroupLabels(a[1].title, b[1].title))

    const list: RuleQuestionListRow[] = []
    for (const [key, group] of ordered) {
      const gate = group.items.find((item) => isRiskGate(item))
      const children = gate ? group.items.filter((item) => item.id !== gate.id) : group.items
      const title = gate
        ? gate.text.trim() || groupLabelOf(gate) || group.title
        : group.title
      list.push({
        type: 'header',
        key: `h-${key}`,
        title,
        ids: [...new Set(group.items.map((item) => item.id))],
        gate: Boolean(gate),
      })
      for (const question of children) {
        list.push({ type: 'question', key: `q-${question.id}`, id: question.id, text: question.text })
      }
    }
    return list
  }, [query, questions])

  return (
    <Sheet open={open} scroll={false} title="Perguntas da regra" onClose={onClose}>
      <Text style={styles.sheetHint}>Separadas por grupo. Em riscos, o check fica no título e as perguntas embaixo.</Text>
      <View style={styles.sheetSearch}>
        <Field accessibilityLabel="Buscar pergunta ou grupo" icon={Search} placeholder="Buscar pergunta ou grupo" value={query} variant="fill" onChangeText={setQuery} />
      </View>
      <FlatList
        style={styles.sectorList}
        data={rows}
        extraData={selected}
        initialNumToRender={16}
        keyboardShouldPersistTaps="handled"
        keyExtractor={(item) => item.key}
        maxToRenderPerBatch={12}
        removeClippedSubviews
        windowSize={7}
        ListEmptyComponent={<Text style={styles.sheetEmpty}>Nenhuma pergunta encontrada.</Text>}
        renderItem={({ item }) =>
          item.type === 'header' ? (
            <RuleGroupHeader
              gate={item.gate}
              ids={item.ids}
              selectedCount={item.ids.reduce((count, id) => count + (selected.has(id) ? 1 : 0), 0)}
              title={item.title}
              onToggleGroup={onToggleGroup}
            />
          ) : (
            <RuleQuestionRow id={item.id} selected={selected.has(item.id)} text={item.text} onToggle={onToggle} />
          )
        }
      />
      <PrimaryButton
        style={styles.sheetDone}
        title={selectedIds.length ? `${selectedIds.length} selecionada${selectedIds.length === 1 ? '' : 's'}` : 'Fechar'}
        onPress={onClose}
      />
    </Sheet>
  )
}


function SectorAvailabilitySheet({
  open,
  sectors,
  allowedIds,
  onClose,
  onToggle,
  onClear,
  title = 'Setores disponíveis',
  hint = 'Na avaliação, o campo Setor mostra só os marcados. Nenhum marcado libera todos.',
  clearLabel = 'Todos os setores',
  doneLabel,
}: {
  open: boolean
  sectors: Sector[]
  allowedIds: number[]
  onClose: () => void
  onToggle: (id: number) => void
  onClear: () => void
  title?: string
  hint?: string
  clearLabel?: string
  doneLabel?: (count: number) => string
}) {
  const [query, setQuery] = useState('')
  const [sheetOpen, setSheetOpen] = useState(open)
  if (open !== sheetOpen) {
    setSheetOpen(open)
    if (!open) setQuery('')
  }
  const matches = useMemo(() => {
    const term = query.trim().toLocaleLowerCase('pt-BR')
    if (!term) return sectors
    return sectors.filter((sector) => sector.name.toLocaleLowerCase('pt-BR').includes(term))
  }, [query, sectors])
  const selected = useMemo(() => new Set(allowedIds), [allowedIds])
  const done = doneLabel?.(allowedIds.length) ?? (allowedIds.length ? `Usar ${allowedIds.length} setor${allowedIds.length === 1 ? '' : 'es'}` : 'Liberar todos')
  return (
    <Sheet open={open} scroll={false} title={title} onClose={onClose}>
      <Text style={styles.sheetHint}>{hint}</Text>
      <View style={styles.sheetSearch}>
        <Field accessibilityLabel="Buscar setor" icon={Search} placeholder="Buscar setor" value={query} variant="fill" onChangeText={setQuery} />
      </View>
      <Pressable style={({ pressed }) => [styles.sectorRow, pressed && styles.sectorRowPressed]} onPress={onClear}>
        <View style={[styles.checkBox, allowedIds.length === 0 && styles.checkBoxOn]}>
          {allowedIds.length === 0 ? <Check color={colors.white} size={12} strokeWidth={3} /> : null}
        </View>
        <Text style={[styles.sectorName, allowedIds.length === 0 && styles.sectorNameOn]}>{clearLabel}</Text>
      </Pressable>
      <FlatList
        style={styles.sectorList}
        data={matches}
        extraData={selected}
        keyboardShouldPersistTaps="handled"
        keyExtractor={(sector) => String(sector.id)}
        initialNumToRender={16}
        windowSize={7}
        ListEmptyComponent={<Text style={styles.sheetEmpty}>Nenhum setor encontrado.</Text>}
        renderItem={({ item }) => {
          const on = selected.has(item.id)
          return (
            <Pressable
              accessibilityRole="checkbox"
              accessibilityState={{ checked: on }}
              style={({ pressed }) => [styles.sectorRow, pressed && styles.sectorRowPressed]}
              onPress={() => onToggle(item.id)}
            >
              <View style={[styles.checkBox, on && styles.checkBoxOn]}>{on ? <Check color={colors.white} size={12} strokeWidth={3} /> : null}</View>
              <Text style={[styles.sectorName, on && styles.sectorNameOn]}>{upper(item.name)}</Text>
            </Pressable>
          )
        }}
      />
      <PrimaryButton style={styles.sheetDone} title={done} onPress={onClose} />
    </Sheet>
  )
}

function questionKey(question: DraftQuestion): string {
  return question.key
}

const EMPTY_GROUP_OPTIONS: { value: string; label: string }[] = []

const QuestionRow = memo(function QuestionRow({
  question,
  index,
  count,
  activeCount,
  open,
  reordering,
  showGroup,
  showIndicator,
  showRiskParent,
  groupLabel,
  gate,
  groupNames,
  onToggle,
  onUpdate,
  onMove,
  onSetActive,
  onSetGroup,
  onSetGroupType,
}: {
  question: DraftQuestion
  index: number
  count: number
  activeCount: number
  open: boolean
  reordering: boolean
  showGroup: boolean
  showIndicator: boolean
  showRiskParent: boolean
  groupLabel: string
  gate: boolean
  groupNames: string[]
  onToggle: (key: string) => void
  onUpdate: (key: string, patch: Partial<DraftQuestion>) => void
  onMove: (key: string, direction: -1 | 1) => void
  onSetActive: (key: string, active: boolean) => void
  onSetGroup: (key: string, groupName: string | null) => void
  onSetGroupType: (key: string, groupType: QuestionGroupType) => void
}) {
  const key = question.key
  const inactive = question.active === false
  const indicatorAvailable = showIndicator && (question.input_type === 'radio' || question.input_type === 'select')
  const risk = question.group_type === 'risk'
  const [creatingGroup, setCreatingGroup] = useState(false)
  const [newGroupName, setNewGroupName] = useState('')
  const groupOptions = useMemo(
    () => (open ? groupChoiceOptions(groupNames, question.group_name) : EMPTY_GROUP_OPTIONS),
    [groupNames, open, question.group_name],
  )

  const [editorOpen, setEditorOpen] = useState(open)
  if (open !== editorOpen) {
    setEditorOpen(open)
    if (!open) {
      setCreatingGroup(false)
      setNewGroupName('')
    }
  }

  function applyNewGroup() {
    const name = newGroupName.trim()
    if (!name) {
      setCreatingGroup(false)
      setNewGroupName('')
      return
    }
    onSetGroup(key, name)
    setCreatingGroup(false)
    setNewGroupName('')
  }

  return (
    <View style={styles.row}>
      {showRiskParent ? (
        <View style={styles.riskSection}>
          <ShieldAlert color={colors.navy} size={15} strokeWidth={1.5} />
          <View style={styles.riskSectionCopy}>
            <Text style={styles.riskSectionTitle}>Gerenciamento de Riscos</Text>
            <Text style={styles.riskSectionHint}>Cada risco tem um portão; as perguntas só entram na avaliação se o risco estiver marcado.</Text>
          </View>
        </View>
      ) : null}
      {showGroup ? (
        <View style={[styles.groupBand, risk && styles.riskGroupBand]}>
          {risk ? <ShieldAlert color={colors.navy} size={13} strokeWidth={1.5} /> : <FolderOpen color={colors.muted} size={13} strokeWidth={1.5} />}
          <Text style={[styles.groupBandText, risk && styles.riskGroupBandText]}>{groupLabel || 'Grupo'}</Text>
        </View>
      ) : null}
      <View style={[styles.question, open && styles.questionOpen, inactive && styles.questionInactive, risk && !gate && styles.riskChildQuestion]}>
        <View style={styles.questionSummary}>
          {reordering ? <Sortable.Handle mode="draggable">
            <View
              accessibilityHint="Arraste para cima ou para baixo"
              accessibilityLabel={`Arrastar pergunta ${index + 1}`}
              accessibilityRole="button"
              style={styles.dragHandle}
            >
              <GripVertical color={colors.muted} size={20} strokeWidth={1.5} />
            </View>
          </Sortable.Handle> : null}
          <Pressable
            accessibilityRole="button"
            accessibilityState={{ expanded: open }}
            disabled={reordering}
            style={({ pressed }) => [styles.questionSummaryMain, pressed && styles.questionSummaryPressed]}
            onPress={() => onToggle(key)}
          >
            <View style={[styles.number, inactive && styles.numberInactive, gate && styles.numberGate]}>
              {gate ? <ShieldAlert color={colors.navy} size={14} strokeWidth={1.5} /> : (
                <Text style={[styles.numberText, inactive && styles.numberTextInactive]}>{index + 1}</Text>
              )}
            </View>
            <QuestionIcon size={28} uri={question.icon_url} />
            <View style={styles.summaryCopy}>
              <Text style={[styles.summaryTitle, inactive && styles.summaryTitleInactive]}>
                {question.text.trim() || 'Pergunta sem texto'}
              </Text>
              <Text numberOfLines={1} style={styles.summaryMeta}>
                {[
                  gate ? 'Portão de risco' : null,
                  inactive ? 'Desativada' : null,
                  !gate ? typeLabel(question.input_type) : null,
                  question.required ? 'Obrigatória' : 'Opcional',
                  groupLabel || null,
                ]
                  .filter(Boolean)
                  .join(' · ')}
              </Text>
            </View>
            {!reordering ? <View style={[styles.chevron, open && styles.chevronOpen]} /> : null}
          </Pressable>
        </View>

        {reordering ? (
          <View style={styles.reorderActions}>
            <PressableScale accessibilityRole="button" accessibilityLabel={`Mover pergunta ${index + 1} para cima`} disabled={index === 0} style={[styles.actionBtn, index === 0 && styles.disabled]} onPress={() => onMove(key, -1)}>
              <ChevronUp color={colors.navy} size={18} strokeWidth={2.4} />
            </PressableScale>
            <PressableScale accessibilityRole="button" accessibilityLabel={`Mover pergunta ${index + 1} para baixo`} disabled={index === count - 1} style={[styles.actionBtn, index === count - 1 && styles.disabled]} onPress={() => onMove(key, 1)}>
              <ChevronDown color={colors.navy} size={18} strokeWidth={2.4} />
            </PressableScale>
          </View>
        ) : null}

        {open ? (
          <View style={styles.questionBody}>
            <Field
              label="Enunciado"
              maxLength={1000}
              multiline
              placeholder="Escreva a pergunta"
              value={question.text}
              variant="fill"
              onChangeText={(text) => onUpdate(key, { text })}
            />

            <View style={styles.iconUrlRow}>
              <View style={styles.iconUrlField}>
                <Field
                  accessibilityLabel="URL do ícone da pergunta"
                  autoCapitalize="none"
                  autoCorrect={false}
                  hint="Link direto HTTP/HTTPS para PNG, JPG, WebP ou SVG."
                  keyboardType="url"
                  label="Ícone da pergunta (opcional)"
                  maxLength={2048}
                  placeholder="https://exemplo.com/icone.png"
                  value={question.icon_url}
                  variant="fill"
                  onChangeText={(icon_url) => onUpdate(key, { icon_url })}
                />
              </View>
              <QuestionIcon size={36} uri={question.icon_url} />
            </View>

            <Text accessibilityRole="header" style={styles.editorSectionTitle}>Tipo de resposta</Text>
            <View accessibilityRole="radiogroup" accessibilityLabel="Tipo de resposta" style={styles.typeTrack}>
              {INPUT_TYPES.map((type) => {
                const on = question.input_type === type.value
                return (
                  <PressableScale
                    key={type.value}
                    accessibilityRole="radio"
                    accessibilityState={{ checked: on }}
                    style={[styles.typeChip, on && styles.typeChipOn]}
                    onPress={() => onUpdate(key, { input_type: type.value })}
                  >
                    <Text style={[styles.typeChipText, on && styles.typeChipTextOn]}>{type.label}</Text>
                  </PressableScale>
                )
              })}
            </View>

            {choiceType(question.input_type) ? (
              <View style={styles.options}>
                <View style={styles.optionsHead}>
                  <Text accessibilityRole="header" style={styles.optionsTitle}>Opções de resposta</Text>
                  <View style={styles.optionsMeta}>
                    <Text style={styles.optionsMetaText}>{question.options.length}</Text>
                  </View>
                </View>
                {question.options.map((option, optionIndex) => {
                  const classification = question.optionIndicatorTones?.[optionIndex]
                  const tone = question.generatesIndicator === true ? classification ?? 'neutral' : optionTone(option)
                  const well = OPTION_WELL[tone]
                  return (
                    <View key={`${key}-${optionIndex}`} style={styles.optionRow}>
                      <View style={[styles.optionWell, { backgroundColor: well.bg }]}>
                        <Text style={[styles.optionWellText, { color: well.ink }]}>{optionIndex + 1}</Text>
                      </View>
                      <View style={styles.optionField}>
                        <Field
                          maxLength={255}
                          placeholder={optionIndex === 0 ? 'Ex.: Conforme' : optionIndex === 1 ? 'Ex.: Não conforme' : `Opção ${optionIndex + 1}`}
                          value={option}
                          variant="plain"
                          onChangeText={(text) => {
                            const options = [...question.options]
                            options[optionIndex] = text
                            onUpdate(key, { options })
                          }}
                        />
                      </View>
                      <Pressable
                        accessibilityLabel="Remover opção"
                        accessibilityRole="button"
                        disabled={question.options.length === 1}
                        hitSlop={8}
                        style={[styles.optionRemove, question.options.length === 1 && styles.disabled]}
                        onPress={() => onUpdate(key, {
                          options: question.options.filter((_, item) => item !== optionIndex),
                          optionIndicatorTones: question.optionIndicatorTones?.filter((_, item) => item !== optionIndex),
                        })}
                      >
                        <X color={colors.muted} size={16} strokeWidth={1.5} />
                      </Pressable>
                    </View>
                  )
                })}
                <PressableScale accessibilityRole="button" style={styles.addOption} onPress={() => onUpdate(key, { options: [...question.options, ''] })}>
                  <Text style={styles.addOptionText}>Adicionar opção</Text>
                </PressableScale>
              </View>
            ) : null}

            {indicatorAvailable ? (
              <View style={styles.indicatorPanel}>
                <Text accessibilityRole="header" style={styles.editorSectionTitle}>Indicador</Text>
                <Choice
                  label="Modo de cálculo"
                  options={INDICATOR_MODES}
                  title="Configuração do indicador"
                  value={question.generatesIndicator == null ? 'auto' : question.generatesIndicator ? 'yes' : 'no'}
                  onChange={(mode) => {
                    const generatesIndicator = mode === 'auto' ? null : mode === 'yes'
                    const optionIndicatorTones = generatesIndicator
                      ? question.options.map((option, index) => {
                          const existing = question.optionIndicatorTones?.[index]
                          const inferred = optionTone(option)
                          return existing ?? (inferred === 'neutral' ? null : inferred)
                        })
                      : question.optionIndicatorTones
                    onUpdate(key, { generatesIndicator, optionIndicatorTones })
                  }}
                />
                {question.generatesIndicator === true ? question.options.map((option, optionIndex) => option.trim() ? (
                  <Choice
                    key={optionIndex}
                    label={option.trim()}
                    options={INDICATOR_TONES}
                    placeholder="Selecione a classificação"
                    title="Classificação da opção"
                    value={question.optionIndicatorTones?.[optionIndex] ?? ''}
                    onChange={(value) => {
                      const selectedTone = INDICATOR_TONES.find((item) => item.value === value)?.value ?? null
                      const optionIndicatorTones = question.options.map((_, index) =>
                        index === optionIndex ? selectedTone : question.optionIndicatorTones?.[index] ?? null,
                      )
                      onUpdate(key, { optionIndicatorTones })
                    }}
                  />
                ) : null) : null}
              </View>
            ) : null}

            <Text accessibilityRole="header" style={styles.editorSectionTitle}>Organização</Text>
            <Choice
              hint="Para mudar a posição na lista, use Reordenar."
              icon={FolderOpen}
              label="Grupo"
              options={groupOptions}
              placeholder="Sem grupo"
              title="Grupo da pergunta"
              value={creatingGroup ? GROUP_NEW : question.group_name ?? GROUP_NONE}
              variant="fill"
              onChange={(value) => {
                if (value === GROUP_NEW) {
                  setCreatingGroup(true)
                  setNewGroupName('')
                  return
                }
                setCreatingGroup(false)
                setNewGroupName('')
                onSetGroup(key, value.trim() ? value : null)
              }}
            />
            <Choice
              hint="Metadado estável usado para agrupar e renderizar a avaliação."
              icon={ShieldAlert}
              label="Tipo do grupo"
              title="Classificação do grupo"
              value={question.group_type}
              variant="fill"
              options={[
                { value: 'standard', label: 'PADRÃO' },
                { value: 'risk', label: 'GRUPO DE RISCO' },
              ]}
              onChange={(value) => onSetGroupType(key, value === 'risk' ? 'risk' : 'standard')}
            />
            {creatingGroup ? (
              <Field
                autoFocus
                hint="Digite o nome e saia do campo para aplicar."
                label="Nome do novo grupo"
                maxLength={120}
                placeholder="Ex.: Meta 1"
                value={newGroupName}
                variant="fill"
                onBlur={applyNewGroup}
                onChangeText={setNewGroupName}
                onSubmitEditing={applyNewGroup}
              />
            ) : null}

            <ToggleRow label="Obrigatória" value={question.required} onChange={(required) => onUpdate(key, { required })} />

            <View style={styles.questionActions}>
              {inactive ? (
                <PressableScale accessibilityLabel="Reativar pergunta" style={styles.reactivate} onPress={() => onSetActive(key, true)}>
                  <RefreshCw color={colors.navy} size={16} strokeWidth={1.5} />
                  <Text style={styles.reactivateText}>Reativar</Text>
                </PressableScale>
              ) : (
                <PressableScale
                  accessibilityLabel="Desativar pergunta"
                  disabled={activeCount <= 1}
                  style={[styles.trash, activeCount <= 1 && styles.disabled]}
                  onPress={() => onSetActive(key, false)}
                >
                  <Trash2 color={colors.danger} size={16} strokeWidth={1.5} />
                  <Text style={styles.trashText}>Desativar</Text>
                </PressableScale>
              )}
            </View>
          </View>
        ) : null}
      </View>
    </View>
  )
})

function ToggleRow({ label, hint, value, onChange }: { label: string; hint?: string; value: boolean; onChange: (value: boolean) => void }) {
  return (
    <View style={styles.toggle}>
      <View style={styles.toggleCopy}>
        <Text style={styles.toggleLabel}>{label}</Text>
        {hint ? <Text style={styles.toggleHint}>{hint}</Text> : null}
      </View>
      <Toggle label={label} value={value} onChange={onChange} />
    </View>
  )
}

const styles = StyleSheet.create({
  tabsWrap: {
    width: '100%',
    maxWidth: 720,
    alignSelf: 'center',
    paddingHorizontal: 20,
    paddingTop: 8,
    paddingBottom: 4,
  },
  tabText: { color: colors.muted, fontFamily: font.semibold, fontSize: typography.label.fontSize },
  tabTextOn: { color: colors.navy, fontFamily: font.semibold },
  content: { width: '100%', maxWidth: 720, alignSelf: 'center', paddingHorizontal: 20, paddingTop: 12, paddingBottom: 28 },
  stack: { gap: 20 },
  listWrap: { flex: 1, width: '100%', maxWidth: 720, alignSelf: 'center' },
  listFlex: { flex: 1 },
  listContent: { paddingHorizontal: 20, paddingTop: 12, paddingBottom: 28 },
  questionsSkeleton: { gap: 8, paddingTop: 16 },
  questionSkeletonRow: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 6 },
  questionSkeletonMain: { flex: 1 },
  iconUrlRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  iconUrlField: { flex: 1, minWidth: 0 },
  listHead: { gap: 16, marginBottom: 16 },
  row: { paddingBottom: 14 },
  dragHandle: {
    width: 44,
    height: 52,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radius.md,
  },
  chevron: {
    width: 8,
    height: 8,
    marginTop: -3,
    marginHorizontal: 5,
    borderRightWidth: 2,
    borderBottomWidth: 2,
    borderColor: colors.muted,
    transform: [{ rotate: '45deg' }],
  },
  chevronOpen: { marginTop: 3, transform: [{ rotate: '-135deg' }] },
  skeletonBlock: { marginTop: 8 },
  gap: { marginTop: 12 },
  block: {
    backgroundColor: colors.white,
    borderRadius: radius.lg,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.line,
    padding: 16,
    gap: 4,
    ...shadowSoft,
  },
  blockTitle: { color: colors.ink, fontFamily: font.semibold, ...typography.section, marginBottom: 8 },
  blockHint: { color: colors.muted, fontFamily: font.regular, ...typography.secondary, marginBottom: 16 },
  ruleHead: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 48 },
  ruleHeadCopy: { flex: 1, gap: 2 },
  ruleSummary: { color: colors.ink, fontFamily: font.semibold, ...typography.body },
  ruleBody: { marginTop: 16, gap: 12 },
  ruleSection: { gap: 8 },
  chipWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  ruleChip: {
    minHeight: 48,
    justifyContent: 'center',
    borderRadius: radius.pill,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.line,
    backgroundColor: colors.fill,
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  ruleChipOn: { backgroundColor: colors.navy, borderColor: colors.navy },
  ruleChipText: { color: colors.body, fontFamily: font.semibold, fontSize: typography.meta.fontSize },
  ruleChipTextOn: { color: colors.white },
  ruleQuestion: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 8,
    paddingVertical: 12,
    paddingHorizontal: 10,
    borderRadius: radius.md,
    backgroundColor: colors.fill,
  },
  ruleQuestionOn: { backgroundColor: colors.navySoft },
  ruleQuestionCopy: { flex: 1, gap: 2 },
  ruleGroup: { color: colors.muted, fontFamily: font.semibold, fontSize: typography.micro.fontSize },
  ruleQuestionText: { color: colors.body, fontFamily: font.medium, ...typography.secondary },
  ruleRemove: { flexDirection: 'row', alignItems: 'center', gap: 8, alignSelf: 'flex-start', minHeight: 48, paddingVertical: 12 },
  ruleRemoveText: { color: colors.danger, fontFamily: font.semibold, fontSize: typography.meta.fontSize },
  ruleGroupHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingVertical: 12,
    paddingHorizontal: 4,
    marginTop: 6,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.lineSoft,
  },
  ruleGroupTitleRow: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 8 },
  ruleGroupTitle: { flexShrink: 1, color: colors.ink, fontFamily: font.semibold, fontSize: typography.meta.fontSize },
  ruleGateBadge: {
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 999,
    backgroundColor: colors.navySoft,
  },
  ruleGateBadgeText: { color: colors.navy, fontFamily: font.semibold, fontSize: typography.micro.fontSize, letterSpacing: 0.2 },
  ruleGroupMeta: { color: colors.muted, fontFamily: font.medium, fontSize: typography.micro.fontSize, marginTop: 2 },
  modeRow: { gap: 8 },
  modeRowGap: { marginTop: 16 },
  modeLabel: { color: colors.ink, fontFamily: font.semibold, fontSize: typography.meta.fontSize },
  modeText: { color: colors.muted, fontFamily: font.semibold, fontSize: typography.meta.fontSize },
  modeTextOn: { color: colors.navy, fontFamily: font.semibold },
  idFieldCard: {
    gap: 8,
    padding: 12,
    borderRadius: radius.md,
    backgroundColor: colors.fill,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.lineSoft,
  },
  idFieldHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 2 },
  addIdField: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    minHeight: 48,
    marginTop: 12,
    borderRadius: radius.md,
    borderWidth: 1.5,
    borderStyle: 'dashed',
    borderColor: colors.line,
    backgroundColor: colors.white,
  },
  addIdFieldText: { color: colors.navy, fontFamily: font.semibold, fontSize: typography.meta.fontSize },
  jump: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
    minHeight: 44,
  },
  jumpText: { color: colors.navy, fontFamily: font.semibold, fontSize: typography.label.fontSize },
  listMeta: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  listMetaCopy: { flex: 1, minWidth: 0 },
  listTitle: { color: colors.ink, fontFamily: font.semibold, fontSize: typography.itemTitle.fontSize },
  listHint: { color: colors.muted, fontFamily: font.medium, fontSize: typography.meta.fontSize, marginTop: 4 },
  riskSection: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 8,
    marginTop: 8,
    marginBottom: 12,
    paddingVertical: 12,
    paddingHorizontal: 16,
    borderRadius: radius.lg,
    backgroundColor: colors.navyMist,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.navySoft,
  },
  riskSectionCopy: { flex: 1, minWidth: 0, gap: 2 },
  riskSectionTitle: { color: colors.navy, fontFamily: font.semibold, fontSize: typography.label.fontSize },
  riskSectionHint: { color: colors.muted, fontFamily: font.medium, ...typography.meta },
  groupBand: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginTop: 4,
    marginBottom: 8,
    marginLeft: 2,
  },
  riskGroupBand: { marginLeft: 10 },
  groupBandText: { color: colors.muted, fontFamily: font.semibold, fontSize: typography.meta.fontSize },
  riskGroupBandText: { color: colors.navy, fontFamily: font.semibold, fontSize: typography.meta.fontSize },
  question: {
    backgroundColor: colors.white,
    borderRadius: radius.lg,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.line,
    marginBottom: 10,
    overflow: 'hidden',
    ...shadowSoft,
  },
  questionOpen: { borderColor: colors.navy },
  questionInactive: { backgroundColor: colors.fill },
  numberInactive: { backgroundColor: colors.lineSoft },
  numberTextInactive: { color: colors.muted },
  summaryTitleInactive: { color: colors.muted },
  reactivate: { flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 48, paddingHorizontal: 12, paddingVertical: 12 },
  reactivateText: { color: colors.navy, fontFamily: font.semibold, fontSize: typography.meta.fontSize },
  questionSummary: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingLeft: 12,
    paddingRight: 14,
    paddingVertical: 12,
  },
  questionSummaryMain: {
    flex: 1,
    minWidth: 0,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 4,
  },
  questionSummaryPressed: { opacity: 0.72 },
  number: {
    width: 28,
    height: 28,
    borderRadius: 10,
    backgroundColor: colors.navySoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  numberGate: { backgroundColor: colors.navyMist },
  numberText: { color: colors.navy, fontFamily: font.semibold, fontSize: typography.meta.fontSize },
  riskChildQuestion: { marginLeft: 10 },
  summaryCopy: { flex: 1, minWidth: 0 },
  summaryTitle: { color: colors.ink, fontFamily: font.semibold, ...typography.itemTitle },
  summaryMeta: { color: colors.muted, fontFamily: font.medium, ...typography.meta, marginTop: 4 },
  questionBody: {
    paddingHorizontal: 16,
    paddingTop: 12,
    paddingBottom: 14,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.line,
    gap: 4,
  },
  editorSectionTitle: { color: colors.navy, fontFamily: font.semibold, ...typography.itemTitle, marginTop: 6, marginBottom: 6 },
  indicatorPanel: { backgroundColor: colors.navyMist, borderColor: colors.line, borderWidth: 1, borderRadius: radius.md, paddingHorizontal: 12, paddingTop: 6, marginVertical: 6 },
  typeTrack: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginBottom: 8,
    padding: 4,
    borderRadius: radius.lg,
    backgroundColor: colors.fill,
  },
  typeChip: {
    minHeight: 48,
    justifyContent: 'center',
    borderRadius: radius.md,
    backgroundColor: 'transparent',
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: 'transparent',
    paddingHorizontal: 12,
    paddingVertical: 12,
  },
  typeChipOn: { backgroundColor: colors.white, borderColor: colors.line, ...shadowSoft },
  typeChipText: { color: colors.body, fontFamily: font.semibold, fontSize: typography.meta.fontSize },
  typeChipTextOn: { color: colors.navy, fontFamily: font.semibold },
  options: { backgroundColor: colors.navyMist, borderRadius: radius.lg, padding: 12, marginTop: 4, marginBottom: 8, gap: 8 },
  optionsHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 2 },
  optionsTitle: { color: colors.ink, fontFamily: font.semibold, fontSize: typography.label.fontSize },
  optionsMeta: {
    minWidth: 22,
    height: 22,
    borderRadius: 11,
    paddingHorizontal: 6,
    backgroundColor: colors.white,
    alignItems: 'center',
    justifyContent: 'center',
  },
  optionsMetaText: { color: colors.navy, fontFamily: font.semibold, fontSize: typography.meta.fontSize },
  optionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: colors.white,
    borderRadius: radius.md,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.line,
    paddingLeft: 8,
    paddingRight: 4,
    paddingVertical: 2,
  },
  optionWell: {
    width: 28,
    height: 28,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  optionWellText: { fontFamily: font.semibold, fontSize: typography.meta.fontSize },
  optionField: { flex: 1 },
  optionRemove: { width: 48, height: 48, alignItems: 'center', justifyContent: 'center' },
  addOption: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    minHeight: 48,
    borderRadius: radius.md,
    borderWidth: 1.5,
    borderStyle: 'dashed',
    borderColor: colors.line,
    backgroundColor: colors.white,
    marginTop: 2,
  },
  addOptionText: { color: colors.navy, fontFamily: font.semibold, fontSize: typography.label.fontSize },
  reorderActions: { flexDirection: 'row', justifyContent: 'flex-end', gap: 8, paddingHorizontal: 12, paddingBottom: 10 },
  questionActions: { flexDirection: 'row', justifyContent: 'flex-end', gap: 8, marginTop: 10 },
  actionBtn: {
    width: 48,
    height: 48,
    borderRadius: 12,
    backgroundColor: colors.fill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  trash: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    minHeight: 48,
    borderRadius: 12,
    backgroundColor: colors.dangerSoft,
    paddingHorizontal: 12,
  },
  trashText: { color: colors.danger, fontFamily: font.semibold, fontSize: typography.meta.fontSize },
  disabled: { opacity: 0.35 },
  toggle: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingTop: 8, paddingBottom: 2 },
  toggleCopy: { flex: 1 },
  toggleLabel: { color: colors.ink, fontFamily: font.semibold, ...typography.body },
  toggleHint: { color: colors.muted, fontFamily: font.regular, ...typography.secondary, marginTop: 4 },
  addQuestion: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    minHeight: 52,
    borderRadius: radius.lg,
    borderWidth: 1.5,
    borderStyle: 'dashed',
    borderColor: colors.line,
    backgroundColor: colors.white,
    marginTop: 4,
  },
  addQuestionText: { color: colors.navy, fontFamily: font.semibold, fontSize: typography.label.fontSize },
  allowed: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: colors.navyMist,
    borderRadius: radius.lg,
    paddingHorizontal: 16,
    paddingVertical: 12,
    marginTop: 4,
  },
  allowedCopy: { flex: 1 },
  allowedLabel: { color: colors.muted, fontFamily: font.medium, ...typography.meta },
  allowedValue: { color: colors.navy, fontFamily: font.semibold, ...typography.secondary, marginTop: 4 },
  allowedCount: {
    color: colors.white,
    backgroundColor: colors.navy,
    fontFamily: font.semibold,
    fontSize: typography.micro.fontSize,
    minWidth: 22,
    textAlign: 'center',
    paddingHorizontal: 6,
    paddingVertical: 3,
    borderRadius: 999,
    overflow: 'hidden',
  },
  sheetHint: { color: colors.muted, fontFamily: font.medium, ...typography.meta, paddingHorizontal: 12, marginBottom: 12 },
  sheetSearch: { paddingHorizontal: 4 },
  sectorList: { flex: 1 },
  sectorRow: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 56, paddingVertical: 14, paddingHorizontal: 12, borderRadius: radius.md },
  sectorRowPressed: { backgroundColor: colors.fill },
  checkBox: {
    width: 22,
    height: 22,
    borderRadius: 7,
    borderWidth: 1.5,
    borderColor: colors.fieldOutline,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.white,
  },
  checkBoxOn: { backgroundColor: colors.navy, borderColor: colors.navy },
  sectorName: { flex: 1, color: colors.body, fontFamily: font.medium, ...typography.body },
  sectorNameOn: { color: colors.navy, fontFamily: font.semibold },
  sheetEmpty: { color: colors.muted, fontFamily: font.medium, fontSize: typography.meta.fontSize, textAlign: 'center', paddingVertical: 16 },
  sheetDone: { marginTop: 12, marginHorizontal: 4 },
  typePick: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 12,
    paddingHorizontal: 12,
    borderRadius: radius.md,
  },
  typePickIcon: {
    width: 36,
    height: 36,
    borderRadius: 12,
    backgroundColor: colors.navySoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  typePickText: { flex: 1, color: colors.ink, fontFamily: font.semibold, fontSize: typography.secondary.fontSize },
})
