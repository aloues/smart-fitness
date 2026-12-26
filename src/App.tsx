import { useLayoutEffect, useRef, useState, useSyncExternalStore } from 'react'
import { HashRouter, Link, Route, Routes, useLocation, useNavigationType } from 'react-router'
import { Today } from './features/Today'
import { Nutrition } from './features/Nutrition'
import { MyFoods } from './features/MyFoods'
import { AddFood } from './features/AddFood'
import { Settings } from './features/Settings'
import { Training } from './features/training/Training'
import { SessionScreen } from './features/training/Session'
import { Summary } from './features/training/Summary'
import { Program } from './features/training/Program'
import { Generate } from './features/training/Generate'
import { ImportWorkouts } from './features/training/ImportWorkouts'
import { RoutineEdit } from './features/training/RoutineEdit'
import { RoutineView } from './features/training/RoutineView'
import { ExerciseHistory, ExerciseLibrary } from './features/training/Exercises'
import { Agenda } from './features/agenda/Agenda'
import { EventForm } from './features/agenda/EventForm'
import { Back, TABS } from './components/Back'
import { Dock } from './components/Dock'
import { Guard, Splash } from './components/Guard'
import { Toast } from './components/Toast'
import { UpdateBanner } from './components/UpdateBanner'
import { Progress } from './features/Progress'
import { Photos } from './features/Photos'
import { Plan } from './features/Plan'
import { Onboarding, SKIP_KEY } from './features/Onboarding'
import { useLiveQuery } from 'dexie-react-hooks'
import { db } from './data/db'
import { AuthForm, NewAccount, NewPassword } from './features/Account'
import { ConsentGate, LegalPage } from './features/legal/Legal'
import { hasAccepted, useConsentLog } from './data/consent'
import { useSession } from './features/useSession'
import { cloud, endRecovery, onlyGoogle, onRecovery, OWNER, recoveryUid, wipeLocal } from './data/sync'

const AUTH_SKIP = 'sf-auth'

// Pantallas de una sola tarea: ocupan todo, sin pestañas.
const FOCUS = ['/nutricion/agregar', '/entrenar/sesion', '/entrenar/programa', '/entrenar/medida']
// Preguntas y formularios: traen su propia salida.
const OWN_BACK = /^\/(bienvenida|nutricion\/(agregar|alimentos)$|entrenar\/sesion$|agenda\/evento\/|entrenar\/rutina\/(nueva$|.+\/editar$))/

export default function App() {
  // Registro inicial solo si no hay perfil ni metas (los usuarios previos no lo ven) y no se omitió.
  const [skipped, setSkipped] = useState(() => localStorage.getItem(SKIP_KEY) === 'omitido')
  const [authSkipped, setAuthSkipped] = useState(() => localStorage.getItem(AUTH_SKIP) === 'omitido')
  const recovering = useSyncExternalStore(onRecovery, recoveryUid)
  const session = useSession()
  useConsentLog()
  const empty = useLiveQuery(async () => !(await db.profile.get('me')) && !(await db.goals.count()))
  if (empty === undefined || session === undefined) return <Splash />
  const needsOnboarding = empty && !skipped
  // Primero la cuenta (si la nube está configurada); quien ya tiene datos aquí no la ve forzada.
  const needsAuth = !!cloud && needsOnboarding && session === null && !authSkipped
  // Los datos locales son de la cuenta que los vinculó: nadie más los ve ni los sube.
  const owner = cloud ? localStorage.getItem(OWNER) : null
  const locked = !!owner && session?.user.id !== owner
  return (
    <HashRouter>
      {/* Siempre montado: registra el service worker desde la primera visita (también en bienvenida). */}
      <UpdateBanner />
      <Routes>
        <Route path="/legal/:doc" element={<LegalPage />} />
        <Route path="*" element={
      session && recovering === session.user.id ? (
        <main className="shell">
          <div className="onboarding">
            <h1>Elige una contraseña nueva</h1>
            <NewPassword uid={session.user.id} onDone={endRecovery} />
          </div>
        </main>
      ) : locked ? (
        <main className="shell">
          <div className="onboarding">
            <h1>Datos de otra cuenta</h1>
            {session ? (
              <>
                <p className="muted">Este dispositivo guarda los datos de otra cuenta. Cierra esta sesión, o borra esos datos de aquí (siguen en su nube) para usar la tuya.</p>
                <div className="actions">
                  <button className="btn" onClick={() => void cloud!.auth.signOut({ scope: 'local' })}>
                    Cerrar esta sesión
                  </button>
                  <button className="btn ghost" onClick={() => confirm('¿Borrar los datos de la otra cuenta de este dispositivo? Lo que no haya subido y sus fotos de progreso se pierden.') && void wipeLocal()}>
                    Borrar datos de aquí
                  </button>
                </div>
              </>
            ) : (
              <>
                <p className="muted">Inicia sesión con la cuenta de este dispositivo para ver sus datos.</p>
                <AuthForm />
              </>
            )}
          </div>
        </main>
      ) : needsAuth ? (
        <main className="shell">
          <div className="onboarding">
          <h1>Bienvenido a Smart Fitness</h1>
          <p className="muted">Crea tu cuenta para respaldar tus comidas, entrenos y progreso, y verlos en cualquier dispositivo.</p>
          <AuthForm onSkip={() => (localStorage.setItem(AUTH_SKIP, 'omitido'), setAuthSkipped(true))} />
          </div>
        </main>
      ) : !hasAccepted(session?.user.id) ? (
        <ConsentGate uid={session?.user.id} email={session?.user.email} google={onlyGoogle(session?.user)} />
      ) : needsOnboarding ? (
        <main className="shell">
          <NewAccount />
          <Onboarding onDone={() => setSkipped(localStorage.getItem(SKIP_KEY) === 'omitido')} />
        </main>
      ) : (
        <Screens />
      )
        } />
      </Routes>
    </HashRouter>
  )
}

