import { Fragment, useEffect, useMemo, useRef, useState } from 'react'
import { getFocusedRouteNameFromRoute, NavigationContainer, DefaultTheme } from '@react-navigation/native'
import { createBottomTabNavigator, type BottomTabBarProps } from '@react-navigation/bottom-tabs'
import { createNativeStackNavigator, type NativeStackNavigationOptions } from '@react-navigation/native-stack'
import { StatusBar } from 'expo-status-bar'
import { useFonts } from 'expo-font'
import { SourceSans3_400Regular, SourceSans3_500Medium, SourceSans3_600SemiBold, SourceSans3_700Bold, SourceSans3_800ExtraBold } from '@expo-google-fonts/source-sans-3'
import { Bookmark, ClipboardList, FileText, Home, Plus } from 'lucide-react-native'
import * as Haptics from 'expo-haptics'
import { ActivityIndicator, Animated, Image, Keyboard, Platform, Pressable, StyleSheet, Text, View, useWindowDimensions } from 'react-native'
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
import { ModulesScreen } from './src/screens/ModulesScreen'
import { ProfileScreen } from './src/screens/ProfileScreen'
import { ResetPasswordScreen } from './src/screens/ResetPasswordScreen'
import { MODULE_DASHBOARDS, MODULE_FORMULARIOS } from './src/api/types'
import { DASHBOARDS_KEY, peekEntry } from './src/modules/entry'
import type { DashboardSummary } from './src/api/dashboards'
import { FAB_RISE, FAB_SIZE, FAB_SIZE_TABLET, FloatingAction } from './src/components/FloatingAction'
import { useReduceMotion } from './src/components/motion'
import { isTabletWindow, useLayout } from './src/layout'
import { colors, font, motion, shadowStrong } from './src/theme'

const AuthStackNav = createNativeStackNavigator<AuthStack>()
const HomeStackNav = createNativeStackNavigator<HomeStack>()
const FormsStackNav = createNativeStackNavigator<FormsStack>()
const EvaluationsStackNav = createNativeStackNavigator<EvaluationsStack>()
const ModulesStackNav = createNativeStackNavigator<ModulesStack>()
const DashboardsStackNav = createNativeStackNavigator<DashboardsStack>()
const Tabs = createBottomTabNavigator<TabParam>()
const StageNav = createNativeStackNavigator<{ Modulos: undefined; ModuloFormularios: undefined; ModuloDashboards: undefined }>()

type ModuleSceneName = 'Modulos' | 'ModuloFormularios' | 'ModuloDashboards'

function moduleScene(selected: string | null): ModuleSceneName {
  if (selected === MODULE_FORMULARIOS) return 'ModuloFormularios'
  if (selected === MODULE_DASHBOARDS) return 'ModuloDashboards'
  return 'Modulos'
}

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
  Salvos: Bookmark,
  Formularios: FileText,
} as const

const tabLabel: Record<string, string> = {
  Inicio: 'Início',
  Avaliacoes: 'Avaliações',
  Salvos: 'Salvos',
  Formularios: 'Formulários',
}

