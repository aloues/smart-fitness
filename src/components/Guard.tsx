import { Component, useEffect, useState, type ReactNode } from 'react'

/** Safari a veces corta la conexión con la base al volver de otra app: recargar la recupera. */
const LOST_DB = /DatabaseClosed|InvalidState|UnknownError|Connection to Indexed Database|connection is closing/i
const RELOADED = 'sf-recarga'

/** Si una pantalla falla, se dice y se ofrece salida. Sin esto, React quita todo y queda la pantalla en negro. */
export class Guard extends Component<{ children: ReactNode }, { error: Error | null }> {
  state: { error: Error | null } = { error: null }
  static getDerivedStateFromError = (error: Error) => ({ error })
  componentDidCatch(error: Error) {
    console.error(error)
    // Una sola recarga por minuto: si no se arregla así, se muestra el aviso en vez de recargar sin fin.
    if (!LOST_DB.test(`${error.name} ${error.message}`) || Date.now() - Number(sessionStorage.getItem(RELOADED) ?? 0) < 60_000) return
    sessionStorage.setItem(RELOADED, String(Date.now()))
    location.reload()
  }
  render() {
    if (!this.state.error) return this.props.children
    return (
      <div className="card" role="alert">
        <h1>Esta pantalla falló</h1>
        <p>Lo que ya guardaste sigue en tu teléfono.</p>
        <div className="actions">
          <button className="btn" onClick={() => ((location.hash = '#/'), this.setState({ error: null }))}>
            Ir a Hoy
          </button>
          <button className="btn primary" onClick={() => location.reload()}>
            Recargar
          </button>
        </div>
      </div>
    )
  }
}

/** Arranque: nunca una pantalla vacía. Si tarda, se puede recargar. */
export function Splash() {
  const [slow, setSlow] = useState(false)
  useEffect(() => {
    const t = setTimeout(() => setSlow(true), 6000)
    return () => clearTimeout(t)
  }, [])
  return (
    <main className="shell arranque" role="status">
      <p data-carga>{slow ? 'Está tardando más de lo normal.' : 'Abriendo Smart Fitness…'}</p>
      {slow && (
        <button className="btn primary" onClick={() => location.reload()}>
          Recargar
        </button>
      )}
    </main>
  )
}
