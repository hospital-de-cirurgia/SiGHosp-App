import { useRef, useState } from 'react'
import {
  Image,
  ImageBackground,
  Keyboard,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
  useWindowDimensions,
  type ScrollViewInstance,
  type TextInputInstance,
} from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { StatusBar } from 'expo-status-bar'
import { Eye, EyeOff, LockKeyhole, UserRound } from 'lucide-react-native'
import type { NativeStackScreenProps } from '@react-navigation/native-stack'
import { ApiError, errorText } from '../api/client'
import { useAuth } from '../auth/AuthProvider'
import { AuthField } from '../components/AuthField'
import { FadeIn, useReduceMotion } from '../components/motion'
import { AlertBox, PrimaryButton } from '../components/ui'
import type { AuthStack } from '../navigation/types'
import { colors, font, motion, radius } from '../theme'

type Props = NativeStackScreenProps<AuthStack, 'Login'>

type Errors = { username?: string; password?: string }

/** Usuário institucional (ex.: cecilia.castro). */
const USERNAME_PATTERN = /^[a-zA-Z0-9._-]+$/
const LOGO_ASPECT_RATIO = 1397 / 340

function usernameError(value: string, required: boolean) {
  const username = value.trim()
  if (!username) return required ? 'Informe seu usuário.' : undefined
  if (username.length > 255) return 'O usuário pode ter até 255 caracteres.'
  if (!USERNAME_PATTERN.test(username)) return 'Use letras sem acento, números, ponto, hífen ou sublinhado.'
  return undefined
}

