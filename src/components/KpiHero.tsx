import { StyleSheet, Text, View } from 'react-native'
import { useLayout } from '../layout'
import { ClipboardPen, ShieldCheck, ShieldX } from 'lucide-react-native'
import { formatRate, type Tally } from '../api/dashboards'
import { colors, dashboardCardSurface, font, radius, typography } from '../theme'

type Props = {
  title: string
  period: string
  summary: Tally
  evaluations: number
}

/** Indicador principal: taxa ao lado do título e três cards de contagem. */
export function KpiHero({ title, period, summary, evaluations }: Props) {
  return (
    <View style={styles.card}>
      <View style={styles.head}>
        <View style={styles.copy}>
          <Text accessibilityRole="header" style={styles.title}>
            {title}
          </Text>
          <Text numberOfLines={1} style={styles.period}>
            {period}
          </Text>
        </View>
        <Text accessibilityLabel={`${formatRate(summary.rate)} de conformidade`} style={styles.value}>
          {formatRate(summary.rate)}
        </Text>
      </View>

      <ConformityTiles spaced evaluations={evaluations} summary={summary} />
    </View>
  )
}

/** Três tiles do padrão: verde conforme, vermelho não conforme, cinza neutro. */
export function ConformityTiles({
  summary,
  evaluations,
  neutralLabel = 'Avaliações',
  neutralHint = 'no período',
  spaced = false,
}: {
  summary: Tally
  evaluations: number
  neutralLabel?: string
  neutralHint?: string
  spaced?: boolean
}) {
  const { innerWidth, fontScale } = useLayout()
  const singleColumn = fontScale > 1.3 && innerWidth < 560 * fontScale
  const stacked = !singleColumn && innerWidth < 660 * Math.max(1, fontScale)
  const scored = summary.yes + summary.no
  return (
    <View style={[styles.tiles, singleColumn && styles.tilesColumn, spaced && styles.tilesSpaced]}>
      <Tile icon={ShieldCheck} label="Conformes" hint={share(summary.yes, scored)} stacked={stacked} tint={colors.okStrong} soft={colors.okSoft} value={summary.yes} />
      <Tile icon={ShieldX} label="Não conformes" hint={share(summary.no, scored)} stacked={stacked} tint={colors.danger} soft={colors.dangerSoft} value={summary.no} />
      <Tile icon={ClipboardPen} label={neutralLabel} hint={neutralHint} stacked={stacked} tint={colors.muted} soft={colors.white} value={evaluations} />
    </View>
  )
}

function share(part: number, total: number): string {
  if (total <= 0) return 'sem base'
  return formatRate((part * 100) / total)
}

function Tile({
  icon: Glyph,
  label,
  hint,
  value,
  tint,
  soft,
  stacked,
}: {
  icon: typeof ShieldCheck
  label: string
  hint: string
  value: number
  tint: string
  soft: string
  stacked: boolean
}) {
  return (
    <View accessible accessibilityLabel={`${label}: ${value.toLocaleString('pt-BR')}, ${hint}`} style={[styles.tile, { backgroundColor: soft }]}>
      <View style={[styles.tileTop, stacked && styles.tileTopStacked]}>
        <Glyph color={tint} size={16} strokeWidth={2.25} />
        <Text numberOfLines={2} style={[styles.tileLabel, stacked && styles.tileLabelStacked]}>
          {label}
        </Text>
      </View>
      <Text adjustsFontSizeToFit minimumFontScale={0.7} numberOfLines={1} style={[styles.tileValue, stacked && styles.tileCenter, { color: tint }]}>
        {value.toLocaleString('pt-BR')}
      </Text>
      <Text numberOfLines={1} style={[styles.tileHint, stacked && styles.tileCenter]}>
        {hint}
      </Text>
    </View>
  )
}

const TABULAR = { fontVariant: ['tabular-nums' as const] }

const styles = StyleSheet.create({
  card: {
    ...dashboardCardSurface,
    padding: 16,
    marginBottom: 16,
    width: '100%',
    alignSelf: 'stretch',
    overflow: 'hidden',
  },
  head: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 },
  copy: { flex: 1, minWidth: 0 },
  title: { color: colors.ink, fontFamily: font.semibold, ...typography.itemTitle },
  period: { color: colors.muted, fontFamily: font.medium, ...typography.meta, marginTop: 2 },
  value: {
    color: colors.ink,
    fontFamily: font.semibold,
    fontSize: 34,
    lineHeight: 38,
    letterSpacing: -0.6,
    ...TABULAR,
  },
  tiles: { flexDirection: 'row', gap: 8, width: '100%' },
  tilesColumn: { flexDirection: 'column' },
  tilesSpaced: { marginTop: 16 },
  tile: {
    flex: 1,
    minWidth: 0,
    overflow: 'hidden',
    borderRadius: radius.md,
    padding: 10,
  },
  tileTop: { flexDirection: 'row', alignItems: 'flex-start', gap: 6, minHeight: 32 },
  tileTopStacked: { flexDirection: 'column', alignItems: 'center', minHeight: 48 },
  tileLabel: { flex: 1, minWidth: 0, color: colors.ink, fontFamily: font.semibold, ...typography.meta },
  tileLabelStacked: { flex: 0, width: '100%', textAlign: 'center', minHeight: 30 },
  tileCenter: { textAlign: 'center' },
  tileValue: { width: '100%', fontFamily: font.semibold, fontSize: typography.pageTitle.fontSize, marginTop: 8, ...TABULAR },
  tileHint: { width: '100%', color: colors.muted, fontFamily: font.medium, ...typography.micro, marginTop: 2 },
})
