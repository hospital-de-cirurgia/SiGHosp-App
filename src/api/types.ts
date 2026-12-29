export const INPUT_TYPES = [
  { value: 'text', label: 'Texto curto' },
  { value: 'textarea', label: 'Texto longo' },
  { value: 'number', label: 'Número' },
  { value: 'date', label: 'Data' },
  { value: 'time', label: 'Hora' },
  { value: 'datetime', label: 'Data e hora' },
  { value: 'select', label: 'Lista' },
  { value: 'radio', label: 'Escolha única' },
  { value: 'checkbox', label: 'Múltipla escolha' },
] as const

export type InputType = (typeof INPUT_TYPES)[number]['value']

export type User = {
  id: number
  sector_id?: number | null
  sector_name?: string | null
  name: string
  username: string
  email: string | null
  /** Id no sistema interno. O app não busca os dados de lá. */
  external_reference?: string | null
  modules: string[]
  roles?: string[]
  permissions?: string[]
  is_admin?: boolean
}

export type PageMeta = {
  current_page: number
  last_page: number
  per_page: number
  total: number
  has_more: boolean
}

export type AppModule = {
  id: string
  name: string
  description: string | null
  icon: string | null
  base_path: string
}

export const MODULE_FORMULARIOS = 'formularios'
export const MODULE_DASHBOARDS = 'dashboards'
export const MODULE_PATRIMONIO = 'patrimonio'

export type Sector = { id: number; name: string; active: boolean }

export type IndicatorTone = 'yes' | 'no' | 'na'
export type FormPresentation = 'standard' | 'safety_checklist'
export type QuestionGroupType = 'standard' | 'risk'
export type QuestionBehavior = 'risk_gate'

export type QuestionOption = { id: number; label: string; position: number; indicator_tone?: IndicatorTone | null }

export type Question = {
  id: number
  text: string
  icon_url?: string | null
  group_name?: string | null
  group_name_slim?: string | null
  group_type?: QuestionGroupType
  behavior?: QuestionBehavior | null
  input_type: InputType
  required: boolean
  position: number
  generates_indicator?: boolean | null
  /** false = desativada (soft delete); some da avaliação, fica no editor. */
  active?: boolean
  options?: QuestionOption[]
}

export function configuredIndicatorTone(question: Question, value: string): IndicatorTone | null {
  if (question.generates_indicator !== true || !value) return null
  return question.options?.find((option) => option.label === value)?.indicator_tone ?? null
}

/** Rótulo curto do grupo (ex.: Meta 1). */
export function groupLabelOf(question: Pick<Question, 'group_name' | 'group_name_slim'>): string | null {
  const slim = question.group_name_slim?.trim()
  if (slim) return slim
  const full = question.group_name?.trim()
  return full || null
}

export type FieldMode = 'off' | 'optional' | 'required'

export type IdentificationField = 'patient' | 'sector' | 'attendance'

export type Identification = Record<IdentificationField, FieldMode>

export type IdentificationInputType = 'text' | 'textarea' | 'number' | 'date' | 'datetime' | 'select'

export type IdentificationFieldDef = {
  id?: number
  key: string
  label: string
  input_type: IdentificationInputType
  required: boolean
  position?: number
  col_size?: string | null
  placeholder?: string | null
  icon?: string | null
  options_source?: 'sectors' | 'static' | null
  option_ids?: number[]
  options?: { value: string; label: string }[]
  maps_to?: IdentificationField | null
}

export const DEFAULT_IDENTIFICATION: Identification = { patient: 'optional', sector: 'optional', attendance: 'optional' }

export const IDENTIFICATION_FIELDS: { key: IdentificationField; label: string }[] = [
  { key: 'patient', label: 'Paciente' },
  { key: 'sector', label: 'Setor' },
  { key: 'attendance', label: 'Atendimento' },
]

export const IDENTIFICATION_INPUT_TYPES: { value: IdentificationInputType; label: string }[] = [
  { value: 'text', label: 'Texto' },
  { value: 'number', label: 'Número' },
  { value: 'date', label: 'Data' },
  { value: 'datetime', label: 'Data e hora' },
  { value: 'select', label: 'Lista' },
  { value: 'textarea', label: 'Texto longo' },
]

