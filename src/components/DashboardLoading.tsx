import { useEffect, useRef, useState, type ReactNode } from 'react'
import { AccessibilityInfo, Animated, Easing, StyleSheet, View } from 'react-native'
import { Skeleton } from './motion'
import { colors, motion, radius, shadowSoft } from '../theme'

const PLOT = 150
const GERAL_BARS = [0.98, 0.95, 0.92, 0.88, 0.86, 0.8, 0.74, 0.66]
const HISTORY_BARS = [0.9, 0.82, 0.94, 0.76, 0.88, 0.92]
const ANALYSIS_BARS = [0.72, 0.78, 0.7, 0.84, 0.9, 0.76, 0.88, 0.68]

/** Barra indeterminada fina para recargas com conteúdo já na tela. */
export function LoadingBar({ active }: { active: boolean }) {
  const [width, setWidth] = useState(0)
  const opacity = useRef(new Animated.Value(0)).current
  const sweep = useRef(new Animated.Value(0)).current

  useEffect(() => {
    Animated.timing(opacity, {
      toValue: active ? 1 : 0,
      duration: active ? 120 : 240,
      useNativeDriver: motion.native,
    }).start()
    if (!active) return
    sweep.setValue(0)
    const loop = Animated.loop(
      Animated.timing(sweep, {
        toValue: 1,
        duration: 1100,
        easing: Easing.inOut(Easing.cubic),
        useNativeDriver: motion.native,
      }),
    )
    loop.start()
    return () => loop.stop()
  }, [active, opacity, sweep])

  const segment = width * 0.38
  const translateX = sweep.interpolate({
    inputRange: [0, 1],
    outputRange: [-segment, width],
  })

  return (
    <Animated.View
      accessibilityElementsHidden={!active}
      accessibilityLabel={active ? 'Atualizando dados' : undefined}
      importantForAccessibility={active ? 'yes' : 'no-hide-descendants'}
      style={[styles.bar, { opacity }]}
      onLayout={(event) => setWidth(event.nativeEvent.layout.width)}
    >
      {width ? <Animated.View style={[styles.barFill, { width: segment, transform: [{ translateX }] }]} /> : null}
    </Animated.View>
  )
}

/** Entrada suave quando os dados chegam (troca de aba ou primeira carga). */
export function Reveal({ children }: { children: ReactNode }) {
  const opacity = useRef(new Animated.Value(0)).current
  const shift = useRef(new Animated.Value(8)).current
  useEffect(() => {
    let cancelled = false
    void AccessibilityInfo.isReduceMotionEnabled().then((reduce) => {
      if (cancelled) return
      if (reduce) {
        opacity.setValue(1)
        shift.setValue(0)
        return
      }
      Animated.parallel([
        Animated.timing(opacity, {
          toValue: 1,
          duration: 260,
          easing: Easing.out(Easing.cubic),
          useNativeDriver: motion.native,
        }),
        Animated.timing(shift, {
          toValue: 0,
          duration: 320,
          easing: Easing.out(Easing.cubic),
          useNativeDriver: motion.native,
        }),
      ]).start()
    })
    return () => {
      cancelled = true
    }
  }, [opacity, shift])
  return <Animated.View style={{ opacity, transform: [{ translateY: shift }] }}>{children}</Animated.View>
}

function Columns({ bars, gap = 8 }: { bars: number[]; gap?: number }) {
  return (
    <View style={styles.plot}>
      <View style={styles.axis}>
        {[0, 1, 2].map((tick) => (
          <Skeleton key={tick} height={8} width={24} />
        ))}
      </View>
      <View style={[styles.columns, { gap }]}>
        {bars.map((value, index) => (
          <View key={index} style={styles.column}>
            <Skeleton height={Math.round(PLOT * value)} radius={4} />
            <Skeleton height={8} style={styles.columnLabel} width="70%" />
          </View>
        ))}
      </View>
    </View>
  )
}

export function GeralSkeleton() {
  return (
    <View accessibilityLabel="Carregando indicadores" accessibilityRole="progressbar">
      <HeroSkeleton />

      <Skeleton height={14} style={styles.section} width={70} />
      {[0, 1].map((index) => (
        <View key={index} style={[styles.card, styles.cardGap]}>
          <View style={styles.row}>
            <Skeleton height={38} radius={11} width={38} />
            <View style={styles.grow}>
              <Skeleton height={14} width="62%" />
              <Skeleton height={10} style={styles.gap8} width="40%" />
            </View>
            <Skeleton height={22} width={60} />
          </View>
          <View style={styles.gap16}>
            <Columns bars={index ? GERAL_BARS.slice(2) : GERAL_BARS} gap={6} />
          </View>
          <Skeleton height={10} style={styles.gap12} width="56%" />
        </View>
      ))}
    </View>
  )
}

