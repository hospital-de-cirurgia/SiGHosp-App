import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { getFocusedRouteNameFromRoute, NavigationContainer, DefaultTheme } from '@react-navigation/native'
import { createBottomTabNavigator, type BottomTabBarProps } from '@react-navigation/bottom-tabs'
import { createNativeStackNavigator, type NativeStackNavigationOptions } from '@react-navigation/native-stack'
import { StatusBar } from 'expo-status-bar'
import { useFonts } from 'expo-font'
import { SourceSans3_400Regular, SourceSans3_500Medium, SourceSans3_600SemiBold, SourceSans3_700Bold, SourceSans3_800ExtraBold } from '@expo-google-fonts/source-sans-3'
import { AvaliacoesIcon, FormulariosIcon, InicioIcon, NovaAvaliacaoIcon, RascunhosIcon } from './src/components/SighospIcons'
import * as Haptics from 'expo-haptics'
import { Keyboard, Platform, StyleSheet, Text, View, useWindowDimensions } from 'react-native'
import Reanimated, { Easing, useAnimatedStyle, useSharedValue, withSpring, withTiming } from 'react-native-reanimated'
import { GestureHandlerRootView } from 'react-native-gesture-handler'
import { SafeAreaProvider, useSafeAreaInsets } from 'react-native-safe-area-context'
import { api } from './src/api/client'
import { AuthProvider, useAuth } from './src/auth/AuthProvider'
import { can, PERMS } from './src/auth/permissions'
import type { AuthStack, DashboardsStack, EvaluationsStack, FormsStack, HomeStack, ModulesStack, TabParam } from './src/navigation/types'
import { EvaluationScreen } from './src/screens/EvaluationScreen'
import { EvaluationsScreen } from './src/screens/EvaluationsScreen'
import { ForgotPasswordScreen } from './src/screens/ForgotPasswordScreen'
import { FormEditorScreen } from './src/screens/FormEditorScreen'
import { FormsScreen } from './src/screens/FormsScreen'
import { DashboardScreen } from './src/screens/DashboardScreen'
import { InboxProvider } from './src/components/Inbox'
import { DashboardsHomeScreen } from './src/screens/DashboardsHomeScreen'
import { HomeScreen } from './src/screens/HomeScreen'
import { LoginScreen } from './src/screens/LoginScreen'
import { UpdateRequiredScreen } from './src/screens/UpdateRequiredScreen'
import { useRequiredRelease } from './src/updates/requiredRelease'
import { ModulesScreen } from './src/screens/ModulesScreen'
import { PatrimonioScreen } from './src/screens/PatrimonioScreen'
import { ProfileScreen } from './src/screens/ProfileScreen'
import { ResetPasswordScreen } from './src/screens/ResetPasswordScreen'
import { MODULE_DASHBOARDS, MODULE_FORMULARIOS, MODULE_PATRIMONIO } from './src/api/types'
import { DASHBOARDS_KEY, peekEntry } from './src/modules/entry'
import type { DashboardSummary } from './src/api/dashboards'
import { CreateLeadProvider, useCreateLead } from './src/navigation/createLead'
import { MODULE_NAV_RAIL_MARGIN, MODULE_NAV_RAIL_SPACE, MODULE_NAV_RAIL_WIDTH, MODULE_TAB_BAR_HEIGHT, moduleDockBottom } from './src/navigation/moduleDock'
import { FadeIn, MotionPreferenceProvider, PressableScale, useReduceMotion } from './src/components/motion'
import { IntroSplash } from './src/components/IntroSplash'
import { isTabletWindow, LayoutWidth, useLayout } from './src/layout'
import { colors, font, motion, radius, typography } from './src/theme'

const AuthStackNav = createNativeStackNavigator<AuthStack>()
const HomeStackNav = createNativeStackNavigator<HomeStack>()
const FormsStackNav = createNativeStackNavigator<FormsStack>()
const EvaluationsStackNav = createNativeStackNavigator<EvaluationsStack>()
const ModulesStackNav = createNativeStackNavigator<ModulesStack>()
const DashboardsStackNav = createNativeStackNavigator<DashboardsStack>()
const Tabs = createBottomTabNavigator<TabParam>()

const authScreenOptions: NativeStackNavigationOptions = {
  headerShown: false,
  animation: 'fade',
  animationDuration: 220,
  contentStyle: { backgroundColor: colors.page },
}

