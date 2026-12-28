import { useRef, useState } from 'react'
import {
  Image,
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
import { Clock3, Eye, EyeOff, LockKeyhole, UserRound, WifiOff } from 'lucide-react-native'
import Animated, { Easing, LinearTransition } from 'react-native-reanimated'
import type { NativeStackScreenProps } from '@react-navigation/native-stack'
import { ApiError } from '../api/client'
import { useAuth } from '../auth/AuthProvider'
import { AuthField } from '../components/AuthField'
import { ErrorFeedback } from '../components/ErrorFeedback'
import { FadeIn, useReduceMotion } from '../components/motion'
import { PrimaryButton } from '../components/ui'
import { BREAKPOINT_SPLIT, BREAKPOINT_TABLET, GUTTER_PHONE } from '../layout'
import type { AuthStack } from '../navigation/types'
import { colors, font, motion, radius, typography } from '../theme'

type Props = NativeStackScreenProps<AuthStack, 'Login'>

type Errors = { username?: string; password?: string }
type LoginPressState = { pressed: boolean; hovered?: boolean }

/** Usuário institucional (ex.: cecilia.castro). */
const USERNAME_PATTERN = /^[a-zA-Z0-9._-]+$/
const LOGO_ASPECT_RATIO = 1397 / 340
const reflow = LinearTransition.duration(motion.fast).easing(Easing.out(Easing.cubic))

const notices = {
  credentials: {
    title: 'Usuário ou senha incorretos',
    message: 'Confira os dados da sua conta institucional.',
  },
  connection: {
    title: 'Não foi possível conectar',
    message: 'Verifique sua conexão e tente novamente.',
    icon: WifiOff,
  },
  rateLimit: {
    title: 'Muitas tentativas de acesso',
    message: 'Aguarde um pouco antes de tentar novamente.',
    icon: Clock3,
  },
  forbidden: {
    title: 'Acesso negado',
    message: 'Fale com o responsável pelo acesso na sua instituição.',
  },
  unavailable: {
    title: 'Não foi possível entrar',
    message: 'Tente novamente em alguns instantes.',
  },
}

function loginNotice(error: unknown): keyof typeof notices {
  if (!(error instanceof ApiError)) return 'unavailable'
  switch (error.status) {
    case 0:
    case 408:
      return 'connection'
    case 401:
    case 422:
      return 'credentials'
    case 403:
      return 'forbidden'
    case 429:
      return 'rateLimit'
    default:
      return 'unavailable'
  }
}

function usernameError(value: string, required: boolean) {
  const username = value.trim()
  if (!username) return required ? 'Informe seu usuário.' : undefined
  if (username.length > 255) return 'Use até 255 caracteres.'
  if (username.includes('@')) return 'Use seu nome de usuário, como ana.silva.'
  if (!USERNAME_PATTERN.test(username)) return 'Use letras sem acento, números, ponto, hífen ou sublinhado.'
  return undefined
}

export function LoginScreen({ navigation }: Props) {
  const { login } = useAuth()
  const insets = useSafeAreaInsets()
  const { width, height, fontScale } = useWindowDimensions()
  const reduceMotion = useReduceMotion()
  const [username, setUsername] = useState('')
  const [password, setPassword] = useState('')
  const [reveal, setReveal] = useState(false)
  const [errors, setErrors] = useState<Errors>({})
  const [authError, setAuthError] = useState<keyof typeof notices | null>(null)
  const [pending, setPending] = useState(false)
  const [keyboardOverlap, setKeyboardOverlap] = useState(0)
  const [keyboardVisible, setKeyboardVisible] = useState(false)
  const [scrolled, setScrolled] = useState(false)
  const scrollRef = useRef<ScrollViewInstance>(null)
  const usernameRef = useRef<TextInputInstance>(null)
  const passwordRef = useRef<TextInputInstance>(null)
  const retry = authError === 'connection' || authError === 'unavailable'
  const layout = reduceMotion ? undefined : reflow
  const wide = width >= BREAKPOINT_SPLIT
  const tablet = width >= BREAKPOINT_TABLET
  const availableHeight = height - insets.top - insets.bottom
  const compact = !wide && (availableHeight < 660 || keyboardVisible)
  const brandHeight = tablet ? Math.min(400, availableHeight * 0.32) : Math.min(260, availableHeight * 0.26)
  const formTop = tablet ? Math.min(112, availableHeight * 0.09) : Math.min(52, availableHeight * 0.05)
  const brandWidth = wide ? width * 0.45 - insets.left : width - insets.left - insets.right
  const logoWidth = Math.min(compact ? 224 : tablet ? 344 : 272, Math.max(0, brandWidth - 40))
  const showRevealText = (width - insets.left - insets.right) / fontScale >= 350 && fontScale < 1.5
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
        const hasError = input === usernameRef.current ? errors.username : errors.password
        const gap = hasError ? 16 + 36 * fontScale : 24
        const visibleTop = viewportTop + insets.top
        if (inputTop >= visibleTop && inputTop + inputHeight + gap <= visibleBottom) return

        content.measureInWindow((_left, contentTop) => {
          if (!input.isFocused() || scrollRef.current !== scroll) return
          const offset = viewportTop - contentTop
          const adjustment = inputTop < visibleTop
            ? inputTop - visibleTop - gap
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
    if (found.username || found.password) {
      setAuthError(null)
      const field = found.username ? usernameRef : passwordRef
      field.current?.focus()
      return
    }
    setPending(true)
    try {
      await login(username.trim(), password)
    } catch (caught) {
      const fields = caught instanceof ApiError && (caught.status === 400 || caught.status === 422)
        ? caught.errors
        : undefined
      if (fields?.username?.length || fields?.password?.length) {
        setAuthError(null)
        setErrors({
          username: fields.username?.length ? 'Confira seu usuário institucional.' : undefined,
          password: fields.password?.length ? 'Confira sua senha.' : undefined,
        })
        const field = fields.username?.length ? usernameRef : passwordRef
        requestAnimationFrame(() => field.current?.focus())
      } else {
        Keyboard.dismiss()
        setAuthError(loginNotice(caught))
      }
    } finally {
      setPending(false)
    }
  }

  return (
    <View style={styles.page}>
      <StatusBar style="light" />
      <ScrollView
        ref={scrollRef}
        style={styles.flex}
        automaticallyAdjustKeyboardInsets={Platform.OS === 'ios'}
        bounces={false}
        contentContainerStyle={[
          styles.scroll,
          wide && styles.scrollWide,
          { paddingBottom: wide ? keyboardOverlap : Math.max(insets.bottom, keyboardOverlap) },
        ]}
        keyboardDismissMode={Platform.OS === 'ios' ? 'interactive' : 'on-drag'}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
        scrollEventThrottle={32}
        onScroll={(event) => setScrolled(event.nativeEvent.contentOffset.y > 4)}
        onKeyboardDidShow={() => {
          setKeyboardVisible(true)
          keepFocusedFieldVisible()
        }}
        onKeyboardDidHide={() => {
          setKeyboardVisible(false)
          setKeyboardOverlap(0)
        }}
        onLayout={keepFocusedFieldVisible}
        onContentSizeChange={() => {
          keepFocusedFieldVisible()
          if (authError && !keyboardVisible && !wide) {
            scrollRef.current?.scrollToEnd({ animated: !reduceMotion })
          }
        }}
      >
        <View style={[
          styles.brand,
          wide ? [styles.brandWide, { paddingBottom: insets.bottom }] : { height: (compact ? 96 : brandHeight) + insets.top },
          { paddingTop: insets.top, paddingLeft: insets.left, paddingRight: wide ? 0 : insets.right },
        ]}>
          {/* O invólucro cobre também o padding; a imagem em 100% direto na coluna parava antes da borda. */}
          <View pointerEvents="none" style={styles.brandArtwork}>
            <Image
              accessible={false}
              resizeMode="cover"
              source={wide
                ? require('../../assets/sighosp-login-wide.webp')
                : require('../../assets/sighosp-login-mobile.webp')}
              style={styles.brandImage}
            />
          </View>
          <Image
            accessibilityLabel="SIGHosp"
            accessibilityRole="image"
            resizeMode="contain"
            source={require('../../assets/sighosp-login-logo.png')}
            style={{ width: logoWidth, height: logoWidth / LOGO_ASPECT_RATIO }}
          />
        </View>

        <View style={[
          styles.formFrame,
          wide ? [styles.formFrameWide, { paddingTop: 40 + insets.top, paddingBottom: 40 + insets.bottom }] : { paddingTop: formTop },
          compact && styles.formFrameCompact,
          {
            paddingLeft: wide ? 36 : GUTTER_PHONE + insets.left,
            paddingRight: (wide ? 36 : GUTTER_PHONE) + insets.right,
          },
        ]}>
          <Animated.View style={styles.content} layout={wide ? layout : undefined}>
            <FadeIn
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
                  placeholder="Ex.: ana.silva"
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
                      setAuthError(null)
                    }
                  }}
                  onFocus={keepFocusedFieldVisible}
                  onSubmitEditing={() => passwordRef.current?.focus()}
                />

                <Animated.View layout={layout}>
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
                        disabled={pending}
                        style={({ pressed, hovered }: LoginPressState) => [
                          styles.reveal,
                          showRevealText && styles.revealWithText,
                          (pressed || hovered) && styles.revealPressed,
                        ]}
                        onPress={() => setReveal((value) => !value)}
                      >
                        <VisibilityIcon accessible={false} color={colors.navy} size={18} strokeWidth={2} />
                        {showRevealText && <Text style={styles.revealText}>{reveal ? 'Ocultar' : 'Mostrar'}</Text>}
                      </Pressable>
                    }
                    value={password}
                    onChangeText={(value) => {
                      setPassword(value)
                      if (errors.password || authError) {
                        setErrors((current) => ({ ...current, password: undefined }))
                        setAuthError(null)
                      }
                    }}
                    onFocus={keepFocusedFieldVisible}
                    onSubmitEditing={() => void onSubmit()}
                  />
                </Animated.View>
              </View>

              {authError ? <ErrorFeedback key={authError} style={styles.notice} {...notices[authError]} /> : null}

              <Animated.View layout={layout}>
                <PrimaryButton
                  loading={pending}
                  size="lg"
                  style={styles.submit}
                  title={pending ? 'Entrando…' : retry ? 'Tentar novamente' : 'Entrar'}
                  tone="solid"
                  onPress={() => void onSubmit()}
                />
                <Pressable
                  accessibilityRole="link"
                  disabled={pending}
                  style={({ pressed, hovered }: LoginPressState) => [
                    styles.forgotHit,
                    hovered && styles.forgotHovered,
                    (pressed || pending) && styles.forgotPressed,
                  ]}
                  onPress={() => navigation.navigate('ForgotPassword')}
                >
                  <Text style={styles.forgot}>Esqueceu a senha?</Text>
                </Pressable>
              </Animated.View>
            </FadeIn>
          </Animated.View>
        </View>
      </ScrollView>
      {/* Ícones claros precisam de fundo escuro: sobre o formulário no layout largo, ou depois de rolar. */}
      <View
        pointerEvents="none"
        style={[styles.statusArea, { height: insets.top }, wide ? styles.statusAreaWide : !scrolled && styles.statusAreaClear]}
      />
    </View>
  )
}

