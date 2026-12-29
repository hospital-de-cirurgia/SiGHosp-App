import { useCallback, useEffect, useRef, useState } from 'react'
import {
  Image,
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
import { ArrowRight, Clock3, Layers, LockKeyhole, Settings, WifiOff } from 'lucide-react-native'
import Animated, { Easing, LinearTransition } from 'react-native-reanimated'
import { type AppModule } from '../api/types'
import { useAuth } from '../auth/AuthProvider'
import { MODULE_SHEET_RADIUS, ModuleHeader } from '../components/HomeHeader'
import { LoadingDots } from '../components/LoadingDots'
import { ErrorFeedback } from '../components/ErrorFeedback'
import { ModuleCover } from '../components/ModuleCover'
import { FadeIn, PressableScale, useReduceMotion } from '../components/motion'
import { PullRefreshControl, PullRefreshIndicator } from '../components/PullRefreshIndicator'
import { EmptyState, PrimaryButton, useStatusBar } from '../components/ui'
import { cellWidth, contentFrame, useLayout } from '../layout'
import { moduleLook, supportsModule } from '../modules/catalog'
import { InboxBell } from '../components/Inbox'
import { prefetchModule } from '../modules/entry'
import type { ModulesStack } from '../navigation/types'
import { colors, font, motion, radius, shadow, typography } from '../theme'

const CARD_GAP = 12
const TABLET_COLUMNS = 3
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

/** Pelo relógio do aparelho; o plantão da madrugada ainda é “boa noite”. */
function greeting(now: Date) {
  const hour = now.getHours()
  if (hour >= 5 && hour < 12) return 'Bom dia'
  if (hour >= 12 && hour < 18) return 'Boa tarde'
  return 'Boa noite'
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

  useEffect(() => {
    reloadModulesRef.current = reloadModules
  }, [reloadModules])

  useFocusEffect(
    useCallback(() => {
      void reloadModulesRef.current()
    }, []),
  )

  const available = modules.filter((module) => supportsModule(module.id))
  // Tablet: três por linha. Telefone: empilhados, baixos o bastante para três caberem na tela.
  const columns = layout.isTablet ? TABLET_COLUMNS : layout.listColumns
  const cardWidth = Math.floor(cellWidth(layout.innerWidth, columns, CARD_GAP))
  const firstName = user?.name?.trim().split(/\s+/)[0]
  const salutation = firstName ? `${greeting(new Date())}, ${firstName}.` : `${greeting(new Date())}.`
  // Os cartões já mostram quantos são; a linha só diz o que fazer quando há escolha.
  const headerDetail = available.length > 1 ? `${salutation} Escolha um módulo.` : salutation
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

  const brandBar = (
    <View style={styles.brandBar}>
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
          <Settings color={colors.onDark} size={22} strokeWidth={2} />
        </PressableScale>
      </View>
    </View>
  )

  useStatusBar('light')
  return (
    <View style={styles.page}>
      <ModuleHeader bar={brandBar} detail={headerDetail} title="Módulos" />

      <View style={styles.sheet}>
        <ScrollView
          ref={scroll}
          contentContainerStyle={[styles.scroll, { paddingBottom: Math.max(insets.bottom, 24) + 20 }]}
          refreshControl={<PullRefreshControl refreshing={refreshing} onRefresh={() => void refresh()} />}
          showsVerticalScrollIndicator={false}
          style={styles.scroller}
        >
          <View style={[styles.frame, contentFrame(layout)]}>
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
              <FadeIn duration={motion.slow} from={12}>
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
                  <View style={styles.covers}>
                    {available.map((module) => (
                      <ModuleCard
                        key={module.id}
                        module={module}
                        width={cardWidth}
                        disabled={!!openingId}
                        loading={openingId === module.id}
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
  width: number
  disabled: boolean
  loading: boolean
  onPress: () => void
}

function ModuleCard({ module, width, disabled, loading, onPress }: ModuleCardProps) {
  const look = moduleLook(module.id, module.icon)
  const layout = useLayout()

  return (
    <PressableScale
      accessibilityHint="Abre o módulo"
      accessibilityLabel={loading ? `Abrindo ${module.name}` : `${module.name}, ${look.blurb}`}
      accessibilityRole="button"
      accessibilityState={{ busy: loading, disabled }}
      disabled={disabled}
      scaleTo={0.98}
      style={[styles.card, { width }, disabled && !loading && styles.dimmed]}
      onPress={onPress}
    >
      <View style={styles.cardClip}>
        <View style={[styles.cover, layout.isTablet && styles.coverTablet]}>
          <ModuleCover moduleId={module.id} />
        </View>
        <View style={styles.caption}>
          <View style={styles.copy}>
            <Text style={styles.name}>{module.name}</Text>
            <Text style={styles.blurb}>{look.blurb}</Text>
          </View>
          <View style={styles.go}>
            {loading ? (
              <LoadingDots color={colors.onAccent} />
            ) : (
              <ArrowRight accessible={false} color={colors.onAccent} size={20} strokeWidth={2.25} />
            )}
          </View>
        </View>
      </View>
    </PressableScale>
  )
}

const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: colors.page },
  scroller: { flex: 1 },
  scroll: { flexGrow: 1 },
  dimmed: { opacity: 0.5 },
  brandBar: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12, marginBottom: 20 },
  accountActions: { flexDirection: 'row', alignItems: 'center', gap: 8, flexShrink: 0 },
  logo: { width: 156, aspectRatio: 1397 / 340, flexShrink: 1 },
  logoTablet: { width: 200 },
  profile: { width: 48, height: 48, alignItems: 'center', justifyContent: 'center', borderRadius: radius.lg },
  sheet: {
    flex: 1,
    marginTop: -20,
    paddingTop: 20,
    backgroundColor: colors.page,
    borderTopLeftRadius: MODULE_SHEET_RADIUS,
    borderTopRightRadius: MODULE_SHEET_RADIUS,
    overflow: 'hidden',
  },
  frame: { flexGrow: 1 },
  recovery: { width: '100%', maxWidth: 460, alignSelf: 'center', gap: 16, flexGrow: 1, justifyContent: 'center' },
  openFailure: { marginBottom: 20 },
  covers: { flexDirection: 'row', flexWrap: 'wrap', gap: CARD_GAP },
  // `flexGrow` definido faz o PressableScale preencher a altura da linha: os três ficam iguais.
  card: { ...shadow, flexGrow: 0, borderRadius: radius.lg, backgroundColor: colors.white },
  // O recorte fica dentro da superfície para não apagar a sombra do cartão.
  cardClip: { flexGrow: 1, borderRadius: radius.lg, borderWidth: 1, borderColor: colors.line, overflow: 'hidden' },
  cover: { height: 96, backgroundColor: colors.navy },
  coverTablet: { height: 136 },
  caption: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 16, paddingVertical: 12 },
  copy: { flex: 1, minWidth: 0 },
  name: { color: colors.ink, fontFamily: font.semibold, ...typography.section },
  blurb: { color: colors.muted, fontFamily: font.medium, ...typography.meta, marginTop: 2 },
  go: { width: 40, height: 40, borderRadius: radius.pill, backgroundColor: colors.accent, alignItems: 'center', justifyContent: 'center' },
})