const screenOptions: NativeStackNavigationOptions = {
  headerShown: false,
  animation: 'slide_from_right',
  contentStyle: { backgroundColor: colors.page },
}

const tabIcon = {
  Inicio: InicioIcon,
  Avaliacoes: AvaliacoesIcon,
  Rascunhos: RascunhosIcon,
  Formularios: FormulariosIcon,
} as const

const tabLabel: Record<string, string> = {
  Inicio: 'Início',
  Avaliacoes: 'Avaliações',
  Rascunhos: 'Rascunhos',
  Formularios: 'Formulários',
}

const tabLabelShort: Record<string, string> = {
  Inicio: 'Início',
  Avaliacoes: 'Aval.',
  Rascunhos: 'Rasc.',
  Formularios: 'Form.',
}

const ISLAND_MAX = 520
const INDICATOR_WIDTH = 28
const INDICATOR_SPRING = { damping: 24, stiffness: 280, mass: 0.9, overshootClamping: true }
const EASE_OUT = Easing.bezier(0.23, 1, 0.32, 1)

function NovaCreateButton({
  tablet,
  support,
  onPress,
}: {
  tablet: boolean
  support: boolean
  onPress: () => void
}) {
  const ink = support ? colors.onDarkMuted : colors.accent
  return (
    <PressableScale
      accessibilityHint="Começa uma nova avaliação"
      accessibilityLabel="Nova avaliação"
      accessibilityRole="button"
      onPress={onPress}
      pressedStyle={styles.novaCreateDown}
      style={[styles.novaCreate, tablet ? styles.novaCreateRail : styles.novaCreateIsland]}
    >
      <NovaAvaliacaoIcon color={ink} size={22} strokeWidth={2.25} />
      <Text numberOfLines={tablet ? 2 : 1} style={[styles.novaCreateLabel, tablet && styles.novaCreateLabelRail, { color: ink }]}>
        {tablet ? 'Nova avaliação' : 'Nova'}
      </Text>
    </PressableScale>
  )
}

function DraftBadge({ count }: { count: number }) {
  return (
    <View style={styles.badge}>
      <Text style={styles.badgeText}>{count > 9 ? '9+' : String(count)}</Text>
    </View>
  )
}

function useDraftCount(enabled: boolean, tick: unknown): number {
  const [draftCount, setDraftCount] = useState(0)
  useEffect(() => {
    if (!enabled) return
    let active = true
    api<{ data?: { drafts?: number } }>('/api/v1/formularios/evaluations/summary')
      .then((body) => {
        if (active) setDraftCount(Number(body?.data?.drafts ?? 0))
      })
      .catch(() => {
        if (active) setDraftCount(0)
      })
    return () => {
      active = false
    }
  }, [enabled, tick])
  return draftCount
}

function useKeyboardVisible(): boolean {
  const [visible, setVisible] = useState(false)
  useEffect(() => {
    const show = Keyboard.addListener(Platform.OS === 'ios' ? 'keyboardWillShow' : 'keyboardDidShow', () => setVisible(true))
    const hide = Keyboard.addListener(Platform.OS === 'ios' ? 'keyboardWillHide' : 'keyboardDidHide', () => setVisible(false))
    return () => {
      show.remove()
      hide.remove()
    }
  }, [])
  return visible
}

