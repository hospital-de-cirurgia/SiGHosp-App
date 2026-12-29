import { useWindowDimensions } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { useLayout } from '../layout'

export const MODULE_TAB_BAR_HEIGHT = 56
export const MODULE_NAV_RAIL_WIDTH = 92
export const MODULE_NAV_RAIL_MARGIN = 0
/** Faixa reservada à esquerda no tablet em paisagem: rail encostado na borda. O gutter do conteúdo vem depois. */
export const MODULE_NAV_RAIL_SPACE = MODULE_NAV_RAIL_MARGIN + MODULE_NAV_RAIL_WIDTH

export function moduleDockBottom(inset: number) {
  return inset
}

/** Trilho lateral só em tablet em paisagem; no retrato usa a barra inferior centralizada. */
export function useModuleRail(): boolean {
  const layout = useLayout()
  const { width, height } = useWindowDimensions()
  return layout.isTablet && width >= height
}

export function useModuleDockPadding() {
  const { bottom } = useSafeAreaInsets()
  const useRail = useModuleRail()
  if (useRail) return bottom + 16
  return bottom + MODULE_TAB_BAR_HEIGHT + 16
}
