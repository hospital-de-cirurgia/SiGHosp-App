import { api, fetchAllPages } from './client'
import type { FormModel, Sector } from './types'

type Catalog = { forms: FormModel[]; sectors: Sector[] }

let forms: FormModel[] | null = null
let sectors: Sector[] | null = null
let pending: Promise<Catalog> | null = null
let generation = 0

export function cachedCatalog(): Catalog | null {
  return forms && sectors ? { forms, sectors } : null
}

export function invalidateCatalog() {
  generation += 1
  forms = null
  sectors = null
  pending = null
}

/** Formulários e setores do filtro. Uma busca por sessão, até um refresh ou uma edição. */
export function loadCatalog(force = false): Promise<Catalog> {
  if (!force && forms && sectors) return Promise.resolve({ forms, sectors })
  if (!force && pending) return pending

  const ticket = generation
  const task = Promise.all([
    fetchAllPages<FormModel>('/api/v1/formularios/forms'),
    api<{ data: Sector[] }>('/api/v1/formularios/sectors'),
  ]).then(([formRows, sectorBody]) => {
    if (ticket !== generation && forms && sectors) return { forms, sectors }
    if (ticket !== generation) return { forms: formRows, sectors: sectorBody.data }
    forms = formRows
    sectors = sectorBody.data
    return { forms: formRows, sectors: sectorBody.data }
  })

  pending = task
  task.finally(() => {
    if (pending === task) pending = null
  })
  return task
}
