import { useCallback, useEffect, useMemo, useState } from 'react'
import { NavigationContainer, DefaultTheme } from '@react-navigation/native'
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs'
import { createNativeStackNavigator, type NativeStackNavigationOptions } from '@react-navigation/native-stack'
import { StatusBar } from 'expo-status-bar'
import { useFonts } from 'expo-font'
import { SourceSans3_400Regular, SourceSans3_500Medium, SourceSans3_600SemiBold } from '@expo-google-fonts/source-sans-3'
import { Easing, Platform, StyleSheet, View, useWindowDimensions } from 'react-native'
import { GestureHandlerRootView } from 'react-native-gesture-handler'
import { SafeAreaProvider, useSafeAreaInsets } from 'react-native-safe-area-context'
import { AuthProvider, useAuth } from './src/auth/AuthProvider'
import type { AuthStack, DashboardsStack, EvaluationsStack, FormsStack, HomeStack, ModulesStack, TabParam } from './src/navigation/types'
import { navigationRef, type SignedInStack } from './src/navigation/root'
import { EvaluationScreen } from './src/screens/EvaluationScreen'
import { EvaluationsScreen } from './src/screens/EvaluationsScreen'
import { ForgotPasswordScreen } from './src/screens/ForgotPasswordScreen'
import { FormEditorScreen } from './src/screens/FormEditorScreen'
import { FormsScreen } from './src/screens/FormsScreen'
import { DashboardScreen } from './src/screens/DashboardScreen'
import { InboxProvider, InboxRoute } from './src/components/Inbox'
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
import { CreateLeadProvider } from './src/navigation/createLead'
import { FloatingTabBar, tabLabel } from './src/navigation/FloatingTabBar'
import { MODULE_NAV_RAIL_SPACE, useModuleRail } from './src/navigation/moduleDock'
import { FadeIn, MotionPreferenceProvider, useMotionPreference } from './src/components/motion'
import { IntroSplash } from './src/components/IntroSplash'
import { isTabletWindow, LayoutWidth, useLayout } from './src/layout'
import { colors, motion } from './src/theme'

const AuthStackNav = createNativeStackNavigator<AuthStack>()
const HomeStackNav = createNativeStackNavigator<HomeStack>()
const FormsStackNav = createNativeStackNavigator<FormsStack>()
const EvaluationsStackNav = createNativeStackNavigator<EvaluationsStack>()
const ModulesStackNav = createNativeStackNavigator<ModulesStack>()
const DashboardsStackNav = createNativeStackNavigator<DashboardsStack>()
const SignedInStackNav = createNativeStackNavigator<SignedInStack>()
const Tabs = createBottomTabNavigator<TabParam>()

/** Fade da seleção de módulos. Sem `useReduceMotion()` aqui: ele começa em true e depois vira false, e a pilha nested reanima no meio da carga. */
function useStackScreenOptions(): NativeStackNavigationOptions {
  const reduce = useMotionPreference()
  return useMemo(
    () => ({
      headerShown: false,
      animation: reduce === true ? 'none' : 'fade',
      animationDuration: motion.fast,
      animationMatchesGesture: true,
      contentStyle: { backgroundColor: colors.page },
    }),
    [reduce],
  )
}

/** Primeira tela da pilha, inclusive nested: sem fade, senão o native-stack congela o esqueleto. */
const rootScene: NativeStackNavigationOptions = { animation: 'none' }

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
  const screenOptions = useStackScreenOptions()
  return (
    <HomeStackNav.Navigator screenOptions={screenOptions}>
      <HomeStackNav.Screen name="HomeMain" component={HomeScreen} options={rootScene} />
      <HomeStackNav.Screen name="EvaluationEditor" component={EvaluationEditorScreen} />
    </HomeStackNav.Navigator>
  )
}

function FormsNav() {
  const screenOptions = useStackScreenOptions()
  return (
    <FormsStackNav.Navigator screenOptions={screenOptions}>
      <FormsStackNav.Screen name="FormsList" component={FormsScreen} options={rootScene} />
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
    const screenOptions = useStackScreenOptions()
    return (
      <EvaluationsStackNav.Navigator screenOptions={screenOptions}>
        <EvaluationsStackNav.Screen name="EvaluationsList" component={List} options={rootScene} />
        <EvaluationsStackNav.Screen name="EvaluationEditor" component={EvaluationEditorScreen} />
      </EvaluationsStackNav.Navigator>
    )
  }
}

const SavedNav = evaluationsNav(SavedList)
const LibraryNav = evaluationsNav(LibraryList)

function ModulesNav() {
  const screenOptions = useStackScreenOptions()
  return (
    <ModulesStackNav.Navigator screenOptions={screenOptions}>
      <ModulesStackNav.Screen name="ModulesMain" component={ModulesScreen} options={rootScene} />
      <ModulesStackNav.Screen name="Profile" component={ProfileScreen} />
    </ModulesStackNav.Navigator>
  )
}

