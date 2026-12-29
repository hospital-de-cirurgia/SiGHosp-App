import { AppState } from 'react-native'
import { api, apiBase } from './client'

/**
 * Canal em tempo real da caixa de entrada (Laravel Reverb, protocolo Pusher) sobre o WebSocket nativo.
 * Sem `EXPO_PUBLIC_REVERB_KEY` fica desligado: o push e a consulta periódica seguem cobrindo.
 */
const key = process.env.EXPO_PUBLIC_REVERB_KEY

function socketUrl(): string | null {
  if (!key) return null
  const base = process.env.EXPO_PUBLIC_REVERB_URL?.replace(/\/$/, '') ?? `${apiBase().replace(/^http/, 'ws').replace(/:\d+$/, '')}:8080`
  return `${base}/app/${key}?protocol=7&client=js&version=8.4.0&flash=false`
}

type Frame = { event?: string; channel?: string; data?: unknown }

type InboxListener = {
  /** A caixa de entrada mudou no servidor. */
  onSignal: () => void
  /** Voltou a escutar depois de uma queda: sinais podem ter se perdido no meio. */
  onRecovered: () => void
}

/** Escuta a caixa de entrada só com o app na frente. Devolve a função que encerra. */
export function listenInbox(userId: number, listener: InboxListener): () => void {
  const url = socketUrl()
  if (!url) return () => undefined
  const channel = `private-inbox.${userId}`
  let socket: WebSocket | null = null
  let failures = 0
  let retry: ReturnType<typeof setTimeout> | undefined
  let stopped = false

  function connect() {
    if (stopped || socket || AppState.currentState !== 'active' || !url) return
    const ws = new WebSocket(url)
    socket = ws
    const send = (event: string, data: object) => {
      if (socket === ws && ws.readyState === WebSocket.OPEN) ws.send(JSON.stringify({ event, data }))
    }

    ws.onmessage = (message) => {
      let frame: Frame
      try {
        frame = JSON.parse(String(message.data)) as Frame
      } catch {
        return
      }
      if (frame.event === 'pusher:connection_established') {
        let socketId = ''
        try {
          socketId = (JSON.parse(String(frame.data)) as { socket_id?: string }).socket_id ?? ''
        } catch {
          // Sem socket_id não há como autorizar o canal.
        }
        void api<{ auth?: string }>('/api/broadcasting/auth', {
          method: 'POST',
          body: JSON.stringify({ socket_id: socketId, channel_name: channel }),
          softAuth: true,
        })
          .then(({ auth }) => (auth ? send('pusher:subscribe', { channel, auth }) : ws.close()))
          .catch(() => ws.close())
      } else if (frame.event === 'pusher_internal:subscription_succeeded') {
        const recovered = failures > 0
        failures = 0
        if (recovered) listener.onRecovered()
      } else if (frame.event === 'pusher:ping') {
        send('pusher:pong', {})
      } else if (frame.event === 'inbox.changed' && frame.channel === channel) {
        listener.onSignal()
      }
    }
    ws.onerror = () => undefined
    ws.onclose = () => {
      if (socket !== ws) return
      socket = null
      if (stopped || AppState.currentState !== 'active') return
      failures += 1
      retry = setTimeout(connect, Math.min(60_000, 2_000 * 2 ** (failures - 1)))
    }
  }

  function disconnect() {
    clearTimeout(retry)
    const ws = socket
    socket = null
    ws?.close()
  }

  // Em segundo plano a conexão fecha para poupar bateria; lá quem avisa é o push.
  const appState = AppState.addEventListener('change', (state) => {
    if (state === 'active') connect()
    else disconnect()
  })
  connect()

  return () => {
    stopped = true
    appState.remove()
    disconnect()
  }
}
