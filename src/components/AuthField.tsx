import { useState, type ReactNode, type Ref } from 'react'
import { Platform, StyleSheet, Text, TextInput, View, type TextInputInstance, type TextInputProps } from 'react-native'
import type { LucideIcon } from 'lucide-react-native'
import { colors, font, radius } from '../theme'

export function AuthField({
  label,
  labelAction,
  error,
  hint,
  icon: Glyph,
  trailing,
  variant = 'default',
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
  hint?: string
  icon?: LucideIcon
  trailing?: ReactNode
  variant?: 'default' | 'login'
  ref?: Ref<TextInputInstance>
}) {
  const [focused, setFocused] = useState(false)
  const invalid = Boolean(error)
  const login = variant === 'login'
  const iconColor = invalid ? colors.danger : focused ? colors.navy : colors.muted

  return (
    <View style={!login && styles.field}>
      <View style={[styles.labelRow, login && styles.loginLabelRow]}>
        <Text style={[styles.label, login && styles.loginLabel, focused && styles.labelOn, invalid && styles.labelError]}>{label}</Text>
        {labelAction}
      </View>
      <View style={[
        styles.shell,
        login && styles.loginShell,
        focused && styles.shellOn,
        login && focused && styles.loginShellOn,
        invalid && styles.shellError,
        login && invalid && styles.loginShellError,
      ]}>
        {Glyph && !login ? <Glyph color={iconColor} size={18} strokeWidth={2.15} /> : null}
        <TextInput          ref={ref}          accessibilityHint={error || hint}          accessibilityLabel={label}          cursorColor={colors.navy}          placeholder={placeholder}          placeholderTextColor={colors.muted}          selectionColor={colors.navy}          style={[styles.input, login && styles.loginInput]}          underlineColorAndroid={login ? 'transparent' : undefined}          value={value}          {...props}          onBlur={(event) => {            setFocused(false)            onBlur?.(event)          }}          onFocus={(event) => {            setFocused(true)            onFocus?.(event)          }}        />
        {trailing}
      </View>
      {error ? (
        <Text accessibilityLiveRegion="polite" style={styles.errorText}>
          {error}
        </Text>
      ) : hint ? (
        <Text style={[styles.errorText, styles.hintText]}>{hint}</Text>
      ) : (
        !login && <View style={styles.errorSlot} />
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
  loginLabelRow: { marginBottom: 6 },
  loginLabel: { color: colors.navy, fontFamily: font.bold, fontSize: 15, marginLeft: 0 },
  shell: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    minHeight: 56,
    borderRadius: radius.sm,
    paddingLeft: 12,
    paddingRight: 10,
    backgroundColor: colors.navyMist,
    borderWidth: 0,
    borderBottomWidth: 2,
    borderBottomColor: colors.line,
  },
  shellOn: {
    borderBottomColor: colors.navy,
    backgroundColor: colors.navyMist,
  },
  loginShell: {
    minHeight: 56,
    borderRadius: radius.sm,
    borderWidth: 0,
    borderBottomWidth: 2,
    borderBottomColor: colors.line,
    backgroundColor: colors.navyMist,
    gap: 0,
    paddingLeft: 12,
    paddingRight: 10,
    shadowOpacity: 0,
    elevation: 0,
  },
  loginInput: { minHeight: 52, minWidth: 0, paddingVertical: 10, paddingRight: 0, fontSize: 16 },
  loginShellOn: { borderBottomColor: colors.navy, backgroundColor: colors.navyMist },
  shellError: {
    backgroundColor: colors.navyMist,
    borderBottomColor: colors.danger,
  },
  loginShellError: { borderBottomColor: colors.danger, backgroundColor: colors.navyMist },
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
  hintText: { color: colors.muted },
  errorSlot: { height: 24 },
})
