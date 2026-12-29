import { useEffect, useRef, useState } from 'react'
import { ApiError, errorText, readData } from '../api/client'

type Preview = {
  recipients: { id: number; name: string; username: string | null }[]
  notifications_enabled: boolean
  signature: string
}

type Period = {
  status: 'open' | 'review' | 'published' | 'reopened'
  revision: number
  preview?: Preview
}

export function useDashboardPublication(id: number, month: string) {
  const path = `/api/v1/dashboards/${id}/periods/${month}`
  const [period, setPeriod] = useState<Period | null>(null)
  const [open, setOpen] = useState(false)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const request = useRef(0)
  const sending = useRef(false)

  useEffect(() => {
    const controller = new AbortController()
    void readData<Period>(path, { signal: controller.signal })
      .then(result => { if (!controller.signal.aborted) setPeriod(result) })
      .catch(err => { if (!controller.signal.aborted) setError(errorText(err)) })
      .finally(() => { if (!controller.signal.aborted) setLoading(false) })
    return () => controller.abort()
  }, [path])

  const published = period?.status === 'published'
  const correction = !published && !!period?.revision
  const preview = period?.preview
  const action = published ? 'Reabrir para correções' : correction ? 'Publicar correção' : 'Publicar indicadores'
  const label = published ? 'Indicadores publicados' : action
  const monthLabel = new Date(month + '-01T12:00:00').toLocaleDateString('pt-BR', { month: 'long', year: 'numeric' })

  async function review() {
    const seq = ++request.current
    setOpen(true)
    setLoading(true)
    setError('')
    try {
      const result = await readData<Period>(path + '?preview=1')
      if (seq !== request.current) return
      if (result.status !== 'published' && !result.preview?.signature) {
        throw new Error('Não foi possível conferir os destinatários.')
      }
      setPeriod(result)
    } catch (err) {
      if (seq === request.current) setError(errorText(err))
    } finally {
      if (seq === request.current) setLoading(false)
    }
  }

  function close() {
    if (sending.current) return
    request.current++
    setOpen(false)
    setLoading(false)
  }

  async function confirm() {
    if (!open || sending.current || loading || error || !period || (!published && !preview)) return
    sending.current = true
    setBusy(true)
    try {
      const result = await readData<Period>(path + (published ? '/reopen' : '/publish'), {
        method: 'POST',
        body: JSON.stringify({ revision: period.revision, signature: preview?.signature }),
      })
      setPeriod(result)
      setOpen(false)
    } catch (err) {
      setError(err instanceof ApiError && err.status === 409
        ? 'A competência ou os destinatários mudaram. Confira novamente antes de confirmar.'
        : errorText(err))
    } finally {
      setBusy(false)
      sending.current = false
    }
  }

  return {
    open, review, close, confirm, loading, busy, error, published, action, label, monthLabel, preview,
    revision: period?.revision ?? 0,
    trigger: loading && !open ? 'Consultando…' : error && !open ? 'Consultar publicação' : label,
    confirmation: busy ? (published ? 'Reabrindo…' : 'Publicando…')
      : !published && (!preview?.notifications_enabled || !preview.recipients.length) ? 'Publicar sem avisar'
        : published ? 'Reabrir' : correction ? 'Publicar correção' : 'Publicar',
  }
}
