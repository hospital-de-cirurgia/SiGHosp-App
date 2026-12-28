import type { ReactNode } from 'react'
import { StyleSheet, View } from 'react-native'
import { contentFrame, LayoutWidth, listMetrics, useLayout, type LayoutMetrics } from '../layout'
import { colors } from '../theme'

/** Inclui o respiro de 8 dp entre a navegação e os filtros. */
const FIND_COLUMN_WIDTH = 280
const COLUMN_GAP = 8

export function findLayout(layout: LayoutMetrics) {
  const width = Math.max(0, layout.width - FIND_COLUMN_WIDTH)
  const results = listMetrics(width, layout.isTablet, layout.fontScale)
  const sidebar = layout.isTablet && results.listColumns === 2
  return {
    sidebar,
    listWidth: sidebar ? width : layout.width,
    multiCol: sidebar || layout.listColumns === 2,
    frame: contentFrame(sidebar ? results : layout),
  }
}

/** Mantém a busca acima da lista até haver espaço para a coluna e dois cartões. */
export function ListFindShell({ rail, children }: { rail: ReactNode; children: ReactNode }) {
  const layout = useLayout()

  const { sidebar, listWidth } = findLayout(layout)

  // Mantém os filtros montados durante a rotação, inclusive o que ainda falta aplicar.
  return (
    <View style={[styles.shell, sidebar && { flexDirection: 'row', paddingLeft: layout.leading }]}>
      <View style={sidebar ? styles.column : [styles.band, contentFrame(layout)]}>{rail}</View>
      <LayoutWidth leading={sidebar ? 0 : layout.leading} width={listWidth}>
        <View style={[styles.list, sidebar && styles.listSidebar]}>{children}</View>
      </LayoutWidth>
    </View>
  )
}

const styles = StyleSheet.create({
  shell: { flex: 1, minHeight: 0 },
  band: {
    gap: 6,
    paddingTop: 12,
    paddingBottom: 8,
    backgroundColor: colors.white,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.line,
  },
  column: {
    width: FIND_COLUMN_WIDTH - COLUMN_GAP,
    marginLeft: COLUMN_GAP,
    backgroundColor: colors.surface,
    borderRightWidth: StyleSheet.hairlineWidth,
    borderRightColor: colors.line,
  },
  list: { flex: 1, minWidth: 0, minHeight: 0 },
  // A coluna de filtros já nasce com 14 dp; a lista precisa do mesmo recuo para a contagem não colar no topo da folha.
  listSidebar: { paddingTop: 14 },
})
