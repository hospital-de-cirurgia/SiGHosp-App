import 'react-native-gesture-handler'
import { Platform, Text, TextInput } from 'react-native'
import { registerRootComponent } from 'expo'

// No Android o texto nasce com folga interna e fica baixo em relação a ícones e botões.
if (Platform.OS === 'android') {
  const align = { includeFontPadding: false }
  const text = Text as typeof Text & { defaultProps?: { style?: object } }
  const input = TextInput as typeof TextInput & { defaultProps?: { style?: object } }
  text.defaultProps = { ...text.defaultProps, style: [text.defaultProps?.style, align] }
  input.defaultProps = { ...input.defaultProps, style: [input.defaultProps?.style, align] }
}

import App from './App'

if (__DEV__) {
  const dump = (label: string, error: unknown) => {
    const err = error instanceof Error ? error : new Error(String(error))
    // Força o stack no Metro — LogBox às vezes engole o detalhe.
    console.log(`[sighosp:${label}]`, err.message)
    console.log(err.stack)
  }

  const ErrorUtils = (globalThis as { ErrorUtils?: { getGlobalHandler: () => (error: Error, isFatal?: boolean) => void; setGlobalHandler: (handler: (error: Error, isFatal?: boolean) => void) => void } }).ErrorUtils
  if (ErrorUtils) {
    const previous = ErrorUtils.getGlobalHandler()
    ErrorUtils.setGlobalHandler((error, isFatal) => {
      dump(isFatal ? 'fatal' : 'error', error)
      previous?.(error, isFatal)
    })
  }

  const original = console.error.bind(console)
  console.error = (...args: unknown[]) => {
    for (const arg of args) {
      if (arg instanceof Error) dump('console', arg)
      else if (arg && typeof arg === 'object' && 'stack' in arg) dump('console', arg)
    }
    original(...args)
  }
}

registerRootComponent(App)
