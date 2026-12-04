import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import {
  Image,
  NativeScrollEvent,
  NativeSyntheticEvent,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native'
import * as Haptics from 'expo-haptics'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { useFocusEffect, useNavigation } from '@react-navigation/native'
import type { NativeStackNavigationProp } from '@react-navigation/native-stack'
import { StatusBar } from 'expo-status-bar'
import { BrandBackdrop } from '../components/BrandBackdrop'
import { Bell, ChevronRight, Layers } from 'lucide-react-native'
import { errorText } from '../api/client'
import { initials, type AppModule } from '../api/types'
import { useAuth } from '../auth/AuthProvider'
import { FadeIn, PressableScale } from '../components/motion'
import { AlertBox, EmptyState } from '../components/ui'
import { cellWidth, contentFrame, useLayout } from '../layout'
import { moduleLook } from '../modules/catalog'
import { prefetchModule } from '../modules/entry'
import { cachedPulses, loadPulses, type ModulePulse } from '../modules/pulse'
import type { ModulesStack } from '../navigation/types'
import { colors, font, listSurface, radius } from '../theme'

const TOUCH = 44
const GAP = 12
const SHEET_RADIUS = 28

function chunkModules(items: AppModule[], size: number): AppModule[][] {
  if (items.length === 0) return []
  const pages: AppModule[][] = []
  for (let i = 0; i < items.length; i += size) pages.push(items.slice(i, i + size))
  return pages
}

export function ModulesScreen() {
  const { user, modules: modulesRaw, selectModule } = useAuth()
  const modules = Array.isArray(modulesRaw) ? modulesRaw : []
  const navigation = useNavigation<NativeStackNavigationProp<ModulesStack>>()
  const insets = useSafeAreaInsets()
  const layout = useLayout()
  const [error, setError] = useState('')
  const [pulses, setPulses] = useState<Record<string, ModulePulse>>(() => cachedPulses() ?? {})
  const opening = useRef(false)
  const [pageIndex, setPageIndex] = useState(0)
  const pagingRef = useRef(false)

  useFocusEffect(
    useCallback(() => {
      opening.current = false
      let active = true
      void loadPulses(modules.map((module) => module.id)).then((next) => {
        if (active) setPulses(next)
      })
      return () => {
        active = false
      }
    }, [modules]),
  )

  const pageWidth = layout.contentWidth
  const innerWidth = layout.innerWidth
  const columns = layout.moduleColumns
  const perPage = layout.modulePerPage
  const cardWidth = cellWidth(innerWidth, columns, GAP)
  const pages = useMemo(() => chunkModules(modules, perPage), [modules, perPage])

  useEffect(() => {
    setPageIndex((current) => Math.min(current, Math.max(0, pages.length - 1)))
  }, [pages.length])

  async function open(module: AppModule) {
    if (opening.current) return
    opening.current = true
    setError('')
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => undefined)
    prefetchModule(module.id)
    try {
      await selectModule(module.id)
    } catch (caught) {
      setError(errorText(caught))
    } finally {
      opening.current = false
    }
  }

  function onPageScroll(event: NativeSyntheticEvent<NativeScrollEvent>) {
    if (pagingRef.current) return
    const next = Math.round(event.nativeEvent.contentOffset.x / pageWidth)
    if (next !== pageIndex && next >= 0 && next < pages.length) setPageIndex(next)
  }

  const firstName = user?.name?.split(/\s+/)[0] ?? 'usuário'
  const profileLabel = user?.name ? `Perfil de ${user.name}` : 'Abrir perfil'
  const availableLabel = `${modules.length} ${modules.length === 1 ? 'disponível' : 'disponíveis'}`

  return (
    <View style={styles.page}>
      <StatusBar style="light" />

      <View style={[styles.hero, { paddingTop: insets.top + 14 }]}>
        <BrandBackdrop />
        <View style={contentFrame(layout)}>
          <View style={styles.heroTop}>
            <Image
              accessibilityLabel="SIGHosp"
              accessibilityRole="image"
              resizeMode="contain"
              source={require('../../assets/sighosp-login-logo.png')}
              style={[styles.logo, layout.isTablet && styles.logoTablet]}
            />
            <View style={styles.heroActions}>
              <PressableScale
                accessibilityHint="Em breve"
                accessibilityLabel="Notificações"
                accessibilityRole="button"
                hitSlop={6}
                style={styles.iconBtn}
              >
                <Bell color={colors.onDark} size={18} strokeWidth={2.2} />
              </PressableScale>
              <PressableScale accessibilityLabel={profileLabel} accessibilityRole="button" hitSlop={6} style={styles.avatar} onPress={() => navigation.navigate('Profile')}>
                <Text accessible={false} style={styles.avatarText}>
                  {initials(user?.name)}
                </Text>
              </PressableScale>
            </View>
          </View>
          <Text style={styles.hello}>Olá, {firstName}</Text>
          <Text style={[styles.heroTitle, layout.isTablet && styles.heroTitleTablet]}>Seu espaço de trabalho.</Text>
        </View>
      </View>

      <View style={styles.sheet}>
        <ScrollView
          contentContainerStyle={[styles.scroll, { paddingBottom: Math.max(insets.bottom, 24) + 20 }]}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          {error ? (
            <View style={[styles.alert, contentFrame(layout)]}>
              <AlertBox tone="error" message={error} />
            </View>
          ) : null}

          <FadeIn style={[styles.sectionHead, contentFrame(layout)]}>
            <Text accessibilityRole="header" style={styles.sectionTitle}>
              MÓDULOS
            </Text>
            <Text style={styles.sectionMeta}>{availableLabel}</Text>
          </FadeIn>

          {modules.length === 0 ? (
            <View style={contentFrame(layout)}>
              <EmptyState icon={Layers} message="Nenhum módulo liberado" hint="Peça ao administrador para liberar o acesso." />
            </View>
          ) : (
            <FadeIn>
              <ScrollView
                horizontal
                decelerationRate="fast"
                pagingEnabled
                showsHorizontalScrollIndicator={false}
                style={{ width: pageWidth, alignSelf: 'center' }}
                onMomentumScrollBegin={() => {
                  pagingRef.current = true
                }}
                onMomentumScrollEnd={(event) => {
                  pagingRef.current = false
                  onPageScroll(event)
                }}
                onScroll={onPageScroll}
                scrollEventThrottle={16}
              >
                {pages.map((page, pageIdx) => (
                  <View
                    key={`page-${pageIdx}`}
                    accessibilityLabel={`Página ${pageIdx + 1} de módulos`}
                    style={[styles.pageSlide, contentFrame(layout), { width: pageWidth }]}
                  >
                    <View style={[styles.grid, { width: innerWidth }]}>
                      {page.map((module) => (
                        <View key={module.id} style={{ width: cardWidth }}>
                          <ModuleCard module={module} pulse={pulses[module.id]} onPress={() => void open(module)} />
                        </View>
                      ))}
                    </View>
                  </View>
                ))}
              </ScrollView>

              {pages.length > 1 ? (
                <View accessibilityLabel={`Página ${pageIndex + 1} de ${pages.length}`} style={styles.dots}>
                  {pages.map((_, index) => (
                    <View key={`dot-${index}`} style={[styles.dot, index === pageIndex && styles.dotOn]} />
                  ))}
                </View>
              ) : null}
            </FadeIn>
          )}
        </ScrollView>
      </View>
    </View>
  )
}

