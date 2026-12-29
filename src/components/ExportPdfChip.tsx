import { StyleSheet, Text } from 'react-native'
import { Download, FileSpreadsheet } from 'lucide-react-native'
import { LoadingDots } from './LoadingDots'
import { PressableScale } from './motion'
import { CHIP_HIT_SLOP } from './ui'
import { colors, font, radius, typography } from '../theme'

type Props = { label: string; exporting: boolean; onPress: () => void; format?: 'pdf' | 'excel' }

/** Chip de exportação ("PDF" ou "Excel") das abas dos dashboards. */
export function ExportPdfChip({ label, exporting, onPress, format = 'pdf' }: Props) {
  const isExcel = format === 'excel'
  const Icon = isExcel ? FileSpreadsheet : Download
  const text = isExcel ? 'Excel' : 'PDF'
  const busyLabel = isExcel ? 'Gerando Excel' : 'Gerando PDF'
  return (
    <PressableScale
      accessibilityLabel={exporting ? busyLabel : label}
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
          <Icon color={isExcel ? colors.okStrong : colors.navy} size={15} strokeWidth={2.1} />
          <Text style={styles.text}>{text}</Text>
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
    paddingHorizontal: 14,
    borderRadius: radius.pill,
    backgroundColor: colors.fill,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.line,
  },
  busy: { opacity: 0.75 },
  text: { color: colors.navy, fontFamily: font.semibold, fontSize: typography.meta.fontSize },
})
