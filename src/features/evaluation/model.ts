import { groupKeyOf, isBooleanCheckbox, isNoteQuestion, optionLabels, upper, type Evaluation, type Question, type QuestionGroupType } from '../../api/types'
import type { AnswerStore } from './answerStore'
export type AnswerState = Record<number, string | string[]>
export type Group = { key: string; name: string | null; slim: string | null; groupType: QuestionGroupType; items: Question[]; scored: Question[] }

/** Cada linha da lista é um pedaço do cartão da seção: o cabeçalho ou uma pergunta. */
export type Row =
  | { type: 'head'; key: string; group: Group; section: number; first: boolean; closed: boolean; riskLead: boolean }
  | { type: 'question'; key: string; group: Group; question: Question; itemIndex: number; top: boolean; bottom: boolean; first: boolean }

export type RowLayout = { rows: Row[]; byQuestion: Map<number, number>; byGroup: Map<string, number> }

export function emptyAnswers(questions: Question[]): AnswerState {
  const state: AnswerState = {}
  for (const question of questions) state[question.id] = question.input_type === 'checkbox' ? [] : ''
  return state
}

export function contentStamp(evaluation: Evaluation): string {
  const answers = (evaluation.answers ?? [])
    .map((row) => `${row.question_id}:${Array.isArray(row.value) ? row.value.join(',') : (row.value ?? '')}`)
    .join('|')
  const identity = (evaluation.identification_values ?? []).map((row) => `${row.key ?? row.field_id}:${row.value ?? ''}`).join('|')
  return `${evaluation.status ?? ''}|${evaluation.starred ? 1 : 0}|${evaluation.confirmed ? 1 : 0}|${evaluation.form?.updated_at ?? ''}|${answers}|${identity}`
}

export function serialize(question: Question, value: string | string[] | undefined): string | string[] | null {
  if (question.input_type === 'checkbox') {
    const items = Array.isArray(value) ? value : []
    return items.length ? items : null
  }
  const text = typeof value === 'string' ? value.trim() : ''
  return text === '' ? null : text
}

export function isNote(question: Question): boolean {
  return isNoteQuestion(question)
}

export function isChoice(question: Question): boolean {
  return question.input_type === 'select' || question.input_type === 'radio'
}

/** 2–3 opções: AnswerButtons escolhe trilho segmentado (texto curto) ou cards. */
export function isButtons(question: Question): boolean {
  if (!isChoice(question)) return false
  const labels = optionLabels(question)
  return labels.length >= 2 && labels.length <= 3
}

export function isAnswered(question: Question, value: string | string[] | undefined): boolean {
  if (question.input_type === 'checkbox') return Array.isArray(value) && value.length > 0
  return typeof value === 'string' && value.trim() !== ''
}

/** Blocos "Gerenciamento de Risco – …" (Flebite, Broncoaspiração, Nutricional, Alergia). */
export function isRiskGroup(groupType: QuestionGroupType | null | undefined): boolean {
  return groupType === 'risk'
}

export function isRiskGate(question: Question): boolean {
  return question.behavior === 'risk_gate' || (isRiskGroup(question.group_type) && isBooleanCheckbox(question))
}

export function riskGate(items: Question[]): Question | undefined {
  return items.find((item) => isRiskGate(item))
}
export function riskItemsOpen(items: Question[], store: AnswerStore): Question[] {
  const gate = riskGate(items)
  if (!gate) return items
  if (isAnswered(gate, store.get(gate.id))) return items
  return items.filter((item) => isRiskGate(item) || ((item.input_type === 'text' || item.input_type === 'textarea') && !isNote(item)))
}

/** Portão de risco: um toque revela as perguntas do bloco (switch animado, sem Toggle aninhado). */
export function visibilityKey(groups: Group[], store: AnswerStore): string {
  let key = ''
  for (const group of groups) {
    key += group.key
    key += ':'
    for (const question of riskItemsOpen(group.items, store)) {
      key += question.id
      key += ','
    }
    key += '|'
  }
  return key
}

