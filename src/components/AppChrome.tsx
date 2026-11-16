import type { ReactNode } from 'react'
import { StyleSheet, Text, View } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { contentFrame, useLayout } from '../layout'
import { colors, font } from '../theme'

export function todayLabel(date = new Date()): string {
  const text = date.toLocaleDateString('pt-BR', { weekday: 'long', day: 'numeric', month: 'long' })
  const first = text.split(',')[0]
  return `${first.charAt(0).toUpperCase()}${first.slice(1).replace('-feira', '')}, ${text.slice(first.length + 2)}`
}

/** `status` ausente não renderiza a linha; string vazia reserva a altura enquanto carrega. */
export function AppChrome({
  title,
  status,
  right,
}: {
  title: string
  status?: string
  right?: ReactNode
}) {
  const insets = useSafeAreaInsets()
  const layout = useLayout()
  return (
    <View style={[styles.chrome, contentFrame(layout), { paddingTop: insets.top + 12 }]}>
      <View style={styles.topRow}>
        <View style={styles.copy}>
          {status !== undefined ? (
            <Text accessibilityLiveRegion="polite" numberOfLines={1} style={styles.status}>
              {status || ' '}
            </Text>
          ) : null}
          <Text accessibilityRole="header" adjustsFontSizeToFit minimumFontScale={0.75} numberOfLines={1} style={styles.title}>
            {title}
          </Text>
        </View>
        {right ? <View style={styles.right}>{right}</View> : null}
      </View>
    </View>
  )
}

export function AppChromeBody({ children }: { children: ReactNode }) {
  const layout = useLayout()
  return <View style={[styles.body, contentFrame(layout)]}>{children}</View>
}

const styles = StyleSheet.create({
  chrome: {
    paddingBottom: 8,
  },
  topRow: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    justifyContent: 'space-between',
    gap: 16,
  },
  copy: { flex: 1, minWidth: 0 },
  status: {
    color: colors.muted,
    fontFamily: font.semibold,
    fontSize: 13,
    lineHeight: 18,
    marginBottom: 2,
    fontVariant: ['tabular-nums'],
  },
  title: {
    color: colors.ink,
    fontFamily: font.extrabold,
    fontSize: 30,
    letterSpacing: -0.7,
    lineHeight: 36,
  },
  right: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingBottom: 0,
  },
  body: {
    paddingTop: 12,
  },
})
