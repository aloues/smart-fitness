import type { ReactNode } from 'react'
import { VERSIONS } from '../../data/consent'
import { RESPONSABLE as R } from './responsable'

export type LegalId = 'terminos' | 'privacidad' | 'cookies' | 'reembolsos'
/** Lo que se acepta toma su versión de VERSIONS; cookies y reembolsos son informativos. */
export const LEGAL: Record<LegalId, { title: string; version: string; body: () => ReactNode }> = {
  terminos: { title: 'Términos y condiciones', version: VERSIONS.terminos, body: Terminos },
  privacidad: { title: 'Política de privacidad', version: VERSIONS.privacidad, body: Privacidad },
  cookies: { title: 'Cookies y almacenamiento', version: '2026-12-11', body: Cookies },
  reembolsos: { title: 'Política de reembolso', version: '2026-12-11', body: Reembolsos },
}

const Contacto = () => (
  <p>
    <b>{R.nombre}</b>
    <br />
    {R.domicilio}
    <br />
    {R.correo}
  </p>
)

function Terminos() {
  return (
    <>
      <p>Smart Fitness es una aplicación web personal para anotar comidas, entrenamientos, peso y agenda. Al aceptar estos términos haces un acuerdo con la persona responsable de la app:</p>
      <Contacto />
      <h3>Quién puede usarla</h3>
      <p>Personas mayores de 18 años. Cada cuenta es de una sola persona: no compartas tu contraseña.</p>
      <h3>No es un servicio médico</h3>
      <p>
        Las metas, el plan de comidas, las cargas sugeridas y la revisión semanal son estimaciones generales hechas con fórmulas conocidas y con lo que tú anotas. No son un diagnóstico, una dieta ni una
        prescripción. Consulta a un profesional de salud antes de empezar si estás embarazada, tienes una enfermedad, una lesión o un trastorno de la alimentación, o tomas medicación. Si sientes dolor,
        mareo o falta de aire, detente y busca atención.
      </p>
      <h3>Alergias y datos de alimentos</h3>
      <p>
        Los valores de los alimentos vienen de tablas de referencia, de Open Food Facts (que llena el público), de lo que tú escribes o de la inteligencia artificial, y pueden tener errores. La app no
        detecta alérgenos. Si tienes una alergia, guíate siempre por el envase.
      </p>
      <h3>Inteligencia artificial</h3>
      <p>
        Es opcional. Cuando la usas, un sistema automático propone alimentos y cantidades a partir de tu foto o tu texto. Puede equivocarse: nada se guarda hasta que tú lo revisas y confirmas, y siempre
        puedes anotar a mano.
      </p>
      <h3>Tu contenido y el nuestro</h3>
      <p>Lo que registras es tuyo. Puedes descargarlo o borrarlo cuando quieras. El diseño y los textos de la app son del responsable; los componentes de otros autores conservan <a href="licencias/programas.txt">sus licencias</a>, igual que <a href="licencias/ejercicios.txt">los dibujos de los ejercicios</a>, <a href="licencias/archivo-OFL.txt">la letra</a> y <a href="licencias/lector-de-codigos.txt">el lector de códigos</a>.</p>
      <h3>Uso correcto</h3>
      <p>No intentes entrar a datos de otras personas, saturar el servicio ni subir contenido ilegal o imágenes de otras personas sin su permiso. Si pasa, se puede suspender la cuenta, avisándote el motivo.</p>
      <h3>Disponibilidad</h3>
      <p>
        La app es gratuita y funciona con servicios gratuitos de terceros. Puede interrumpirse, cambiar o terminar. Si fuera a cerrar, se avisará en la app con al menos 30 días para que descargues tus
        datos, salvo que una causa ajena lo impida. Te recomendamos descargar una copia de vez en cuando desde Ajustes.
      </p>
      <h3>Responsabilidad</h3>
      <p>Nada en estos términos limita los derechos que la ley peruana te da como consumidor o como titular de datos personales, ni la responsabilidad por dolo o culpa inexcusable.</p>
      <h3>Precio</h3>
      <p>Usar Smart Fitness no cuesta nada y la app no cobra ni pide datos de pago. Más detalle en la política de reembolso.</p>
      <h3>Cambios</h3>
      <p>Si cambian estos términos, la app te mostrará la versión nueva y te pedirá aceptarla antes de seguir. Si no la aceptas, puedes descargar tus datos y borrar tu cuenta.</p>
      <h3>Ley aplicable</h3>
      <p>Se aplican las leyes del Perú. Ante un desacuerdo, escríbenos primero; si no se resuelve, puedes acudir a la autoridad o al juez competente de tu domicilio.</p>
    </>
  )
}

