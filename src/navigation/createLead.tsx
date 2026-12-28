import { createContext, useCallback, useContext, useMemo, useRef, useState, type ReactNode } from 'react'
import { useFocusEffect } from '@react-navigation/native'

type LeadState = { owner: object | null; lead: boolean }

type CreateLeadValue = {
  lead: boolean
  setLead: (owner: object, next: boolean) => void
  clearLead: (owner: object) => void
}

const CreateLeadContext = createContext<CreateLeadValue>({
  lead: false,
  setLead: () => undefined,
  clearLead: () => undefined,
})

/** O CTA dourado do vazio é a ação principal; o atalho persistente recua enquanto ele estiver na tela. */
export function CreateLeadProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<LeadState>({ owner: null, lead: false })
  const setLead = useCallback((owner: object, next: boolean) => {
    setState({ owner, lead: next })
  }, [])
  const clearLead = useCallback((owner: object) => {
    setState((current) => (current.owner === owner ? { owner: null, lead: false } : current))
  }, [])
  const value = useMemo(() => ({ lead: state.lead, setLead, clearLead }), [clearLead, setLead, state.lead])
  return <CreateLeadContext.Provider value={value}>{children}</CreateLeadContext.Provider>
}

export function useCreateLead(): boolean {
  return useContext(CreateLeadContext).lead
}

export function useReportCreateLead(active: boolean) {
  const owner = useRef({}).current
  const { setLead, clearLead } = useContext(CreateLeadContext)
  useFocusEffect(
    useCallback(() => {
      setLead(owner, active)
      return () => clearLead(owner)
    }, [active, clearLead, owner, setLead]),
  )
}
