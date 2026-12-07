import { useEffect, useRef, type ReactNode } from 'react'
import { AccessibilityInfo, Animated, Easing, StyleSheet, View } from 'react-native'
import { Skeleton } from './motion'
import { UpdatingStatus } from './LoadingDots'
import { colors, motion, radius, shadowSoft } from '../theme'

const PLOT = 150
const GERAL_BARS = [0.98, 0.95, 0.92, 0.88, 0.86, 0.8, 0.74, 0.66]
const HISTORY_BARS = [0.9, 0.82, 0.94, 0.76, 0.88, 0.92]
const ANALYSIS_BARS = [0.72, 0.78, 0.7, 0.84, 0.9, 0.76, 0.88, 0.68]

/** Troca de filtro / revalidação: faixa discreta acima do conteúdo (ou do esqueleto). */
export function DashboardUpdating({ label = 'Atualizando indicadores' }: { label?: string }) {
  return (
    <View style={styles.updating}>
      <UpdatingStatus label={label} />
    </View>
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

/** Corpo da aba Unidades — filtros ficam na barra sticky. */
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
  return <AuditBodySkeleton />
}

/** Corpo da aba Análise — filtros ficam na barra sticky. */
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
  return <AnalysisBodySkeleton />
}

export function HistorySkeleton({ wide, compact = false }: { wide: boolean; compact?: boolean }) {
  return <HistoryBodySkeleton compact={compact} wide={wide} />
}

/** Corpo da aba de histórico — filtros ficam na barra sticky. */
export function HistoryBodySkeleton({ wide, compact = false }: { wide: boolean; compact?: boolean }) {
  const card = (
    <View style={[styles.card, wide && styles.grow]}>
      <Skeleton height={12} width="48%" />
      <Skeleton height={10} style={styles.gap8} width="36%" />
      {compact ? (
        <View style={[styles.gap16, styles.compareRows]}>
          {[0.82, 0.9].map((fill, index) => (
            <View key={index} style={styles.compareRow}>
              <Skeleton height={12} width={44} />
              <View style={styles.grow}>
                <Skeleton height={16} radius={8} width={`${fill * 100}%`} />
              </View>
              <Skeleton height={16} width={56} />
            </View>
          ))}
        </View>
      ) : (
        <View style={styles.gap16}>
          <Columns bars={HISTORY_BARS} />
        </View>
      )}
    </View>
  )
  const hero = (
    <View style={[styles.historyHero, wide && styles.historyHeroWide]}>
      <Skeleton height={12} tone="dark" width="78%" />
      <Skeleton height={12} style={styles.gap8} tone="dark" width="52%" />
      <Skeleton height={28} radius={8} style={styles.gap16} tone="dark" width={120} />
      <Skeleton height={52} radius={10} style={styles.gap12} tone="dark" width={180} />
      <Skeleton height={16} style={styles.gap12} tone="dark" width={110} />
    </View>
  )
  return (
    <View accessibilityLabel="Carregando indicadores" accessibilityRole="progressbar">
      <View style={[styles.top, wide && styles.topWide]}>
        {wide ? card : hero}
        {wide ? hero : card}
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

/** Corpo da aba SCIH higiene — filtros ficam na barra sticky. */
export function HygieneBodySkeleton() {
  return (
    <View accessibilityLabel="Carregando higiene das mãos" accessibilityRole="progressbar">
      <View style={[styles.card, styles.hygieneHero, styles.cardGap]}>
        <View style={styles.row}>
          <Skeleton height={40} radius={12} tone="dark" width={40} />
          <View style={styles.grow}>
            <Skeleton height={14} tone="dark" width="70%" />
            <Skeleton height={11} style={styles.gap8} tone="dark" width="42%" />
          </View>
        </View>
        <Skeleton height={44} radius={10} style={styles.gap16} tone="dark" width={120} />
        <Skeleton height={10} style={styles.gap12} tone="dark" width="100%" />
        <View style={[styles.row, styles.gap16]}>
          <Skeleton height={28} radius={8} tone="dark" width="46%" />
          <Skeleton height={28} radius={8} tone="dark" width="46%" />
        </View>
      </View>

      <View style={[styles.card, styles.cardGap]}>
        <Skeleton height={14} width={140} />
        <Skeleton height={11} style={styles.gap8} width={180} />
        <View style={styles.gap16}>
          <Columns bars={[0.62, 0.7, 0.58, 0.74, 0.68, 0.8]} />
        </View>
      </View>

      <View style={[styles.card, styles.cardGap, styles.row]}>
        <Skeleton height={88} radius={44} width={88} />
        <View style={styles.grow}>
          <Skeleton height={26} width={72} />
          <Skeleton height={12} style={styles.gap8} width="70%" />
          <Skeleton height={12} style={styles.gap8} width="55%" />
        </View>
      </View>

      <View style={[styles.card, styles.cardGap]}>
        <Skeleton height={14} width={120} />
        {[0, 1, 2, 3].map((index) => (
          <View key={index} style={styles.gap12}>
            <View style={styles.row}>
              <Skeleton height={12} width="40%" />
              <View style={styles.grow} />
              <Skeleton height={12} width={40} />
            </View>
            <Skeleton height={10} radius={5} style={styles.gap8} width="100%" />
          </View>
        ))}
      </View>

      <View style={styles.hygieneGrid}>
        {[0, 1].map((index) => (
          <View key={index} style={[styles.card, styles.hygieneHalf]}>
            <Skeleton height={14} width="70%" />
            <View style={styles.gap16}>
              {[0, 1, 2].map((row) => (
                <View key={row} style={styles.gap12}>
                  <Skeleton height={11} width="58%" />
                  <Skeleton height={10} radius={5} style={styles.gap8} width="100%" />
                </View>
              ))}
            </View>
          </View>
        ))}
      </View>
    </View>
  )
}

export function HygieneSkeleton() {
  return <HygieneBodySkeleton />
}

const surface = {
  backgroundColor: colors.white,
  borderRadius: radius.lg,
  borderWidth: StyleSheet.hairlineWidth,
  borderColor: colors.line,
  ...shadowSoft,
}

const styles = StyleSheet.create({
  updating: { marginBottom: 10 },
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
  compareRows: { gap: 14 },
  compareRow: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 32 },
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
  hygieneHero: { backgroundColor: colors.navy, borderColor: colors.navyDeep },
  hygieneGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 12 },
  hygieneHalf: { flexGrow: 1, flexBasis: '46%', marginBottom: 0 },
})
