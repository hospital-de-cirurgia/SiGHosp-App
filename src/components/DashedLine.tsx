import { StyleSheet, View } from 'react-native'
import { colors } from '../theme'

/** Linha tracejada horizontal; borda só no topo não fica tracejada no Android, por isso o recorte. */
export function DashedLine({ color = colors.line }: { color?: string }) {
  return (
    <View style={styles.clip}>
      <View style={[styles.dash, { borderColor: color }]} />
    </View>
  )
}

const styles = StyleSheet.create({
  clip: { height: 1, overflow: 'hidden' },
  dash: { height: 2, borderWidth: 1, borderStyle: 'dashed', borderRadius: 1 },
})
