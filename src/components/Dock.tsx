import { useEffect, useRef, type CSSProperties } from 'react'
import { Link, NavLink, useNavigate } from 'react-router'
import { useLiveQuery } from 'dexie-react-hooks'
import { CalendarDays, CalendarPlus, Camera, Dumbbell, GlassWater, House, Images, MessageSquareText, Plus, Scale, ScanBarcode, Search, TrendingUp, Utensils, X } from 'lucide-react'
import { handPhoto, takePhoto } from '../data/ai'
import { mealByHour } from '../domain/day'
import { photoDate } from '../lib/photoDate'
import { listFavorites, logFavorite } from '../data/favorites'
import { activeSession } from '../data/training'
import { toHHMM } from '../domain/schedule'
import { leftOpen, restRemaining } from '../domain/training'
import { db, prefs, type Favorite } from '../data/db'
import { useRestBell } from '../lib/bell'
import { clock, useNow } from '../lib/clock'
import { localDate } from '../lib/dates'
import { useFling } from '../lib/useFling'
import { drinkWater } from '../features/water'
import { mealLabel } from '../features/DayLine'
import { ExerciseThumb } from './ExerciseArt'
import { FavoriteText } from './Favorite'
import { toast } from './Toast'

const TABS = [
  { to: '/', label: 'Hoy', Icon: House },
  { to: '/nutricion', label: 'Nutrición', Icon: Utensils },
  { to: '/entrenar', label: 'Entrenar', Icon: Dumbbell },
  { to: '/agenda', label: 'Agenda', Icon: CalendarDays },
  { to: '/progreso', label: 'Progreso', Icon: TrendingUp },
]

/** Base de la app: sesión en curso, pestañas y registro rápido, siempre al alcance del pulgar. */
export function Dock() {
  const sheet = useRef<HTMLDialogElement>(null)
  // La base vuelve al salir del plato: una foto que quedó sin analizar no debe aparecer en el siguiente.
  useEffect(() => void takePhoto(), [])
  return (
    <div className="dock">
      <MiniSession />
      <div className="dock-row">
        <nav className="tabs" aria-label="Principal">
          {TABS.map(({ to, label, Icon }) => (
            <NavLink key={to} to={to} end={to === '/'}>
              <Icon size={23} aria-hidden />
              <span>{label}</span>
            </NavLink>
          ))}
        </nav>
        <button className="mas" aria-label="Registrar" aria-haspopup="dialog" onClick={() => sheet.current?.showModal()}>
          <Plus size={28} strokeWidth={2.6} aria-hidden />
        </button>
      </div>
      <RegisterSheet sheet={sheet} />
    </div>
  )
}

