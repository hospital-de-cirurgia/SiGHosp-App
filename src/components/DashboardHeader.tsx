import type { ReactNode } from 'react'
import { StyleSheet, Text, View } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import type { DashboardTabRef } from '../api/dashboards'
import { DashboardTabs } from './DashboardTabs'
import { BrandBackdrop } from './BrandBackdrop'
import { BackButton, useStatusBar } from './ui'
import { contentFrame, useLayout } from '../layout'
import { colors, font, typography } from '../theme'

type Props = {
  /** Nome do painel. As abas é que mudam; o título fica estável. */
  title?: string
  detail?: boolean
  subtitle: string
  busy: boolean
  tabs: DashboardTabRef[]
  tabKey: string
  /** Voltar só quando há destino anterior. */
  showBack?: boolean
  backLabel?: string
  backHint?: string
  /** Ação compacta à direita, como a publicação da competência. */
  action?: ReactNode
  onBack?: () => void
  onTab: (key: string) => void
}

export function DashboardHeader({
  title,
  detail = false,
  subtitle,
  busy,
  tabs,
  tabKey,
  showBack = true,
  backLabel = 'Voltar para Dashboards',
  backHint = 'Volta para a lista de painéis',
  action,
  onBack,
  onTab,
}: Props) {
  const insets = useSafeAreaInsets()
  const layout = useLayout()
  const hasBack = showBack && Boolean(onBack)
  const updated = (
    <Text accessibilityLiveRegion="polite" style={[styles.subtitle, detail && styles.detailSubtitle]}>
      {busy ? 'Atualizando indicadores…' : subtitle || 'Visão dos indicadores'}
    </Text>
  )
  useStatusBar('light')

  return (
    <View style={[styles.root, tabs.length > 0 && styles.rootWithTabs, { paddingTop: insets.top + (layout.isTablet ? 22 : 16) }]}>
      <BrandBackdrop />
      <View style={contentFrame(layout)}>
        <View style={styles.heading}>
          <View style={[styles.toolbar, detail && styles.detailToolbar]}>
            {hasBack && onBack ? (
              <BackButton
                accessibilityHint={backHint}
                accessibilityLabel={backLabel}
                tone="onDark"
                well
                onPress={onBack}
              />
            ) : null}
            <View style={[styles.copy, hasBack && styles.copyWithBack]}>
              <Text accessibilityRole="header" style={[styles.title, layout.isTablet && styles.titleTablet, detail && styles.detailTitle]}>
                {title || 'Indicadores'}
              </Text>
              {updated}
            </View>
            {action ? (
              <View style={styles.actions}>
                {action}
              </View>
            ) : null}
          </View>
        </View>

        {tabs.length > 0 ? <DashboardTabs tabs={tabs} value={tabKey} onChange={onTab} /> : null}
      </View>
    </View>
  )
}

const styles = StyleSheet.create({
  root: {
    width: '100%',
    paddingBottom: 38,
    overflow: 'hidden',
    backgroundColor: colors.navyDeep,
  },
  rootWithTabs: {
    paddingBottom: 28,
  },
  heading: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  toolbar: { flexDirection: 'row', flexGrow: 1, flexShrink: 1, alignItems: 'center', gap: 12 },
  detailToolbar: { alignItems: 'center' },
  detailTitle: { ...typography.pageTitle },
  detailSubtitle: { ...typography.meta, marginTop: 2 },
  copy: { flex: 1, minWidth: 0, paddingTop: 2, paddingRight: 0 },
  copyWithBack: { paddingTop: 0 },
  actions: { flexDirection: 'row', alignItems: 'center', gap: 8, flexShrink: 0 },
  title: { color: colors.white, fontFamily: font.semibold, fontSize: 26, lineHeight: 32 },
  titleTablet: { fontSize: 30, lineHeight: 36 },
  subtitle: { color: colors.onDarkMuted, fontFamily: font.medium, ...typography.secondary, marginTop: 6 },
})
