import { useEffect, useRef, useState } from 'react'
import { Image, Pressable, StyleSheet, Text, View, type TextInputInstance } from 'react-native'
import { Ionicons } from '@expo/vector-icons'
import type { NativeStackScreenProps } from '@react-navigation/native-stack'
import { api, errorText } from '../api/client'
import { AuthField } from '../components/AuthField'
import { AuthKeyboardScreen } from '../components/AuthKeyboardScreen'
import { FadeIn, Skeleton } from '../components/motion'
import { PrimaryButton } from '../components/ui'
import { useLayout } from '../layout'
import type { AuthStack } from '../navigation/types'
import { colors, font, radius } from '../theme'

type Props = NativeStackScreenProps<AuthStack, 'ResetPassword'>

export function ResetPasswordScreen({ navigation, route }: Props) {
  const layout = useLayout()
  const email = decodeURIComponent(route.params?.email ?? '').trim()
  const token = route.params?.token ?? ''
  const confirmRef = useRef<TextInputInstance>(null)

  const [password, setPassword] = useState('')
  const [confirm, setConfirm] = useState('')
  const [reveal, setReveal] = useState(false)
  const [errors, setErrors] = useState<{ password?: string; confirm?: string }>({})
  const [pending, setPending] = useState(false)
  const [checking, setChecking] = useState(true)
  const [invalidLink, setInvalidLink] = useState(false)
  const [done, setDone] = useState(false)

  useEffect(() => {
    let active = true
    async function validate() {
      if (!email || !token) {
        if (active) {
          setInvalidLink(true)
          setChecking(false)
        }
        return
      }
      try {
        await api('/api/v1/auth/validate-reset-token', {
          method: 'POST',
          body: JSON.stringify({ email, token }),
        })
        if (active) setInvalidLink(false)
      } catch {
        if (active) setInvalidLink(true)
      } finally {
        if (active) setChecking(false)
      }
    }
    void validate()
    return () => {
      active = false
    }
  }, [email, token])

  async function onSubmit() {
    if (pending) return
    const next: { password?: string; confirm?: string } = {}
    if (!password) next.password = 'Informe a nova senha.'
    else if (password.length < 8) next.password = 'Use pelo menos 8 caracteres.'
    if (!confirm) next.confirm = 'Confirme a nova senha.'
    else if (confirm !== password) next.confirm = 'A confirmação da senha não confere.'
    setErrors(next)
    if (next.password || next.confirm) return

    setPending(true)
    try {
      await api('/api/v1/auth/reset-password', {
        method: 'POST',
        body: JSON.stringify({
          email,
          token,
          password,
          password_confirmation: confirm,
        }),
      })
      setDone(true)
    } catch (caught) {
      setErrors({ password: errorText(caught) })
    } finally {
      setPending(false)
    }
  }

  return (
    <AuthKeyboardScreen compactTop>
      <FadeIn>
        <Pressable accessibilityLabel="Voltar ao login" accessibilityRole="button" hitSlop={8} style={styles.back} onPress={() => navigation.navigate('Login')}>
          <Text style={styles.backText}>Voltar ao login</Text>
        </Pressable>

        <View accessibilityLabel="SIGHosp" accessible style={styles.brand}>
          <Image resizeMode="contain" source={require('../../assets/sighosp-brand.png')} style={[styles.logo, layout.isTablet && styles.logoTablet]} />
        </View>

        {checking ? (
          <View accessibilityLabel="Validando link" style={styles.center}>
            <Skeleton height={28} width="58%" />
            <Skeleton height={14} style={styles.skelGap} width="82%" />
            <Skeleton height={14} style={styles.skelGap} width="70%" />
            <Skeleton height={52} radius={radius.lg} style={styles.skelBlock} width="100%" />
          </View>
        ) : invalidLink ? (
          <FadeIn>
            <Text style={styles.title}>Link inválido</Text>
            <Text style={styles.subtitle}>Este link de redefinição é inválido ou expirou. Solicite um novo e-mail.</Text>
            <PrimaryButton size="lg" style={styles.submit} title="Solicitar novo link" tone="solid" onPress={() => navigation.navigate('ForgotPassword')} />
          </FadeIn>
        ) : done ? (
          <FadeIn>
            <Text style={styles.title}>Senha atualizada</Text>
            <Text style={styles.subtitle}>Sua senha foi redefinida. Entre com a nova senha.</Text>
            <PrimaryButton size="lg" style={styles.submit} title="Ir para o login" tone="solid" onPress={() => navigation.navigate('Login')} />
          </FadeIn>
        ) : (
          <FadeIn>
            <Text style={styles.title}>Nova senha</Text>
            <Text style={styles.subtitle}>Defina uma nova senha para {email}.</Text>

            <View style={styles.form}>
              <AuthField
                autoCapitalize="none"
                autoComplete="new-password"
                autoCorrect={false}
                editable={!pending}
                error={errors.password}
                label="Nova senha"
                placeholder="Mínimo 8 caracteres"
                returnKeyType="next"
                secureTextEntry={!reveal}
                textContentType="newPassword"
                trailing={
                  <Pressable
                    accessibilityLabel={reveal ? 'Ocultar senha' : 'Mostrar senha'}
                    accessibilityRole="button"
                    hitSlop={8}
                    style={({ pressed }) => [styles.reveal, pressed && styles.revealPressed]}
                    onPress={() => setReveal((value) => !value)}
                  >
                    <Ionicons color={reveal ? colors.navy : colors.faint} name={reveal ? 'eye-off-outline' : 'eye-outline'} size={22} />
                  </Pressable>
                }
                value={password}
                onChangeText={(value) => {
                  setPassword(value)
                  if (errors.password) setErrors((current) => ({ ...current, password: undefined }))
                }}
                onSubmitEditing={() => confirmRef.current?.focus()}
              />

              <AuthField
                ref={confirmRef}
                autoCapitalize="none"
                autoComplete="new-password"
                autoCorrect={false}
                editable={!pending}
                error={errors.confirm}
                label="Confirmar senha"
                placeholder="Repita a nova senha"
                returnKeyType="go"
                secureTextEntry={!reveal}
                textContentType="newPassword"
                value={confirm}
                onChangeText={(value) => {
                  setConfirm(value)
                  if (errors.confirm) setErrors((current) => ({ ...current, confirm: undefined }))
                }}
                onSubmitEditing={() => void onSubmit()}
              />
            </View>

            <PrimaryButton
              loading={pending}
              size="lg"
              style={styles.submit}
              title={pending ? 'Salvando…' : 'Redefinir senha'}
              tone="solid"
              onPress={() => void onSubmit()}
            />
          </FadeIn>
        )}
      </FadeIn>
    </AuthKeyboardScreen>
  )
}

const styles = StyleSheet.create({
  back: { alignSelf: 'flex-start', minHeight: 44, justifyContent: 'center', marginBottom: 12 },
  backText: { color: colors.muted, fontFamily: font.medium, fontSize: 14 },
  brand: { marginBottom: 28, alignItems: 'flex-start' },
  logo: { width: 220, height: 52 },
  logoTablet: { width: 320, height: 76 },
  title: { color: colors.navy, fontFamily: font.display, fontSize: 28, letterSpacing: -0.5, marginBottom: 10 },
  subtitle: { color: colors.muted, fontFamily: font.medium, fontSize: 15, lineHeight: 22, marginBottom: 28 },
  form: { gap: 6 },
  submit: { marginTop: 8, borderRadius: radius.lg },
  center: { paddingVertical: 12 },
  skelGap: { marginTop: 10 },
  skelBlock: { marginTop: 24 },
  reveal: { width: 40, height: 40, alignItems: 'center', justifyContent: 'center' },
  revealPressed: { opacity: 0.55 },
})