function legacyIdentificationModes(form: FormModel | null | undefined): Identification {
  const raw = form?.identification ?? {}
  const legacy = raw as Partial<Identification> & { record?: FieldMode }
  const attendance = legacy.attendance ?? legacy.record ?? DEFAULT_IDENTIFICATION.attendance
  return { ...DEFAULT_IDENTIFICATION, ...raw, attendance }
}

export function identificationOf(form: FormModel | null | undefined): Identification {
  const list = form?.identification_fields
  if (list?.length) {
    const next: Identification = { patient: 'off', sector: 'off', attendance: 'off' }
    for (const field of list) {
      if (!field.maps_to) continue
      next[field.maps_to] = field.required ? 'required' : 'optional'
    }
    return next
  }
  return legacyIdentificationModes(form)
}

export function identificationFieldsOf(form: FormModel | null | undefined): IdentificationFieldDef[] {
  const list = form?.identification_fields
  if (list?.length) {
    return [...list].sort((a, b) => (a.position ?? 0) - (b.position ?? 0))
  }
  const modes = legacyIdentificationModes(form)
  const catalog: Record<IdentificationField, Omit<IdentificationFieldDef, 'required' | 'key'>> = {
    patient: { label: 'Paciente', input_type: 'text', placeholder: 'Nome do paciente', maps_to: 'patient' },
    sector: { label: 'Setor', input_type: 'select', options_source: 'sectors', placeholder: 'Selecione o setor', maps_to: 'sector' },
    attendance: { label: 'Atendimento', input_type: 'text', placeholder: 'Ex: 12345', maps_to: 'attendance' },
  }
  return IDENTIFICATION_FIELDS.filter((field) => modes[field.key] !== 'off').map((field, index) => ({
    key: field.key,
    ...catalog[field.key],
    required: modes[field.key] === 'required',
    position: index,
  }))
}

const MISSING = 'Não informado'

function identificationText(
  field: IdentificationFieldDef,
  raw: string | null | undefined,
  sectors?: { id: number; name: string }[],
): string {
  const value = String(raw ?? '').trim()
  if (!value) return MISSING
  if (field.maps_to === 'sector' || field.options_source === 'sectors') {
    return sectors?.find((sector) => String(sector.id) === value)?.name ?? value
  }
  return field.options?.find((option) => option.value === value)?.label ?? value
}

/** Linhas de identificação para confirmar de qual avaliação se trata. */
export function identificationDetailLines(
  evaluation: Evaluation,
  sectors?: { id: number; name: string }[],
): { label: string; value: string }[] {
  const defs = identificationFieldsOf(evaluation.form)
  const stored = new Map((evaluation.identification_values ?? []).map((row) => [row.key ?? '', row.value]))
  if (!defs.length) {
    return [
      { label: 'Paciente', value: evaluation.patient_name?.trim() || MISSING },
      { label: 'Setor', value: evaluation.sector?.name?.trim() || MISSING },
      { label: 'Atendimento', value: evaluation.attendance_number?.trim() || MISSING },
    ].filter((line) => line.value !== MISSING)
  }
  return defs.map((field) => {
    if (field.maps_to === 'sector' && evaluation.sector?.name?.trim()) {
      return { label: field.label?.trim() || 'Setor', value: evaluation.sector.name.trim() }
    }
    const storedValue = stored.get(field.key)
    const raw =
      storedValue ||
      (field.maps_to === 'patient' ? evaluation.patient_name : null) ||
      (field.maps_to === 'attendance' ? evaluation.attendance_number : null)
    return {
      label: field.label?.trim() || 'Campo',
      value: identificationText(field, raw, sectors),
    }
  })
}

export function identificationLinesFromValues(
  fields: IdentificationFieldDef[],
  values: Record<string, string | null | undefined>,
  sectors?: { id: number; name: string }[],
): { label: string; value: string }[] {
  return fields.map((field) => ({
    label: field.label?.trim() || 'Campo',
    value: identificationText(field, values[field.key], sectors),
  }))
}

