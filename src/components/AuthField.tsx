import { useState, type ReactNode, type Ref } from 'react'
import { Platform, StyleSheet, Text, TextInput, View, type TextInputInstance, type TextInputProps } from 'react-native'
import type { LucideIcon } from 'lucide-react-native'
import { colors, font, radius, typography } from '../theme'
import { ErrorFeedback } from './ErrorFeedback'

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
        <Text style={[styles.label, login && styles.loginLabel, focused && styles.labelOn, invalid && !login && styles.labelError]}>{label}</Text>
        {labelAction}
      </View>
      <View style={[
        styles.shell,
        login ? styles.loginShell : styles.defaultShell,
        focused && (login ? styles.loginShellOn : styles.shellOn),
        invalid && (login ? styles.loginShellError : styles.shellError),
      ]}>
        {Glyph && !login ? <Glyph accessible={false} color={iconColor} size={18} strokeWidth={2.15} /> : null}
        <TextInput          ref={ref}          accessibilityHint={error || hint}          accessibilityLabel={label}          cursorColor={colors.navy}          placeholder={placeholder}          placeholderTextColor={colors.muted}          selectionColor={colors.navy}          style={[styles.input, login && styles.loginInput, login && Glyph && styles.loginInputWithIcon]}
          underlineColorAndroid={login ? 'transparent' : undefined}          value={value}          {...props}          onBlur={(event) => {            setFocused(false)            onBlur?.(event)          }}          onFocus={(event) => {            setFocused(true)            onFocus?.(event)          }}        />
        {login && Glyph ? (
          <View pointerEvents="none" style={[styles.loginIcon, focused && { backgroundColor: iconColor }]}>
            <Glyph accessible={false} color={focused ? colors.white : iconColor} size={19} strokeWidth={2} />
          </View>
        ) : null}
        {trailing}
      </View>
      {error && login ? (
        <ErrorFeedback message={error} />
      ) : error ? (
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
    fontSize: typography.meta.fontSize,
    marginLeft: 2,
  },
  labelOn: { color: colors.navy },
  labelError: { color: colors.danger },
  loginLabelRow: { marginBottom: 6 },
  loginLabel: { color: colors.navy, fontFamily: font.bold, fontSize: typography.secondary.fontSize, marginLeft: 0 },
  shell: {
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: 56,
    borderRadius: radius.sm,
  },
  defaultShell: {
    gap: 12,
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
    backgroundColor: colors.fill,
    borderRadius: radius.md,
    paddingRight: 4,
  },
  loginInput: { minHeight: 56, minWidth: 0, paddingVertical: 10, paddingLeft: 16, fontSize: typography.body.fontSize },
  loginInputWithIcon: { paddingLeft: 52 },
  loginIcon: {
    position: 'absolute',
    left: 10,
    width: 32,
    height: 32,
    borderRadius: radius.sm,
    alignItems: 'center',
    justifyContent: 'center',
  },
  loginShellOn: { backgroundColor: colors.navySoft },
  shellError: {
    backgroundColor: colors.navyMist,
    borderBottomColor: colors.danger,
  },
  loginShellError: { backgroundColor: colors.dangerSoft },
  input: {
    flex: 1,
    color: colors.ink,
    fontFamily: font.medium,
    fontSize: typography.body.fontSize,
    letterSpacing: -0.2,
    paddingVertical: Platform.OS === 'ios' ? 14 : 12,
    paddingRight: 8,
    ...(Platform.OS === 'web' ? ({ outlineStyle: 'none' } as object) : null),
  },
  errorText: {
    color: colors.danger,
    fontFamily: font.medium,
    ...typography.meta,
    marginTop: 8,
    marginLeft: 4,
  },
  hintText: { color: colors.muted },
  errorSlot: { height: 24 },
})
