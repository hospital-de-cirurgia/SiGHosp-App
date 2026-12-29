import { useState } from 'react'
import { Image, Pressable, StyleSheet, Text, View } from 'react-native'
import type { NativeStackScreenProps } from '@react-navigation/native-stack'
import { api, errorText } from '../api/client'
import { AuthField } from '../components/AuthField'
import { AuthKeyboardScreen } from '../components/AuthKeyboardScreen'
import { FadeIn } from '../components/motion'
import { PrimaryButton } from '../components/ui'
import { useLayout } from '../layout'
import type { AuthStack } from '../navigation/types'
import { colors, font, radius, typography } from '../theme'

type Props = NativeStackScreenProps<AuthStack, 'ForgotPassword'>

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

export function ForgotPasswordScreen({ navigation }: Props) {
  const layout = useLayout()
  const [email, setEmail] = useState('')
  const [error, setError] = useState<string>()
  const [pending, setPending] = useState(false)
  const [sent, setSent] = useState(false)

  async function onSubmit() {
    if (pending) return
    const trimmed = email.trim()
    if (!trimmed) {
      setError('Informe seu e-mail.')
      return
    }
    if (!EMAIL_PATTERN.test(trimmed)) {
      setError('Verifique o formato do e-mail.')
      return
    }
    setPending(true)
    setError(undefined)
    try {
      await api('/api/v1/auth/forgot-password', {
        method: 'POST',
        body: JSON.stringify({ email: trimmed }),
      })
      setSent(true)
    } catch (caught) {
      setError(errorText(caught))
    } finally {
      setPending(false)
    }
  }

  return (
    <AuthKeyboardScreen compactTop>
      <FadeIn>
        <Pressable accessibilityLabel="Voltar" accessibilityRole="button" hitSlop={8} style={styles.back} onPress={() => navigation.goBack()}>
          <Text style={styles.backText}>Voltar</Text>
        </Pressable>

        <View accessibilityLabel="SIGHosp" accessible style={styles.brand}>
          <Image resizeMode="contain" source={require('../../assets/sighosp-brand.png')} style={[styles.logo, layout.isTablet && styles.logoTablet]} />
        </View>

        <Text style={styles.title}>Esqueceu a senha?</Text>
        <Text style={styles.subtitle}>
          {sent
            ? 'Se o e-mail estiver cadastrado, enviamos um link para redefinir sua senha.'
            : 'Informe o e-mail da sua conta. Enviaremos um link para criar uma nova senha.'}
        </Text>

        {sent ? (
          <PrimaryButton size="lg" style={styles.submit} title="Voltar ao login" tone="solid" onPress={() => navigation.navigate('Login')} />
        ) : (
          <>
            <View style={styles.form}>
              <AuthField
                autoCapitalize="none"
                autoComplete="email"
                autoCorrect={false}
                editable={!pending}
                error={error}
                inputMode="email"
                keyboardType="email-address"
                label="E-mail"
                placeholder="nome@hospital.com"
                returnKeyType="go"
                textContentType="emailAddress"
                value={email}
                onChangeText={(value) => {
                  setEmail(value)
                  if (error) setError(undefined)
                }}
                onSubmitEditing={() => void onSubmit()}
              />
            </View>

            <PrimaryButton
              loading={pending}
              size="lg"
              style={styles.submit}
              title={pending ? 'Enviando…' : 'Enviar link'}
              tone="solid"
              onPress={() => void onSubmit()}
            />
          </>
        )}
      </FadeIn>
    </AuthKeyboardScreen>
  )
}

const styles = StyleSheet.create({
  back: { alignSelf: 'flex-start', minHeight: 44, justifyContent: 'center', marginBottom: 12 },
  backText: { color: colors.muted, fontFamily: font.medium, fontSize: typography.secondary.fontSize },
  brand: { marginBottom: 28, alignItems: 'flex-start' },
  logo: { width: 220, height: 52 },
  logoTablet: { width: 320, height: 76 },
  title: { color: colors.navy, fontFamily: font.semibold, fontSize: 28, letterSpacing: -0.5, marginBottom: 10 },
  subtitle: { color: colors.muted, fontFamily: font.medium, ...typography.secondary, marginBottom: 28 },
  form: { gap: 6 },
  submit: { marginTop: 8, borderRadius: radius.lg },
})
