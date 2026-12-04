import { cachedForm } from '../../api/formCache'
import {
  checkboxValues,
  identificationFieldsOf,
  questionList,
  type Evaluation,
  type EvaluationStatus,
  type FormModel,
} from '../../api/types'
import { emptyAnswers } from './model'

/** Combines the catalog list with any full form details already held in the local cache. */
export function withKnownQuestions(forms: FormModel[]): FormModel[] {
  return forms.map((form) => {
    const known = cachedForm(form.id)
    return known && known.updated_at === form.updated_at ? known : form
  })
}

/** Maps an API evaluation and its form into the local state used by the responder. */
export function viewFromEvaluation(evaluation: Evaluation, detail: FormModel) {
  const fields = identificationFieldsOf(detail)
  const nextValues: Record<string, string> = {}

  for (const row of evaluation.identification_values ?? []) {
    const key = row.key || fields.find((field) => field.id === row.field_id)?.key
    if (key && row.value != null) nextValues[key] = String(row.value)
  }
  for (const field of fields) {
    if (nextValues[field.key]) continue
    if (field.maps_to === 'patient' && evaluation.patient_name) nextValues[field.key] = evaluation.patient_name
    if (field.maps_to === 'attendance' && evaluation.attendance_number) nextValues[field.key] = evaluation.attendance_number
    if (field.maps_to === 'sector' && evaluation.sector?.id) nextValues[field.key] = String(evaluation.sector.id)
  }

  const loaded = questionList(detail)
  const answers = emptyAnswers(loaded)
  const questionsById = new Map(loaded.map((question) => [question.id, question]))
  for (const answer of evaluation.answers ?? []) {
    const question = questionsById.get(answer.question_id)
    if (!question) continue
    answers[question.id] = question.input_type === 'checkbox' ? checkboxValues(answer.value) : (typeof answer.value === 'string' ? answer.value : '')
  }

  return {
    detail,
    formId: detail.id ? String(detail.id) : '',
    idValues: nextValues,
    answers,
    recordStatus: (evaluation.status === 'draft' ? 'draft' : 'saved') as EvaluationStatus,
  }
}

