import type { SupabaseClient } from '@supabase/supabase-js'
import { MonitorSmartphone, Users } from 'lucide-react'
import { useEffect } from 'react'
import { useParams } from 'react-router-dom'
import { supabase, ticketNumber, useQueue } from './data'
import type { PublicQueue } from './data'
import { ErrorNotice, MissingConfig } from './ui'

function TvBoard({ db, slug }: { db: SupabaseClient; slug: string }) {
  const { queue, error, live } = useQueue<PublicQueue>(db, slug, 'public')

  useEffect(() => {
    document.title = `${queue?.name ?? 'TurnoGo'} — Pantalla de turnos`
    return () => { document.title = 'TurnoGo — Tu tiempo vale' }
  }, [queue?.name])

  if (!queue) return <main className="tv"><ErrorNotice error={error} />{!error && <p role="status">Cargando la pantalla…</p>}</main>

  return <main className="tv">
    <header className="tv-head">
      <img src="/turnogo.svg" alt="" width="52" height="52" />
      <div><h1>{queue.name}</h1><p>Fila virtual en tiempo real</p></div>
      <span className={live ? 'pill live' : 'pill'}>{live ? 'En vivo' : 'Conectando'}</span>
    </header>
    <section className="tv-current" aria-live="polite">
      <p className="eyebrow">ATENDIENDO AHORA</p>
      <strong key={queue.serving ?? 'none'} className="tv-number">{queue.serving === null ? '—' : ticketNumber(queue.serving)}</strong>
    </section>
    <section className="tv-next">
      <h2><Users size={22} /> Siguientes en la fila</h2>
      {queue.next_numbers.length
        ? <ol>{queue.next_numbers.map((number) => <li key={number}>{ticketNumber(number)}</li>)}</ol>
        : <p>No hay personas en espera.</p>}
    </section>
    <footer className="tv-foot"><MonitorSmartphone size={17} /> Saca tu turno desde tu celular: <b>{location.origin}/b/{slug}</b></footer>
  </main>
}

export function TvPage() {
  const { slug } = useParams()
  if (!supabase || !slug) return <main className="page"><MissingConfig /></main>
  return <TvBoard key={slug} db={supabase} slug={slug} />
}