function DashboardsNav() {
  const screenOptions = useStackScreenOptions()
  const cached = peekEntry<DashboardSummary[]>(DASHBOARDS_KEY)
  const direct = cached?.length === 1 ? cached[0] : null
  return (
    <DashboardsStackNav.Navigator initialRouteName={direct ? 'Dashboard' : 'DashboardsHome'} screenOptions={screenOptions}>
      <DashboardsStackNav.Screen name="DashboardsHome" component={DashboardsHomeScreen} options={rootScene} />
      <DashboardsStackNav.Screen
        name="Dashboard"
        component={DashboardScreen}
        initialParams={direct ? { id: direct.id, name: direct.name, direct: true } : undefined}
        options={({ route }) => (route.params?.direct ? rootScene : {})}
      />
    </DashboardsStackNav.Navigator>
  )
}

const TAB_TRANSITION_EASE = Easing.bezier(0.22, 1, 0.36, 1)

const tabTransitionSpec = {
  animation: 'timing' as const,
  config: {
    duration: 210,
    easing: TAB_TRANSITION_EASE,
  },
}

function phoneTabInterpolator({ current }: { current: { progress: { interpolate: (config: { inputRange: number[]; outputRange: number[] }) => unknown } } }) {
  return {
    sceneStyle: {
      opacity: current.progress.interpolate({
        inputRange: [-1, 0, 1],
        outputRange: [0, 1, 0],
      }),
      transform: [
        {
          translateX: current.progress.interpolate({
            inputRange: [-1, 0, 1],
            outputRange: [-22, 0, 22],
          }),
        },
      ],
    },
  }
}

function tabletTabInterpolator({ current }: { current: { progress: { interpolate: (config: { inputRange: number[]; outputRange: number[] }) => unknown } } }) {
  return {
    sceneStyle: {
      opacity: current.progress.interpolate({
        inputRange: [-1, 0, 1],
        outputRange: [0, 1, 0],
      }),
      transform: [
        {
          translateY: current.progress.interpolate({
            inputRange: [-1, 0, 1],
            outputRange: [-14, 0, 14],
          }),
        },
      ],
    },
  }
}

function AppTabs() {
  const layout = useLayout()
  const insets = useSafeAreaInsets()
  const reduce = useMotionPreference()
  const useRail = useModuleRail()
  const railSpace = useRail ? insets.left + MODULE_NAV_RAIL_SPACE : 0
  const animateTabs = reduce !== true

  return (
    <LayoutWidth leading={railSpace} width={Math.max(0, layout.width - railSpace)}>
      <Tabs.Navigator
        initialRouteName="Inicio"
        tabBar={(props) => <FloatingTabBar {...props} />}
        screenOptions={{
          headerShown: false,
          animation: animateTabs ? 'shift' : 'none',
          transitionSpec: animateTabs ? tabTransitionSpec : undefined,
          sceneStyleInterpolator: animateTabs
            ? (useRail ? tabletTabInterpolator : phoneTabInterpolator) as never
            : undefined,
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
  const screenOptions = useStackScreenOptions()
  return (
    <AuthStackNav.Navigator initialRouteName="Login" screenOptions={screenOptions}>
      <AuthStackNav.Screen name="Login" component={LoginScreen} options={rootScene} />
      <AuthStackNav.Screen name="ForgotPassword" component={ForgotPasswordScreen} />
      <AuthStackNav.Screen name="ResetPassword" component={ResetPasswordScreen} />
    </AuthStackNav.Navigator>
  )
}

/**
 * Troca de módulo como no auth-flow do React Navigation: árvores distintas.
 * A pilha autenticada (`Stage` / `Inbox`) fica estável — Stage permanece
 * montado sob Avisos. key/replace noutro stack intermediário quebrava o native-stack.
 */
function ModuleStage() {
  const { selectedModule } = useAuth()
  return (
    <FadeIn key={selectedModule ?? 'modules'} duration={motion.fast} style={styles.root}>
      {selectedModule === MODULE_FORMULARIOS ? <AppTabs /> : selectedModule === MODULE_DASHBOARDS ? <DashboardsNav /> : <ModulesNav />}
    </FadeIn>
  )
}

function SignedInNav({ userId }: { userId: number }) {
  const screenOptions = useStackScreenOptions()
  return (
    <InboxProvider key={userId} userId={userId}>
      <SignedInStackNav.Navigator screenOptions={screenOptions}>
        <SignedInStackNav.Screen name="Stage" component={ModuleStage} options={rootScene} />
        <SignedInStackNav.Screen name="Inbox" component={InboxRoute} options={{ contentStyle: { backgroundColor: colors.fill } }} />
      </SignedInStackNav.Navigator>
    </InboxProvider>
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
            <SignedInNav userId={user.id} />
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
            <NavigationContainer ref={navigationRef} linking={linking} theme={navTheme}>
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
})
