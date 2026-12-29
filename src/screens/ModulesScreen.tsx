import { useCallback, useEffect, useRef, useState } from 'react'
import {
  Image,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
  type ScrollViewInstance,
} from 'react-native'
import * as Haptics from 'expo-haptics'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { useFocusEffect, useNavigation } from '@react-navigation/native'
import type { NativeStackNavigationProp } from '@react-navigation/native-stack'
import { StatusBar } from 'expo-status-bar'
import { BrandBackdrop } from '../components/BrandBackdrop'
import { Clock3, Layers, LockKeyhole, WifiOff } from 'lucide-react-native'
import Animated, { Easing, LinearTransition } from 'react-native-reanimated'
import { initials, MODULE_DASHBOARDS, MODULE_FORMULARIOS, MODULE_PATRIMONIO, type AppModule } from '../api/types'
import { useAuth } from '../auth/AuthProvider'
import { LoadingDots } from '../components/LoadingDots'
import { ErrorFeedback } from '../components/ErrorFeedback'
import { FadeIn, PressableScale, useReduceMotion } from '../components/motion'
import { PullRefreshControl, PullRefreshIndicator } from '../components/PullRefreshIndicator'
import { EmptyState, PrimaryButton } from '../components/ui'
import { contentFrame, useLayout } from '../layout'
import { moduleLook } from '../modules/catalog'
import { InboxBell } from '../components/Inbox'
import { prefetchModule } from '../modules/entry'
import { cachedPulses, loadPulses, type ModulePulse } from '../modules/pulse'
import type { ModulesStack } from '../navigation/types'
import { colors, font, motion, radius, typography } from '../theme'

const SHEET_RADIUS = 28
const CARD_GAP = 12
/** Cabeçalho como era antes da paleta 60-30-10: navy clínico, degradê e arte do login. */
const reflow = LinearTransition.duration(motion.fast).easing(Easing.out(Easing.cubic))

const listNotices = {
  connection: {
    title: 'Não foi possível conectar',
    message: 'Verifique sua conexão para carregar os módulos.',
    icon: WifiOff,
  },
  forbidden: {
    title: 'Acesso aos módulos negado',
    message: 'Peça ao administrador para verificar suas permissões.',
    icon: LockKeyhole,
  },
  rateLimit: {
    title: 'Muitas tentativas',
    message: 'Aguarde um pouco antes de atualizar a lista.',
    icon: Clock3,
  },
  unavailable: {
    title: 'Não foi possível carregar os módulos',
    message: 'Tente novamente em alguns instantes.',
  },
}

function supportsModule(id: string) {
  return id === MODULE_FORMULARIOS || id === MODULE_DASHBOARDS || id === MODULE_PATRIMONIO
}