function Privacidad() {
  return (
    <>
      <p>Esta política explica qué datos tuyos usa Smart Fitness, para qué, quién los recibe y cómo los controlas, según la Ley 29733 de Protección de Datos Personales y su reglamento (DS 016-2024-JUS).</p>
      <h3>Responsable</h3>
      <Contacto />
      <p>
        Tus datos forman el banco de datos «Usuarios de Smart Fitness»
        {R.bancoDeDatos ? `, inscrito en el Registro Nacional de Protección de Datos Personales con el código ${R.bancoDeDatos}.` : '. Su inscripción en el Registro Nacional de Protección de Datos Personales todavía no está hecha; aquí aparecerá el código cuando la tenga.'}
      </p>
      <h3>Qué datos usamos y para qué</h3>
      <ul>
        <li>
          <b>Correo y contraseña</b>, solo si creas una cuenta: para entrar y respaldar tus datos. La contraseña se guarda cifrada y nadie puede leerla. Si entras con Google no hay contraseña: recibimos tu correo, tu nombre y tu foto de perfil.
        </li>
        <li>
          <b>Objetivo, edad, estatura, peso, variante de la fórmula y actividad:</b> para calcular tus metas. Puedes omitir el cuestionario y ponerlas a mano.
        </li>
        <li>
          <b>Comidas, agua, peso, cintura, entrenamientos y las notas que escribas en un ejercicio:</b> para mostrarte tu diario y tu progreso.
        </li>
        <li>
          <b>Eventos de tu agenda:</b> para organizar tu día.
        </li>
        <li>
          <b>Dirección de avisos de tu teléfono y tus próximos avisos</b> (hora y título), solo si los activas: para avisarte con la app cerrada.
        </li>
        <li>
          <b>Fotos o textos que mandas a la inteligencia artificial</b>, solo si das un permiso aparte: para reconocer alimentos o leer una etiqueta.
        </li>
        <li>
          <b>Registro de tus aceptaciones</b> (documento, versión, fecha y cómo aceptaste) y, si usas la inteligencia artificial, cuántos análisis hiciste por día.
        </li>
      </ul>
      <p>
        Tu peso, tus medidas, lo que comes y cómo entrenas pueden revelar tu estado de salud, así que los tratamos como <b>datos sensibles</b>. Por eso pedimos tu aceptación expresa. No vendemos datos, no
        mostramos publicidad, no usamos analítica y no hacemos perfiles para terceros.
      </p>
      <h3>¿Es obligatorio?</h3>
      <p>
        No. Puedes usar la app sin cuenta: en ese caso tus datos se quedan en tu dispositivo y no llegan a nosotros. Si no das un dato, solo dejan de funcionar las pantallas que lo necesitan. Sin aceptar
        esta política no se puede usar la app, porque toda ella consiste en guardar estos registros.
      </p>
      <h3>Quién los recibe y en qué país</h3>
      <ul>
        <li>
          <b>Supabase, Inc.</b> (Estados Unidos) guarda la cuenta y el respaldo, en servidores de São Paulo, Brasil.
        </li>
        <li>
          <b>Google LLC</b> (Estados Unidos) recibe la foto reducida y sin ubicación, o el texto, solo con tu permiso de inteligencia artificial. Usamos su plan gratuito: Google puede usar ese contenido
          para mejorar sus productos y personas de Google pueden revisarlo. No incluyas personas, documentos, direcciones ni datos de salud.
        </li>
        <li>
          <b>Google LLC</b>, además, si eliges entrar con Google: se entera de que usas la app. Y si pulsas «Enviar a Google Calendar»: recibe el título y el horario de tu agenda en un calendario aparte. La app no lee tus otros calendarios ni usa ese permiso para nada más.
        </li>
        <li>
          <b>Quien tenga tu enlace de agenda</b>, solo si lo creas en Agenda, «Otros calendarios»: puede leer los títulos y horarios de tu agenda. Lo normal es dárselo a Google, Apple u Outlook. Al desactivarlo o borrar tu cuenta deja de funcionar, pero esos servicios pueden conservar lo que ya leyeron.
        </li>
        <li>
          <b>Apple, Google, Mozilla o Microsoft</b>, según tu teléfono, si activas los avisos: entregan el aviso, que va cifrado hasta tu teléfono.
        </li>
        <li>
          <b>Open Food Facts</b> (Francia) recibe el número del código de barras cuando buscas un producto.
        </li>
        <li>
          <b>GitHub, Inc.</b> (Estados Unidos) entrega los archivos de la página.
        </li>
      </ul>
      <p>Como en cualquier página web, estos servicios ven tu dirección IP al conectarte. Al aceptar, autorizas este envío al extranjero, que es necesario para que el servicio funcione. No hay más destinatarios, salvo orden de una autoridad competente.</p>
      <h3>Cuánto tiempo</h3>
      <p>
        Mientras tengas tu cuenta. Al borrarla, se eliminan de la base tus datos, tus aceptaciones y tu correo en el momento. Las fotos que analiza la inteligencia artificial no se guardan en Smart Fitness.
        Los registros técnicos de los proveedores se borran en los plazos de cada uno.
      </p>
      <h3>Tus derechos</h3>
      <ul>
        <li>
          <b>Ver y llevarte tus datos:</b> Ajustes, «Exportar (JSON)».
        </li>
        <li>
          <b>Corregirlos:</b> en cada pantalla donde los registraste.
        </li>
        <li>
          <b>Retirar el permiso de inteligencia artificial</b> o <b>borrar tu cuenta y todo lo guardado:</b> Ajustes, «Privacidad y documentos».
        </li>
        <li>
          <b>Oponerte, pedir información o cualquier otro reclamo:</b> escribe a {R.correo} indicando tu nombre y lo que pides. Es gratis. Respondemos en un máximo de 8 días hábiles si pides información, 20
          si pides acceso y 10 en los demás casos.
        </li>
      </ul>
      <p>Si no quedas conforme, puedes reclamar ante la Autoridad Nacional de Protección de Datos Personales, del Ministerio de Justicia y Derechos Humanos. Retirar un permiso no afecta lo que se hizo antes de retirarlo.</p>
      <h3>Cómo los cuidamos</h3>
      <p>
        La conexión va cifrada. Cada cuenta solo puede leer sus propias filas, y esa regla la aplica la base de datos. En tu dispositivo los datos quedan protegidos por su bloqueo de pantalla: en uno
        compartido, cierra sesión al terminar. Si ocurriera un incidente que te afecte, te avisaremos dentro de las 48 horas de conocerlo, junto con lo que hicimos al respecto.
      </p>
      <h3>Menores de edad</h3>
      <p>La app es para mayores de 18 años. Si descubres que un menor creó una cuenta, escríbenos y la borraremos.</p>
      <h3>Cambios</h3>
      <p>Si cambia esta política, la app te mostrará la versión nueva y te pedirá aceptarla.</p>
    </>
  )
}

