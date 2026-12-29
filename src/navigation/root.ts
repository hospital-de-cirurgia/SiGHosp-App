import { createNavigationContainerRef } from '@react-navigation/native'

export type SignedInStack = {
  Stage: undefined
  Inbox: undefined
}

export const navigationRef = createNavigationContainerRef()

/** Abre Avisos na pilha autenticada; no login o nome não existe. */
export function openInbox() {
  if (!navigationRef.isReady()) return
  const names = navigationRef.getRootState()?.routeNames ?? []
  if (names.includes('Inbox')) navigationRef.navigate('Inbox' as never)
}
