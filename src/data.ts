import { createClient } from '@supabase/supabase-js'
import type { SupabaseClient } from '@supabase/supabase-js'
import { useEffect, useRef, useState } from 'react'

// Claves públicas del proyecto de demostración; la seguridad la garantiza RLS, no el secreto.
const fallbackUrl = 'https://tmxdzrnbmoiuvilqdkqi.supabase.co'
const fallbackKey = 'sb_publishable_7dRZK9eXxApESv34BV-WZA_-i3y8Ubc'
const url = import.meta.env.VITE_SUPABASE_URL || fallbackUrl
const key = import.meta.env.VITE_SUPABASE_ANON_KEY || fallbackKey
export const supabase = createClient(url, key)

export const DEMO_SLUG = 'barberia-santiago'

export type Status = 'waiting' | 'serving' | 'done' | 'skipped' | 'cancelled'
export type Business = { name: string; slug: string; is_demo: boolean }
export type PublicQueue = Business & {
  avg_minutes: number
  waiting: number
  serving: number | null
  next_numbers: number[]
  ticket: { number: number; status: Status; ahead: number; eta_seconds: number } | null
}
export type AdminQueue = Business & {
  avg_minutes: number
  tickets: { id: string; number: number; name: string | null; status: 'waiting' | 'serving'; created_at: string }[]
  stats: { served: number; wait_seconds: number; service_seconds: number; by_hour: { hour: number }[] }
}

export async function rpc<T>(db: SupabaseClient, name: string, args: Record<string, unknown> = {}): Promise<T> {
  const { data, error } = await db.rpc(name, args)
  if (error) throw new Error(error.message)
  return data as T
}

export function message(error: unknown) {
  return error instanceof Error ? error.message : 'Ocurrió un error. Intenta nuevamente.'
}

export type QueueMode = 'public' | 'admin' | 'demo'

let subscriber = 0
export function useQueue<T>(db: SupabaseClient, slug: string, mode: QueueMode, token?: string | null) {
  const [queue, setQueue] = useState<T | null>(null)
  const [error, setError] = useState('')
  const [live, setLive] = useState(false)
  const [updated, setUpdated] = useState(0)
  const refresh = useRef<() => void>(() => undefined)

  useEffect(() => {
    let active = true
    let busy = false
    let pending = false
    const source = mode === 'public' ? 'queue_get' : mode === 'demo' ? 'demo_queue' : 'admin_queue'
    async function load() {
      if (busy) { pending = true; return }
      busy = true
      do {
        pending = false
        try {
          const result = await rpc<T | null>(db, source, mode === 'public'
            ? { p_slug: slug, p_token: token ?? null }
            : { p_slug: slug })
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
  }, [db, slug, mode, token])

  return { queue, error, live, updated, reload: () => refresh.current() }
}

export const ticketNumber = (number: number) => `#${String(number).padStart(2, '0')}`
export function duration(seconds: number) {
  if (!seconds) return '0 min'
  return seconds < 60 ? `${Math.ceil(seconds)} s` : `${Math.ceil(seconds / 60)} min`
}

export function hourlyCounts(entries: { hour: number }[]) {
  const slots = Array<number>(24).fill(0)
  for (const { hour } of entries) slots[hour] += 1
  return slots
}
