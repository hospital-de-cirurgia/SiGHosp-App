import type { User } from '../api/types'

export const PERMS = {
  formsView: 'formularios.forms.view',
  formsManage: 'formularios.forms.manage',
  evaluationsView: 'formularios.evaluations.view',
  evaluationsManage: 'formularios.evaluations.manage',
  sectorsManage: 'formularios.sectors.manage',
} as const

export function can(user: User | null | undefined, permission: string): boolean {
  if (!user) return false
  if (user.is_admin) return true
  return (user.permissions ?? []).includes(permission)
}