const ISLAND_MAX = 520
const ISLAND_MAX_TABLET = 640
const ISLAND_HEIGHT = 64
const ISLAND_HEIGHT_TABLET = 68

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
    api<{ data: { drafts: number } }>('/api/v1/formularios/evaluations/summary')
      .then((body) => {
        if (active) setDraftCount(body.data.drafts)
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
  const [tabFrames, setTabFrames] = useState<Record<string, { x: number; width: number }>>({})
  const nested = getFocusedRouteNameFromRoute(state.routes[state.index])
  const hidden = nested === 'EvaluationEditor' || nested === 'FormEditor'
  const draftCount = useDraftCount(!hidden, state.index)

  const tablet = layout.isTablet
  const barRoutes = state.routes
  const centerAt = canEvaluate ? Math.ceil(barRoutes.length / 2) : -1
  const focusedKey = state.routes[state.index].key
  const frame = tabFrames[focusedKey]

  const slide = useRef(new Animated.Value(0)).current
  const indicatorOpacity = useRef(new Animated.Value(0)).current
  const placed = useRef(false)

  useEffect(() => {
    const visible = frame ? 1 : 0
    if (frame && (reduceMotion || !placed.current)) {
      placed.current = true
      slide.setValue(frame.x)
      indicatorOpacity.setValue(1)
      return
    }
    if (reduceMotion) {
      indicatorOpacity.setValue(visible)
      return
    }
    const animations = [Animated.timing(indicatorOpacity, { toValue: visible, duration: 160, useNativeDriver: motion.native })]
    if (frame) animations.push(Animated.spring(slide, { toValue: frame.x, damping: 24, stiffness: 280, mass: 0.9, useNativeDriver: motion.native }))
    const animation = Animated.parallel(animations)
    animation.start()
    return () => animation.stop()
  }, [frame, indicatorOpacity, reduceMotion, slide])

  if (hidden || keyboardOpen) return null

  const islandHeight = tablet ? ISLAND_HEIGHT_TABLET : ISLAND_HEIGHT
  const fabSize = tablet ? FAB_SIZE_TABLET : FAB_SIZE

  function renderTab(route: (typeof state.routes)[number]) {
    const active = state.routes[state.index].key === route.key
    const Icon = tabIcon[route.name as keyof typeof tabIcon] ?? Home
    const label = tabLabel[route.name] ?? route.name
    const showDrafts = route.name === 'Salvos' && draftCount > 0
    return (
      <Pressable
        key={route.key}
        accessibilityLabel={showDrafts ? `${label}, ${draftCount} rascunho${draftCount === 1 ? '' : 's'}` : label}
        accessibilityRole="tab"
        accessibilityState={{ selected: active }}
        onPress={() => {
          const event = navigation.emit({ type: 'tabPress', target: route.key, canPreventDefault: true })
          if (active || event.defaultPrevented) return
          if (Platform.OS !== 'web') void Haptics.selectionAsync().catch(() => undefined)
          navigation.navigate(route.name)
        }}
        onLayout={(event) => {
          const { x, width } = event.nativeEvent.layout
          setTabFrames((current) => (current[route.key]?.x === x && current[route.key]?.width === width ? current : { ...current, [route.key]: { x, width } }))
        }}
        style={({ pressed }) => [styles.tab, tablet && styles.tabTablet, pressed && !active && styles.tabPressed]}
      >
        <View>
          <Icon color={active ? colors.navy : colors.muted} size={tablet ? 21 : 22} strokeWidth={2} />
          {showDrafts ? <DraftBadge count={draftCount} /> : null}
        </View>
        <Text maxFontSizeMultiplier={1.2} numberOfLines={1} style={[styles.tabLabel, tablet && styles.tabLabelTablet, active && styles.tabLabelOn]}>
          {label}
        </Text>
      </Pressable>
    )
  }

  return (
    <View pointerEvents="box-none" style={[styles.dock, { paddingBottom: Math.max(insets.bottom, 12), paddingHorizontal: Math.max(layout.gutter, 14) }]}>
      <View pointerEvents="box-none" style={[styles.dockColumn, { maxWidth: tablet ? ISLAND_MAX_TABLET : ISLAND_MAX, paddingTop: canEvaluate ? FAB_RISE : 0 }]}>
        <View style={[styles.island, { height: islandHeight, borderRadius: islandHeight / 2 }]}>
          <View accessibilityRole="tablist" style={styles.track}>
            {frame ? (
              <Animated.View
                pointerEvents="none"
                style={[styles.indicator, { width: frame.width, borderRadius: (islandHeight - 12) / 2, opacity: indicatorOpacity, transform: [{ translateX: slide }] }]}
              />
            ) : null}
            {barRoutes.map((route, barIndex) => (
              <Fragment key={route.key}>
                {barIndex === centerAt ? <View style={styles.centerGap} /> : null}
                {renderTab(route)}
              </Fragment>
            ))}
          </View>
        </View>
        {canEvaluate ? (
          <View pointerEvents="box-none" style={styles.fabDock}>
            <FloatingAction
              hint="Abre uma nova avaliação"
              icon={Plus}
              label="Avaliar"
              reduceMotion={reduceMotion}
              size={fabSize}
              onPress={() => {
                if (Platform.OS !== 'web') void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => undefined)
                navigation.navigate('Inicio', { screen: 'EvaluationEditor', params: { pick: true } })
              }}
            />
          </View>
        ) : null}
      </View>
    </View>
  )
}

function HomeNav() {
  return (
    <HomeStackNav.Navigator screenOptions={screenOptions}>
      <HomeStackNav.Screen name="HomeMain" component={HomeScreen} />
      <HomeStackNav.Screen name="EvaluationEditor" component={EvaluationScreen} />
    </HomeStackNav.Navigator>
  )
}

