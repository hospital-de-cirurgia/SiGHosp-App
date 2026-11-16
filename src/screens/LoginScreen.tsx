import { useEffect, useRef, useState, type ReactNode, type Ref } from 'react'
import {
  Animated,
  Image,
  Keyboard,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
  useWindowDimensions,
  type TextInputInstance,
  type TextInputProps,
  type ScrollViewInstance,
} from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { StatusBar } from 'expo-status-bar'
import { ArrowRight, Eye, EyeOff, Lock, UserRound, type LucideIcon } from 'lucide-react-native'
import type { NativeStackScreenProps } from '@react-navigation/native-stack'
import { errorText } from '../api/client'
import { useAuth } from '../auth/AuthProvider'
import { FadeIn } from '../components/motion'
import { NetworkBackground } from '../components/NetworkBackground'
import { PrimaryButton } from '../components/ui'
import type { AuthStack } from '../navigation/types'
import { useLayout } from '../layout'
import { colors, font, motion, radius, shadowSoft } from '../theme'

type Props = NativeStackScreenProps<AuthStack, 'Login'>

type Errors = { username?: string; password?: string }

/** Usuário institucional (ex.: cecilia.castro). */
const USERNAME_PATTERN = /^[a-zA-Z0-9._-]+$/
const SHEET_RADIUS = 32

export function LoginScreen({ navigation }: Props) {
  const { login } = useAuth()
  const layout = useLayout()
  const insets = useSafeAreaInsets()
  const { height: windowHeight } = useWindowDimensions()
  const [username, setUsername] = useState('')
  const [password, setPassword] = useState('')
  const [reveal, setReveal] = useState(false)
  const [errors, setErrors] = useState<Errors>({})
  const [authError, setAuthError] = useState('')
  const [pending, setPending] = useState(false)
  const [keyboardHeight, setKeyboardHeight] = useState(0)
  const passwordRef = useRef<TextInputInstance>(null)
  const scrollRef = useRef<ScrollViewInstance>(null)
  const baseHeight = useRef(windowHeight)
  const sheetLift = useRef(new Animated.Value(0)).current

  useEffect(() => {
    if (keyboardHeight === 0) baseHeight.current = Math.max(baseHeight.current, windowHeight)
  }, [windowHeight, keyboardHeight])

  useEffect(() => {
    const showEvent = Platform.OS === 'ios' ? 'keyboardWillShow' : 'keyboardDidShow'
    const hideEvent = Platform.OS === 'ios' ? 'keyboardWillHide' : 'keyboardDidHide'
    const show = Keyboard.addListener(showEvent, (event) => {
      setKeyboardHeight(event.endCoordinates.height)
    })
    const hide = Keyboard.addListener(hideEvent, () => setKeyboardHeight(0))

    // Expo web / mobile browser: teclado virtual via visualViewport
    const viewport = Platform.OS === 'web' ? (globalThis as { visualViewport?: VisualViewport }).visualViewport : null
    const onViewport = () => {
      if (!viewport) return
      const covered = Math.max(window.innerHeight - viewport.height - viewport.offsetTop, 0)
      setKeyboardHeight(covered > 80 ? covered : 0)
    }
    viewport?.addEventListener('resize', onViewport)
    viewport?.addEventListener('scroll', onViewport)

    return () => {
      show.remove()
      hide.remove()
      viewport?.removeEventListener('resize', onViewport)
      viewport?.removeEventListener('scroll', onViewport)
    }
  }, [])

  useEffect(() => {
    // Se a janela já encolheu (Android resize), não traduz de novo.
    const alreadyResized = keyboardHeight > 0 && windowHeight < baseHeight.current - 80
    const lift = alreadyResized ? 0 : Math.max(keyboardHeight - insets.bottom, 0)
    Animated.timing(sheetLift, {
      toValue: lift,
      duration: Platform.OS === 'ios' ? 250 : motion.fast,
      useNativeDriver: motion.native,
    }).start()
  }, [keyboardHeight, windowHeight, insets.bottom, sheetLift])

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

  return (
    <View style={styles.page}>
      <StatusBar style="light" />

      <View style={styles.hero}>
        <View style={styles.network}>
          <NetworkBackground tone="dark" />
        </View>
        <View style={[styles.heroContent, { paddingTop: insets.top }]}>
          <Image
            accessibilityLabel="SIGHosp, Sistema Interno de Gestão Hospitalar"
            accessibilityRole="image"
            resizeMode="contain"
            source={require('../../assets/sighosp.png')}
            style={[styles.logo, layout.isTablet && styles.logoTablet]}
          />
        </View>
      </View>

      <Animated.View style={[styles.sheetWrap, { transform: [{ translateY: Animated.multiply(sheetLift, -1) }] }]}>
        <View style={[styles.sheet, { paddingBottom: Math.max(insets.bottom, 16) }]}>
          <ScrollView
            ref={scrollRef}
            bounces={false}
            contentContainerStyle={styles.sheetScroll}
            keyboardDismissMode="interactive"
            keyboardShouldPersistTaps="handled"
            showsVerticalScrollIndicator={false}
          >
            <FadeIn>
            <Text accessibilityRole="header" style={styles.heading}>
              Bem-vindo de volta
            </Text>
            <Text style={styles.subheading}>Entre com sua conta institucional</Text>

            <View style={styles.form}>
              <Field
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

              <Pressable
                accessibilityRole="link"
                hitSlop={12}
                style={({ pressed }) => [styles.forgotHit, pressed && styles.forgotPressed]}
                onPress={() => navigation.navigate('ForgotPassword')}
              >
                <Text style={styles.forgot}>Esqueceu a senha?</Text>
              </Pressable>

              <Field
                ref={passwordRef}
                autoCapitalize="none"
                autoComplete="current-password"
                autoCorrect={false}
                editable={!pending}
                error={errors.password}
                icon={Lock}
                label="Senha"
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
                      <EyeOff color={colors.navy} size={19} strokeWidth={2} />
                    ) : (
                      <Eye color={colors.muted} size={19} strokeWidth={2} />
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
              <Text accessibilityLiveRegion="polite" accessibilityRole="alert" style={styles.authError}>
                {authError}
              </Text>
            ) : null}

            <PrimaryButton
              icon={ArrowRight}
              iconEnd
              loading={pending}
              size="lg"
              style={[styles.submit, authError ? styles.submitAfterError : null]}
              title={pending ? 'Entrando…' : 'Entrar'}
              tone="solid"
              onPress={() => void onSubmit()}
            />

            <Text style={styles.footer}>Núcleo Estratégico - FBHC</Text>
            </FadeIn>
          </ScrollView>
        </View>
      </Animated.View>
    </View>
  )
}

