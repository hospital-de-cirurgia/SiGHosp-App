import { Pressable, StyleSheet, Text, View } from 'react-native'
import { CircleAlert, CircleCheck, Info, ChevronRight } from 'lucide-react-native'
import { colors, font, radius, typography } from '../theme'

type Props = {
  compact?: boolean
  message: string
  tone?: 'info' | 'error' | 'success'
  action?: { label: string; onPress: () => void; disabled?: boolean }
}

/** Compact validation summary shared by identification and answers. */
export function ValidationFeedback({ message, tone = 'info', action, compact = false }: Props) {
  const color = tone === 'error' ? colors.danger : tone === 'success' ? colors.ink : colors.navy
  const Icon = tone === 'error' ? CircleAlert : tone === 'success' ? CircleCheck : Info
  const content = (
    <>
      <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
        <Icon color={tone === 'success' ? colors.okStrong : color} size={18} strokeWidth={2} />
      </View>
      <View style={styles.copy}>
        <Text style={[styles.message, { color }]}>{message}</Text>
        {action ? <Text style={[styles.action, { color }]}>{action.label}</Text> : null}
      </View>
      {action ? <ChevronRight color={color} size={16} accessible={false} /> : null}
    </>
  )
  const surface = [styles.surface, tone === 'error' ? styles.error : tone === 'success' ? styles.success : styles.info, compact && !action && styles.compact]
  return action ? (
    <Pressable
      accessibilityLabel={`${message}. ${action.label}`}
      accessibilityLiveRegion="polite"
      accessibilityRole="button"
      disabled={action.disabled}
      onPress={action.onPress}
      style={({ pressed }) => [...surface, (pressed || action.disabled) && styles.dimmed]}
    >
      {content}
    </Pressable>
  ) : (
    <View accessible accessibilityLabel={message} accessibilityLiveRegion="polite" style={surface}>
      {content}
    </View>
  )
}

const styles = StyleSheet.create({
  surface: { flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 48, paddingHorizontal: 12, paddingVertical: 10, borderRadius: radius.md },
  compact: { minHeight: 24, paddingVertical: 0, paddingHorizontal: 0, backgroundColor: 'transparent', gap: 8 },
  info: { backgroundColor: colors.navyMist },
  error: { backgroundColor: colors.dangerSoft },
  success: { backgroundColor: colors.okSoft },
  copy: { flex: 1, minWidth: 0, gap: 2 },
  message: { fontFamily: font.semibold, ...typography.meta },
  action: { fontFamily: font.semibold, fontSize: typography.meta.fontSize, textDecorationLine: 'underline' },
  dimmed: { opacity: 0.65 },
})
