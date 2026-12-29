import type { LucideIcon } from 'lucide-react-native'
import { ClipboardCheck, Layers, LayoutDashboard, Package } from 'lucide-react-native'
import { MODULE_PATRIMONIO } from '../api/types'

export type ModuleCategory = 'assistencial' | 'apoio' | 'gestao'

export type ModuleLook = {
  category: ModuleCategory
  blurb: string
  Icon: LucideIcon
}

export const MODULE_CATEGORIES: { id: ModuleCategory | 'todos'; label: string }[] = [
  { id: 'todos', label: 'Todos' },
  { id: 'assistencial', label: 'Assistencial' },
  { id: 'apoio', label: 'Apoio' },
  { id: 'gestao', label: 'Gestão' },
]

const LOOKS: Record<string, ModuleLook> = {
  formularios: {
    category: 'apoio',
    blurb: 'Avaliações, modelos e rascunhos',
    Icon: ClipboardCheck,
  },
  dashboards: {
    category: 'gestao',
    blurb: 'Painéis e indicadores do hospital',
    Icon: LayoutDashboard,
  },
  [MODULE_PATRIMONIO]: {
    category: 'gestao',
    blurb: 'Gestão de bens do hospital',
    Icon: Package,
  },
}

const FALLBACK: ModuleLook = {
  category: 'apoio',
  blurb: 'Módulo do sistema',
  Icon: Layers,
}

export function moduleLook(id: string, icon?: string | null): ModuleLook {
  const known = LOOKS[id]
  if (known) return known
  return {
    ...FALLBACK,
    Icon: icon === 'clipboard-check' ? ClipboardCheck : icon === 'layout-dashboard' ? LayoutDashboard : Layers,
  }
}