function HeroSkeleton() {
  return (
    <View style={[styles.card, styles.heroCard]}>
      <View style={styles.row}>
        <View style={styles.grow}>
          <Skeleton height={14} width="62%" />
          <Skeleton height={11} style={styles.gap8} width="48%" />
        </View>
        <Skeleton height={32} radius={8} width={88} />
      </View>
      <View style={[styles.tiles, styles.gap16]}>
        {[0, 1, 2].map((index) => (
          <View key={index} style={styles.tile}>
            <Skeleton height={32} radius={10} width={32} />
            <Skeleton height={20} style={styles.gap10} width="70%" />
            <Skeleton height={12} style={styles.gap8} width="80%" />
          </View>
        ))}
      </View>
    </View>
  )
}

/** Corpo da aba Unidades, sem o chip de setor. */
export function AuditBodySkeleton() {
  return (
    <View accessibilityLabel="Carregando indicadores" accessibilityRole="progressbar">
      <HeroSkeleton />
      <Skeleton height={14} style={styles.section} width={110} />
      <View style={[styles.card, styles.cardGap]}>
        {[0, 1, 2, 3].map((index) => (
          <View key={index} style={[styles.row, index > 0 && styles.gap12]}>
            <Skeleton height={12} width="46%" />
            <View style={styles.grow} />
            <Skeleton height={12} width={36} />
          </View>
        ))}
      </View>
      <Skeleton height={14} style={styles.section} width={120} />
      {[0, 1].map((index) => (
        <View key={index} style={[styles.card, styles.cardGap, styles.row]}>
          <Skeleton height={72} radius={36} width={72} />
          <View style={styles.grow}>
            <Skeleton height={14} width="80%" />
            <Skeleton height={12} style={styles.gap8} width="50%" />
          </View>
        </View>
      ))}
    </View>
  )
}

export function AuditSkeleton() {
  return (
    <View style={{ gap: 16 }}>
      <Skeleton height={36} radius={18} width={168} />
      <AuditBodySkeleton />
    </View>
  )
}

/** Corpo da aba Análise, sem os chips de setor e meta. */
export function AnalysisBodySkeleton() {
  return (
    <View accessibilityLabel="Carregando indicadores" accessibilityRole="progressbar">
      <HeroSkeleton />
      <View style={[styles.card, styles.cardGap]}>
        <Skeleton height={14} width={150} />
        <View style={styles.gap16}>
          <Columns bars={ANALYSIS_BARS} />
        </View>
      </View>
      <View style={[styles.card, styles.cardGap]}>
        <Skeleton height={14} width={160} />
        {[0, 1, 2, 3].map((index) => (
          <View key={index} style={styles.gap12}>
            <View style={styles.row}>
              <Skeleton height={12} width="42%" />
              <View style={styles.grow} />
              <Skeleton height={12} width={40} />
            </View>
            <Skeleton height={14} radius={7} style={styles.gap8} width="100%" />
          </View>
        ))}
      </View>
      <View style={[styles.card, styles.cardGap]}>
        <Skeleton height={14} width={150} />
        {[0, 1, 2].map((index) => (
          <View key={index} style={styles.gap12}>
            <View style={styles.row}>
              <Skeleton height={12} width="48%" />
              <View style={styles.grow} />
              <Skeleton height={12} width={40} />
            </View>
            <Skeleton height={14} radius={7} style={styles.gap8} width="100%" />
          </View>
        ))}
      </View>
      <View style={[styles.card, { padding: 0, overflow: 'hidden' }]}>
        <View style={[styles.row, styles.tableHead]}>
          {[56, 36, 36, 28, 36, 28].map((width, index) => (
            <Skeleton key={index} height={10} tone="dark" width={width} />
          ))}
        </View>
        {[0, 1, 2, 3].map((index) => (
          <View key={index} style={[styles.row, styles.tableRow, index % 2 === 1 && styles.tableZebra]}>
            <Skeleton height={10} width={index === 3 ? 48 : 72} />
            <View style={styles.grow} />
            <Skeleton height={10} width={28} />
            <Skeleton height={10} width={28} />
            <Skeleton height={10} width={28} />
          </View>
        ))}
      </View>
    </View>
  )
}

export function AnalysisSkeleton() {
  return (
    <View>
      <View style={styles.filters}>
        <Skeleton height={36} radius={18} width={148} />
        <Skeleton height={36} radius={18} width={132} />
      </View>
      <AnalysisBodySkeleton />
    </View>
  )
}