export function identificationPreview(form: FormModel | null | undefined): string {
  const defs = identificationFieldsOf(form)
  if (!defs.length) return 'Só perguntas'
  return defs.map((field) => (field.required ? `${field.label}*` : field.label)).join(' · ')
}

export function blankIdentificationField(): IdentificationFieldDef {
  return {
    key: `campo_${Date.now().toString(16)}`,
    label: '',
    input_type: 'text',
    required: false,
    maps_to: null,
    options_source: null,
    options: [],
    option_ids: [],
  }
}

export type VisibilityMatchType = 'sector_in' | 'sector_pattern'
export type VisibilityEffect = 'hide' | 'show_only'

export type FormVisibilityRule = {
  id?: number
  name: string
  match_type: VisibilityMatchType
  match_value: {
    sector_ids?: number[]
    pattern?: string
  }
  effect: VisibilityEffect
  position?: number
  active?: boolean
  question_ids: number[]
}

export type FormModel = {
  id: number
  name: string
  presentation?: FormPresentation
  active: boolean
  identification?: Partial<Identification> | null
  identification_fields?: IdentificationFieldDef[]
  sector?: Sector | null
  sector_ids?: number[]
  questions_count?: number
  evaluations_count?: number
  sectors_count?: number
  questions?: Question[]
  visibility_rules?: FormVisibilityRule[]
  created_at?: string | null
  updated_at?: string | null
}

export type Answer = {
  question_id: number
  value: string | string[] | null
}

export type EvaluationStatus = 'draft' | 'saved'

export type IdentificationValue = {
  field_id: number
  key?: string | null
  value: string | null
}

export type ConformitySummary = { yes: number; no: number; na: number; rate: number | null }

export type Evaluation = {
  conformity?: ConformitySummary | null
  id: number
  patient_name: string | null
  attendance_number: string | null
  status?: EvaluationStatus
  starred?: boolean
  confirmed?: boolean
  created_at?: string | null
  form?: FormModel | null
  sector?: Sector | null
  author?: User | null
  answers?: Answer[]
  identification_values?: IdentificationValue[]
}

export function evaluationTitle(evaluation: Evaluation): string {
  return evaluation.patient_name || upper(evaluation.form?.name) || 'Avaliação'
}

export function evaluationSubtitle(evaluation: Evaluation): string {
  if (evaluation.patient_name) return upper(evaluation.form?.name) || '—'
  if (identificationOf(evaluation.form).patient !== 'off') return 'Paciente não informado'
  return upper(evaluation.sector?.name) || 'SEM SETOR'
}

export function isNoteQuestion(question: Pick<Question, 'input_type' | 'text'>): boolean {
  const kind = question.input_type === 'text' || question.input_type === 'textarea'
  return kind && question.text.toLocaleUpperCase('pt-BR').startsWith('OBSERVA')
}

export function groupKeyOf(name: string | null | undefined): string {
  return (name ?? '').trim().toLocaleLowerCase('pt-BR')
}

/** Junta o mesmo grupo numa seção só; observação fica no fim. */
function withNotesLast<T extends Pick<Question, 'group_name' | 'input_type' | 'text'>>(questions: T[]): T[] {
  const order: string[] = []
  const blocks = new Map<string, T[]>()
  for (const question of questions) {
    const key = groupKeyOf(question.group_name) || 'geral'
    const block = blocks.get(key)
    if (block) block.push(question)
    else {
      order.push(key)
      blocks.set(key, [question])
    }
  }
  return order.flatMap((key) => {
    const items = blocks.get(key) ?? []
    const notes = items.filter((item) => isNoteQuestion(item))
    const rest = items.filter((item) => !isNoteQuestion(item))
    return [...rest, ...notes]
  })
}

export function orderFormQuestions<T extends Pick<Question, 'group_name' | 'input_type' | 'text'>>(
  presentation: FormPresentation | null | undefined,
  questions: T[],
): T[] {
  return presentation === 'safety_checklist' ? withNotesLast(questions) : questions
}

