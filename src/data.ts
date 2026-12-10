import { createClient } from '@supabase/supabase-js'
import type { SupabaseClient } from '@supabase/supabase-js'
import { useEffect, useRef, useState } from 'react'

const url = import.meta.env.VITE_SUPABASE_URL
const key = import.meta.env.VITE_SUPABASE_ANON_KEY
export const supabase = url && key ? createClient(url, key) : null
export const demoDb = url && key ? createClient(url, key, { auth: { storageKey: 'turnogo-demo-auth' } }) : null

export type Status = 'waiting' | 'serving' | 'done' | 'skipped' | 'cancelled'
export type Business = { name: string; slug: string; is_demo: boolean }
export type PublicQueue = Business & {
  avg_minutes: number
  waiting: number
  serving: number | null
  ticket: { number: number; status: Status; ahead: number; eta_seconds: number } | null
}
export type AdminQueue = Business & {
  avg_minutes: number
  tickets: { id: string; number: number; name: string | null; status: 'waiting' | 'serving'; created_at: string }[]
  stats: { served: number; wait_seconds: number; service_seconds: number }
}

export async function rpc<T>(db: SupabaseClient, name: string, args: Record<string, unknown> = {}): Promise<T> {
  const { data, error } = await db.rpc(name, args)
  if (error) throw new Error(error.message)
  return data as T
}

export function message(error: unknown) {
  return error instanceof Error ? error.message : 'Ocurrió un error. Intenta nuevamente.'
}

let subscriber = 0
export function useQueue<T>(db: SupabaseClient, slug: string, admin: boolean, token?: string | null) {
  const [queue, setQueue] = useState<T | null>(null)
  const [error, setError] = useState('')
  const [live, setLive] = useState(false)
  const [updated, setUpdated] = useState(0)
  const refresh = useRef<() => void>(() => undefined)

  useEffect(() => {
    let active = true
    let busy = false
    let pending = false
    async function load() {
      if (busy) { pending = true; return }
      busy = true
      do {
        pending = false
        try {
          const result = await rpc<T | null>(db, admin ? 'admin_queue' : 'queue_get', admin
            ? { p_slug: slug }
            : { p_slug: slug, p_token: token ?? null })
          if (active) {
            setQueue(result)
            setUpdated(Date.now())
            setError(result ? '' : 'Esta fila no existe o no tienes acceso.')
          }
        } catch (error) {
          if (active) setError(message(error))
        }
      } while (active && pending)
      busy = false
    }
    refresh.current = load
    const channel = db.channel(`queue:${slug}:${++subscriber}`)
      .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'queue_events', filter: `slug=eq.${slug}` }, load)
      .subscribe((status) => {
        if (!active) return
        setLive(status === 'SUBSCRIBED')
        if (status === 'SUBSCRIBED') void load()
      })
    void load()
    window.addEventListener('focus', load)
    return () => {
      active = false
      window.removeEventListener('focus', load)
      void db.removeChannel(channel)
    }
  }, [db, slug, admin, token])

  return { queue, error, live, updated, reload: () => refresh.current() }
}

export const ticketNumber = (number: number) => `#${String(number).padStart(2, '0')}`
export function duration(seconds: number) {
  if (!seconds) return '0 min'
  return seconds < 60 ? `${Math.ceil(seconds)} s` : `${Math.ceil(seconds / 60)} min`
}

let demoLogin: Promise<string> | null = null
export function openDemo(db: SupabaseClient) {
  if (!demoLogin) demoLogin = (async () => {
    const { data, error } = await db.auth.getSession()
    if (error) throw new Error(error.message)
    if (!data.session) {
      const result = await db.auth.signInAnonymously()
      if (result.error) throw new Error(result.error.message)
    }
    return rpc<string>(db, 'demo_open')
  })().finally(() => { demoLogin = null })
  return demoLogin
}