export function HistorySkeleton({ wide }: { wide: boolean }) {
  return (
    <View>
      <View style={styles.filters}>
        {[0, 1].map((index) => (
          <View key={index} style={styles.grow}>
            <Skeleton height={10} width={44} />
            <Skeleton height={36} radius={18} style={styles.gap8} width={120} />
          </View>
        ))}
      </View>
      <HistoryBodySkeleton wide={wide} />
    </View>
  )
}

/** Corpo da aba de histórico, sem os filtros (que ficam na tela durante a busca). */
export function HistoryBodySkeleton({ wide }: { wide: boolean }) {
  return (
    <View accessibilityLabel="Carregando indicadores" accessibilityRole="progressbar">
      <View style={[styles.top, wide && styles.topWide]}>
        <View style={[styles.card, wide && styles.grow]}>
          <Skeleton height={12} width="48%" />
          <Skeleton height={10} style={styles.gap8} width="36%" />
          <View style={styles.gap16}>
            <Columns bars={HISTORY_BARS} />
          </View>
        </View>
        <View style={[styles.historyHero, wide && styles.historyHeroWide]}>
          <Skeleton height={12} tone="dark" width="78%" />
          <Skeleton height={12} style={styles.gap8} tone="dark" width="52%" />
          <Skeleton height={28} radius={8} style={styles.gap16} tone="dark" width={120} />
          <Skeleton height={52} radius={10} style={styles.gap12} tone="dark" width={180} />
          <Skeleton height={16} style={styles.gap12} tone="dark" width={110} />
        </View>
      </View>

      <Skeleton height={14} style={styles.section} width={96} />
      <View style={styles.badges}>
        {[0, 1, 2, 3, 4, 5].map((index) => (
          <View key={index} style={styles.badge}>
            <Skeleton height={44} radius={12} style={styles.diamond} width={44} />
            <Skeleton height={20} style={styles.gap16} width="64%" />
            <Skeleton height={9} style={styles.gap8} width="44%" />
          </View>
        ))}
      </View>
    </View>
  )
}

const surface = {
  backgroundColor: colors.white,
  borderRadius: radius.lg,
  borderWidth: StyleSheet.hairlineWidth,
  borderColor: colors.line,
  ...shadowSoft,
}

const styles = StyleSheet.create({
  bar: {
    height: 3,
    borderRadius: 2,
    overflow: 'hidden',
    backgroundColor: colors.navySoft,
    marginBottom: 12,
  },
  barFill: {
    position: 'absolute',
    top: 0,
    bottom: 0,
    left: 0,
    borderRadius: 2,
    backgroundColor: colors.navy,
  },
  card: { ...surface, padding: 16 },
  cardGap: { marginBottom: 12 },
  row: { flexDirection: 'row', alignItems: 'flex-start', gap: 12 },
  grow: { flex: 1, minWidth: 0 },
  gap8: { marginTop: 8 },
  gap10: { marginTop: 10 },
  gap12: { marginTop: 12 },
  gap16: { marginTop: 16 },
  section: { marginTop: 4, marginBottom: 12 },
  heroCard: { padding: 18, marginBottom: 20 },
  tiles: { flexDirection: 'row', gap: 8 },
  tile: {
    flex: 1,
    minWidth: 0,
    backgroundColor: colors.page,
    borderRadius: radius.md,
    padding: 10,
  },
  plot: { flexDirection: 'row', gap: 6 },
  axis: {
    width: 30,
    height: PLOT,
    justifyContent: 'space-between',
    alignItems: 'flex-end',
  },
  columns: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'flex-end',
    height: PLOT + 18,
  },
  column: { flex: 1, minWidth: 0, alignItems: 'center' },
  columnLabel: { marginTop: 10 },
  filters: { flexDirection: 'row', gap: 10, marginBottom: 16 },
  tableHead: {
    minHeight: 36,
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 10,
    backgroundColor: colors.navy,
  },
  tableRow: { minHeight: 40, alignItems: 'center', paddingHorizontal: 10, gap: 8 },
  tableZebra: { backgroundColor: colors.page },
  top: { gap: 12, marginBottom: 18 },
  topWide: { flexDirection: 'row', alignItems: 'stretch' },
  historyHero: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 24,
    paddingHorizontal: 18,
    borderRadius: radius.xl,
    backgroundColor: colors.dark,
  },
  historyHeroWide: { width: 300 },
  badges: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  badge: {
    ...surface,
    flexGrow: 1,
    flexBasis: '30%',
    alignItems: 'center',
    paddingTop: 20,
    paddingBottom: 14,
  },
  diamond: { transform: [{ rotate: '45deg' }] },
})
