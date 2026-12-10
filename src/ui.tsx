import { useEffect, useState } from 'react'
import { ArrowUpRight, CircleAlert, Moon, Sun, Wifi, WifiOff } from 'lucide-react'
import { Link } from 'react-router-dom'

export function Header() {
  const [dark, setDark] = useState(() => {
    const selected = localStorage.getItem('turnogo-theme')
    return selected ? selected === 'dark' : matchMedia('(prefers-color-scheme: dark)').matches
  })
  useEffect(() => { document.documentElement.classList.toggle('dark', dark) }, [dark])
  return <header className="site-header">
    <div className="header-inner">
      <Link to="/" className="brand" aria-label="TurnoGo, inicio"><img src="/turnogo.svg" alt="" width="38" height="38" />Turno<span>Go</span></Link>
      <nav aria-label="Principal">
        <Link to="/demo" className="nav-demo">Demo</Link>
        <Link to="/admin" className="nav-admin">Administración <ArrowUpRight size={15} /></Link>
        <button className="icon-button" aria-label={dark ? 'Activar modo claro' : 'Activar modo oscuro'} onClick={() => {
          localStorage.setItem('turnogo-theme', dark ? 'light' : 'dark')
          setDark(!dark)
        }}>{dark ? <Sun size={18} /> : <Moon size={18} />}</button>
      </nav>
    </div>
  </header>
}

export function Live({ live }: { live: boolean }) {
  const Icon = live ? Wifi : WifiOff
  return <span className={live ? 'pill live' : 'pill'}><Icon size={14} />{live ? 'En vivo' : 'Conectando'}</span>
}

export function ErrorNotice({ error }: { error: string }) {
  return error ? <p className="notice error" role="alert"><CircleAlert size={17} />{error}</p> : null
}

export function MissingConfig() {
  return <div className="card narrow"><ErrorNotice error="Falta conectar Supabase. Configura las variables indicadas en README.md." /><Link to="/" className="button secondary">Volver al inicio</Link></div>
}
