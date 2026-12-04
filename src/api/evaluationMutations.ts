import { api } from './client'
import { cachedEvaluation, rememberEvaluation } from './evaluationCache'
import type { ConformitySummary, Evaluation, EvaluationStatus } from './types'

export type EvaluationPayload = {
  form_id?: number
  sector_id: number | null
  patient_name: string | null
  attendance_number: string | null
  identification: Record<string, string>
  status: EvaluationStatus
  answers: { question_id: number; value: string | string[] | null }[]
}

type EvaluationResponse = { data: Evaluation; meta?: { conformity?: ConformitySummary | null } }

export async function saveEvaluation(id: number | null, payload: EvaluationPayload): Promise<Evaluation> {
  const response = await api<EvaluationResponse>(id === null ? '/api/v1/formularios/evaluations' : `/api/v1/formularios/evaluations/${id}`, {
    method: id === null ? 'POST' : 'PUT',
    body: JSON.stringify(payload),
  })
  return { ...response.data, conformity: response.meta?.conformity ?? null }
}

export async function toggleEvaluationStar(id: number): Promise<Evaluation> {
  const response = await api<{ data: Evaluation }>(`/api/v1/formularios/evaluations/${id}/star`, { method: 'POST' })
  rememberEvaluationUpdate(response.data)
  return response.data
}

export async function toggleEvaluationConfirmation(id: number): Promise<Evaluation> {
  const response = await api<EvaluationResponse>(`/api/v1/formularios/evaluations/${id}/confirm`, { method: 'POST' })
  rememberEvaluationUpdate(response.data)
  return { ...response.data, conformity: response.meta?.conformity ?? null }
}

export async function deleteEvaluation(id: number): Promise<void> {
  await api(`/api/v1/formularios/evaluations/${id}`, { method: 'DELETE' })
}

function rememberEvaluationUpdate(updated: Evaluation): void {
  const cached = cachedEvaluation(updated.id)
  if (cached) rememberEvaluation({ ...cached, ...updated, form: cached.form })
}