function FloatingTabBar({ state, navigation }: BottomTabBarProps) {
  const insets = useSafeAreaInsets()
  const layout = useLayout()
  const { user } = useAuth()
  const canEvaluate = can(user, PERMS.evaluationsManage)
  const createLead = useCreateLead()
  const reduceMotion = useReduceMotion()
  const keyboardOpen = useKeyboardVisible()
  const [tabFrames, setTabFrames] = useState<Record<string, { pos: number; size: number }>>({})
  const currentRoute = state.routes[state.index]
  const nested = getFocusedRouteNameFromRoute(currentRoute)
  const hidden = nested === 'EvaluationEditor' || nested === 'FormEditor'
  const draftCount = useDraftCount(!hidden, state.index)

  const tablet = layout.isTablet
  const frame = tabFrames[currentRoute.key]
  const indicatorX = frame ? (tablet ? frame.pos : frame.pos + (frame.size - INDICATOR_WIDTH) / 2) : null
  const keyboardGone = keyboardOpen && !tablet
  const gone = hidden || keyboardGone

  function measureTab(key: string, pos: number, size: number) {
    setTabFrames((current) => (current[key]?.pos === pos && current[key]?.size === size ? current : { ...current, [key]: { pos, size } }))
  }

  const slide = useSharedValue(0)
  const indicatorOpacity = useSharedValue(0)
  const dockHide = useSharedValue(0)
  const placed = useRef(false)

  useEffect(() => {
    placed.current = false
  }, [tablet])

  useEffect(() => {
    const visible = indicatorX !== null ? 1 : 0
    if (indicatorX !== null && (reduceMotion || !placed.current)) {
      placed.current = true
      slide.set(indicatorX)
      indicatorOpacity.set(1)
      return
    }
    if (reduceMotion) {
      indicatorOpacity.set(visible)
      if (indicatorX !== null) slide.set(indicatorX)
      return
    }
    indicatorOpacity.set(withTiming(visible, { duration: motion.fast, easing: EASE_OUT }))
    if (indicatorX !== null) slide.set(withSpring(indicatorX, INDICATOR_SPRING))
  }, [indicatorOpacity, indicatorX, reduceMotion, slide])

  useEffect(() => {
    // Teclado some e volta o tempo todo: a ilha acompanha sem atraso.
    if (keyboardGone) {
      dockHide.set(1)
      return
    }
    if (reduceMotion) {
      dockHide.set(hidden ? 1 : 0)
      return
    }
    dockHide.set(withTiming(hidden ? 1 : 0, { duration: hidden ? motion.fast : motion.base, easing: EASE_OUT }))
  }, [dockHide, hidden, keyboardGone, reduceMotion])

  const indicatorStyle = useAnimatedStyle(() => ({
    opacity: indicatorOpacity.get(),
    transform: tablet ? [{ translateY: slide.get() }] : [{ translateX: slide.get() }],
  }))
  const dockStyle = useAnimatedStyle(() => {
    const hide = dockHide.get()
    return {
      opacity: 1 - hide,
      transform: tablet ? [{ translateX: hide * -18 }] : [{ translateY: hide * 18 }],
    }
  })

  function openNewEvaluation() {
    if (Platform.OS !== 'web') void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => undefined)
    navigation.navigate(currentRoute.name, { screen: 'EvaluationEditor', params: { pick: true }, initial: false })
  }

  function renderTabletTab(route: (typeof state.routes)[number]) {
    const active = currentRoute.key === route.key
    const Icon = tabIcon[route.name as keyof typeof tabIcon] ?? InicioIcon
    const fullLabel = tabLabel[route.name] ?? route.name
    const showDrafts = route.name === 'Rascunhos' && draftCount > 0
    return (
      <PressableScale
        key={route.key}
        accessibilityHint={route.name === 'Rascunhos' ? 'Avaliações ainda não concluídas' : undefined}
        accessibilityLabel={showDrafts ? `${fullLabel}, ${draftCount} rascunho${draftCount === 1 ? '' : 's'}` : fullLabel}
        accessibilityRole="tab"
        accessibilityState={{ selected: active }}
        onPress={() => {
          const event = navigation.emit({ type: 'tabPress', target: route.key, canPreventDefault: true })
          if (active || event.defaultPrevented) return
          if (Platform.OS !== 'web') void Haptics.selectionAsync().catch(() => undefined)
          navigation.navigate(route.name)
        }}
        onLayout={(event) => measureTab(route.key, event.nativeEvent.layout.y, event.nativeEvent.layout.height)}
        style={styles.railTab}
      >
        <View>
          <Icon color={active ? colors.onDark : colors.onDarkMuted} size={24} strokeWidth={active ? 2.4 : 2.15} />
          {showDrafts ? <DraftBadge count={draftCount} /> : null}
        </View>
        <Text numberOfLines={2} style={[styles.railTabLabel, active && styles.tabLabelOn]}>
          {fullLabel}
        </Text>
      </PressableScale>
    )
  }

  function renderTab(route: (typeof state.routes)[number]) {
    const active = currentRoute.key === route.key
    const Icon = tabIcon[route.name as keyof typeof tabIcon] ?? InicioIcon
    const fullLabel = tabLabel[route.name] ?? route.name
    let label = fullLabel
    if (layout.width < 400) label = tabLabelShort[route.name] ?? fullLabel
    else if (layout.width < 420 && route.name === 'Formularios') label = 'Form.'
    const showDrafts = route.name === 'Rascunhos' && draftCount > 0
    return (
      <PressableScale
        key={route.key}
        accessibilityHint={route.name === 'Rascunhos' ? 'Avaliações ainda não concluídas' : undefined}
        accessibilityLabel={showDrafts ? `${fullLabel}, ${draftCount} rascunho${draftCount === 1 ? '' : 's'}` : fullLabel}
        accessibilityRole="tab"
        accessibilityState={{ selected: active }}
        onPress={() => {
          const event = navigation.emit({ type: 'tabPress', target: route.key, canPreventDefault: true })
          if (active || event.defaultPrevented) return
          if (Platform.OS !== 'web') void Haptics.selectionAsync().catch(() => undefined)
          navigation.navigate(route.name)
        }}
        onLayout={(event) => measureTab(route.key, event.nativeEvent.layout.x, event.nativeEvent.layout.width)}
        style={styles.tab}
      >
        <View>
          <Icon color={active ? colors.onDark : colors.onDarkMuted} size={24} strokeWidth={active ? 2.4 : 2.15} />
          {showDrafts ? <DraftBadge count={draftCount} /> : null}
        </View>
        <Text numberOfLines={1} style={[styles.tabLabel, active && styles.tabLabelOn]}>
          {label}
        </Text>
      </PressableScale>
    )
  }

  if (tablet) {
    return (
      <Reanimated.View
        accessibilityElementsHidden={gone}
        importantForAccessibility={gone ? 'no-hide-descendants' : 'auto'}
        pointerEvents={gone ? 'none' : 'box-none'}
        style={[styles.railDock, { left: insets.left + MODULE_NAV_RAIL_MARGIN, top: insets.top + MODULE_NAV_RAIL_MARGIN, bottom: insets.bottom + MODULE_NAV_RAIL_MARGIN }, dockStyle]}
      >
        <View style={styles.rail}>
          {canEvaluate ? (
            <>
              <View style={styles.railCreate}>
                <NovaCreateButton support={createLead} tablet onPress={openNewEvaluation} />
              </View>
              <View style={styles.railDivider} />
            </>
          ) : null}
          <View accessibilityRole="tablist" style={styles.railItems}>
            {indicatorX !== null ? (
              <Reanimated.View
                pointerEvents="none"
                style={[styles.railIndicator, { height: frame?.size ?? 0 }, indicatorStyle]}
              >
                <View style={styles.railIndicatorMark} />
              </Reanimated.View>
            ) : null}
            {state.routes.map(renderTabletTab)}
          </View>
        </View>
      </Reanimated.View>
    )
  }

  return (
    <Reanimated.View
      accessibilityElementsHidden={gone}
      importantForAccessibility={gone ? 'no-hide-descendants' : 'auto'}
      pointerEvents={gone ? 'none' : 'box-none'}
      style={[styles.dock, { paddingBottom: moduleDockBottom(insets.bottom) }, dockStyle]}
    >
      <View pointerEvents="box-none" style={[styles.dockColumn, { maxWidth: ISLAND_MAX }]}>
        <View style={styles.island}>
          <View style={styles.track}>
            <View accessibilityRole="tablist" style={styles.tablistRow}>
              {indicatorX !== null ? (
                <Reanimated.View
                  pointerEvents="none"
                  style={[styles.indicator, indicatorStyle]}
                />
              ) : null}
              {state.routes.slice(0, 2).map(renderTab)}
              {canEvaluate ? <View key="new-evaluation-gap" importantForAccessibility="no-hide-descendants" style={styles.createSlot} /> : null}
              {state.routes.slice(2).map(renderTab)}
            </View>
            {canEvaluate ? (
              <View pointerEvents="box-none" style={styles.createOverlay}>
                <NovaCreateButton support={createLead} tablet={false} onPress={openNewEvaluation} />
              </View>
            ) : null}
          </View>
        </View>
      </View>
    </Reanimated.View>
  )
}

