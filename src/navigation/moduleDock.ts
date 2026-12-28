import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { useLayout } from '../layout'

export const MODULE_TAB_BAR_HEIGHT = 64
export const MODULE_NAV_RAIL_WIDTH = 112
export const MODULE_NAV_RAIL_MARGIN = 12
/** Faixa reservada à esquerda no tablet: margem + ilha. O gutter do conteúdo vem depois. */
export const MODULE_NAV_RAIL_SPACE = MODULE_NAV_RAIL_MARGIN + MODULE_NAV_RAIL_WIDTH

export function moduleDockBottom(inset: number) {
  return Math.max(inset, 12)
}

export function useModuleDockPadding() {
  const { bottom } = useSafeAreaInsets()
  const layout = useLayout()
  if (layout.isTablet) return bottom + 16
  return moduleDockBottom(bottom) + MODULE_TAB_BAR_HEIGHT + 16
}
