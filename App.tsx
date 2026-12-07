import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { getFocusedRouteNameFromRoute, NavigationContainer, DefaultTheme } from '@react-navigation/native'
import { createBottomTabNavigator, type BottomTabBarProps } from '@react-navigation/bottom-tabs'
import { createNativeStackNavigator, type NativeStackNavigationOptions } from '@react-navigation/native-stack'
import { StatusBar } from 'expo-status-bar'
import { useFonts } from 'expo-font'
import { SourceSans3_400Regular, SourceSans3_500Medium, SourceSans3_600SemiBold, SourceSans3_700Bold, SourceSans3_800ExtraBold } from '@expo-google-fonts/source-sans-3'
import { ClipboardList, FilePenLine, FileText, Home, Plus } from 'lucide-react-native'
import * as Haptics from 'expo-haptics'
import { Animated, Keyboard, Platform, Pressable, StyleSheet, Text, View, useWindowDimensions } from 'react-native'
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
import { DashboardsHomeScreen } from './src/screens/DashboardsHomeScreen'
import { HomeScreen } from './src/screens/HomeScreen'
import { LoginScreen } from './src/screens/LoginScreen'
import { UpdateRequiredScreen } from './src/screens/UpdateRequiredScreen'
import { useRequiredRelease } from './src/updates/requiredRelease'
import { ModulesScreen } from './src/screens/ModulesScreen'
import { ProfileScreen } from './src/screens/ProfileScreen'
import { ResetPasswordScreen } from './src/screens/ResetPasswordScreen'
import { MODULE_DASHBOARDS, MODULE_FORMULARIOS } from './src/api/types'
import { DASHBOARDS_KEY, peekEntry } from './src/modules/entry'
import type { DashboardSummary } from './src/api/dashboards'
import { MODULE_NAV_RAIL_MARGIN, MODULE_NAV_RAIL_SPACE, MODULE_NAV_RAIL_WIDTH, MODULE_TAB_BAR_HEIGHT, moduleDockBottom } from './src/navigation/moduleDock'
import { FadeIn, MotionPreferenceProvider, useReduceMotion } from './src/components/motion'
import { IntroSplash } from './src/components/IntroSplash'
import { isTabletWindow, LayoutWidth, useLayout } from './src/layout'
import { colors, font, motion } from './src/theme'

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
  contentStyle: { backgroundColor: colors.dark },
}

const screenOptions: NativeStackNavigationOptions = {
  headerShown: false,
  animation: 'fade',
  animationDuration: 220,
  contentStyle: { backgroundColor: colors.page },
}

const tabIcon = {
  Inicio: Home,
  Avaliacoes: ClipboardList,
  Salvos: FilePenLine,
  Formularios: FileText,
} as const

const tabLabel: Record<string, string> = {
  Inicio: 'Início',
  Avaliacoes: 'Avaliações',
  Salvos: 'Rascunhos',
  Formularios: 'Formulários',
}

