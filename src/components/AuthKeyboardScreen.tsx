import { useEffect, useRef, useState, type ReactNode } from 'react'
import {
  Keyboard,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  View,
  type ScrollViewInstance,
} from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { StatusBar } from 'expo-status-bar'
import { FadeIn } from './motion'
import { NetworkBackground } from './NetworkBackground'
import { colors } from '../theme'

type Props = {
  children: ReactNode
  compactTop?: boolean
}

export function AuthKeyboardScreen({ children, compactTop = false }: Props) {
  const insets = useSafeAreaInsets()
  const scrollRef = useRef<ScrollViewInstance>(null)
  const [keyboardHeight, setKeyboardHeight] = useState(0)
  const keyboardOpen = keyboardHeight > 0

  useEffect(() => {
    const showEvent = Platform.OS === 'ios' ? 'keyboardWillShow' : 'keyboardDidShow'
    const hideEvent = Platform.OS === 'ios' ? 'keyboardWillHide' : 'keyboardDidHide'
    const show = Keyboard.addListener(showEvent, (event) => {
      setKeyboardHeight(event.endCoordinates.height)
      requestAnimationFrame(() => {
        scrollRef.current?.scrollTo({ y: Math.max(compactTop ? 48 : 96, 0), animated: true })
      })
    })
    const hide = Keyboard.addListener(hideEvent, () => setKeyboardHeight(0))
    return () => {
      show.remove()
      hide.remove()
    }
  }, [compactTop])

  const topPad = insets.top + (keyboardOpen ? (compactTop ? 12 : 16) : compactTop ? 28 : 40)
  const bottomPad = Math.max(insets.bottom, 16) + 24 + (Platform.OS === 'android' ? keyboardHeight : 0)

  return (
    <KeyboardAvoidingView
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      keyboardVerticalOffset={0}
      style={styles.page}
    >
      <StatusBar style="dark" />
      <NetworkBackground tone="light" />

      <ScrollView
        ref={scrollRef}
        automaticallyAdjustKeyboardInsets={Platform.OS === 'ios'}
        bounces={false}
        contentContainerStyle={[
          styles.scroll,
          {
            paddingTop: topPad,
            paddingBottom: bottomPad,
            justifyContent: keyboardOpen ? 'flex-start' : 'center',
          },
        ]}
        contentInsetAdjustmentBehavior="always"
        keyboardDismissMode="interactive"
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >
        <Pressable accessible={false} style={styles.column} onPress={Keyboard.dismiss}>
          <FadeIn style={[styles.inner, keyboardOpen && styles.innerCompact]}>{children}</FadeIn>
        </Pressable>
      </ScrollView>
    </KeyboardAvoidingView>
  )
}

const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: colors.page },
  scroll: { flexGrow: 1, paddingHorizontal: 28 },
  column: { width: '100%', maxWidth: 400, alignSelf: 'center' },
  inner: { width: '100%' },
  innerCompact: { paddingTop: 4 },
})