function RailFree({ children }: { children: React.ReactNode }) {
  const { width } = useWindowDimensions()
  return <LayoutWidth leading={0} width={width}>{children}</LayoutWidth>
}

function EvaluationEditorScreen(props: React.ComponentProps<typeof EvaluationScreen>) {
  return <RailFree><EvaluationScreen {...props} /></RailFree>
}

function FormEditorRailFree(props: React.ComponentProps<typeof FormEditorScreen>) {
  return <RailFree><FormEditorScreen {...props} /></RailFree>
}

function HomeNav() {
  return (
    <HomeStackNav.Navigator screenOptions={screenOptions}>
      <HomeStackNav.Screen name="HomeMain" component={HomeScreen} />
      <HomeStackNav.Screen name="EvaluationEditor" component={EvaluationEditorScreen} />
    </HomeStackNav.Navigator>
  )
}

function FormsNav() {
  return (
    <FormsStackNav.Navigator screenOptions={screenOptions}>
      <FormsStackNav.Screen name="FormsList" component={FormsScreen} />
      <FormsStackNav.Screen name="FormEditor" component={FormEditorRailFree} />
      <FormsStackNav.Screen name="EvaluationEditor" component={EvaluationEditorScreen} />
    </FormsStackNav.Navigator>
  )
}

