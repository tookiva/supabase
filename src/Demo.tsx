import { FlaskConical, MonitorPlay, RotateCcw } from 'lucide-react'
import { useState } from 'react'
import { AdminQueuePanel } from './Admin'
import { ClientQueue } from './Client'
import { DEMO_SLUG, message, rpc, supabase } from './data'
import { ErrorNotice, MissingConfig } from './ui'

export function DemoPage() {
  const [error, setError] = useState('')
  const [resetting, setResetting] = useState(false)

  async function reset() {
    if (!supabase || !window.confirm('¿Reiniciar la fila de demostración y restaurar los cinco turnos de ejemplo?')) return
    setResetting(true)
    setError('')
    try { await rpc(supabase, 'demo_reset', { p_slug: DEMO_SLUG }) }
    catch (error) { setError(message(error)) }
    finally { setResetting(false) }
  }

  if (!supabase) return <main className="page"><MissingConfig /></main>
  return <main className="page">
    <section className="demo-intro card">
      <div className="stack"><span className="pill demo-label"><FlaskConical size={15} /> DEMOSTRACIÓN INTERACTIVA</span><h1>Prueba TurnoGo en vivo.</h1>
        <p>Solicita un turno a la derecha y llama a los clientes desde la izquierda. Barbería Santiago y sus cinco clientes iniciales son ficticios. Abre esta página en dos dispositivos: ambos se actualizan al instante gracias a Supabase Realtime.</p></div>
      <div className="buttons">
        <button className="button secondary" disabled={resetting} onClick={() => void reset()}><RotateCcw size={17} /> Reiniciar demo</button>
        <a className="button secondary" href={`/tv/${DEMO_SLUG}`} target="_blank" rel="noreferrer"><MonitorPlay size={17} /> Pantalla TV</a>
      </div>
    </section>
    <ErrorNotice error={error} />
    <div className="demo-grid">
      <div><p className="eyebrow demo-heading">01 / ADMINISTRACIÓN</p><AdminQueuePanel db={supabase} slug={DEMO_SLUG} demo /></div>
      <div><p className="eyebrow demo-heading">02 / CLIENTE</p><ClientQueue db={supabase} slug={DEMO_SLUG} /></div>
    </div>
  </main>
}