function Cookies() {
  return (
    <>
      <p>
        <b>Smart Fitness no usa cookies</b> de publicidad, de analítica ni de seguimiento, y por eso no verás un aviso para elegirlas. Sí guarda información en tu navegador, porque sin eso no funcionaría:
      </p>
      <ul>
        <li>
          <b>Tus registros</b> (base de datos local): comidas, entrenamientos, peso, agenda, metas y preferencias. Permiten usar la app sin internet.
        </li>
        <li>
          <b>Tus fotos de progreso</b>, si añades alguna: se quedan en este dispositivo y no se envían a ningún sitio. Se borran al cerrar sesión.
        </li>
        <li>
          <b>Tu sesión</b>, si tienes cuenta: evita pedirte la contraseña cada vez.
        </li>
        <li>
          <b>Tus aceptaciones:</b> qué documento aceptaste, su versión, cuándo y cómo.
        </li>
        <li>
          <b>Estado de la app:</b> a qué cuenta pertenece este dispositivo, hasta dónde se sincronizó, si omitiste un paso inicial y si elegiste el tema claro u oscuro.
        </li>
        <li>
          <b>Copia de la propia app:</b> sus pantallas y su letra, para que abra sin conexión.
        </li>
      </ul>
      <h3>Cuánto dura y cómo borrarlo</h3>
      <p>
        Permanece hasta que cierras sesión, borras tu cuenta o borras los datos del sitio en la configuración de tu navegador. Si no tienes cuenta y los borras, se pierden: descarga antes una copia desde
        Ajustes. Algunos navegadores, como Safari, pueden borrarlos solos si pasas semanas sin abrir la app y no la instalaste en tu pantalla de inicio.
      </p>
      <p>Si un día se añadiera algo que no sea indispensable, te pediríamos permiso antes.</p>
    </>
  )
}

function Reembolsos() {
  return (
    <>
      <p>
        <b>Smart Fitness es gratis.</b> No vende productos ni suscripciones, no tiene compras dentro de la app y no pide tarjetas ni datos de pago. Como no hay cobros, no hay nada que reembolsar.
      </p>
      <h3>Si alguien te cobró</h3>
      <p>No fuimos nosotros. No pagues ni des datos de tu tarjeta, y avísanos a {R.correo} para advertir a los demás.</p>
      <h3>Si algún día hubiera algo de pago</h3>
      <p>
        Antes de cobrar, esta política cambiaría para decir el precio total, cómo cancelar, en cuánto tiempo y por qué medio se devuelve el dinero, y tendrías que aceptarlo. Nunca se cobrará algo que
        empezaste a usar gratis sin tu aceptación expresa. Tus derechos del Código de Protección y Defensa del Consumidor (Ley 29571) se mantienen siempre.
      </p>
    </>
  )
}
