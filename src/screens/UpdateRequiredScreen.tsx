import { useRef, useState } from 'react'
import { Image, ImageBackground, Platform, ScrollView, StyleSheet, Text, View, useWindowDimensions } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { StatusBar } from 'expo-status-bar'
import { Download } from 'lucide-react-native'
import { AlertBox, PrimaryButton } from '../components/ui'
import { LoadingDots } from '../components/LoadingDots'
import { FadeIn, useReduceMotion } from '../components/motion'
import { downloadApk, installApk } from '../updates/installApk'
import type { ReleasePolicy } from '../updates/requiredRelease'
import { colors, font, motion, radius } from '../theme'

const LOGO_ASPECT_RATIO = 1397 / 340

export function UpdateRequiredScreen({ policy }: { policy: ReleasePolicy }) {
  const insets = useSafeAreaInsets()
  const { width, height } = useWindowDimensions()
  const reduceMotion = useReduceMotion()
  const [error, setError] = useState('')
  const [phase, setPhase] = useState<'idle' | 'downloading' | 'installing'>('idle')
  const [progress, setProgress] = useState<number | null>(null)
  const [needsPermission, setNeedsPermission] = useState(false)
  const fileUri = useRef<string | null>(null)
  const busy = phase !== 'idle'

  const wide = width >= 900
  const compact = !wide && height < 690
  const brandWidth = wide ? width * 0.45 - insets.left : width - insets.left - insets.right
  const logoWidth = Math.min(wide ? 344 : compact ? 224 : 272, Math.max(0, brandWidth - 40))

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
      <View style={[styles.statusArea, { height: insets.top }]} />
      <ScrollView
        style={styles.flex}
        bounces={false}
        contentContainerStyle={[styles.scroll, wide && styles.scrollWide, { paddingBottom: insets.bottom }]}
        showsVerticalScrollIndicator={false}
      >
        <View style={[styles.brand, wide && styles.brandWide, compact && styles.brandCompact, { paddingLeft: 20 + insets.left, paddingRight: wide ? 20 : 20 + insets.right }]}>
          <ImageBackground
            accessible={false}
            pointerEvents="none"
            resizeMode="cover"
            source={wide
              ? require('../../assets/sighosp-login-wide.webp')
              : require('../../assets/sighosp-login-mobile.webp')}
            style={styles.brandArtwork}
          >
            <Image
              accessibilityLabel="SIGHosp"
              accessibilityRole="image"
              resizeMode="contain"
              source={require('../../assets/sighosp-login-logo.png')}
              style={[styles.logo, { width: logoWidth, height: logoWidth / LOGO_ASPECT_RATIO }]}
            />
          </ImageBackground>
        </View>

        <View style={[
          styles.contentFrame,
          wide && styles.contentFrameWide,
          compact && styles.contentFrameCompact,
          {
            paddingLeft: wide ? 36 : 22 + insets.left,
            paddingRight: (wide ? 36 : 22) + insets.right,
          },
        ]}>
          <FadeIn
            style={styles.content}
            delay={reduceMotion ? 0 : 40}
            duration={reduceMotion ? 0 : motion.base}
            from={reduceMotion ? 0 : 10}
          >
            <View style={styles.iconBox}>
              <Download color={colors.navy} size={22} strokeWidth={2.15} />
            </View>
            <Text accessibilityRole="header" style={[styles.heading, compact && styles.headingCompact]}>
              Atualize o SIGHosp
            </Text>
            <Text style={styles.subtitle}>{policy.message}</Text>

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
                style={styles.submit}
                title={phase === 'installing' ? 'Abrindo instalação…' : buttonTitle}
                tone="solid"
                onPress={() => void onPress()}
              />
            ) : (
              <Text style={styles.fallback}>Peça o instalador novo ao Núcleo Estratégico.</Text>
            )}
          </FadeIn>
        </View>
      </ScrollView>
    </View>
  )
}

const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: colors.white },
  statusArea: { backgroundColor: colors.navyDeep },
  flex: { flex: 1 },
  scroll: { flexGrow: 1 },
  scrollWide: { flexDirection: 'row' },
  brand: {
    minHeight: 180,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: colors.navyDeep,
    overflow: 'hidden',
  },
  brandArtwork: {
    ...StyleSheet.absoluteFill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  brandWide: { flexBasis: '45%', flexShrink: 0, alignSelf: 'stretch' },
  brandCompact: { minHeight: 96 },
  logo: { maxWidth: '100%' },
  contentFrame: { paddingTop: 28, paddingBottom: 28 },
  contentFrameWide: { flex: 1, justifyContent: 'center', paddingVertical: 40 },
  contentFrameCompact: { paddingTop: 17, paddingBottom: 16 },
  content: { width: '100%', maxWidth: 408, alignSelf: 'center' },
  iconBox: {
    width: 44,
    height: 44,
    borderRadius: 14,
    backgroundColor: colors.navySoft,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 14,
  },
  heading: {
    color: colors.navy,
    fontFamily: font.extrabold,
    fontSize: 34,
  },
  headingCompact: { fontSize: 28 },
  subtitle: { color: colors.muted, fontFamily: font.regular, fontSize: 15, lineHeight: 22, marginTop: 6 },
  progressBlock: { marginTop: 20 },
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
  alert: { marginTop: 16 },
  submit: { marginTop: 22, borderRadius: radius.md },
  fallback: {
    marginTop: 22,
    color: colors.body,
    fontFamily: font.medium,
    fontSize: 15,
    lineHeight: 22,
  },
})