function Screens() {
  const { pathname } = useLocation()
  const push = useNavigationType() === 'PUSH'
  const page = useRef<HTMLElement>(null)
  const focus = FOCUS.includes(pathname)
  // Con HashRouter el desplazamiento se queda donde estaba la pantalla anterior.
  useLayoutEffect(() => {
    document.documentElement.scrollTop = 0
    // Entrar en un detalle llega desde la derecha. Las pestañas cambian al instante y «atrás» no se anima: el gesto de iOS ya se mueve.
    // Sin startViewTransition: WebKit 27.2 se cierra al usarlo con la lista de ejercicios.
    if (!page.current?.animate || !push || TABS.includes(pathname) || FOCUS.includes(pathname) || matchMedia('(prefers-reduced-motion: reduce)').matches) return
    page.current.animate([{ opacity: 0, transform: 'translateX(28px)' }, { opacity: 1, transform: 'none' }], { duration: 280, easing: 'cubic-bezier(.23, 1, .32, 1)' })
    // Solo al cambiar de pantalla, no cuando cambia el tipo de navegación.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pathname])
  return (
    <div className={focus ? 'shell foco' : 'shell'}>
      <main ref={page}>
        {/* Por pantalla: si una falla, las pestañas siguen sirviendo para salir. */}
        {!TABS.includes(pathname) && !OWN_BACK.test(pathname) && <Back />}
        <Guard key={pathname}>
        <Routes>
          <Route path="/" element={<Today />} />
          <Route path="/nutricion" element={<Nutrition />} />
          <Route path="/nutricion/agregar" element={<AddFood />} />
          <Route path="/nutricion/alimentos" element={<MyFoods />} />
          <Route path="/entrenar" element={<Training />} />
          <Route path="/entrenar/sesion" element={<SessionScreen />} />
          <Route path="/entrenar/resumen/:id" element={<Summary />} />
          <Route path="/entrenar/rutina/nueva" element={<RoutineEdit />} />
          <Route path="/entrenar/rutina/:id" element={<RoutineView />} />
          <Route path="/entrenar/rutina/:id/editar" element={<RoutineEdit />} />
          <Route path="/entrenar/programa" element={<Program />} />
          <Route path="/entrenar/medida" element={<Generate />} />
          <Route path="/entrenar/importar" element={<ImportWorkouts />} />
          <Route path="/entrenar/ejercicios" element={<ExerciseLibrary />} />
          <Route path="/entrenar/ejercicio/:id" element={<ExerciseHistory />} />
          <Route path="/agenda" element={<Agenda />} />
          <Route path="/agenda/evento/:id" element={<EventForm />} />
          <Route path="/progreso" element={<Progress />} />
          <Route path="/progreso/fotos" element={<Photos />} />
          <Route path="/ajustes/:grupo?" element={<Settings />} />
          <Route path="/bienvenida" element={<Onboarding />} />
          <Route path="/plan" element={<Plan />} />
          <Route path="*" element={<p className="notice">Página no encontrada. <Link to="/">Ir a Hoy</Link></p>} />
        </Routes>
        </Guard>
      </main>
      <Toast />
      {!focus && <Dock />}
    </div>
  )
}
