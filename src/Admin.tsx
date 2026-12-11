import type { Session, SupabaseClient } from '@supabase/supabase-js'
import { ArrowRight, BarChart3, Check, Clock3, Copy, Download, ExternalLink, ListOrdered, LogOut, MonitorPlay, QrCode, Settings2, SkipForward, UserCheck, X } from 'lucide-react'
import { QRCodeSVG } from 'qrcode.react'
import { useEffect, useRef, useState } from 'react'
import type { FormEvent } from 'react'
import { DEMO_SLUG, duration, hourlyCounts, message, rpc, supabase, ticketNumber, useQueue } from './data'
import type { AdminQueue, Business } from './data'
import { ErrorNotice, Live } from './ui'

function Auth({ db }: { db: SupabaseClient }) {
  const [signup, setSignup] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [busy, setBusy] = useState(false)

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const form = new FormData(event.currentTarget)
    const credentials = { email: String(form.get('email')).trim(), password: String(form.get('password')) }
    setBusy(true)
    setError('')
    setNotice('')
    try {
      const result = signup
        ? await db.auth.signUp({ ...credentials, options: { emailRedirectTo: `${location.origin}/admin` } })
        : await db.auth.signInWithPassword(credentials)
      if (result.error) throw result.error
      if (!result.data.session) setNotice('Revisa tu correo para confirmar la cuenta y vuelve a iniciar sesión.')
    } catch (error) { setError(message(error)) }
    finally { setBusy(false) }
  }

  return <form className="card narrow stack" onSubmit={submit}>
    <p className="eyebrow">ADMINISTRACIÓN</p><h1>{signup ? 'Crea tu cuenta' : 'Bienvenido de vuelta'}</h1>
    <p>Administra la fila virtual de tu negocio desde aquí.</p>
    <ErrorNotice error={error} />{notice && <p className="notice" role="status">{notice}</p>}
    <label>Correo electrónico<input name="email" type="email" autoComplete="email" required placeholder="tu@negocio.cl" /></label>
    <label>Contraseña<input name="password" type="password" autoComplete={signup ? 'new-password' : 'current-password'} minLength={signup ? 6 : undefined} required /></label>
    <button className="button primary" disabled={busy}>{signup ? 'Crear cuenta' : 'Iniciar sesión'} <ArrowRight size={17} /></button>
    <button type="button" className="button secondary" disabled={busy} onClick={() => { setSignup(!signup); setError(''); setNotice('') }}>{signup ? 'Ya tengo cuenta' : 'Crear una cuenta'}</button>
  </form>
}

function BusinessSetup({ db }: { db: SupabaseClient }) {
  const [business, setBusiness] = useState<Business>()
  const [loading, setLoading] = useState(true)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => {
    let active = true
    rpc<Business[]>(db, 'admin_businesses').then(
      (items) => { if (active) { setBusiness(items.find((item) => !item.is_demo)); setLoading(false) } },
      (error) => { if (active) setError(message(error)) },
    )
    return () => { active = false }
  }, [db])

  async function create(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const form = new FormData(event.currentTarget)
    const name = String(form.get('name')).trim()
    const slug = String(form.get('slug')).trim().toLowerCase()
    setBusy(true)
    setError('')
    try {
      await rpc(db, 'admin_create', { p_name: name, p_slug: slug })
      setBusiness({ name, slug, is_demo: false })
    } catch (error) { setError(message(error)) }
    finally { setBusy(false) }
  }

  async function signOut() {
    const result = await db.auth.signOut()
    if (result.error) setError(result.error.message)
  }

  return <div className="stack">
    <div className="account-bar"><button className="button secondary" onClick={() => void signOut()}><LogOut size={17} /> Cerrar sesión</button></div>
    <ErrorNotice error={error} />
    {loading ? (!error && <p role="status">Cargando tu negocio…</p>) : business ? <AdminQueuePanel db={db} slug={business.slug} />
      : <form onSubmit={create} className="card narrow stack">
        <p className="eyebrow">PRIMEROS PASOS</p><h1>Crea tu fila virtual</h1><p>Elige un nombre y un enlace corto para compartir con tus clientes.</p>
        <label>Nombre del negocio<input name="name" minLength={2} maxLength={80} required placeholder="Ej. Café Central" /></label>
        <label>Enlace público<input name="slug" minLength={3} maxLength={48} pattern="[a-z0-9]+(-[a-z0-9]+)*" required placeholder="ej-cafe-central" /><span className="muted field-help">Letras minúsculas, números y guiones.</span></label>
        <button className="button primary" disabled={busy}>Crear fila <ArrowRight size={17} /></button>
      </form>}
  </div>
}