function RegisterSheet({ sheet }: { sheet: React.RefObject<HTMLDialogElement | null> }) {
  const navigate = useNavigate()
  const fling = useFling(sheet, 1, () => sheet.current?.close())
  const training = useLiveQuery(() => activeSession().then((s) => !!s)) ?? false
  const favs = useLiveQuery(listFavorites, []) ?? []
  const close = () => sheet.current?.close()
  const logNow = async (f: Favorite) => {
    if (!sheet.current?.open) return // un doble toque mientras se cierra no la registra dos veces
    close()
    try {
      const items = await logFavorite(f)
      toast(`${f.name} en ${mealLabel(items[0].mealType).toLowerCase()}`, () => db.mealItems.bulkDelete(items.map((i) => i.id)))
    } catch {
      toast('No se pudo guardar. Inténtalo otra vez.')
    }
  }
  return (
    // Tocar fuera cierra: el clic en el fondo llega al propio <dialog>.
    <dialog ref={sheet} className="hoja" aria-labelledby="hoja-t" onClick={(e) => e.target === e.currentTarget && close()}>
      <div className="hoja-cab" {...fling}>
        <h2 id="hoja-t">Registrar</h2>
        <button className="icon-btn lleno" aria-label="Cerrar" onClick={close}>
          <X size={20} aria-hidden />
        </button>
      </div>
      <div className="acciones">
        <label>
          <input
            type="file"
            accept="image/*"
            capture="environment"
            onChange={(e) => {
              const f = e.target.files?.[0]
              e.target.value = ''
              if (!f) return
              handPhoto(f)
              close()
              navigate('/nutricion/agregar?modo=foto')
            }}
          />
          <i>
            <Camera aria-hidden />
          </i>
          Foto
        </label>
        <label>
          <input
            type="file"
            accept="image/*"
            onChange={async (e) => {
              const f = e.target.files?.[0]
              e.target.value = ''
              if (!f) return
              const d = await photoDate(f)
              handPhoto(f)
              close()
              navigate(`/nutricion/agregar?modo=foto${d ? `&fecha=${localDate(d)}&comida=${mealByHour(d.getHours())}&hora=${toHHMM(d.getHours() * 60 + d.getMinutes())}` : ''}`)
            }}
          />
          <i>
            <Images aria-hidden />
          </i>
          Galería
        </label>
        <Link to="/nutricion/agregar?modo=codigo" onClick={close}>
          <i>
            <ScanBarcode aria-hidden />
          </i>
          Código
        </Link>
        <Link to="/nutricion/agregar?modo=texto" onClick={close}>
          <i>
            <MessageSquareText aria-hidden />
          </i>
          Describir
        </Link>
        <Link to="/nutricion/agregar?modo=buscar" onClick={close}>
          <i>
            <Search aria-hidden />
          </i>
          Buscar
        </Link>
        <button onClick={() => (void drinkWater(localDate()), close())}>
          <i>
            <GlassWater aria-hidden />
          </i>
          Agua
        </button>
        <Link to={training ? '/entrenar/sesion' : '/entrenar'} onClick={close}>
          <i>
            <Dumbbell aria-hidden />
          </i>
          Entreno
        </Link>
        <Link to="/progreso" onClick={close}>
          <i>
            <Scale aria-hidden />
          </i>
          Peso
        </Link>
        <Link to={`/agenda/evento/nuevo?fecha=${localDate()}`} onClick={close}>
          <i>
            <CalendarPlus aria-hidden />
          </i>
          Evento
        </Link>
      </div>
      {favs.length > 0 && (
        <section className="favoritas" aria-label="Favoritas">
          <h3>Favoritas</h3>
          <ul className="list">
            {favs.map((f) => (
              <li key={f.id}>
                <button className="list-row pick" onClick={() => void logNow(f)} aria-label={`Registrar ${f.name} ahora`} aria-describedby={f.id}>
                  <FavoriteText fav={f} />
                  <span className="icon-btn lleno" aria-hidden>
                    <Plus size={20} />
                  </span>
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}
    </dialog>
  )
}

function MiniSession() {
  const s = useLiveQuery(() => activeSession())
  const resting = !!s?.restEndAt
  const now = useNow(resting)
  const sound = useLiveQuery(() => prefs.get('prefs').then((p) => p?.sound), [])
  useRestBell(s?.restEndAt ?? null, now, sound)
  if (!s) return null
  const item = s.items.find((i) => i.workSets.some((w) => !w.completedAt)) ?? s.items.at(-1)
  const sets = s.items.flatMap((i) => i.workSets)
  const left = s.restPausedMs != null ? Math.ceil(s.restPausedMs / 1000) : s.restEndAt ? restRemaining(s.restEndAt, now) : 0
  return (
    <Link to="/entrenar/sesion" className="mini" style={{ '--r': left && item ? Math.min(1, left / item.restSec) : 0 } as CSSProperties} aria-label={`Volver a la sesión: ${item?.name ?? s.name}`}>
      {item && <ExerciseThumb id={item.exerciseId} size={44} />}
      <span>
        <b>{item?.name ?? s.name}</b>
        <span className="small">
          {leftOpen(s, now) ? 'Quedó abierto. ' : ''}
          {sets.filter((w) => w.completedAt).length} de {sets.length} series
        </span>
      </span>
      {left ? <b className="ancho">{clock(left)}</b> : <b>{leftOpen(s, now) ? 'Cerrar' : 'Volver'}</b>}
    </Link>
  )
}
