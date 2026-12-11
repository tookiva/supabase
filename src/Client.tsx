import type { SupabaseClient } from '@supabase/supabase-js'
import { BellRing, ChevronRight, Clock3, Radio, Ticket, Users, Volume2, VolumeX } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import type { FormEvent } from 'react'
import { duration, message, rpc, ticketNumber, useQueue } from './data'
import type { PublicQueue, Status } from './data'
import { ErrorNotice, Live } from './ui'

const MAX_NAME = 60
const statuses: Record<Status, string> = {
  waiting: 'En espera', serving: 'Es tu turno', done: 'Atención finalizada', skipped: 'Turno saltado', cancelled: 'Turno cancelado',
}

let audio: AudioContext | null = null
function chime() {
  try {
    audio ??= new AudioContext()
    if (audio.state === 'suspended') void audio.resume()
    const start = audio.currentTime + 0.02
    ;[880, 1174.66, 1567.98].forEach((frequency, index) => {
      const oscillator = audio!.createOscillator()
      const gain = audio!.createGain()
      oscillator.type = 'sine'
      oscillator.frequency.value = frequency
      const at = start + index * 0.16
      gain.gain.setValueAtTime(0.0001, at)
      gain.gain.exponentialRampToValueAtTime(0.28, at + 0.03)
      gain.gain.exponentialRampToValueAtTime(0.0001, at + 0.15)
      oscillator.connect(gain).connect(audio!.destination)
      oscillator.start(at)
      oscillator.stop(at + 0.16)
    })
  } catch { /* el navegador bloqueó el audio */ }
}