export function LoginScreen({ navigation }: Props) {
  const { login } = useAuth()
  const insets = useSafeAreaInsets()
  const { width, height } = useWindowDimensions()
  const reduceMotion = useReduceMotion()
  const [username, setUsername] = useState('')
  const [password, setPassword] = useState('')
  const [reveal, setReveal] = useState(false)
  const [errors, setErrors] = useState<Errors>({})
  const [authError, setAuthError] = useState('')
  const [pending, setPending] = useState(false)
  const [keyboardOverlap, setKeyboardOverlap] = useState(0)
  const [keyboardVisible, setKeyboardVisible] = useState(false)
  const scrollRef = useRef<ScrollViewInstance>(null)
  const usernameRef = useRef<TextInputInstance>(null)
  const passwordRef = useRef<TextInputInstance>(null)
  const wide = width >= 900
  const compact = !wide && (height < 690 || keyboardVisible)
  const brandWidth = wide ? width * 0.45 - insets.left : width - insets.left - insets.right
  const logoWidth = Math.min(wide ? 344 : compact ? 224 : 272, Math.max(0, brandWidth - 40))
  const VisibilityIcon = reveal ? EyeOff : Eye

  function keepFocusedFieldVisible() {
    if (Platform.OS === 'web') return
    const scroll = scrollRef.current
    const content = scroll?.getInnerViewRef()
    const viewport = scroll?.getNativeScrollRef()
    const input = passwordRef.current?.isFocused() ? passwordRef.current : usernameRef.current
    if (!scroll || !content || !viewport) return

    viewport.measureInWindow((_x, viewportTop, _width, viewportHeight) => {
      const viewportBottom = viewportTop + viewportHeight
      const metrics = Keyboard.metrics()
      // Android window measurements can exclude the status bar from screen coordinates.
      const keyboardTop = metrics && metrics.screenY - (Platform.OS === 'android' ? insets.top : 0)
      const visibleBottom = Math.min(viewportBottom, keyboardTop ?? viewportBottom)
      if (Platform.OS === 'android') {
        setKeyboardOverlap(Math.max(0, Math.ceil(viewportBottom - visibleBottom)))
      }
      if (!input?.isFocused()) return

      input.measureInWindow((_x, inputTop, _width, inputHeight) => {
        const gap = 24
        if (inputTop >= viewportTop && inputTop + inputHeight + gap <= visibleBottom) return

        content.measureInWindow((_left, contentTop) => {
          if (!input.isFocused() || scrollRef.current !== scroll) return
          const offset = viewportTop - contentTop
          const adjustment = inputTop < viewportTop
            ? inputTop - viewportTop - gap
            : inputTop + inputHeight + gap - visibleBottom
          const target = offset + adjustment
          scroll.scrollTo({ y: Math.max(0, target), animated: !reduceMotion })
        })
      })
    })
  }

  function validate(): Errors {
    return {
      username: usernameError(username, true),
      password: password ? undefined : 'Informe sua senha.',
    }
  }

  async function onSubmit() {
    if (pending) return
    const found = validate()
    setErrors(found)
    setAuthError('')
    if (found.username || found.password) {
      const field = found.username ? usernameRef : passwordRef
      field.current?.focus()
      return
    }
    setPending(true)
    try {
      await login(username.trim(), password)
    } catch (caught) {
      const fields = caught instanceof ApiError ? {
        username: caught.errors.username?.[0],
        password: caught.errors.password?.[0],
      } : undefined
      if (fields?.username || fields?.password) {
        setErrors(fields)
      } else {
        setAuthError(errorText(caught) || 'Usuário ou senha incorretos.')
      }
      const field = fields?.username ? usernameRef : passwordRef
      requestAnimationFrame(() => field.current?.focus())
    } finally {
      setPending(false)
    }
  }

  return (
    <View style={styles.page}>
      <StatusBar style="light" />
      <View style={[styles.statusArea, { height: insets.top }]} />
      <ScrollView
        ref={scrollRef}
        style={styles.flex}
        automaticallyAdjustKeyboardInsets={Platform.OS === 'ios'}
        bounces={false}
        contentContainerStyle={[
          styles.scroll,
          wide && styles.scrollWide,
          { paddingBottom: Math.max(insets.bottom, keyboardOverlap) },
        ]}
        keyboardDismissMode={Platform.OS === 'ios' ? 'interactive' : 'on-drag'}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
        onKeyboardDidShow={() => {
          setKeyboardVisible(true)
          keepFocusedFieldVisible()
        }}
        onKeyboardDidHide={() => {
          setKeyboardVisible(false)
          setKeyboardOverlap(0)
        }}
        onLayout={keepFocusedFieldVisible}
        onContentSizeChange={keepFocusedFieldVisible}
      >
        <View style={[styles.brand, wide && styles.brandWide, compact && styles.brandCompact, { paddingLeft: 20 + insets.left, paddingRight: wide ? 20 : 20 + insets.right }]}>
          <ImageBackground
            accessible={false}
            pointerEvents="none"
            resizeMode="cover"
            source={wide
              ? require('../../assets/sighosp-login-wide.webp')
              : require('../../assets/sighosp-login-mobile.webp')}
            style={styles.brandArtwork}
          >
            <Image
              accessibilityLabel="SIGHosp"
              accessibilityRole="image"
              resizeMode="contain"
              source={require('../../assets/sighosp-login-logo.png')}
              style={[styles.logo, { width: logoWidth, height: logoWidth / LOGO_ASPECT_RATIO }]}
            />
          </ImageBackground>
        </View>

        <View style={[
          styles.formFrame,
          wide && styles.formFrameWide,
          compact && styles.formFrameCompact,
          {
            paddingLeft: (wide ? 36 : 22 + insets.left),
            paddingRight: (wide ? 36 : 22) + insets.right,
          },
        ]}>
          <FadeIn
            style={styles.content}
            delay={reduceMotion ? 0 : 40}
            duration={reduceMotion ? 0 : motion.base}
            from={reduceMotion ? 0 : 10}
          >
            <Text accessibilityRole="header" style={[styles.heading, compact && styles.headingCompact]}>Entrar</Text>
            <Text style={styles.subtitle}>Use sua conta institucional.</Text>

            <View style={[styles.form, compact && styles.formCompact]}>
              <AuthField
                ref={usernameRef}
                variant="login"
                autoCapitalize="none"
                autoComplete="username"
                autoCorrect={false}
                editable={!pending}
                error={errors.username}
                inputMode="text"
                icon={UserRound}
                keyboardType="default"
                label="Usuário"
                placeholder="Digite seu usuário"
                returnKeyType="next"
                submitBehavior="submit"
                textContentType="username"
                value={username}
                onBlur={() => {
                  const message = usernameError(username, false)
                  if (message) setErrors((current) => ({ ...current, username: message }))
                }}
                onChangeText={(value) => {
                  setUsername(value)
                  if (errors.username || authError) {
                    setErrors((current) => ({ ...current, username: undefined }))
                    setAuthError('')
                  }
                }}
                onFocus={keepFocusedFieldVisible}
                onSubmitEditing={() => passwordRef.current?.focus()}
              />

              <AuthField
                ref={passwordRef}
                variant="login"
                autoCapitalize="none"
                autoComplete="current-password"
                autoCorrect={false}
                editable={!pending}
                error={errors.password}
                icon={LockKeyhole}
                label="Senha"
                placeholder="Digite sua senha"
                returnKeyType="go"
                secureTextEntry={!reveal}
                textContentType="password"
                trailing={
                  <Pressable
                    accessibilityLabel={reveal ? 'Ocultar senha' : 'Mostrar senha'}
                    accessibilityRole="button"
                    style={({ pressed }) => [styles.reveal, pressed && styles.revealPressed]}
                    onPress={() => setReveal((value) => !value)}
                  >
                    <VisibilityIcon color={colors.muted} size={16} strokeWidth={2} />
                    <Text style={styles.revealText}>{reveal ? 'Ocultar' : 'Mostrar'}</Text>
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
                onFocus={keepFocusedFieldVisible}
                onSubmitEditing={() => void onSubmit()}
              />
            </View>

            {authError ? (
              <View style={styles.authAlert}>
                <AlertBox tone="error" message={authError} />
              </View>
            ) : null}

            <PrimaryButton
              loading={pending}
              size="lg"
              style={styles.submit}
              title={pending ? 'Entrando…' : 'Entrar'}
              tone="solid"
              onPress={() => void onSubmit()}
            />
            <Pressable
              accessibilityRole="link"
              style={({ pressed }) => [styles.forgotHit, pressed && styles.forgotPressed]}
              onPress={() => navigation.navigate('ForgotPassword')}
            >
              <Text style={styles.forgot}>Esqueceu a senha?</Text>
            </Pressable>
          </FadeIn>
        </View>
      </ScrollView>
    </View>
  )
}

const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: colors.white },
  statusArea: { backgroundColor: colors.navyDeep },
  flex: { flex: 1 },
  scroll: { flexGrow: 1 },
  scrollWide: { flexDirection: 'row' },
  brand: {
    minHeight: 180,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: colors.navyDeep,
    overflow: 'hidden',
  },
  brandArtwork: {
    ...StyleSheet.absoluteFill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  brandWide: { flexBasis: '45%', flexShrink: 0, alignSelf: 'stretch' },
  brandCompact: { minHeight: 96 },
  logo: { maxWidth: '100%' },
  formFrame: { paddingTop: 28, paddingBottom: 28 },
  formFrameWide: { flex: 1, justifyContent: 'center', paddingVertical: 40 },
  formFrameCompact: { paddingTop: 17, paddingBottom: 16 },
  content: { width: '100%', maxWidth: 408, alignSelf: 'center' },
  heading: {
    color: colors.navy,
    fontFamily: font.extrabold,
    fontSize: 34,
  },
  headingCompact: { fontSize: 28 },
  subtitle: { color: colors.muted, fontFamily: font.regular, fontSize: 15, marginTop: 6 },
  form: { gap: 14, marginTop: 22 },
  formCompact: { gap: 11, marginTop: 16 },
  forgotHit: {
    minHeight: 48,
    justifyContent: 'center',
    alignSelf: 'center',
    paddingHorizontal: 12,
    marginTop: 6,
  },
  forgot: {
    color: colors.navy,
    fontFamily: font.semibold,
    fontSize: 15,
    textDecorationLine: 'underline',
  },
  forgotPressed: { opacity: 0.6 },
  reveal: {
    minWidth: 48,
    minHeight: 44,
    paddingHorizontal: 8,
    borderRadius: radius.sm,
    flexDirection: 'row',
    gap: 5,
    alignItems: 'center',
    justifyContent: 'center',
  },
  revealText: { color: colors.navy, fontFamily: font.semibold, fontSize: 14 },
  revealPressed: { opacity: 0.55, backgroundColor: colors.navySoft },
  authAlert: { marginTop: 16 },
  submit: { marginTop: 18, borderRadius: radius.md },
})