export function groupQuestions(questions: Question[]): Group[] {
  const groups: Group[] = []
  for (const question of questions) {
    const name = question.group_name?.trim() || null
    const slim = question.group_name_slim?.trim() || null
    const groupType = question.group_type ?? 'standard'
    const key = groupKeyOf(name)
    const last = groups[groups.length - 1]
    if (last && groupKeyOf(last.name) === key) last.items.push(question)
    else groups.push({ key: `${groups.length}-${key || 'geral'}`, name, slim, groupType, items: [question], scored: [] })
  }
  for (const group of groups) group.scored = group.items.filter((question) => !isNote(question) || question.required)
  return groups
}

export function rowsOf(groups: Group[], collapsed: Record<string, boolean>, store: AnswerStore, safetyChecklist: boolean): RowLayout {
  const rows: Row[] = []
  const byQuestion = new Map<number, number>()
  const byGroup = new Map<string, number>()
  let section = 0
  let riskLeadDone = false
  // Um único grupo nomeado (ex.: higiene das mãos) só repete o título do formulário
  // e o “X de Y” do resumo — sem chrome de seção; risco sempre mantém o cabeçalho/portão.
  const named = groups.filter((group) => group.name)
  const suppressSectionChrome = named.length === 1 && !isRiskGroup(named[0]!.groupType)
  groups.forEach((group, groupIndex) => {
    const first = groupIndex === 0
    const view = suppressSectionChrome ? { ...group, name: null as string | null } : group
    const closed = Boolean(view.name && collapsed[view.key])
    byGroup.set(view.key, rows.length)
    if (view.name) {
      section += 1
      const riskLead = isRiskGroup(view.groupType) && !riskLeadDone
      if (riskLead) riskLeadDone = true
      rows.push({ type: 'head', key: `h-${view.key}`, group: view, section, first, closed, riskLead })
    }
    if (closed) return
    const visible = riskItemsOpen(view.items, store)
    // Portão de risco vive no cabeçalho do grupo — não repete como pergunta.
    const gate = riskGate(view.items)
    if (gate) byQuestion.set(gate.id, rows.length - 1)
    const embeddedRiskItems = gate && isRiskGroup(view.groupType)
      ? visible.filter((question) => question.id !== gate.id)
      : []
    for (const question of embeddedRiskItems) byQuestion.set(question.id, rows.length - 1)
    const listed = visible.filter((question) => question.id !== gate?.id && !embeddedRiskItems.includes(question))
    const standalone = !safetyChecklist && !view.name
    listed.forEach((question, itemIndex) => {
      byQuestion.set(question.id, rows.length)
      rows.push({
        type: 'question',
        key: `q-${question.id}`,
        group: view,
        question,
        itemIndex: standalone ? 0 : itemIndex,
        top: standalone || (!view.name && itemIndex === 0),
        bottom: standalone || itemIndex === listed.length - 1,
        first: first && (!standalone || itemIndex === 0),
      })
    })
  })
  return { rows, byQuestion, byGroup }
}

/**
 * Tipos por desenho e quantidade de opções: a célula reciclada recebe outra pergunta
 * com a mesma árvore e o React só troca textos, sem montar nem desmontar opções.
 */
export function rowType(row: Row): string {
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

export function titleOf(question: Question): string {
  let title = titleCache.get(question)
  if (title === undefined) {
    title = upper(question.text)
    titleCache.set(question, title)
  }
  return title
}

export function rowKey(row: Row): string {
  return row.key
}

export const VIEWABILITY = { itemVisiblePercentThreshold: 10, minimumViewTime: 60 }


export function countDone(scored: Question[], store: AnswerStore): number {
  let done = 0
  for (const question of scored) if (isAnswered(question, store.get(question.id))) done += 1
  return done
}




