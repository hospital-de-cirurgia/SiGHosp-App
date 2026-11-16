import type { FormVisibilityRule, Question } from './types'

export type VisibilityContext = {
  sectorId?: number | null
  sectorName?: string | null
}

/** Espelho do VisibilityEngine da API: pergunta oculta não aparece e não é exigida. */
export function visibleQuestions(
  questions: Question[],
  rules: FormVisibilityRule[] | null | undefined,
  context: VisibilityContext,
): Question[] {
  if (!questions.length) return []
  const active = (rules ?? []).filter((rule) => rule.active !== false)
  if (!active.length) return questions

  const matching = active
    .filter((rule) => ruleMatches(rule, context))
    .sort((a, b) => (a.position ?? 0) - (b.position ?? 0))

  if (!matching.length) return questions

  let visible = new Set(questions.map((question) => question.id))
  const showOnly = matching.find((rule) => rule.effect === 'show_only')
  if (showOnly) {
    const keep = new Set(showOnly.question_ids)
    visible = new Set([...visible].filter((id) => keep.has(id)))
  }

  for (const rule of matching) {
    if (rule.effect !== 'hide') continue
    for (const id of rule.question_ids) visible.delete(id)
  }

  return questions.filter((question) => visible.has(question.id))
}

function ruleMatches(rule: FormVisibilityRule, context: VisibilityContext): boolean {
  const value = rule.match_value ?? {}
  if (rule.match_type === 'sector_in') {
    const sectorId = context.sectorId
    if (sectorId == null) return false
    return (value.sector_ids ?? []).includes(sectorId)
  }
  if (rule.match_type === 'sector_pattern') {
    const pattern = String(value.pattern ?? '').trim()
    const name = String(context.sectorName ?? '').trim()
    if (!pattern || !name) return false
    return testPattern(pattern, name)
  }
  return false
}

/** Aceita padrão PHP (`/foo/iu`) ou regex JS pura. */
function testPattern(pattern: string, value: string): boolean {
  const wrapped = pattern.match(/^\/([\s\S]+)\/([a-z]*)$/i)
  try {
    if (wrapped) return new RegExp(wrapped[1], wrapped[2] || undefined).test(value)
    return new RegExp(pattern, 'i').test(value)
  } catch {
    return false
  }
}
