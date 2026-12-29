import { StyleSheet, Text, View, type StyleProp, type ViewStyle } from 'react-native'
import Animated, { FadeIn, FadeOut } from 'react-native-reanimated'
import { CircleAlert, type LucideIcon } from 'lucide-react-native'
import { colors, font, motion, radius, typography } from '../theme'
import { useReduceMotion } from './motion'

const enter = FadeIn.duration(motion.fast)
const exit = FadeOut.duration(100)

type Props = {
  title?: string
  message: string
  icon?: LucideIcon
  style?: StyleProp<ViewStyle>
}

export function ErrorFeedback({ title, message, icon: Icon = CircleAlert, style }: Props) {
  const reduce = useReduceMotion()
  return (
    <Animated.View
      accessible
      accessibilityRole="alert"
      accessibilityLiveRegion="polite"
      accessibilityLabel={title ? `${title}. ${message}` : message}
      entering={reduce ? undefined : enter}
      exiting={reduce ? undefined : exit}
      style={[styles.row, title ? styles.notice : styles.inline, style]}
    >
      <Icon accessible={false} color={colors.danger} size={title ? 20 : 16} strokeWidth={2} style={styles.icon} />
      <View style={styles.copy}>
        {title ? <Text style={styles.title}>{title}</Text> : null}
        <Text style={title ? styles.body : styles.error}>{message}</Text>
      </View>
    </Animated.View>
  )
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'flex-start' },
  inline: { gap: 6, marginTop: 6 },
  notice: {
    gap: 10,
    paddingHorizontal: 14,
    paddingVertical: 12,
    borderRadius: radius.md,
    backgroundColor: colors.dangerSoft,
  },
  icon: { marginTop: 1 },
  copy: { flex: 1, gap: 2 },
  title: { fontFamily: font.semibold, ...typography.itemTitle, color: colors.ink },
  body: { fontFamily: font.regular, ...typography.secondary, color: colors.body },
  error: { fontFamily: font.semibold, ...typography.label, color: colors.danger },
})