export function ModulesScreen() {
  const { user, modules, modulesError, reloadModules, selectModule } = useAuth()
  const navigation = useNavigation<NativeStackNavigationProp<ModulesStack>>()
  const insets = useSafeAreaInsets()
  const layout = useLayout()
  const reduceMotion = useReduceMotion()
  const scroll = useRef<ScrollViewInstance>(null)
  const [failedModule, setFailedModule] = useState<AppModule | null>(null)
  const [refreshing, setRefreshing] = useState(false)
  const [openingId, setOpeningId] = useState<string | null>(null)
  const opening = useRef(false)
  const reloadModulesRef = useRef(reloadModules)
  const [pulses, setPulses] = useState<Record<string, ModulePulse>>(() => cachedPulses() ?? {})

  useEffect(() => {
    reloadModulesRef.current = reloadModules
  }, [reloadModules])

  useFocusEffect(
    useCallback(() => {
      void reloadModulesRef.current()
    }, []),
  )

  useFocusEffect(
    useCallback(() => {
      let active = true
      void loadPulses(modules.map((module) => module.id)).then((next) => {
        if (active) setPulses(next)
      })
      return () => {
        active = false
      }
    }, [modules]),
  )

  const available = modules.filter((module) => supportsModule(module.id))
  // Grade de cartões iguais: uma coluna no telefone, duas no tablet em pé, três deitado.
  const columns = layout.innerWidth >= 840 ? 3 : layout.listColumns
  const cardWidth = columns > 1 ? Math.floor((layout.innerWidth - CARD_GAP * (columns - 1)) / columns) : undefined
  const firstName = user?.name?.trim().split(/\s+/)[0]
  const profileLabel = user?.name ? `Perfil de ${user.name}` : 'Abrir perfil'
  const refreshLabel = modulesError && modulesError !== 'forbidden' ? 'Tentar novamente' : 'Atualizar lista'

  async function refresh() {
    if (refreshing) return
    setRefreshing(true)
    try {
      await reloadModules()
    } finally {
      setRefreshing(false)
    }
  }

  async function open(module: AppModule) {
    if (opening.current) return
    opening.current = true
    setOpeningId(module.id)
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => undefined)
    try {
      prefetchModule(module.id)
      await selectModule(module.id)
    } catch {
      setFailedModule(module)
      scroll.current?.scrollTo({ y: 0, animated: !reduceMotion })
    } finally {
      opening.current = false
      setOpeningId(null)
    }
  }

  return (
    <View style={[styles.page, { paddingTop: insets.top }]}>
      <StatusBar style="light" />
      <View style={styles.heroWrap}>
        <BrandBackdrop />
        <Image
          accessible={false}
          pointerEvents="none"
          source={require('../../assets/sighosp-login-mobile.webp')}
          resizeMode="cover"
          style={styles.artwork}
        />
        <View style={[styles.hero, contentFrame(layout)]}>
          <View style={styles.heroTop}>
            <Image
              accessibilityLabel="SIGHosp"
              accessibilityRole="image"
              resizeMode="contain"
              source={require('../../assets/sighosp-login-logo.png')}
              style={[styles.logo, layout.isTablet && styles.logoTablet]}
            />
            <View style={styles.accountActions}>
            <InboxBell />
            <PressableScale
              accessibilityLabel={profileLabel}
              accessibilityRole="button"
              accessibilityState={{ disabled: !!openingId }}
              disabled={!!openingId}
              style={[styles.profile, !!openingId && styles.dimmed]}
              onPress={() => navigation.navigate('Profile')}
            >
              <View style={styles.avatar}>
                <Text accessible={false} maxFontSizeMultiplier={1.5} style={styles.avatarText}>
                  {initials(user?.name)}
                </Text>
              </View>
              <Text accessible={false} numberOfLines={1} style={styles.profileLabel}>Perfil</Text>
            </PressableScale>
            </View>
          </View>
          <Text accessibilityRole="header" style={[styles.hello, layout.isTablet && styles.helloTablet]}>
            {firstName ? `Olá, ${firstName}` : 'Olá'}
          </Text>
        </View>
      </View>

      <View style={[styles.sheet, layout.isTablet && styles.sheetTablet]}>
        <ScrollView
          ref={scroll}
          contentContainerStyle={[styles.scroll, { paddingBottom: Math.max(insets.bottom, 24) + 20 }]}
          refreshControl={<PullRefreshControl refreshing={refreshing} onRefresh={() => void refresh()} />}
          showsVerticalScrollIndicator={false}
          style={styles.scroller}
        >
          <View style={contentFrame(layout)}>
            <View style={styles.sectionHead}>
              <Text accessibilityRole="header" style={styles.sectionTitle}>Módulos</Text>
              <View style={styles.sectionRule} />
            </View>

            {modules.length === 0 ? (
              <View style={styles.recovery}>
                {modulesError ? (
                  <ErrorFeedback key={modulesError} {...listNotices[modulesError]} />
                ) : (
                  <EmptyState icon={Layers} message="Nenhum módulo liberado" hint="Peça ao administrador para liberar o acesso à sua conta." />
                )}
                <PrimaryButton
                  loading={refreshing}
                  title={refreshing ? 'Atualizando…' : refreshLabel}
                  tone="soft"
                  onPress={() => void refresh()}
                />
              </View>
            ) : (
              <FadeIn>
                {modulesError ? (
                  <View style={styles.openFailure}>
                    <ErrorFeedback key={modulesError} {...listNotices[modulesError]} />
                  </View>
                ) : null}
                {failedModule ? (
                  <View style={[styles.recovery, styles.openFailure]}>
                    <ErrorFeedback
                      key={failedModule.id}
                      title={`Não foi possível abrir ${failedModule.name}`}
                      message="Tente novamente em alguns instantes."
                    />
                    <PrimaryButton
                      disabled={!!openingId}
                      loading={openingId === failedModule.id}
                      title="Tentar novamente"
                      tone="soft"
                      onPress={() => void open(failedModule)}
                    />
                  </View>
                ) : null}
                <Animated.View layout={reduceMotion ? undefined : reflow}>
                  <View style={styles.doors}>
                    {available.map((module) => (
                      <ModuleCard
                        key={module.id}
                        module={module}
                        width={cardWidth}
                        disabled={!!openingId}
                        loading={openingId === module.id}
                        pulse={pulses[module.id]}
                        onPress={() => void open(module)}
                      />
                    ))}
                  </View>
                </Animated.View>
              </FadeIn>
            )}
          </View>
        </ScrollView>
        <PullRefreshIndicator safeArea={false} top={8} visible={refreshing} />
      </View>
    </View>
  )
}

type ModuleCardProps = {
  module: AppModule
  /** Largura do cartão na grade; sem valor, ocupa a linha inteira. */
  width?: number
  pulse?: ModulePulse
  disabled: boolean
  loading: boolean
  onPress: () => void
}