function SavedList() {
  return <EvaluationsScreen mode="saved" />
}

function LibraryList() {
  return <EvaluationsScreen mode="library" />
}

function evaluationsNav(List: () => React.JSX.Element) {
  return function EvaluationsNav() {
    return (
      <EvaluationsStackNav.Navigator screenOptions={screenOptions}>
        <EvaluationsStackNav.Screen name="EvaluationsList" component={List} />
        <EvaluationsStackNav.Screen name="EvaluationEditor" component={EvaluationEditorScreen} />
      </EvaluationsStackNav.Navigator>
    )
  }
}

const SavedNav = evaluationsNav(SavedList)
const LibraryNav = evaluationsNav(LibraryList)

function ModulesNav() {
  return (
    <ModulesStackNav.Navigator screenOptions={screenOptions}>
      <ModulesStackNav.Screen name="ModulesMain" component={ModulesScreen} />
      <ModulesStackNav.Screen name="Profile" component={ProfileScreen} />
    </ModulesStackNav.Navigator>
  )
}

function DashboardsNav() {
  const cached = peekEntry<DashboardSummary[]>(DASHBOARDS_KEY)
  const direct = cached?.length === 1 ? cached[0] : null
  return (
    <DashboardsStackNav.Navigator initialRouteName={direct ? 'Dashboard' : 'DashboardsHome'} screenOptions={screenOptions}>
      <DashboardsStackNav.Screen name="DashboardsHome" component={DashboardsHomeScreen} />
      <DashboardsStackNav.Screen
        name="Dashboard"
        component={DashboardScreen}
        initialParams={direct ? { id: direct.id, name: direct.name, direct: true } : undefined}
        options={({ route }) => (route.params?.direct ? { animation: 'none' } : {})}
      />
    </DashboardsStackNav.Navigator>
  )
}

function AppTabs() {
  const layout = useLayout()
  const insets = useSafeAreaInsets()
  const railSpace = layout.isTablet ? insets.left + MODULE_NAV_RAIL_SPACE : 0

  return (
    <LayoutWidth leading={railSpace} width={Math.max(0, layout.width - railSpace)}>
      <Tabs.Navigator
        initialRouteName="Inicio"
        tabBar={(props) => <FloatingTabBar {...props} />}
        screenOptions={{
          headerShown: false,
          animation: 'none',
          sceneStyle: { backgroundColor: colors.page },
          tabBarPosition: 'bottom',
          tabBarStyle: { position: 'absolute', backgroundColor: 'transparent', borderTopWidth: 0, elevation: 0 },
        }}
      >
        <Tabs.Screen name="Inicio" component={HomeNav} options={{ title: 'Início' }} />
        <Tabs.Screen name="Avaliacoes" component={SavedNav} options={{ title: 'Avaliações' }} />
        <Tabs.Screen name="Rascunhos" component={LibraryNav} options={{ title: tabLabel.Rascunhos }} />
        <Tabs.Screen name="Formularios" component={FormsNav} options={{ title: 'Formulários' }} />
      </Tabs.Navigator>
    </LayoutWidth>
  )
}

