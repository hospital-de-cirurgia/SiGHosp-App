import { useEffect, useRef, useState } from 'react'
import {
  Image,
  Keyboard,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
  type TextInputInstance,
  type ScrollViewInstance,
} from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { StatusBar } from 'expo-status-bar'
import { ArrowRight, Eye, EyeOff, Lock, UserRound } from 'lucide-react-native'
import type { NativeStackScreenProps } from '@react-navigation/native-stack'
import { errorText } from '../api/client'
import { useAuth } from '../auth/AuthProvider'
import { AuthField } from '../components/AuthField'
import { FadeIn, useReduceMotion } from '../components/motion'
import { NetworkBackground } from '../components/NetworkBackground'
import { AlertBox, PrimaryButton } from '../components/ui'
import type { AuthStack } from '../navigation/types'
import { contentFrame, useLayout } from '../layout'
import { colors, font, radius, shadowStrong } from '../theme'

type Props = NativeStackScreenProps<AuthStack, 'Login'>

type Errors = { username?: string; password?: string }

/** Usuário institucional (ex.: cecilia.castro). */
const USERNAME_PATTERN = /^[a-zA-Z0-9._-]+$/

export function LoginScreen({ navigation }: Props) {
  const { login } = useAuth()
  const layout = useLayout()
  const insets = useSafeAreaInsets()
  const reduceMotion = useReduceMotion()
  const [username, setUsername] = useState('')
  const [password, setPassword] = useState('')
  const [reveal, setReveal] = useState(false)
  const [errors, setErrors] = useState<Errors>({})
  const [authError, setAuthError] = useState('')
  const [pending, setPending] = useState(false)
  const [keyboardOpen, setKeyboardOpen] = useState(false)
  const passwordRef = useRef<TextInputInstance>(null)
  const scrollRef = useRef<ScrollViewInstance>(null)

  useEffect(() => {
    const showEvent = Platform.OS === 'ios' ? 'keyboardWillShow' : 'keyboardDidShow'
    const hideEvent = Platform.OS === 'ios' ? 'keyboardWillHide' : 'keyboardDidHide'
    const show = Keyboard.addListener(showEvent, () => {
      setKeyboardOpen(true)
      requestAnimationFrame(() => scrollRef.current?.scrollToEnd({ animated: !reduceMotion }))
    })
    const hide = Keyboard.addListener(hideEvent, () => setKeyboardOpen(false))
    return () => {
      show.remove()
      hide.remove()
    }
  }, [reduceMotion])

  function validate(): Errors {
    const next: Errors = {}
    const trimmed = username.trim()
    if (!trimmed) next.username = 'Informe seu usuário.'
    else if (!USERNAME_PATTERN.test(trimmed)) next.username = 'Verifique o usuário.'
    if (!password) next.password = 'Informe sua senha.'
    return next
  }

  async function onSubmit() {
    if (pending) return
    const found = validate()
    setErrors(found)
    setAuthError('')
    if (found.username || found.password) return
    setPending(true)
    try {
      await login(username.trim(), password)
    } catch (caught) {
      setAuthError(errorText(caught) || 'Usuário ou senha incorretos.')
      passwordRef.current?.focus()
    } finally {
      setPending(false)
    }
  }

  const formMax = layout.isTablet ? 420 : 400

  return (
    <View style={styles.page}>
      <StatusBar style="light" />
      <View style={[StyleSheet.absoluteFill, styles.stage]}>
        <NetworkBackground tone="dark" />
      </View>

      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        style={styles.flex}
      >
        <ScrollView
          ref={scrollRef}
          bounces={false}
          contentContainerStyle={[
            styles.scroll,
            contentFrame(layout),
            {
              paddingTop: insets.top + (keyboardOpen ? 12 : layout.isTablet ? 36 : 28),
              paddingBottom: Math.max(insets.bottom, 16) + 20,
              justifyContent: keyboardOpen ? 'flex-start' : 'center',
            },
          ]}
          keyboardDismissMode="interactive"
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          <View style={[styles.stack, keyboardOpen && styles.stackCompact]}>
            <FadeIn delay={reduceMotion ? 0 : 40} from={reduceMotion ? 0 : 10} style={styles.brand}>
              <Image
                accessibilityLabel="SIGHosp"
                accessibilityRole="image"
                resizeMode="contain"
                source={require('../../assets/sighosp.png')}
                style={[styles.logo, layout.isTablet && styles.logoTablet, keyboardOpen && styles.logoCompact]}
              />
            </FadeIn>

            <FadeIn delay={reduceMotion ? 0 : 120} from={reduceMotion ? 0 : 16} style={[styles.cardWrap, { maxWidth: formMax }]}>
              <View style={styles.card}>
                <Text accessibilityRole="header" style={[styles.heading, layout.isTablet && styles.headingTablet]}>
                  Entrar
                </Text>
                <Text style={styles.subheading}>Use sua conta institucional do hospital.</Text>

                <View style={styles.form}>
                  <AuthField
                    autoCapitalize="none"
                    autoComplete="username"
                    autoCorrect={false}
                    editable={!pending}
                    error={errors.username}
                    icon={UserRound}
                    inputMode="text"
                    keyboardType="default"
                    label="Usuário"
                    returnKeyType="next"
                    submitBehavior="submit"
                    textContentType="username"
                    value={username}
                    onBlur={() => {
                      const trimmed = username.trim()
                      if (trimmed && !USERNAME_PATTERN.test(trimmed)) {
                        setErrors((current) => ({ ...current, username: 'Verifique o usuário.' }))
                      }
                    }}
                    onChangeText={(value) => {
                      setUsername(value)
                      if (errors.username || authError) {
                        setErrors((current) => ({ ...current, username: undefined }))
                        setAuthError('')
                      }
                    }}
                    onSubmitEditing={() => passwordRef.current?.focus()}
                  />

                  <AuthField
                    ref={passwordRef}
                    autoCapitalize="none"
                    autoComplete="current-password"
                    autoCorrect={false}
                    editable={!pending}
                    error={errors.password}
                    icon={Lock}
                    label="Senha"
                    labelAction={
                      <Pressable
                        accessibilityRole="link"
                        hitSlop={12}
                        style={({ pressed }) => [styles.forgotHit, pressed && styles.forgotPressed]}
                        onPress={() => navigation.navigate('ForgotPassword')}
                      >
                        <Text style={styles.forgot}>Esqueceu?</Text>
                      </Pressable>
                    }
                    returnKeyType="go"
                    secureTextEntry={!reveal}
                    textContentType="password"
                    trailing={
                      <Pressable
                        accessibilityLabel={reveal ? 'Ocultar senha' : 'Mostrar senha'}
                        accessibilityRole="button"
                        accessibilityState={{ selected: reveal }}
                        hitSlop={8}
                        style={({ pressed }) => [styles.reveal, pressed && styles.revealPressed]}
                        onPress={() => setReveal((value) => !value)}
                      >
                        {reveal ? (
                          <EyeOff color={colors.navy} size={19} strokeWidth={2.15} />
                        ) : (
                          <Eye color={colors.muted} size={19} strokeWidth={2.15} />
                        )}
                      </Pressable>
                    }
                    value={password}
                    onChangeText={(value) => {
                      setPassword(value)
                      if (errors.password || authError) {
                        setErrors((current) => ({ ...current, password: undefined }))
                        setAuthError('')
                      }
                    }}
                    onSubmitEditing={() => void onSubmit()}
                  />
                </View>

                {authError ? (
                  <View style={styles.authAlert}>
                    <AlertBox tone="error" message={authError} />
                  </View>
                ) : null}

                <PrimaryButton
                  icon={ArrowRight}
                  iconEnd
                  loading={pending}
                  size="lg"
                  style={styles.submit}
                  title={pending ? 'Entrando…' : 'Entrar no SIGHosp'}
                  tone="solid"
                  onPress={() => void onSubmit()}
                />
              </View>

              <Text style={styles.footer}>Núcleo Estratégico · FBHC</Text>
            </FadeIn>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </View>
  )
}