function Field({
  label,
  error,
  icon: Glyph,
  trailing,
  value,
  ref,
  onFocus,
  onBlur,
  ...props
}: TextInputProps & {
  label: string
  error?: string
  icon?: LucideIcon
  trailing?: ReactNode
  ref?: Ref<TextInputInstance>
}) {
  const [focused, setFocused] = useState(false)
  const localRef = useRef<TextInputInstance>(null)
  const filled = Boolean(String(value ?? '').length)
  const active = focused || filled
  const invalid = Boolean(error)
  const iconColor = invalid ? colors.danger : focused ? colors.navy : colors.muted

  function setRefs(node: TextInputInstance | null) {
    localRef.current = node
    if (typeof ref === 'function') ref(node)
    else if (ref) ref.current = node
  }

  return (
    <View style={styles.field}>
      <Pressable
        accessibilityRole="none"
        style={[styles.shell, focused && styles.shellOn, invalid && styles.shellError]}
        onPress={() => localRef.current?.focus()}
      >
        {Glyph ? <Glyph color={iconColor} size={18} strokeWidth={2} /> : null}
        <View style={styles.inputWrap}>
          {active ? (
            <Text numberOfLines={1} style={[styles.inlineLabel, invalid && styles.inlineLabelError, focused && styles.inlineLabelOn]}>
              {label}
            </Text>
          ) : null}
          <TextInput
            ref={setRefs}
            {...props}
            accessibilityHint={error}
            accessibilityLabel={label}
            cursorColor={colors.navy}
            placeholder={active ? undefined : label}
            placeholderTextColor={colors.muted}
            selectionColor={colors.navy}
            style={[styles.input, active && styles.inputActive]}
            value={value}
            onBlur={(event) => {
              setFocused(false)
              onBlur?.(event)
            }}
            onFocus={(event) => {
              setFocused(true)
              onFocus?.(event)
            }}
          />
        </View>
        {trailing}
      </Pressable>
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
  page: { flex: 1, backgroundColor: colors.navyDeep },
  hero: {
    flex: 1,
    overflow: 'hidden',
    backgroundColor: colors.navyDeep,
  },
  network: { position: 'absolute', top: 0, right: 0, bottom: 0, left: 0, opacity: 0.7 },
  heroContent: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 28,
    paddingBottom: 36,
  },
  logo: { width: 248, height: 62 },
  logoTablet: { width: 360, height: 90 },

  sheetWrap: {
    marginTop: -28,
  },
  sheet: {
    backgroundColor: colors.white,
    borderTopLeftRadius: SHEET_RADIUS,
    borderTopRightRadius: SHEET_RADIUS,
    paddingTop: 22,
    paddingHorizontal: 24,
    ...shadowSoft,
  },
  sheetScroll: {
    maxWidth: 400,
    width: '100%',
    alignSelf: 'center',
  },

  heading: {
    color: colors.ink,
    fontFamily: font.extrabold,
    fontSize: 24,
    letterSpacing: -0.5,
    lineHeight: 30,
  },
  subheading: {
    color: colors.muted,
    fontFamily: font.medium,
    fontSize: 14,
    lineHeight: 20,
    marginTop: 4,
    marginBottom: 14,
  },

  form: { gap: 2 },
  field: { minHeight: 72 },
  forgotHit: {
    alignSelf: 'flex-end',
    minHeight: 36,
    justifyContent: 'center',
    marginBottom: 2,
    marginTop: -2,
  },
  forgot: {
    color: colors.navy,
    fontFamily: font.semibold,
    fontSize: 13,
  },
  forgotPressed: { opacity: 0.6 },
  shell: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    minHeight: 56,
    borderRadius: radius.xl,
    paddingLeft: 14,
    paddingRight: 8,
    paddingVertical: 8,
    backgroundColor: colors.fill,
    borderWidth: 1.5,
    borderColor: 'transparent',
  },
  shellOn: {
    backgroundColor: colors.white,
    borderColor: colors.navy,
  },
  shellError: {
    backgroundColor: colors.dangerSoft,
    borderColor: colors.danger,
  },
  inputWrap: {
    flex: 1,
    justifyContent: 'center',
    minHeight: 40,
  },
  inlineLabel: {
    color: colors.muted,
    fontFamily: font.semibold,
    fontSize: 11,
    letterSpacing: 0.1,
    marginBottom: 1,
  },
  inlineLabelOn: { color: colors.navy },
  inlineLabelError: { color: colors.danger },
  input: {
    color: colors.ink,
    fontFamily: font.medium,
    fontSize: 16,
    letterSpacing: -0.2,
    paddingVertical: Platform.OS === 'ios' ? 4 : 2,
    paddingRight: 8,
    ...(Platform.OS === 'web' ? ({ outlineStyle: 'none' } as object) : null),
  },
  inputActive: {
    paddingVertical: Platform.OS === 'ios' ? 2 : 0,
  },
  reveal: {
    width: 40,
    height: 40,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  revealPressed: { opacity: 0.55, backgroundColor: colors.navySoft },
  errorText: {
    color: colors.danger,
    fontFamily: font.medium,
    fontSize: 12,
    lineHeight: 16,
    marginTop: 6,
    marginLeft: 4,
  },
  errorSlot: { height: 16 },
  authError: {
    color: colors.danger,
    fontFamily: font.semibold,
    fontSize: 13,
    lineHeight: 18,
    textAlign: 'center',
    marginTop: 2,
    marginBottom: 2,
  },
  submit: { marginTop: 12, borderRadius: radius.xl },
  submitAfterError: { marginTop: 8 },
  footer: {
    paddingTop: 14,
    paddingBottom: 2,
    textAlign: 'center',
    color: colors.muted,
    fontFamily: font.medium,
    fontSize: 12,
  },
})