export function ClientQueue({ db, slug }: { db: SupabaseClient; slug: string }) {
  const storageKey = `turnogo-ticket:${slug}`
  const [token, setToken] = useState(() => localStorage.getItem(storageKey))
  const { queue, error, live, updated, reload } = useQueue<PublicQueue>(db, slug, 'public', token)
  const [notice, setNotice] = useState('')
  const [pending, setPending] = useState(false)
  const [clock, setClock] = useState({ updated: 0, elapsed: 0 })
  const [confirmCancel, setConfirmCancel] = useState(false)
  const [sound, setSound] = useState(() => localStorage.getItem('turnogo-sound') !== 'off')
  const alerted = useRef<number | null>(null)
  const ticket = queue?.ticket
  const hasActive = ticket?.status === 'waiting' || ticket?.status === 'serving'

  useEffect(() => {
    const sync = (event: StorageEvent) => {
      if (event.key === storageKey || event.key === null) setToken(localStorage.getItem(storageKey))
    }
    window.addEventListener('storage', sync)
    return () => window.removeEventListener('storage', sync)
  }, [storageKey])

  useEffect(() => {
    if (!ticket) { document.title = 'TurnoGo — Tu tiempo vale'; return }
    const label = ticket.status === 'serving' ? '¡Es tu turno!' : ticket.status === 'waiting' ? `${ticket.ahead} por delante` : statuses[ticket.status]
    document.title = `${ticketNumber(ticket.number)} · ${label} — TurnoGo`
    return () => { document.title = 'TurnoGo — Tu tiempo vale' }
  }, [ticket])

  useEffect(() => {
    if (ticket?.status !== 'serving' || alerted.current === ticket.number) return
    alerted.current = ticket.number
    navigator.vibrate?.([180, 80, 180, 80, 300])
    if (sound) chime()
  }, [ticket?.status, ticket?.number, sound])

  useEffect(() => {
    if (ticket?.status !== 'waiting') return
    const timer = window.setInterval(() => setClock({ updated, elapsed: Math.floor((Date.now() - updated) / 1000) }), 1000)
    return () => window.clearInterval(timer)
  }, [updated, ticket?.status])

  async function take(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const name = String(new FormData(event.currentTarget).get('name') ?? '').trim()
    setPending(true)
    setNotice('')
    try {
      const value = await rpc<string>(db, 'queue_take', { p_slug: slug, p_name: name || null })
      localStorage.setItem(storageKey, value)
      setToken(value)
    } catch (error) { setNotice(message(error)) }
    finally { setPending(false) }
  }

  async function cancel() {
    setPending(true)
    setNotice('')
    try {
      await rpc(db, 'queue_cancel', { p_slug: slug, p_token: token })
      setConfirmCancel(false)
      reload()
    } catch (error) { setNotice(message(error)) }
    finally { setPending(false) }
  }

  function toggleSound() {
    const next = !sound
    setSound(next)
    localStorage.setItem('turnogo-sound', next ? 'on' : 'off')
    if (next) chime()
  }

  if (!queue) return <section className="card"><ErrorNotice error={error} />{!error && <p role="status">Cargando la fila…</p>}</section>

  const almostThere = ticket?.status === 'waiting' && ticket.ahead <= 1

  return <section aria-label="Vista del cliente" className="queue-panel stack">
    <div className="panel-title"><div><p className="eyebrow">FILA VIRTUAL DEL NEGOCIO</p><h1>{queue.name}</h1></div>
      <div className="panel-tools"><Live live={live} />
        <button className="icon-button" aria-label={sound ? 'Silenciar aviso de turno' : 'Activar aviso con sonido'} title={sound ? 'Silenciar aviso' : 'Activar sonido'} onClick={toggleSound}>{sound ? <Volume2 size={18} /> : <VolumeX size={18} />}</button></div></div>
    {queue.is_demo && <span className="pill demo-label">Datos de demostración</span>}
    <ErrorNotice error={notice || error} />
    <div className="metrics client-metrics">
      <div className="card"><Radio size={19} /><span>Atendiendo ahora</span><strong>{queue.serving === null ? '—' : ticketNumber(queue.serving)}</strong></div>
      <div className="card"><Users size={19} /><span>Personas en espera</span><strong>{queue.waiting}</strong></div>
    </div>
    {ticket && <article className={`card own-ticket ${ticket.status === 'serving' ? 'called' : ''} ${almostThere ? 'almost' : ''}`}>
      {ticket.status === 'serving' && <p className="call-alert" role="alert"><BellRing size={24} /> ¡Te toca! Acércate al punto de atención.</p>}
      {almostThere && <p className="call-alert soon"><BellRing size={20} /> Ya casi: quedate atento, eres el siguiente.</p>}
      <div className="own-ticket-head"><span className="eyebrow"><Ticket size={17} /> TU TURNO</span><span className="pill">{statuses[ticket.status]}</span></div>
      <strong className="ticket-id">{ticketNumber(ticket.number)}</strong>
      {ticket.status === 'waiting' && <div className="metrics">
        <div><Users size={17} /><span>Por delante</span><strong>{ticket.ahead}</strong></div>
        <div><Clock3 size={17} /><span>Espera estimada</span><strong>{duration(Math.max(0, ticket.eta_seconds - (clock.updated === updated ? clock.elapsed : 0)))}</strong></div>
      </div>}
      {hasActive && (confirmCancel ? <div className="stack cancel-confirm"><p>¿Confirmas que quieres salir de la fila?</p><div className="buttons"><button className="button danger" disabled={pending} onClick={() => void cancel()}>Sí, cancelar</button><button className="button secondary" disabled={pending} onClick={() => setConfirmCancel(false)}>Conservar</button></div></div>
        : <button className="button secondary" disabled={pending} onClick={() => setConfirmCancel(true)}>Cancelar turno</button>)}
    </article>}
    {!hasActive && <form className="card stack" onSubmit={take}>
      <h2>{ticket ? 'Solicita otro turno' : 'Solicita tu turno'}</h2>
      <p>Espera donde quieras y vuelve cuando te toque. Te avisamos con una alerta en esta pantalla.</p>
      <label>Tu nombre <span className="muted">(opcional)</span><input name="name" maxLength={MAX_NAME} placeholder="Ej. Sofía" autoComplete="name" /></label>
      <button className="button primary stretch" disabled={pending}>{pending ? 'Solicitando…' : 'Obtener mi turno'} <ChevronRight size={19} /></button>
    </form>}
  </section>
}