function useOrientationPolicy() {
  const { width, height } = useWindowDimensions()
  const tablet = isTabletWindow(Math.max(width, height), Math.min(width, height))
  useEffect(() => {
    if (Platform.OS === 'web') return
    // O app já instalado não tem esse módulo nativo; ele chega com a build nova.
    // Carregar sob demanda evita derrubar o bundle atual enquanto ela não termina.
    try {
      // eslint-disable-next-line @typescript-eslint/no-require-imports -- o módulo nativo só existe na build nova
      const ScreenOrientation = require('expo-screen-orientation') as typeof import('expo-screen-orientation')
      void ScreenOrientation.lockAsync(tablet ? ScreenOrientation.OrientationLock.DEFAULT : ScreenOrientation.OrientationLock.PORTRAIT_UP).catch(() => undefined)
    } catch {
      /* dev client antigo */
    }
  }, [tablet])
}

function AuthNav() {
  return (
    <AuthStackNav.Navigator initialRouteName="Login" screenOptions={authScreenOptions}>
      <AuthStackNav.Screen name="Login" component={LoginScreen} />
      <AuthStackNav.Screen name="ForgotPassword" component={ForgotPasswordScreen} />
      <AuthStackNav.Screen name="ResetPassword" component={ResetPasswordScreen} />
    </AuthStackNav.Navigator>
  )
}

const moduleStages: Partial<Record<string, () => React.JSX.Element>> = {
  [MODULE_FORMULARIOS]: AppTabs,
  [MODULE_DASHBOARDS]: DashboardsNav,
  [MODULE_PATRIMONIO]: PatrimonioScreen,
}

/**
 * Troca de módulo como no auth-flow do React Navigation: árvores distintas,
 * sem stack intermediário com key/replace (que quebrava no native-stack).
 */
function ModuleStage() {
  const { selectedModule } = useAuth()
  const Stage = moduleStages[selectedModule ?? ''] ?? ModulesNav

  return (
    <FadeIn key={selectedModule ?? 'modules'} duration={motion.fast} style={styles.root}>
      <Stage />
    </FadeIn>
  )
}

function Gate({ fontsReady }: { fontsReady: boolean }) {
  const release = useRequiredRelease()
  const { user, ready } = useAuth()
  const [introVisible, setIntroVisible] = useState(true)
  const finishIntro = useCallback(() => setIntroVisible(false), [])
  const appReady = fontsReady && ready && release.status !== 'checking'
  return (
    <View style={styles.startup}>
      {appReady ? (
        <View
          style={styles.root}
          accessibilityElementsHidden={introVisible}
          importantForAccessibility={introVisible ? 'no-hide-descendants' : 'auto'}
          pointerEvents={introVisible ? 'none' : 'auto'}
        >
          {release.status === 'required' ? <UpdateRequiredScreen policy={release.policy} /> : user ? (
            <InboxProvider key={user.id} userId={user.id}><ModuleStage /></InboxProvider>
          ) : <AuthNav />}
        </View>
      ) : null}
      {introVisible ? <IntroSplash ready={appReady} onDone={finishIntro} /> : null}
    </View>
  )
}

const navTheme = {
  ...DefaultTheme,
  colors: { ...DefaultTheme.colors, background: colors.page, primary: colors.navy },
}