export function AdminPage() {
  const [session, setSession] = useState<Session | null>()
  const [error, setError] = useState('')
  useEffect(() => {
    if (!supabase) return
    const { data } = supabase.auth.onAuthStateChange((_event, session) => setSession(session))
    void supabase.auth.getSession().then(({ error }) => { if (error) setError(error.message) })
    return () => data.subscription.unsubscribe()
  }, [])

  return <main className="page">
    {session ? <BusinessSetup key={session.user.id} db={supabase} />
      : session === undefined && !error ? <p role="status">Comprobando sesión…</p>
        : <div className="stack">
          <ErrorNotice error={error} />
          <AdminQueuePanel db={supabase!} slug={DEMO_SLUG} demo />
          <div className="auth-divider stack"><p className="eyebrow">PASO OPCIONAL</p><h2>¿Quieres tu propia fila?</h2><p>Inicia sesión o crea una cuenta para registrar tu negocio. Explorar la demostración no requiere cuenta.</p></div>
          <Auth db={supabase!} />
        </div>}
  </main>
}

function ShareQueue({ slug }: { slug: string }) {
  const qr = useRef<SVGSVGElement>(null)
  const url = `${location.origin}/b/${slug}`
  const tv = `${location.origin}/tv/${slug}`
  const [copy, setCopy] = useState('')
  async function copyLink() {
    try { await navigator.clipboard.writeText(url); setCopy('Enlace copiado.') }
    catch { setCopy('No se pudo copiar automáticamente. Selecciona el enlace para copiarlo.') }
  }
  function download() {
    if (!qr.current) return
    const data = new XMLSerializer().serializeToString(qr.current)
    const source = URL.createObjectURL(new Blob([data], { type: 'image/svg+xml' }))
    const link = document.createElement('a')
    link.href = source
    link.download = `TurnoGo-${slug}.svg`
    link.click()
    window.setTimeout(() => URL.revokeObjectURL(source), 1000)
  }

  return <section className="card stack">
    <h2><QrCode size={21} /> Comparte tu fila</h2><p>Escanea el código o comparte el enlace con tus clientes.</p>
    <div className="qr"><QRCodeSVG value={url} ref={qr} size={160} marginSize={4} title="Código QR de la fila virtual" /></div>
    <a className="queue-link" href={url} target="_blank" rel="noreferrer">{url} <ExternalLink size={15} /></a>
    <div className="buttons"><button className="button secondary" onClick={() => void copyLink()}><Copy size={16} /> Copiar</button><button className="button secondary" onClick={download}><Download size={16} /> Descargar QR</button></div>
    <a className="queue-link" href={tv} target="_blank" rel="noreferrer"><MonitorPlay size={15} /> Abrir pantalla para el local (TV)</a>
    {copy && <span className="muted" role="status">{copy}</span>}
  </section>
}

function HourlyChart({ entries }: { entries: { hour: number }[] }) {
  const slots = hourlyCounts(entries)
  const peak = Math.max(...slots, 1)
  const now = new Date().getHours()
  return <section className="card stack">
    <h2><BarChart3 size={20} /> Atenciones de hoy por hora</h2>
    <div className="chart" role="img" aria-label={`Atenciones por hora: ${slots.map((count, hour) => `${hour}h ${count}`).join(', ')}`}>
      {slots.map((count, hour) => <div className="bar-cell" key={hour} title={`${hour}:00 — ${count} atenciones`}>
        <span className={`bar ${hour === now ? 'now' : ''}`} style={{ height: `${Math.max(4, (count / peak) * 100)}%` }} />
        <small>{hour % 6 === 0 ? hour : ''}</small>
      </div>)}
    </div>
    {!entries.length && <p>Aún no hay atenciones finalizadas hoy.</p>}
  </section>
}

type Action = 'next' | 'finish' | 'skip' | 'cancel' | 'configure'

