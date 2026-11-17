import { useState, type ReactNode, type Ref } from 'react'
import { Platform, StyleSheet, Text, TextInput, View, type TextInputInstance, type TextInputProps } from 'react-native'
import type { LucideIcon } from 'lucide-react-native'
import { colors, font, radius, shadowSoft } from '../theme'

export function AuthField({
  label,
  labelAction,
  error,
  icon: Glyph,
  trailing,
  value,
  ref,
  onFocus,
  onBlur,
  placeholder,
  ...props
}: TextInputProps & {
  label: string
  /** Ação à direita do rótulo (ex.: Esqueceu a senha?). */
  labelAction?: ReactNode
  error?: string
  icon?: LucideIcon
  trailing?: ReactNode
  ref?: Ref<TextInputInstance>
}) {
  const [focused, setFocused] = useState(false)
  const invalid = Boolean(error)
  const iconColor = invalid ? colors.danger : focused ? colors.navy : colors.muted

  return (
    <View style={styles.field}>
      <View style={styles.labelRow}>
        <Text style={[styles.label, focused && styles.labelOn, invalid && styles.labelError]}>{label}</Text>
        {labelAction}
      </View>
      <View style={[styles.shell, focused && styles.shellOn, invalid && styles.shellError]}>
        {Glyph ? <Glyph color={iconColor} size={18} strokeWidth={2.15} /> : null}
        <TextInput
          ref={ref}
          accessibilityHint={error}
          accessibilityLabel={label}
          cursorColor={colors.navy}
          placeholder={placeholder}
          placeholderTextColor={colors.faint}
          selectionColor={colors.navy}
          style={styles.input}
          value={value}
          {...props}
          onBlur={(event) => {
            setFocused(false)
            onBlur?.(event)
          }}
          onFocus={(event) => {
            setFocused(true)
            onFocus?.(event)
          }}
        />
        {trailing}
      </View>
      {error ? (
        <Text accessibilityLiveRegion="polite" style={styles.errorText}>
          {error}
        </Text>
      ) : (
        <View style={styles.errorSlot} />
      )}
    </View>
  )
}

const styles = StyleSheet.create({
  field: { minHeight: 92 },
  labelRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
    marginBottom: 8,
    minHeight: 20,
  },
  label: {
    flexShrink: 1,
    color: colors.muted,
    fontFamily: font.semibold,
    fontSize: 13,
    marginLeft: 2,
  },
  labelOn: { color: colors.navy },
  labelError: { color: colors.danger },
  shell: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    minHeight: 56,
    borderRadius: radius.lg,
    paddingLeft: 16,
    paddingRight: 10,
    backgroundColor: colors.white,
    borderWidth: 1.5,
    borderColor: colors.line,
    ...shadowSoft,
  },
  shellOn: {
    borderColor: colors.navy,
    backgroundColor: colors.white,
  },
  shellError: {
    backgroundColor: colors.dangerSoft,
    borderColor: colors.danger,
  },
  input: {
    flex: 1,
    color: colors.ink,
    fontFamily: font.medium,
    fontSize: 17,
    letterSpacing: -0.2,
    paddingVertical: Platform.OS === 'ios' ? 14 : 12,
    paddingRight: 8,
    ...(Platform.OS === 'web' ? ({ outlineStyle: 'none' } as object) : null),
  },
  errorText: {
    color: colors.danger,
    fontFamily: font.medium,
    fontSize: 12,
    lineHeight: 16,
    marginTop: 8,
    marginLeft: 4,
  },
  errorSlot: { height: 24 },
})