function ModuleCard({ module, width, pulse, disabled, loading, onPress }: ModuleCardProps) {
  const look = moduleLook(module.id, module.icon)
  const reduceMotion = useReduceMotion()
  const label = [module.name, look.blurb, pulse?.label].filter(Boolean).join(', ')

  return (
    <Pressable
      accessibilityHint="Abre o módulo"
      accessibilityLabel={loading ? `Abrindo ${module.name}` : label}
      accessibilityRole="button"
      accessibilityState={{ busy: loading, disabled }}
      disabled={disabled}
      style={width ? { width } : undefined}
      onPress={onPress}
    >
      {({ pressed }) => (
        <Animated.View
          style={[
            styles.card,
            (pressed || loading) && styles.cardOpening,
            disabled && !loading && styles.dimmed,
            !reduceMotion && {
              transitionProperty: 'transform',
              transitionDuration: pressed ? 100 : motion.fast,
              transform: [{ scale: pressed ? 0.98 : 1 }],
            },
          ]}
        >
          <View style={styles.mark}>
            {loading ? (
              <LoadingDots color={colors.navy} />
            ) : (
              <look.Icon accessible={false} color={colors.accentDeep} size={28} strokeWidth={1.75} />
            )}
          </View>
          <View>
            <Text style={styles.name}>{module.name}</Text>
            <Text style={styles.blurb}>{look.blurb}</Text>
            {pulse?.count ? (
              <View style={styles.pulse}>
                <Text style={styles.pulseText}>{pulse.label}</Text>
              </View>
            ) : null}
          </View>
        </Animated.View>
      )}
    </Pressable>
  )
}

const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: colors.navy },
  heroWrap: { overflow: 'hidden' },
  scroller: { flex: 1 },
  scroll: { flexGrow: 1 },
  dimmed: { opacity: 0.5 },
  hero: { paddingTop: 16, paddingBottom: SHEET_RADIUS + 24 },
  artwork: { ...StyleSheet.absoluteFill, width: '100%', height: '100%', opacity: 0.42 },
  heroTop: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 16 },
  accountActions: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  logo: { width: 156, aspectRatio: 1397 / 340, flexShrink: 1 },
  logoTablet: { width: 200 },
  profile: { minHeight: 48, flexDirection: 'row', alignItems: 'center', gap: 8, flexShrink: 0 },
  avatar: {
    width: 48,
    height: 48,
    borderRadius: radius.pill,
    backgroundColor: colors.accent,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarText: { color: colors.white, fontFamily: font.bold, fontSize: 15 },
  profileLabel: { color: colors.onDark, fontFamily: font.semibold, fontSize: typography.label.fontSize },
  hello: { color: colors.onDark, fontFamily: font.extrabold, fontSize: 30, lineHeight: 36, letterSpacing: -0.6, marginTop: 24 },
  helloTablet: { fontSize: 34, lineHeight: 40, marginTop: 32 },
  sheet: {
    flex: 1,
    marginTop: -SHEET_RADIUS,
    paddingTop: 24,
    backgroundColor: colors.page,
    borderTopLeftRadius: SHEET_RADIUS,
    borderTopRightRadius: SHEET_RADIUS,
    overflow: 'hidden',
  },
  sheetTablet: { paddingTop: 32 },
  sectionHead: { marginBottom: 16, gap: 8 },
  sectionTitle: { color: colors.ink, fontFamily: font.bold, fontSize: 22, lineHeight: 28, letterSpacing: -0.4 },
  sectionRule: { width: 28, height: 3, borderRadius: radius.pill, backgroundColor: colors.accent },
  recovery: { width: '100%', maxWidth: 460, alignSelf: 'center', gap: 16, flexGrow: 1, justifyContent: 'center' },
  openFailure: { marginBottom: 20 },
  doors: { flexDirection: 'row', flexWrap: 'wrap', gap: CARD_GAP },
  card: {
    flexGrow: 1,
    gap: 12,
    padding: 16,
    borderRadius: radius.lg,
    borderWidth: 1.5,
    borderColor: colors.line,
    backgroundColor: colors.surface,
  },
  cardOpening: { borderColor: colors.accentDeep },
  mark: { height: 28, alignSelf: 'flex-start', justifyContent: 'center' },
  name: { color: colors.ink, fontFamily: font.extrabold, ...typography.section, letterSpacing: -0.3 },
  blurb: { color: colors.muted, fontFamily: font.medium, ...typography.secondary, marginTop: 2 },
  pulse: { alignSelf: 'flex-start', marginTop: 10, paddingHorizontal: 12, paddingVertical: 6, borderRadius: radius.pill, backgroundColor: colors.accent },
  pulseText: { color: colors.onAccent, fontFamily: font.bold, fontSize: 14, lineHeight: 18, fontVariant: ['tabular-nums'] },
})