function ModuleCard({ module, pulse, onPress }: { module: AppModule; pulse?: ModulePulse; onPress: () => void }) {
  const look = moduleLook(module.id, module.icon)
  const a11yLabel = [module.name, look.blurb, pulse?.label].filter(Boolean).join(', ')

  return (
    <PressableScale
      accessibilityHint="Entra no módulo"
      accessibilityLabel={a11yLabel}
      accessibilityRole="button"
      scaleTo={0.985}
      style={styles.card}
      onPress={onPress}
    >
      <View accessible={false} importantForAccessibility="no" style={styles.cardHead}>
        <View style={styles.iconBox}>
          <look.Icon color={colors.navy} size={22} strokeWidth={2.15} />
        </View>
        {pulse?.count ? (
          <View style={styles.badge}>
            <Text style={styles.badgeText}>{pulse.count > 99 ? '99+' : String(pulse.count)}</Text>
          </View>
        ) : (
          <View style={styles.badgeSpacer} />
        )}
      </View>

      <View accessible={false} importantForAccessibility="no" style={styles.cardCopy}>
        <Text numberOfLines={1} style={styles.name}>
          {module.name}
        </Text>
        <Text numberOfLines={2} style={styles.blurb}>
          {look.blurb}
        </Text>
      </View>

      <View accessible={false} importantForAccessibility="no" style={styles.open}>
        <Text style={styles.openText}>Entrar</Text>
        <ChevronRight color={colors.navy} size={16} strokeWidth={2.4} />
      </View>
    </PressableScale>
  )
}