export default function App() {
  useOrientationPolicy()
  const [fontsLoaded, fontError] = useFonts({
    SourceSans3_400Regular,
    SourceSans3_500Medium,
    SourceSans3_600SemiBold,
    SourceSans3_700Bold,
    SourceSans3_800ExtraBold,
  })

  const linking = useMemo(
    () => ({
      prefixes: ['sighosp://'],
      config: {
        screens: {
          ResetPassword: {
            path: 'reset-password',
            parse: {
              token: (value: string) => value,
              email: (value: string) => decodeURIComponent(value),
            },
          },
          Login: 'login',
          ForgotPassword: 'forgot-password',
        },
      },
    }),
    [],
  )

  return (
    <GestureHandlerRootView style={styles.root}>
      <SafeAreaProvider>
        <AuthProvider>
          <MotionPreferenceProvider>
            <CreateLeadProvider>
            <NavigationContainer linking={linking} theme={navTheme}>
              <StatusBar style="dark" />
              <Gate fontsReady={fontsLoaded || Boolean(fontError)} />
            </NavigationContainer>
            </CreateLeadProvider>
          </MotionPreferenceProvider>
        </AuthProvider>
      </SafeAreaProvider>
    </GestureHandlerRootView>
  )
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  startup: { flex: 1, backgroundColor: colors.dark },
  dock: {
    position: 'absolute',
    left: 12,
    right: 12,
    bottom: 0,
    alignItems: 'center',
  },
  dockColumn: { position: 'relative', width: '100%' },
  novaCreate: {
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
    borderRadius: radius.lg,
    backgroundColor: colors.darkLift,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.darkLiftStrong,
  },
  novaCreateIsland: { width: 56, height: 56, minWidth: 48, minHeight: 48 },
  novaCreateRail: { width: 100, minHeight: 72, paddingHorizontal: 8, paddingVertical: 8 },
  novaCreateDown: { backgroundColor: colors.darkLiftStrong },
  novaCreateLabel: {
    fontFamily: font.semibold,
    fontSize: typography.label.fontSize,
    lineHeight: typography.label.lineHeight,
    textAlign: 'center',
  },
  novaCreateLabelRail: { width: '100%' },
  island: {
    width: '100%',
    height: MODULE_TAB_BAR_HEIGHT,
    borderRadius: 24,
    paddingHorizontal: 8,
    justifyContent: 'center',
    backgroundColor: colors.navy,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.darkLiftStrong,
    shadowColor: colors.navy,
    shadowOpacity: 0.1,
    shadowRadius: 16,
    shadowOffset: { width: 0, height: 8 },
    elevation: 4,
  },
  track: { flex: 1, alignSelf: 'stretch', position: 'relative' },
  tablistRow: { flex: 1, flexDirection: 'row', position: 'relative' },
  createSlot: { width: 68 },
  createOverlay: { ...StyleSheet.absoluteFill, alignItems: 'center', justifyContent: 'center' },
  indicator: {
    position: 'absolute',
    top: 4,
    left: 0,
    width: INDICATOR_WIDTH,
    height: 4,
    backgroundColor: colors.accent,
    borderRadius: 999,
  },
  tab: { flex: 1, minWidth: 0, minHeight: 48, alignItems: 'center', justifyContent: 'center', gap: 4, paddingHorizontal: 2 },
  tabLabel: { color: colors.onDarkMuted, fontFamily: font.medium, fontSize: typography.label.fontSize, textAlign: 'center', width: '100%' },
  tabLabelOn: { color: colors.onDark, fontFamily: font.semibold },
  railDock: { position: 'absolute', zIndex: 10, width: MODULE_NAV_RAIL_WIDTH, justifyContent: 'center' },
  rail: {
    width: MODULE_NAV_RAIL_WIDTH,
    alignItems: 'center',
    paddingVertical: 8,
    borderRadius: 28,
    backgroundColor: colors.navy,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.darkLiftStrong,
    shadowColor: colors.navy,
    shadowOpacity: 0.1,
    shadowRadius: 16,
    shadowOffset: { width: 0, height: 8 },
    elevation: 8,
  },
  railCreate: {
    marginTop: 4,
  },
  railDivider: { width: 48, height: StyleSheet.hairlineWidth, marginVertical: 12, backgroundColor: colors.darkLiftStrong },
  railItems: { width: '100%', alignItems: 'center', gap: 4, position: 'relative' },
  railIndicator: { position: 'absolute', top: 0, width: 100, borderRadius: 16, backgroundColor: colors.darkLiftStrong, overflow: 'hidden' },
  railIndicatorMark: { position: 'absolute', left: 0, top: 16, bottom: 16, width: 4, borderRadius: 2, backgroundColor: colors.accent },
  railTab: { width: 100, minHeight: 72, alignItems: 'center', justifyContent: 'center', gap: 4, paddingVertical: 8, paddingHorizontal: 4 },
  railTabLabel: { color: colors.onDarkMuted, fontFamily: font.medium, fontSize: typography.label.fontSize, textAlign: 'center', width: '100%' },
  badge: {
    position: 'absolute',
    top: -4,
    right: -8,
    minWidth: 16,
    height: 16,
    paddingHorizontal: 4,
    borderRadius: 8,
    backgroundColor: colors.warnSoft,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1.5,
    borderColor: colors.navy,
  },
  badgeText: { color: colors.warn, fontFamily: font.bold, fontSize: 10, lineHeight: 12 },
})