export function AdminQueuePanel({ db, slug, demo = false }: { db: SupabaseClient; slug: string; demo?: boolean }) {
  const { queue, error, live, reload } = useQueue<AdminQueue>(db, slug, demo ? 'demo' : 'admin')
  const [pending, setPending] = useState(false)
  const [notice, setNotice] = useState('')
  const [success, setSuccess] = useState('')
  const [minutes, setMinutes] = useState<string | null>(null)
  const serving = queue?.tickets.find((ticket) => ticket.status === 'serving')
  const waiting = queue?.tickets.filter((ticket) => ticket.status === 'waiting') ?? []

  async function act(action: Action, id?: string, value?: number) {
    if (action === 'cancel' && !window.confirm('¿Cancelar este turno?')) return
    setPending(true)
    setNotice('')
    setSuccess('')
    try {
      await rpc(db, demo ? 'demo_action' : 'admin_action', { p_slug: slug, p_action: action, p_ticket: id ?? null, p_minutes: value ?? null })
      reload()
      if (action === 'configure') setSuccess('Tiempo de atención guardado.')
    } catch (error) { setNotice(message(error)) }
    finally { setPending(false) }
  }

  if (!queue) return <section className="card"><ErrorNotice error={error} />{!error && <p role="status">Cargando el panel…</p>}</section>
  return <section aria-label="Panel de administración" className="stack queue-panel">
    <div className="panel-title"><div><p className="eyebrow">PANEL DE CONTROL</p><h1>{queue.name}</h1></div><Live live={live} /></div>
    {queue.is_demo && <span className="pill demo-label">Datos de demostración</span>}
    <ErrorNotice error={notice || error} />
    <div className="metrics stats">
      <div className="card"><UserCheck size={20} /><span>Atendidos hoy</span><strong>{queue.stats.served}</strong></div>
      <div className="card"><Clock3 size={20} /><span>Espera media</span><strong>{duration(queue.stats.wait_seconds)}</strong></div>
      <div className="card"><Clock3 size={20} /><span>Atención media</span><strong>{duration(queue.stats.service_seconds)}</strong></div>
    </div>
    <section className="card stack">
      <div className="panel-title"><h2><ListOrdered size={21} /> Gestionar fila</h2><span className="pill">{waiting.length} en espera</span></div>
      {serving && <div className="serving-row stack">
        <p className="eyebrow">EN ATENCIÓN</p><h3>{ticketNumber(serving.number)} · {serving.name ?? 'Sin nombre'}</h3>
        <div className="buttons"><button className="button primary" disabled={pending} onClick={() => void act('finish', serving.id)}><Check size={17} /> Finalizar</button>
          <button className="button secondary" disabled={pending} onClick={() => void act('skip', serving.id)}><SkipForward size={17} /> Saltar</button>
          <button className="button secondary" disabled={pending} onClick={() => void act('cancel', serving.id)}><X size={17} /> Cancelar</button></div>
      </div>}
      <button className="button primary stretch" disabled={pending || !!serving || !waiting.length} onClick={() => void act('next')}>
        {waiting.length ? `Llamar a ${ticketNumber(waiting[0].number)}` : 'Llamar siguiente'} <ArrowRight size={18} /></button>
      {waiting.length ? <ol className="waiting-list">{waiting.map((ticket) => <li key={ticket.id}>
        <div className="ticket-row"><span className="row-number">{ticketNumber(ticket.number)}</span><span>{ticket.name ?? 'Sin nombre'}</span></div>
        <div className="row-actions"><button className="icon-button" disabled={pending} aria-label={`Saltar turno ${ticket.number}`} title="Saltar" onClick={() => void act('skip', ticket.id)}><SkipForward size={17} /></button><button className="icon-button" disabled={pending} aria-label={`Cancelar turno ${ticket.number}`} title="Cancelar" onClick={() => void act('cancel', ticket.id)}><X size={17} /></button></div>
      </li>)}</ol> : <p>No hay personas en espera.</p>}
    </section>
    <div className="admin-extra">
      <form key={queue.avg_minutes} className="card stack" onSubmit={(event) => {
        event.preventDefault()
        void act('configure', undefined, Number(minutes ?? queue.avg_minutes))
        setMinutes(null)
      }}>
        <h2><Settings2 size={20} /> Configuración</h2>
        <label>Tiempo promedio de atención (min)<input type="number" min="1" max="120" required value={minutes ?? queue.avg_minutes} onChange={(event) => setMinutes(event.target.value)} /></label>
        <button className="button secondary" disabled={pending}>Guardar tiempo</button>
        {success && <span role="status" className="muted">{success}</span>}
      </form>
      <HourlyChart entries={queue.stats.by_hour} />
      <ShareQueue slug={slug} />
    </div>
  </section>
}