const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: colors.white },
  statusArea: { position: 'absolute', top: 0, left: 0, right: 0, backgroundColor: colors.navyDeep },
  statusAreaWide: { left: '45%' },
  statusAreaClear: { backgroundColor: 'transparent' },
  flex: { flex: 1 },
  scroll: { flexGrow: 1 },
  scrollWide: { flexDirection: 'row' },
  brand: {
    flexShrink: 0,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: colors.navyDeep,
    overflow: 'hidden',
  },
  brandArtwork: { ...StyleSheet.absoluteFill },
  brandImage: { width: '100%', height: '100%' },
  brandWide: { flexBasis: '45%', alignSelf: 'stretch' },
  formFrame: { paddingBottom: 28 },
  formFrameWide: { flex: 1, justifyContent: 'center', paddingTop: 40 },
  formFrameCompact: { paddingTop: 16, paddingBottom: 16 },
  content: { width: '100%', maxWidth: 408, alignSelf: 'center' },
  heading: {
    color: colors.navy,
    fontFamily: font.extrabold,
    fontSize: 34,
    lineHeight: 40,
    letterSpacing: -0.6,
  },
  headingCompact: { fontSize: 28, lineHeight: 34 },
  subtitle: { color: colors.muted, fontFamily: font.regular, ...typography.body, marginTop: 4 },
  form: { gap: 18, marginTop: 28 },
  formCompact: { gap: 12, marginTop: 16 },
  notice: { marginTop: 16 },
  forgotHit: {
    minHeight: 48,
    justifyContent: 'center',
    alignSelf: 'center',
    paddingHorizontal: 12,
    marginTop: 8,
    borderRadius: radius.sm,
  },
  forgot: {
    color: colors.navy,
    fontFamily: font.semibold,
    fontSize: typography.secondary.fontSize,
    textDecorationLine: 'underline',
  },
  forgotHovered: { backgroundColor: colors.navyMist },
  forgotPressed: { opacity: 0.6 },
  reveal: {
    minWidth: 48,
    minHeight: 48,
    paddingHorizontal: 10,
    borderRadius: radius.sm,
    flexDirection: 'row',
    gap: 6,
    alignItems: 'center',
    justifyContent: 'center',
  },
  revealWithText: { minWidth: 92 },
  revealText: { color: colors.navy, fontFamily: font.semibold, fontSize: typography.label.fontSize },
  revealPressed: { backgroundColor: colors.navySoft },
  submit: { marginTop: 24 },
})
