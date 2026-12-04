import { useRef, useState } from 'react'
import { Image, Platform, ScrollView, StyleSheet, Text, View } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { StatusBar } from 'expo-status-bar'
import { Download } from 'lucide-react-native'
import { AlertBox, PrimaryButton } from '../components/ui'
import { LoadingDots } from '../components/LoadingDots'
import { NetworkBackground } from '../components/NetworkBackground'
import { contentFrame, useLayout } from '../layout'
import { downloadApk, installApk } from '../updates/installApk'
import type { ReleasePolicy } from '../updates/requiredRelease'
import { colors, font, radius, shadowStrong } from '../theme'

export function UpdateRequiredScreen({ policy }: { policy: ReleasePolicy }) {
  const layout = useLayout()
  const insets = useSafeAreaInsets()
  const [error, setError] = useState('')
  const [phase, setPhase] = useState<'idle' | 'downloading' | 'installing'>('idle')
  const [progress, setProgress] = useState<number | null>(null)
  const [needsPermission, setNeedsPermission] = useState(false)
  const fileUri = useRef<string | null>(null)
  const busy = phase !== 'idle'

  async function openInstaller(uri: string) {
    setPhase('installing')
    setError('')
    try {
      const result = await installApk(uri)
      if (result === 'permission') {
        setNeedsPermission(true)
        setError('Permita a instalação de apps para o SIGHosp e toque de novo em Instalar.')
      }
    } catch {
      setError('Não foi possível abrir a instalação.')
    } finally {
      setPhase('idle')
    }
  }

  async function onPress() {
    if (!policy.url || busy) return
    if (Platform.OS !== 'android') {
      setError('A instalação direta está disponível no Android.')
      return
    }
    if (fileUri.current) {
      await openInstaller(fileUri.current)
      return
    }
    setPhase('downloading')
    setProgress(null)
    setError('')
    setNeedsPermission(false)
    try {
      const uri = await downloadApk(policy.url, setProgress)
      fileUri.current = uri
      await openInstaller(uri)
    } catch {
      setError('Não foi possível baixar a atualização.')
      setPhase('idle')
    }
  }

  const percent = progress == null ? null : Math.min(100, Math.round(progress * 100))
  const buttonTitle = needsPermission ? 'Instalar' : 'Baixar e instalar'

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
          {phase === 'downloading' ? (
            <View style={styles.progressBlock}>
              {percent == null ? (
                <View style={styles.downloadWait}>
                  <LoadingDots label="Baixando atualização" size="regular" />
                </View>
              ) : (
                <View
                  accessible
                  accessibilityLabel="Baixando atualização"
                  accessibilityRole="progressbar"
                  accessibilityValue={{ min: 0, max: 100, now: percent }}
                >
                  <View style={styles.track}>
                    <View style={[styles.fill, { width: `${percent}%` }]} />
                  </View>
                  <Text style={styles.progressText}>{`Baixando… ${percent}%`}</Text>
                </View>
              )}
            </View>
          ) : null}
          {error ? (
            <View style={styles.alert}>
              <AlertBox tone="error" message={error} />
            </View>
          ) : null}
          {policy.url ? (
            <PrimaryButton
              icon={Download}
              disabled={busy}
              loading={phase === 'installing'}
              size="lg"
              title={phase === 'installing' ? 'Abrindo instalação…' : buttonTitle}
              tone="solid"
              onPress={() => void onPress()}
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
  progressBlock: { marginBottom: 16 },
  downloadWait: { alignItems: 'center' },
  track: {
    height: 8,
    borderRadius: radius.pill,
    backgroundColor: colors.fill,
    overflow: 'hidden',
  },
  fill: {
    height: '100%',
    borderRadius: radius.pill,
    backgroundColor: colors.navy,
  },
  progressText: {
    marginTop: 8,
    color: colors.muted,
    fontFamily: font.semibold,
    fontSize: 13,
    lineHeight: 18,
    fontVariant: ['tabular-nums'],
  },
  alert: { marginBottom: 12 },
  fallback: {
    color: colors.body,
    fontFamily: font.medium,
    fontSize: 15,
    lineHeight: 22,
  },
})
