import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { useLayout } from '../layout'

export const MODULE_TAB_BAR_HEIGHT = 62
export const MODULE_NAV_RAIL_WIDTH = 88

export function moduleDockBottom(inset: number) {
  return Math.max(inset, 12)
}

export function useModuleDockPadding() {
  const { bottom } = useSafeAreaInsets()
  const layout = useLayout()
  if (layout.isTablet) return bottom + 16
  return moduleDockBottom(bottom) + MODULE_TAB_BAR_HEIGHT + 16
}