const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: colors.navy },

  hero: {
    backgroundColor: colors.navyDeep,
    paddingBottom: 40,
    overflow: 'hidden',
  },
  heroTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 20,
  },
  logo: { width: 164, height: 38 },
  logoTablet: { width: 246, height: 57 },
  heroActions: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  iconBtn: {
    width: TOUCH,
    height: TOUCH,
    borderRadius: TOUCH / 2,
    backgroundColor: colors.darkLiftStrong,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: 'rgba(255,255,255,0.18)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatar: {
    width: TOUCH,
    height: TOUCH,
    borderRadius: TOUCH / 2,
    backgroundColor: colors.white,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarText: { color: colors.navy, fontFamily: font.bold, fontSize: 13 },
  hello: {
    color: 'rgba(255,255,255,0.88)',
    fontFamily: font.medium,
    fontSize: 15,
    marginBottom: 6,
  },
  heroTitle: {
    color: colors.onDark,
    fontFamily: font.extrabold,
    fontSize: 32,
    letterSpacing: -0.9,
    lineHeight: 38,
    maxWidth: 280,
  },
  heroTitleTablet: {
    fontSize: 36,
    lineHeight: 42,
    maxWidth: 420,
  },

  sheet: {
    flex: 1,
    marginTop: -18,
    backgroundColor: colors.page,
    borderTopLeftRadius: SHEET_RADIUS,
    borderTopRightRadius: SHEET_RADIUS,
    overflow: 'hidden',
  },
  scroll: {
    flexGrow: 1,
    width: '100%',
    alignSelf: 'center',
    paddingTop: 22,
  },

  alert: { marginBottom: 12 },

  sectionHead: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 14,
    gap: 12,
  },
  sectionTitle: {
    color: colors.muted,
    fontFamily: font.semibold,
    fontSize: 13,
    letterSpacing: 1.4,
  },
  sectionMeta: {
    color: colors.muted,
    fontFamily: font.medium,
    fontSize: 13,
    fontVariant: ['tabular-nums'],
  },

  pageSlide: {},
  grid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: GAP,
    alignContent: 'flex-start',
  },

  card: {
    ...listSurface,
    minHeight: 168,
    borderRadius: radius.xl,
    paddingTop: 16,
    paddingBottom: 16,
    paddingHorizontal: 16,
  },
  cardHead: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    marginBottom: 16,
  },
  iconBox: {
    width: 44,
    height: 44,
    borderRadius: 14,
    backgroundColor: colors.navySoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  badge: {
    minWidth: 22,
    height: 22,
    paddingHorizontal: 6,
    borderRadius: 999,
    backgroundColor: colors.navy,
    alignItems: 'center',
    justifyContent: 'center',
  },
  badgeText: {
    color: colors.white,
    fontFamily: font.bold,
    fontSize: 11,
    lineHeight: 13,
    fontVariant: ['tabular-nums'],
  },
  badgeSpacer: { width: 22, height: 22 },
  cardCopy: { flexGrow: 1, minHeight: 52 },
  name: {
    color: colors.ink,
    fontFamily: font.bold,
    fontSize: 17,
    letterSpacing: -0.35,
    lineHeight: 22,
  },
  blurb: {
    color: colors.muted,
    fontFamily: font.medium,
    fontSize: 13,
    lineHeight: 18,
    marginTop: 4,
  },
  open: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 2,
    marginTop: 14,
  },
  openText: { color: colors.navy, fontFamily: font.bold, fontSize: 14 },
  dots: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    marginTop: 18,
    minHeight: 10,
  },
  dot: {
    width: 8,
    height: 8,
    borderRadius: 999,
    backgroundColor: colors.line,
  },
  dotOn: {
    width: 22,
    backgroundColor: colors.navy,
  },
})
