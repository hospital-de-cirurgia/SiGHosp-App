import { readData } from './client'
import { cachedForm, knownFormsQuery, loadFormDetail, rememberFormDetail } from './formCache'
import type { Evaluation } from './types'

const cache = new Map<number, Evaluation>()
const inflight = new Map<number, Promise<Evaluation>>()

export function cachedEvaluation(id: number): Evaluation | null {
  return cache.get(id) ?? null
}

export function rememberEvaluation(evaluation: Evaluation) {
  if (evaluation.form?.questions) cache.set(evaluation.id, evaluation)
}

async function fetchEvaluation(id: number): Promise<Evaluation> {
  const known = knownFormsQuery()
  const evaluation = await readData<Evaluation>(`/api/v1/formularios/evaluations/${id}${known ? `?${known}` : ''}`)
  const formId = evaluation.form?.id
  const detail = evaluation.form?.questions
    ? evaluation.form
    : (formId ? cachedForm(formId) : null) ?? (formId ? await loadFormDetail(formId) : null)
  if (!detail?.questions) throw new Error('Formulário da avaliação indisponível.')
  rememberFormDetail(detail)
  const full = { ...evaluation, form: detail }
  rememberEvaluation(full)
  return full
}

/** Uma busca por avaliação. Toques repetidos e a tela de edição compartilham a mesma. */
export function loadEvaluation(id: number): Promise<Evaluation> {
  const running = inflight.get(id)
  if (running) return running
  const task = fetchEvaluation(id)
  inflight.set(id, task)
  task.finally(() => {
    if (inflight.get(id) === task) inflight.delete(id)
  })
  return task
}

export function prefetchEvaluation(id: number) {
  void loadEvaluation(id).catch(() => undefined)
}