const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: colors.navyDeep },
  flex: { flex: 1 },
  stage: { opacity: 0.85 },
  scroll: { flexGrow: 1 },
  stack: { width: '100%', alignItems: 'center', gap: 28 },
  stackCompact: { gap: 16 },

  brand: {
    width: '100%',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 8,
  },
  logo: { width: 260, height: 66 },
  logoTablet: { width: 340, height: 86 },
  logoCompact: { width: 180, height: 46 },

  cardWrap: { width: '100%', alignSelf: 'center' },
  card: {
    width: '100%',
    backgroundColor: colors.white,
    borderRadius: radius.xl,
    paddingHorizontal: 22,
    paddingTop: 26,
    paddingBottom: 22,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.lineSoft,
    ...shadowStrong,
  },
  heading: {
    color: colors.ink,
    fontFamily: font.extrabold,
    fontSize: 28,
    letterSpacing: -0.7,
    lineHeight: 34,
  },
  headingTablet: { fontSize: 32, lineHeight: 38 },
  subheading: {
    color: colors.muted,
    fontFamily: font.medium,
    fontSize: 15,
    lineHeight: 22,
    marginTop: 6,
    marginBottom: 20,
  },
  form: { gap: 2 },
  forgotHit: {
    minHeight: 44,
    justifyContent: 'center',
    paddingHorizontal: 2,
  },
  forgot: {
    color: colors.navy,
    fontFamily: font.semibold,
    fontSize: 13,
  },
  forgotPressed: { opacity: 0.6 },
  reveal: {
    width: 44,
    height: 44,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  revealPressed: { opacity: 0.55, backgroundColor: colors.navySoft },
  authAlert: { marginBottom: 4 },
  submit: { marginTop: 6, borderRadius: radius.xl },
  footer: {
    marginTop: 16,
    textAlign: 'center',
    color: colors.onDarkFaint,
    fontFamily: font.medium,
    fontSize: 12,
  },
})
