import { useSyncExternalStore } from 'react'
import { StyleSheet, View } from 'react-native'
import { ValidationFeedback } from './ValidationFeedback'
import { shadowStrong } from '../theme'

let message: string | null = null
let timer: ReturnType<typeof setTimeout> | undefined
const listeners = new Set<() => void>()
const snapshot = () => message
const subscribe = (listener: () => void) => {
  listeners.add(listener)
  return () => { listeners.delete(listener) }
}

function dismiss() {
  clearTimeout(timer)
  message = null
  listeners.forEach((listener) => listener())
}

export function notifyEvaluationSaved(id: number) {
  clearTimeout(timer)
  message = `Alterações da avaliação #${id} salvas`
  listeners.forEach((listener) => listener())
  timer = setTimeout(dismiss, 8000)
}

export function EvaluationSavedNotice() {
  const text = useSyncExternalStore(subscribe, snapshot, snapshot)
  if (!text) return null
  return (
    <View pointerEvents="box-none" style={styles.position}>
      <ValidationFeedback message={text} tone="success" action={{ label: 'Fechar aviso', onPress: dismiss }} />
    </View>
  )
}

const styles = StyleSheet.create({
  position: { position: 'absolute', bottom: 112, left: 16, right: 16, maxWidth: 560, alignSelf: 'center', zIndex: 20, ...shadowStrong },
})
