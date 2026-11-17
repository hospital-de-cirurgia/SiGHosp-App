import 'react-native-gesture-handler'
import { registerRootComponent } from 'expo'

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
