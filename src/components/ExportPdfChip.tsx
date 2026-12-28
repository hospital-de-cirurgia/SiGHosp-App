import { StyleSheet, Text } from 'react-native'
import { Download } from 'lucide-react-native'
import { LoadingDots } from './LoadingDots'
import { PressableScale } from './motion'
import { CHIP_HIT_SLOP } from './ui'
import { colors, font, radius, shadowSoft, typography } from '../theme'

type Props = { label: string; exporting: boolean; onPress: () => void }

/** Chip "PDF" dos relatórios das abas. */
export function ExportPdfChip({ label, exporting, onPress }: Props) {
  return (
    <PressableScale
      accessibilityLabel={exporting ? 'Gerando PDF' : label}
      accessibilityRole="button"
      accessibilityState={{ busy: exporting, disabled: exporting }}
      disabled={exporting}
      hitSlop={CHIP_HIT_SLOP}
      scaleTo={0.95}
      style={[styles.chip, exporting && styles.busy]}
      onPress={onPress}
    >
      {exporting ? (
        <LoadingDots />
      ) : (
        <>
          <Download color={colors.navy} size={14} strokeWidth={2.2} />
          <Text style={styles.text}>PDF</Text>
        </>
      )}
    </PressableScale>
  )
}

const styles = StyleSheet.create({
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    minHeight: 48,
    paddingHorizontal: 12,
    borderRadius: radius.pill,
    backgroundColor: colors.white,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.line,
    ...shadowSoft,
  },
  busy: { opacity: 0.75 },
  text: { color: colors.navy, fontFamily: font.semibold, fontSize: typography.meta.fontSize },
})
