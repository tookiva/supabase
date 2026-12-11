import { ArrowDown, ArrowRight, ArrowUpRight, Clock3, MonitorPlay, QrCode, Radio, ScanLine, Smartphone, Ticket, Zap } from 'lucide-react'
import { Link, Route, Routes, useParams } from 'react-router-dom'
import { AccountPage, AdminPage } from './Admin'
import { ClientQueue } from './Client'
import { DemoPage } from './Demo'
import { TvPage } from './Tv'
import { supabase } from './data'
import { Header, MissingConfig } from './ui'

const benefits = [
  { icon: ScanLine, title: '01. Escanea', copy: 'Abre el enlace o escanea el QR del negocio desde tu celular.' },
  { icon: Smartphone, title: '02. Pide tu turno', copy: 'Obtén tu número al instante. No necesitas registrarte.' },
  { icon: Radio, title: '03. Espera donde quieras', copy: 'Consulta el avance en directo y sabrás cuándo te toca.' },
]

const features = [
  { icon: Zap, title: 'Tiempo real', copy: 'Cada cambio llega al instante con Supabase Realtime, sin recargar.' },
  { icon: QrCode, title: 'Acceso con QR', copy: 'El negocio genera su código en el panel y lo comparte en segundos.' },
  { icon: MonitorPlay, title: 'Pantalla para el local', copy: 'Una vista de TV muestra el turno en atención y los siguientes.' },
]

function Landing() {
  return <main className="landing">
    <section className="hero">
      <div className="hero-copy">
        <p className="eyebrow"><span className="status-dot" /> EL FUTURO DE LAS FILAS</p>
        <h1>Tu tiempo vale.<br /><em>No lo pierdas en una fila</em></h1>
        <p className="hero-sub">Saca tu turno desde el celular y espera donde quieras. Sin filas físicas, sin descargar nada.</p>
        <div className="buttons"><Link className="button primary" to="/demo">Probar demo <ArrowRight size={18} /></Link><a className="button secondary" href="#como-funciona">Cómo funciona <ArrowDown size={17} /></a></div>
        <p className="hero-note"><Zap size={15} /> Actualizaciones en tiempo real <span>·</span> Sin registro para clientes <span>·</span> Construido con Supabase</p>
      </div>
      <div className="hero-visual">
        <div className="visual-top"><span><Ticket size={17} /> VISTA DEL CLIENTE</span><span className="visual-live"><i /> VISTA ILUSTRATIVA</span></div>
        <div className="sample-ticket">
          <span className="sample-name">BARBERÍA DEVIN</span>
          <span className="sample-caption">TU TURNO</span>
          <strong>#06</strong>
          <div className="sample-metrics"><span><small>ATENDIENDO</small><b>#04</b></span><span><small>POR DELANTE</small><b>1 persona</b></span></div>
        </div>
        <div className="visual-bottom"><Clock3 size={16} /> Tiempo estimado <b>~ 12 min</b></div>
      </div>
    </section>
    <section id="como-funciona" className="how">
      <div className="section-heading"><p className="eyebrow">ASÍ DE SIMPLE</p><h2>Menos fila, más vida.</h2></div>
      <div className="benefits">{benefits.map(({ icon: Icon, title, copy }) => <article className="card" key={title}><span className="tile-icon"><Icon size={23} /></span><h3>{title}</h3><p>{copy}</p></article>)}</div>
    </section>
    <section className="features">
      <div className="section-heading"><p className="eyebrow">TODO EN UNO</p><h2>Del QR a la pantalla del local.</h2></div>
      <div className="benefits">{features.map(({ icon: Icon, title, copy }) => <article className="card" key={title}><span className="tile-icon"><Icon size={23} /></span><h3>{title}</h3><p>{copy}</p></article>)}</div>
    </section>
    <section className="business-banner"><div><p className="eyebrow">PARA NEGOCIOS</p><h2>Tu próxima fila empieza con un QR.</h2><p>Organiza tu atención y recupera el tiempo de tus clientes.</p></div><Link to="/admin" className="button primary">Ir a administración <ArrowUpRight size={18} /></Link></section>
  </main>
}

function PublicPage() {
  const { slug } = useParams()
  return <main className="page single">{supabase && slug ? <ClientQueue key={slug} db={supabase} slug={slug} /> : <MissingConfig />}</main>
}

export default function App() {
  return <><Header /><Routes>
    <Route index element={<Landing />} />
    <Route path="/b/:slug" element={<PublicPage />} />
    <Route path="/admin" element={<AdminPage />} />
    <Route path="/cuenta" element={<AccountPage />} />
    <Route path="/demo" element={<DemoPage />} />
    <Route path="/tv/:slug" element={<TvPage />} />
    <Route path="*" element={<main className="page card narrow"><h1>Página no encontrada</h1><Link to="/" className="button primary">Volver al inicio</Link></main>} />
  </Routes><footer className="site-footer"><Link to="/" className="brand"><img src="/turnogo.svg" alt="" width="28" height="28" />Turno<span>Go</span></Link><span>Un turno digital. Mucho tiempo recuperado.</span></footer></>
}