const ISLAND_MAX = 520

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
  const reduceMotion = useReduceMotion()
  const keyboardOpen = useKeyboardVisible()
  const [tabFrames, setTabFrames] = useState<Record<string, { pos: number; size: number }>>({})
  const currentRoute = state.routes[state.index]
  const nested = getFocusedRouteNameFromRoute(currentRoute)
  const hidden = nested === 'EvaluationEditor' || nested === 'FormEditor'
  const draftCount = useDraftCount(!hidden, state.index)

  const tablet = layout.isTablet
  const frame = tabFrames[currentRoute.key]
  const indicatorX = frame ? (tablet ? frame.pos : frame.pos + (frame.size - 24) / 2) : null

  function measureTab(key: string, pos: number, size: number) {
    setTabFrames((current) => (current[key]?.pos === pos && current[key]?.size === size ? current : { ...current, [key]: { pos, size } }))
  }

  const [slide] = useState(() => new Animated.Value(0))
  const [indicatorOpacity] = useState(() => new Animated.Value(0))
  const placed = useRef(false)

  useEffect(() => {
    const visible = indicatorX !== null ? 1 : 0
    if (indicatorX !== null && (reduceMotion || !placed.current)) {
      placed.current = true
      slide.setValue(indicatorX)
      indicatorOpacity.setValue(1)
      return
    }
    if (reduceMotion) {
      indicatorOpacity.setValue(visible)
      return
    }
    const animations = [Animated.timing(indicatorOpacity, { toValue: visible, duration: 160, useNativeDriver: motion.native })]
    if (indicatorX !== null) animations.push(Animated.spring(slide, { toValue: indicatorX, damping: 24, stiffness: 280, mass: 0.9, useNativeDriver: motion.native }))
    const animation = Animated.parallel(animations)
    animation.start()
    return () => animation.stop()
  }, [indicatorX, indicatorOpacity, reduceMotion, slide])

  if (hidden || (keyboardOpen && !tablet)) return null

  function openNewEvaluation() {
    if (Platform.OS !== 'web') void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => undefined)
    navigation.navigate(currentRoute.name, { screen: 'EvaluationEditor', params: { pick: true }, initial: false })
  }

  function renderTabletTab(route: (typeof state.routes)[number]) {
    const active = currentRoute.key === route.key
    const Icon = tabIcon[route.name as keyof typeof tabIcon] ?? Home
    const label = tabLabel[route.name] ?? route.name
    const showDrafts = route.name === 'Salvos' && draftCount > 0
    return (
      <Pressable
        key={route.key}
        accessibilityHint={route.name === 'Salvos' ? 'Avaliações ainda não concluídas' : undefined}
        accessibilityLabel={showDrafts ? `${label}, ${draftCount} rascunho${draftCount === 1 ? '' : 's'}` : label}
        accessibilityRole="tab"
        accessibilityState={{ selected: active }}
        onPress={() => {
          const event = navigation.emit({ type: 'tabPress', target: route.key, canPreventDefault: true })
          if (active || event.defaultPrevented) return
          if (Platform.OS !== 'web') void Haptics.selectionAsync().catch(() => undefined)
          navigation.navigate(route.name)
        }}
        onLayout={(event) => measureTab(route.key, event.nativeEvent.layout.y, event.nativeEvent.layout.height)}
        style={({ pressed }) => [styles.railTab, pressed && styles.tabPressed]}
      >
        <View>
          <Icon color={active ? colors.navy : colors.muted} size={22} strokeWidth={active ? 2.5 : 2} />
          {showDrafts ? <DraftBadge count={draftCount} /> : null}
        </View>
        <Text maxFontSizeMultiplier={1.2} numberOfLines={1} style={[styles.railTabLabel, active && styles.tabLabelOn]}>
          {label}
        </Text>
      </Pressable>
    )
  }

  function renderTab(route: (typeof state.routes)[number]) {
    const active = currentRoute.key === route.key
    const Icon = tabIcon[route.name as keyof typeof tabIcon] ?? Home
    const fullLabel = tabLabel[route.name] ?? route.name
    let label = fullLabel
    if (layout.width < 360) label = ({ Avaliacoes: 'Aval.', Salvos: 'Rasc.', Formularios: 'Form.' }[route.name] ?? fullLabel)
    else if (layout.width < 420 && route.name === 'Formularios') label = 'Form.'
    const showDrafts = route.name === 'Salvos' && draftCount > 0
    return (
      <Pressable
        key={route.key}
        accessibilityHint={route.name === 'Salvos' ? 'Avaliações ainda não concluídas' : undefined}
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
        style={({ pressed }) => [styles.tab, pressed && styles.tabPressed]}
      >
        <View>
          <Icon color={active ? colors.navy : colors.muted} size={tablet ? 21 : 22} strokeWidth={active ? 2.5 : 2} />
          {showDrafts ? <DraftBadge count={draftCount} /> : null}
        </View>
        <Text maxFontSizeMultiplier={1.2} numberOfLines={1} style={[styles.tabLabel, active && styles.tabLabelOn]}>
          {label}
        </Text>
      </Pressable>
    )
  }

  if (tablet) {
    return (
      <View
        pointerEvents="box-none"
        style={[styles.railDock, { left: insets.left + MODULE_NAV_RAIL_MARGIN, top: insets.top + MODULE_NAV_RAIL_MARGIN, bottom: insets.bottom + MODULE_NAV_RAIL_MARGIN }]}
      >
        <View style={styles.rail}>
          {canEvaluate ? (
            <>
              <Pressable
                accessibilityHint="Começa uma nova avaliação"
                accessibilityLabel="Nova avaliação"
                accessibilityRole="button"
                style={({ pressed }) => [styles.railAction, pressed && styles.newEvaluationPressed]}
                onPress={openNewEvaluation}
              >
                <Plus color={colors.white} size={22} strokeWidth={2.5} />
              </Pressable>
              <View style={styles.railDivider} />
            </>
          ) : null}
          <View accessibilityRole="tablist" style={styles.railItems}>
            {indicatorX !== null ? (
              <Animated.View
                pointerEvents="none"
                style={[styles.railIndicator, { height: frame?.size ?? 0, opacity: indicatorOpacity, transform: [{ translateY: slide }] }]}
              />
            ) : null}
            {state.routes.map(renderTabletTab)}
          </View>
        </View>
      </View>
    )
  }

  return (
    <View pointerEvents="box-none" style={[styles.dock, { paddingBottom: moduleDockBottom(insets.bottom) }]}>
      <View pointerEvents="box-none" style={[styles.dockColumn, { maxWidth: ISLAND_MAX }]}>
        <View style={styles.island}>
          <View style={styles.track}>
            <View accessibilityRole="tablist" style={styles.tablistRow}>
              {indicatorX !== null ? (
                <Animated.View
                  pointerEvents="none"
                  style={[styles.indicator, { opacity: indicatorOpacity, transform: [{ translateX: slide }] }]}
                />
              ) : null}
              {state.routes.slice(0, 2).map(renderTab)}
              {canEvaluate ? <View key="new-evaluation-gap" importantForAccessibility="no-hide-descendants" style={styles.createSlot} /> : null}
              {state.routes.slice(2).map(renderTab)}
            </View>
            {canEvaluate ? (
              <View pointerEvents="box-none" style={styles.createOverlay}>
                <Pressable
                  accessibilityHint="Começa uma nova avaliação"
                  accessibilityLabel="Nova avaliação"
                  accessibilityRole="button"
                  style={({ pressed }) => [styles.newEvaluation, pressed && styles.newEvaluationPressed]}
                  onPress={openNewEvaluation}
                >
                  <Plus color={colors.white} size={21} strokeWidth={2.5} />
                </Pressable>
              </View>
            ) : null}
          </View>
        </View>
      </View>
    </View>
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
        <Tabs.Screen name="Salvos" component={LibraryNav} options={{ title: tabLabel.Salvos }} />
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

/**
 * Troca de módulo como no auth-flow do React Navigation: árvores distintas,
 * sem stack intermediário com key/replace (que quebrava no native-stack).
 */
function ModuleStage() {
  const { selectedModule } = useAuth()
  return (
    <FadeIn key={selectedModule ?? 'modules'} duration={motion.fast} style={styles.root}>
      {selectedModule === MODULE_FORMULARIOS ? <AppTabs /> : selectedModule === MODULE_DASHBOARDS ? <DashboardsNav /> : <ModulesNav />}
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
          {release.status === 'required' ? <UpdateRequiredScreen policy={release.policy} /> : user ? <ModuleStage /> : <AuthNav />}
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
            <NavigationContainer linking={linking} theme={navTheme}>
              <StatusBar style="dark" />
              <Gate fontsReady={fontsLoaded || Boolean(fontError)} />
            </NavigationContainer>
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
  newEvaluation: {
    width: 48,
    height: 40,
    borderRadius: 14,
    backgroundColor: colors.navy,
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: colors.navy,
    shadowOpacity: 0.24,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 3 },
    elevation: 4,
  },
  newEvaluationPressed: { transform: [{ scale: 0.95 }] },
  island: {
    width: '100%',
    height: MODULE_TAB_BAR_HEIGHT,
    borderRadius: 22,
    paddingHorizontal: 8,
    justifyContent: 'center',
    backgroundColor: colors.navigationSurface,
    borderWidth: 1,
    borderColor: colors.line,
    shadowColor: colors.navy,
    shadowOpacity: 0.1,
    shadowRadius: 15,
    shadowOffset: { width: 0, height: 6 },
    elevation: 4,
  },
  track: { flex: 1, alignSelf: 'stretch', position: 'relative' },
  tablistRow: { flex: 1, flexDirection: 'row', position: 'relative' },
  createSlot: { width: 56 },
  createOverlay: { ...StyleSheet.absoluteFill, alignItems: 'center', justifyContent: 'center' },
  indicator: {
    position: 'absolute',
    top: 0,
    left: 0,
    width: 24,
    height: 2.5,
    backgroundColor: colors.navy,
    borderBottomLeftRadius: 3,
    borderBottomRightRadius: 3,
  },
  tab: { flex: 1, minWidth: 0, alignItems: 'center', justifyContent: 'center', gap: 4, paddingHorizontal: 2 },
  tabPressed: { opacity: 0.6 },
  tabLabel: { color: colors.muted, fontFamily: font.medium, fontSize: 10.5, lineHeight: 12, textAlign: 'center', width: '100%' },
  tabLabelOn: { color: colors.navy, fontFamily: font.bold },
  railDock: { position: 'absolute', zIndex: 10, width: MODULE_NAV_RAIL_WIDTH, justifyContent: 'center' },
  rail: {
    width: MODULE_NAV_RAIL_WIDTH,
    alignItems: 'center',
    paddingVertical: 8,
    borderRadius: 28,
    backgroundColor: colors.navigationSurface,
    borderWidth: 1,
    borderColor: colors.line,
    shadowColor: colors.navy,
    shadowOpacity: 0.1,
    shadowRadius: 15,
    shadowOffset: { width: 0, height: 6 },
    elevation: 8,
  },
  railAction: {
    width: 56,
    height: 48,
    marginTop: 4,
    borderRadius: 16,
    backgroundColor: colors.navy,
    alignItems: 'center',
    justifyContent: 'center',
  },
  railDivider: { width: 32, height: StyleSheet.hairlineWidth, marginVertical: 10, backgroundColor: colors.line },
  railItems: { width: '100%', alignItems: 'center', gap: 4, position: 'relative' },
  railIndicator: { position: 'absolute', top: 0, width: 64, borderRadius: 18, backgroundColor: colors.navySoft },
  railTab: { width: 64, minHeight: 60, alignItems: 'center', justifyContent: 'center', gap: 4, paddingHorizontal: 2 },
  railTabLabel: { color: colors.muted, fontFamily: font.semibold, fontSize: 11, lineHeight: 13, textAlign: 'center', width: '100%' },
  badge: {
    position: 'absolute',
    top: -4,
    right: -8,
    minWidth: 16,
    height: 16,
    paddingHorizontal: 4,
    borderRadius: 999,
    backgroundColor: colors.warnSoft,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1.5,
    borderColor: colors.navigationSurface,
  },
  badgeText: { color: colors.warn, fontFamily: font.bold, fontSize: 10, lineHeight: 12 },
})
