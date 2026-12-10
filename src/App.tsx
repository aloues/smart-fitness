import { HashRouter, Link, NavLink, Route, Routes } from 'react-router'
import { CalendarDays, Dumbbell, House, Settings as SettingsIcon, TrendingUp, Utensils } from 'lucide-react'
import { Today } from './features/Today'
import { Nutrition } from './features/Nutrition'
import { AddFood } from './features/AddFood'
import { Settings } from './features/Settings'
import { Training } from './features/training/Training'
import { SessionScreen } from './features/training/Session'
import { RoutineEdit } from './features/training/RoutineEdit'
import { ExerciseHistory, ExerciseLibrary } from './features/training/Exercises'
import { Agenda } from './features/agenda/Agenda'
import { EventForm } from './features/agenda/EventForm'
import { UpdateBanner } from './components/UpdateBanner'

const TABS = [
  { to: '/', label: 'Hoy', Icon: House },
  { to: '/nutricion', label: 'Nutrición', Icon: Utensils },
  { to: '/entrenar', label: 'Entrenar', Icon: Dumbbell },
  { to: '/agenda', label: 'Agenda', Icon: CalendarDays },
  { to: '/progreso', label: 'Progreso', Icon: TrendingUp },
]

// Pantallas aún no construidas: se dicen como tales, sin botones ficticios.
const Pending = ({ title }: { title: string }) => (
  <>
    <header className="page-head">
      <h1>{title}</h1>
    </header>
    <p className="notice">Esta sección todavía no está construida. Está en el plan (docs/STATUS.md).</p>
  </>
)

export default function App() {
  return (
    <HashRouter>
      <div className="shell">
        <Link to="/ajustes" className="icon-btn settings" aria-label="Ajustes">
          <SettingsIcon aria-hidden />
        </Link>
        <main>
          <UpdateBanner />
          <Routes>
            <Route path="/" element={<Today />} />
            <Route path="/nutricion" element={<Nutrition />} />
            <Route path="/nutricion/agregar" element={<AddFood />} />
            <Route path="/entrenar" element={<Training />} />
            <Route path="/entrenar/sesion" element={<SessionScreen />} />
            <Route path="/entrenar/rutina/:id" element={<RoutineEdit />} />
            <Route path="/entrenar/ejercicios" element={<ExerciseLibrary />} />
            <Route path="/entrenar/ejercicio/:id" element={<ExerciseHistory />} />
            <Route path="/agenda" element={<Agenda />} />
            <Route path="/agenda/evento/:id" element={<EventForm />} />
            <Route path="/progreso" element={<Pending title="Progreso" />} />
            <Route path="/ajustes" element={<Settings />} />
            <Route path="*" element={<p className="notice">Página no encontrada. <Link to="/">Ir a Hoy</Link></p>} />
          </Routes>
        </main>
        <nav className="tabs" aria-label="Principal">
          {TABS.map(({ to, label, Icon }) => (
            <NavLink key={to} to={to} end={to === '/'}>
              <Icon size={22} aria-hidden />
              <span>{label}</span>
            </NavLink>
          ))}
        </nav>
      </div>
    </HashRouter>
  )
}
