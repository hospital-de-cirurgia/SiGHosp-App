import { api } from './client'
import type { FormModel } from './types'

const cache = new Map<number, FormModel>()
const pending = new Map<number, Promise<FormModel>>()
const KNOWN_LIMIT = 40

export function cachedForm(id: number): FormModel | null {
  return cache.get(id) ?? null
}

export function rememberFormDetail(form: FormModel | null | undefined) {
  if (form?.questions && form.updated_at) cache.set(form.id, form)
}

export function forgetFormDetail(id: number) {
  cache.delete(id)
  pending.delete(id)
}

/** Formulários completos que o app já tem, para a API não reenviar as perguntas. */
export function knownFormsQuery(): string {
  const parts: string[] = []
  for (const form of cache.values()) {
    if (parts.length >= KNOWN_LIMIT) break
    if (form.updated_at) parts.push(`known_forms[${form.id}]=${encodeURIComponent(form.updated_at)}`)
  }
  return parts.join('&')
}

/** Formulário com perguntas. Com cópia em mão, só confirma a versão. */
export function loadFormDetail(id: number): Promise<FormModel> {
  const running = pending.get(id)
  if (running) return running

  const known = cache.get(id)
  const query = known?.updated_at ? `?known=${encodeURIComponent(known.updated_at)}` : ''
  const task = api<{ data: FormModel | null; unchanged?: boolean }>(`/api/v1/formularios/forms/${id}${query}`).then((body) => {
    if (body.unchanged && known) return known
    if (!body.data) throw new Error('Formulário indisponível.')
    rememberFormDetail(body.data)
    return body.data
  })

  pending.set(id, task)
  task
    .finally(() => {
      if (pending.get(id) === task) pending.delete(id)
    })
    .catch(() => undefined)
  return task
}
