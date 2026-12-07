import { createContext, createElement, useContext, useMemo, type ReactNode } from 'react'
import { useWindowDimensions, type ViewStyle } from 'react-native'

/** Largura mínima considerada tablet (iPad portrait / Android tablet). */
export const BREAKPOINT_TABLET = 768
/** Largura útil a partir da qual o Histórico vira lista + detalhe. */
export const BREAKPOINT_SPLIT = 900

export const GUTTER_PHONE = 20
export const GUTTER_TABLET = 28

export const CONTENT_MAX_PHONE = 720
export const CONTENT_MAX_TABLET = 980

export const LIST_GAP = 12
export const TAB_BAR_MAX_PHONE = 520
export const SPLIT_LIST_WIDTH = 400

export type LayoutMetrics = {
  /** Largura disponível para o conteúdo (janela menos barra lateral / painéis). */
  width: number
  /** Faixa à esquerda coberta pela navegação flutuante; o fundo passa por baixo, o conteúdo não. */
  leading: number
  height: number
  fontScale: number
  /** Decidido pela janela inteira, não pela área disponível. */
  isTablet: boolean
  gutter: number
  contentMax: number
  /** Largura útil do conteúdo (já limitada pelo max). */
  contentWidth: number
  /** Largura interna após gutters. */
  innerWidth: number
  listColumns: 1 | 2
  listGap: number
  moduleColumns: 2 | 3 | 4
  modulePerPage: number
  tabBarMax: number
}

const AvailableWidth = createContext<{ width: number; leading: number } | null>(null)

/**
 * Restringe a largura que `useLayout` enxerga para os filhos (barra lateral, painel de lista).
 * `leading` herda do pai quando omitido.
 */
export function LayoutWidth({ width, leading, children }: { width: number; leading?: number; children: ReactNode }) {
  const parent = useContext(AvailableWidth)
  const value = useMemo(() => ({ width, leading: leading ?? parent?.leading ?? 0 }), [width, leading, parent?.leading])
  return createElement(AvailableWidth.Provider, { value }, children)
}

export function isTabletWindow(width: number, height: number): boolean {
  return Math.min(width, height) >= 600 && width >= BREAKPOINT_TABLET
}

export function useLayout(): LayoutMetrics {
  const window = useWindowDimensions()
  const available = useContext(AvailableWidth)

  return useMemo(() => {
    const width = available?.width ?? window.width
    const leading = available?.leading ?? 0
    const isTablet = isTabletWindow(window.width, window.height)
    const gutter = width >= BREAKPOINT_TABLET ? GUTTER_TABLET : GUTTER_PHONE
    const contentMax = isTablet ? CONTENT_MAX_TABLET : CONTENT_MAX_PHONE
    const contentWidth = Math.min(width, contentMax)
    const innerWidth = Math.max(0, contentWidth - gutter * 2)
    const fontScale = window.fontScale
    const listColumns: 1 | 2 = innerWidth >= 560 * Math.max(1, fontScale) ? 2 : 1
    const moduleColumns: 2 | 3 | 4 = innerWidth >= 900 * Math.max(1, fontScale) ? 4 : innerWidth >= 680 * Math.max(1, fontScale) ? 3 : 2
    const modulePerPage = moduleColumns * 2

    return {
      width,
      leading,
      height: window.height,
      fontScale,
      isTablet,
      gutter,
      contentMax,
      contentWidth,
      innerWidth,
      listColumns,
      listGap: LIST_GAP,
      moduleColumns,
      modulePerPage,
      tabBarMax: TAB_BAR_MAX_PHONE,
    }
  }, [available, window.width, window.height, window.fontScale])
}

/** Container centrado com gutters — headers, listas, sheets. Centra na área livre à direita de `leading`. */
export function contentFrame(layout: Pick<LayoutMetrics, 'gutter' | 'contentMax'> & { leading?: number }): ViewStyle {
  const leading = layout.leading ?? 0
  return {
    width: '100%',
    maxWidth: layout.contentMax + leading,
    alignSelf: 'center',
    paddingLeft: layout.gutter + leading,
    paddingRight: layout.gutter,
  }
}

/** Largura de cada célula em grade de N colunas. */
export function cellWidth(innerWidth: number, columns: number, gap = LIST_GAP): number {
  if (columns <= 1) return innerWidth
  return (innerWidth - gap * (columns - 1)) / columns
}
