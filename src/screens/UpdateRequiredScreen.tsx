import { useState } from 'react'
import { Image, Linking, ScrollView, StyleSheet, Text, View } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { StatusBar } from 'expo-status-bar'
import { Download } from 'lucide-react-native'
import { AlertBox, PrimaryButton } from '../components/ui'
import { NetworkBackground } from '../components/NetworkBackground'
import { contentFrame, useLayout } from '../layout'
import type { ReleasePolicy } from '../updates/requiredRelease'
import { colors, font, radius, shadowStrong } from '../theme'

export function UpdateRequiredScreen({ policy }: { policy: ReleasePolicy }) {
  const layout = useLayout()
  const insets = useSafeAreaInsets()
  const [error, setError] = useState('')
  const [opening, setOpening] = useState(false)

  async function openUpdate() {
    if (!policy.url || opening) return
    setOpening(true)
    setError('')
    try {
      const supported = await Linking.canOpenURL(policy.url)
      if (!supported) {
        setError('Não foi possível abrir o link de atualização.')
        return
      }
      await Linking.openURL(policy.url)
    } catch {
      setError('Não foi possível abrir o link de atualização.')
    } finally {
      setOpening(false)
    }
  }

  return (
    <View style={styles.page}>
      <StatusBar style="light" />
      <View style={[StyleSheet.absoluteFill, styles.stage]}>
        <NetworkBackground tone="dark" />
      </View>
      <ScrollView
        bounces={false}
        contentContainerStyle={[
          styles.scroll,
          contentFrame(layout),
          { paddingTop: insets.top + 36, paddingBottom: Math.max(insets.bottom, 16) + 24 },
        ]}
        showsVerticalScrollIndicator={false}
      >
        <Image
          accessibilityLabel="SIGHosp"
          accessibilityRole="image"
          resizeMode="contain"
          source={require('../../assets/sighosp.png')}
          style={[styles.logo, layout.isTablet && styles.logoTablet]}
        />
        <View style={[styles.card, { maxWidth: layout.isTablet ? 460 : 400 }]}>
          <View style={styles.iconBox}>
            <Download color={colors.navy} size={22} strokeWidth={2.15} />
          </View>
          <Text accessibilityRole="header" style={styles.heading}>
            Atualize o SIGHosp
          </Text>
          <Text style={styles.body}>{policy.message}</Text>
          {error ? (
            <View style={styles.alert}>
              <AlertBox tone="error" message={error} />
            </View>
          ) : null}
          {policy.url ? (
            <PrimaryButton
              icon={Download}
              loading={opening}
              size="lg"
              title={opening ? 'Abrindo…' : 'Baixar atualização'}
              tone="solid"
              onPress={() => void openUpdate()}
            />
          ) : (
            <Text style={styles.fallback}>Peça o instalador novo ao Núcleo Estratégico.</Text>
          )}
        </View>
      </ScrollView>
    </View>
  )
}

const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: colors.navyDeep },
  stage: { opacity: 0.85 },
  scroll: { flexGrow: 1, alignItems: 'center', justifyContent: 'center', gap: 28 },
  logo: { width: 220, height: 56 },
  logoTablet: { width: 280, height: 72 },
  card: {
    width: '100%',
    alignSelf: 'center',
    backgroundColor: colors.white,
    borderRadius: radius.xl,
    paddingHorizontal: 22,
    paddingTop: 26,
    paddingBottom: 22,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.lineSoft,
    ...shadowStrong,
  },
  iconBox: {
    width: 44,
    height: 44,
    borderRadius: 14,
    backgroundColor: colors.navySoft,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 16,
  },
  heading: {
    color: colors.ink,
    fontFamily: font.extrabold,
    fontSize: 28,
    letterSpacing: -0.7,
    lineHeight: 34,
  },
  body: {
    color: colors.muted,
    fontFamily: font.medium,
    fontSize: 15,
    lineHeight: 22,
    marginTop: 8,
    marginBottom: 20,
  },
  alert: { marginBottom: 12 },
  fallback: {
    color: colors.body,
    fontFamily: font.medium,
    fontSize: 15,
    lineHeight: 22,
  },
})
