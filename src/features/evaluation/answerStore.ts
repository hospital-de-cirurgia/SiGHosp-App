import type { Question } from '../../api/types'

export type AnswerValue = string | string[] | undefined

export type AnswerSummary = {
  answered: number
  total: number
  pending: number
  requiredPending: number
  firstId: number | null
}

type SlotSnap = { value: AnswerValue; current: boolean }
type Listener = () => void

const EMPTY_SUMMARY: AnswerSummary = { answered: 0, total: 0, pending: 0, requiredPending: 0, firstId: null }

function filled(question: Question, value: AnswerValue): boolean {
  if (question.input_type === 'checkbox') return Array.isArray(value) && value.length > 0
  return typeof value === 'string' && value.trim() !== ''
}

function sameValue(left: AnswerValue, right: AnswerValue): boolean {
  if (left === right) return true
  if (Array.isArray(left) && Array.isArray(right)) {
    return left.length === right.length && left.every((item, index) => item === right[index])
  }
  return false
}

export type AnswerStore = {
  get(id: number): AnswerValue
  all(): Record<number, AnswerValue>
  summary(): AnswerSummary
  slot(id: number): SlotSnap
  replace(next: Record<number, AnswerValue>): void
  setQuestions(questions: Question[]): void
  set(id: number, value: AnswerValue): boolean
  subscribeQuestion(id: number, listener: Listener): () => void
  subscribeSummary(listener: Listener): () => void
}

export function createAnswerStore(initial: Record<number, AnswerValue> = {}): AnswerStore {
  let answers = initial
  let questions: Question[] = []
  let summary = EMPTY_SUMMARY
  const snaps = new Map<number, SlotSnap>()
  const questionListeners = new Map<number, Set<Listener>>()
  const summaryListeners = new Set<Listener>()

  function emit(id: number) {
    questionListeners.get(id)?.forEach((listener) => listener())
  }

  function emitSummary() {
    summaryListeners.forEach((listener) => listener())
  }

  function recompute(): boolean {
    let answered = 0
    let requiredPending = 0
    let firstId: number | null = null
    for (const question of questions) {
      if (filled(question, answers[question.id])) {
        answered += 1
        continue
      }
      if (firstId === null) firstId = question.id
      if (question.required) requiredPending += 1
    }
    const next = { answered, total: questions.length, pending: questions.length - answered, requiredPending, firstId }
    if (
      next.answered === summary.answered &&
      next.total === summary.total &&
      next.pending === summary.pending &&
      next.requiredPending === summary.requiredPending &&
      next.firstId === summary.firstId
    ) {
      return false
    }
    summary = next
    return true
  }

  function slot(id: number): SlotSnap {
    const value = answers[id]
    const current = summary.firstId === id
    const prev = snaps.get(id)
    if (prev && prev.value === value && prev.current === current) return prev
    const next = { value, current }
    snaps.set(id, next)
    return next
  }

  return {
    get(id) {
      return answers[id]
    },
    all() {
      return answers
    },
    summary() {
      return summary
    },
    slot,
    replace(next) {
      answers = next
      snaps.clear()
      recompute()
      questionListeners.forEach((_set, id) => emit(id))
      emitSummary()
    },
    setQuestions(next) {
      questions = next
      const previousFirst = summary.firstId
      const changed = recompute()
      if (previousFirst !== summary.firstId) {
        if (previousFirst !== null) emit(previousFirst)
        if (summary.firstId !== null) emit(summary.firstId)
      }
      if (changed) emitSummary()
    },
    set(id, value) {
      if (sameValue(answers[id], value)) return false
      const previousFirst = summary.firstId
      answers = { ...answers, [id]: value }
      recompute()
      snaps.delete(id)
      emit(id)
      if (previousFirst !== summary.firstId) {
        if (previousFirst !== null && previousFirst !== id) emit(previousFirst)
        if (summary.firstId !== null && summary.firstId !== id) emit(summary.firstId)
      }
      emitSummary()
      return true
    },
    subscribeQuestion(id, listener) {
      let bucket = questionListeners.get(id)
      if (!bucket) {
        bucket = new Set()
        questionListeners.set(id, bucket)
      }
      bucket.add(listener)
      return () => bucket?.delete(listener)
    },
    subscribeSummary(listener) {
      summaryListeners.add(listener)
      return () => summaryListeners.delete(listener)
    },
  }
}