function FormsNav() {
  return (
    <FormsStackNav.Navigator screenOptions={screenOptions}>
      <FormsStackNav.Screen name="FormsList" component={FormsScreen} />
      <FormsStackNav.Screen name="FormEditor" component={FormEditorScreen} />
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
        <EvaluationsStackNav.Screen name="EvaluationEditor" component={EvaluationScreen} />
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
  return (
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
      <Tabs.Screen name="Salvos" component={LibraryNav} options={{ title: 'Salvos' }} />
      <Tabs.Screen name="Formularios" component={FormsNav} options={{ title: 'Formulários' }} />
    </Tabs.Navigator>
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

function Splash() {
  const { width, height } = useWindowDimensions()
  const tablet = isTabletWindow(width, height)
  return (
    <View style={styles.boot}>
      <View style={styles.bootBadge}>
        <Image accessibilityLabel="SIGHosp" resizeMode="contain" source={require('./assets/sighosp.png')} style={[styles.bootLogo, tablet && styles.bootLogoTablet]} />
      </View>
      <ActivityIndicator color={colors.navy} style={styles.bootSpinner} />
    </View>
  )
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

function ModuleStage() {
  const { selectedModule } = useAuth()
  const reduce = useReduceMotion()
  const scene = moduleScene(selectedModule)
  return (
    <StageNav.Navigator
      key={scene}
      initialRouteName={scene}
      screenOptions={{
        headerShown: false,
        animation: reduce ? 'none' : 'fade',
        animationDuration: motion.base,
        gestureEnabled: false,
        contentStyle: { backgroundColor: colors.page },
      }}
    >
      <StageNav.Screen name="Modulos" component={ModulesNav} />
      <StageNav.Screen name="ModuloFormularios" component={AppTabs} />
      <StageNav.Screen name="ModuloDashboards" component={DashboardsNav} />
    </StageNav.Navigator>
  )
}

function Gate() {
  const { user, ready } = useAuth()
  if (!ready) return <Splash />
  if (!user) return <AuthNav />
  return <ModuleStage />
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
    <SafeAreaProvider>
      <AuthProvider>
        <NavigationContainer linking={linking} theme={navTheme}>
          <StatusBar style="dark" />
          {fontsLoaded || fontError ? <Gate /> : <Splash />}
        </NavigationContainer>
      </AuthProvider>
    </SafeAreaProvider>
  )
}

const styles = StyleSheet.create({
  boot: { flex: 1, backgroundColor: colors.page, alignItems: 'center', justifyContent: 'center' },
  bootBadge: { width: 220, height: 72, borderRadius: 22, backgroundColor: colors.navy, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 18, ...shadowStrong },
  bootLogo: { width: 180, height: 44 },
  bootLogoTablet: { width: 260, height: 64 },
  bootSpinner: { marginTop: 24 },
  dock: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    alignItems: 'center',
  },
  dockColumn: { width: '100%' },
  fabDock: { position: 'absolute', top: 0, left: 0, right: 0, alignItems: 'center' },
  island: {
    width: '100%',
    padding: 6,
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.white,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.line,
    shadowColor: colors.navy,
    shadowOpacity: 0.14,
    shadowRadius: 24,
    shadowOffset: { width: 0, height: 10 },
    elevation: 8,
  },
  track: { flex: 1, alignSelf: 'stretch', flexDirection: 'row' },
  indicator: {
    position: 'absolute',
    top: 0,
    bottom: 0,
    left: 0,
    backgroundColor: colors.navySoft,
  },
  centerGap: { flex: 1 },
  tab: { flex: 1, minWidth: 48, alignItems: 'center', justifyContent: 'center', gap: 2 },
  tabTablet: { flexDirection: 'row', gap: 8, paddingHorizontal: 6 },
  tabPressed: { opacity: 0.6 },
  tabLabel: { color: colors.muted, fontFamily: font.semibold, fontSize: 11, lineHeight: 14 },
  tabLabelTablet: { fontSize: 13, lineHeight: 16 },
  tabLabelOn: { color: colors.navy, fontFamily: font.bold },
  badge: {
    position: 'absolute',
    top: -4,
    right: -8,
    minWidth: 16,
    height: 16,
    paddingHorizontal: 4,
    borderRadius: 999,
    backgroundColor: colors.danger,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1.5,
    borderColor: colors.white,
  },
  badgeText: { color: colors.white, fontFamily: font.bold, fontSize: 10, lineHeight: 12 },
})
