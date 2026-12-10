import { FlaskConical, RotateCcw } from 'lucide-react'
import { useEffect, useState } from 'react'
import { AdminQueuePanel } from './Admin'
import { ClientQueue } from './Client'
import { demoDb, message, openDemo, rpc, supabase } from './data'
import { ErrorNotice, MissingConfig } from './ui'

export function DemoPage() {
  const [slug, setSlug] = useState('')
  const [error, setError] = useState('')
  const [resetting, setResetting] = useState(false)
  const [attempt, setAttempt] = useState(0)

  useEffect(() => {
    if (!demoDb) return
    let active = true
    openDemo(demoDb).then(
      (slug) => { if (active) setSlug(slug) },
      (error) => { if (active) setError(message(error)) },
    )
    return () => { active = false }
  }, [attempt])

  async function reset() {
    if (!demoDb || !window.confirm('¿Reiniciar la fila de demostración y restaurar los cinco turnos de ejemplo?')) return
    setResetting(true)
    setError('')
    try { await rpc(demoDb, 'demo_reset', { p_slug: slug }) }
    catch (error) { setError(message(error)) }
    finally { setResetting(false) }
  }

  if (!demoDb || !supabase) return <main className="page"><MissingConfig /></main>
  return <main className="page">
    <section className="demo-intro card">
      <div className="stack"><span className="pill demo-label"><FlaskConical size={15} /> DEMOSTRACIÓN INTERACTIVA</span><h1>Prueba TurnoGo en vivo.</h1>
        <p>Solicita un turno a la derecha y llama a los clientes desde la izquierda. Barbería Santiago y sus cinco clientes iniciales son ficticios.</p></div>
      {slug && <button className="button secondary" disabled={resetting} onClick={() => void reset()}><RotateCcw size={17} /> Reiniciar demo</button>}
    </section>
    <ErrorNotice error={error} />
    {slug ? <div className="demo-grid"><div><p className="eyebrow demo-heading">01 / ADMINISTRACIÓN</p><AdminQueuePanel db={demoDb} slug={slug} /></div><div><p className="eyebrow demo-heading">02 / CLIENTE</p><ClientQueue db={supabase} slug={slug} /></div></div>
      : error ? <button className="button secondary" onClick={() => { setError(''); setAttempt(attempt + 1) }}>Reintentar</button> : <p role="status">Preparando una fila de demostración para ti…</p>}
  </main>
}