export function questionList(
  form: FormModel | null | undefined,
  options?: { includeInactive?: boolean },
): Question[] {
  const value: unknown = form?.questions
  let list: Question[] = []
  if (Array.isArray(value)) list = value as Question[]
  else if (value && typeof value === 'object' && Array.isArray((value as { data?: unknown }).data)) {
    list = (value as { data: Question[] }).data
  }
  if (!options?.includeInactive) {
    list = list.filter((question) => question.active !== false)
  }
  return orderFormQuestions(form?.presentation, [...list].sort((a, b) => a.position - b.position || a.id - b.id))
}

export function choiceType(type: string): boolean {
  return type === 'select' || type === 'radio' || type === 'checkbox'
}

export type OptionTone = 'yes' | 'no' | 'na' | 'neutral'

/** Conforme → Não conforme → N/A (e equivalentes). */
export function optionTone(label: string): OptionTone {
  const key = label.trim().toLocaleUpperCase('pt-BR')
  if (key === 'SIM' || key === 'CONFORME' || key === 'ADEQUADO') return 'yes'
  if (key === 'NÃO' || key === 'NAO' || key === 'NÃO CONFORME' || key === 'NAO CONFORME' || key === 'INADEQUADO') return 'no'
  if (key === 'NÃO SE APLICA' || key === 'NAO SE APLICA' || key === 'N/A' || key === 'NA') return 'na'
  return 'neutral'
}

const TONE_ORDER: Record<OptionTone, number> = { yes: 0, no: 1, na: 2, neutral: 3 }
const optionLabelCache = new WeakMap<Question, string[]>()

export function optionLabels(question: Question): string[] {
  const cached = optionLabelCache.get(question)
  if (cached) return cached
  const list = [...(question.options ?? [])]
  const conformity = list.length > 0 && list.every((item) => optionTone(item.label) !== 'neutral')
  const labels = list
    .sort((a, b) => {
      if (conformity) {
        const byTone = TONE_ORDER[optionTone(a.label)] - TONE_ORDER[optionTone(b.label)]
        if (byTone !== 0) return byTone
      }
      return a.position - b.position || a.id - b.id
    })
    .map((option) => option.label)
  optionLabelCache.set(question, labels)
  return labels
}

/** Valor canônico de checkbox sem opções (portão de risco legado: true/false). */
export const CHECKBOX_ON = 'true'

/** Checkbox sem opções = interruptor sim/não (ex.: Gerenciamento de Riscos). */
export function isBooleanCheckbox(question: Pick<Question, 'input_type' | 'options'>): boolean {
  return question.input_type === 'checkbox' && (question.options?.length ?? 0) === 0
}

export function checkboxValues(value: Answer['value']): string[] {
  if (Array.isArray(value)) {
    return value.flatMap((item) => {
      if (typeof item === 'string') return [item]
      if (item === true) return [CHECKBOX_ON]
      return []
    })
  }
  if ((value as unknown) === true || value === 'true' || value === '1') return [CHECKBOX_ON]
  if (!value) return []
  try {
    const parsed: unknown = JSON.parse(value)
    if (Array.isArray(parsed)) return checkboxValues(parsed as Answer['value'])
    if (parsed === true) return [CHECKBOX_ON]
  } catch {
    return []
  }
  return []
}

export function formatDate(value: string | null | undefined): string {
  if (!value) return '—'
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return '—'
  return date.toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' })
}

export function niceName(value: string | null | undefined): string {
  const text = (value ?? '').trim().toLocaleLowerCase('pt-BR')
  if (!text) return ''
  return text.charAt(0).toLocaleUpperCase('pt-BR') + text.slice(1)
}

export function upper(value: string | null | undefined): string {
  return (value ?? '').trim().toLocaleUpperCase('pt-BR')
}

export function plural(count: number, one: string, many: string): string {
  return `${count} ${count === 1 ? one : many}`
}

export function initials(value: string | null | undefined): string {
  const parts = (value ?? '').trim().split(/\s+/).filter(Boolean)
  if (parts.length === 0) return '?'
  const first = parts[0].charAt(0)
  const last = parts.length > 1 ? parts[parts.length - 1].charAt(0) : ''
  return (first + last).toLocaleUpperCase('pt-BR')
}

export function shortDate(value: string | null | undefined): string {
  if (!value) return '—'
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return '—'
  return date.toLocaleDateString('pt-BR', { day: '2-digit', month: 'short' }).replace('.', '')
}
