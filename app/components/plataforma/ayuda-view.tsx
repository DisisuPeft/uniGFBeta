// Ayuda (reporte dic 2026, R19): preguntas frecuentes y contacto de soporte.
//
// El contacto se configura sin tocar el código, con variables de entorno del
// despliegue (se leen al compilar):
//   NEXT_PUBLIC_SOPORTE_CORREO    p. ej. capacitacion@empresa.com
//   NEXT_PUBLIC_SOPORTE_TELEFONO  p. ej. 55 1234 5678, ext. 100
//   NEXT_PUBLIC_SOPORTE_HORARIO   p. ej. Lunes a viernes, 9:00 a 18:00
// Mientras no estén definidas, la página indica acudir al área de
// Capacitación, sin inventar datos.

export const CONTACTO_SOPORTE = {
  correo: process.env.NEXT_PUBLIC_SOPORTE_CORREO?.trim() ?? "",
  telefono: process.env.NEXT_PUBLIC_SOPORTE_TELEFONO?.trim() ?? "",
  horario: process.env.NEXT_PUBLIC_SOPORTE_HORARIO?.trim() ?? "",
};

const PREGUNTAS: { pregunta: string; respuesta: string }[] = [
  {
    pregunta: "¿Cómo me inscribo a un curso?",
    respuesta:
      "En «Explorar más» o en «Cursos» elige el curso y pulsa «Inscribirme». Solo puedes inscribirte mientras la convocatoria del curso esté abierta; la campana de notificaciones te avisa cuando hay un curso disponible y cuando una convocatoria está por cerrar.",
  },
  {
    pregunta: "¿Cómo avanzo en un curso?",
    respuesta:
      "Abre cada tema, revisa su contenido y pulsa «Marcar como completado». Si el tema tiene un video, el botón se habilita cuando termina el video.",
  },
  {
    pregunta: "¿Qué pasa si fallo una evaluación?",
    respuesta:
      "Cada evaluación tiene un número de intentos, que se muestra en la propia evaluación. Mientras te queden intentos, puedes presentarla de nuevo con «Reintentar».",
  },
  {
    pregunta: "¿Las preguntas de verdadero o falso dentro de un tema cuentan para mi calificación?",
    respuesta:
      "No. Son de práctica: al responder ves si acertaste, la respuesta correcta y una explicación, y puedes volver a intentarlo. Tus respuestas quedan registradas, pero la calificación del curso sale de sus evaluaciones.",
  },
  {
    pregunta: "¿Qué avisos recibo en la campana?",
    respuesta:
      "Cursos disponibles para ti, convocatorias por cerrar de los cursos en los que estás inscrito, cursos completados y resultados de tus evaluaciones. «Marcar todo como leído» quita el contador.",
  },
  {
    pregunta: "¿Cómo corrijo mis datos personales?",
    respuesta:
      "Tus datos se consultan en «Ver perfil», en el menú de tu nombre (arriba a la derecha). No se editan desde la plataforma: pide la corrección al área de Capacitación.",
  },
];

export default function AyudaView() {
  const { correo, telefono, horario } = CONTACTO_SOPORTE;
  const hayContacto = !!(correo || telefono);

  return (
    <div className="max-w-3xl mx-auto p-4 sm:p-8">
      <h1 className="text-2xl font-bold text-[#1c2634]">Ayuda</h1>
      <p className="mt-1 text-sm text-gray-600">Respuestas a las dudas más comunes sobre la plataforma.</p>

      <section aria-labelledby="ayuda-faq" className="mt-8">
        <h2 id="ayuda-faq" className="text-base font-semibold text-[#1c2634]">
          Preguntas frecuentes
        </h2>
        <div className="mt-3 divide-y divide-gray-100 rounded-xl border border-gray-200 bg-white">
          {PREGUNTAS.map(({ pregunta, respuesta }) => (
            <details key={pregunta} className="group px-5 py-3">
              <summary className="cursor-pointer list-none text-sm font-medium text-[#1c2634] flex items-center justify-between gap-3 min-h-8">
                {pregunta}
                <span aria-hidden className="text-gray-500 transition-transform group-open:rotate-45 text-lg leading-none">
                  +
                </span>
              </summary>
              <p className="mt-2 text-sm text-gray-700 leading-relaxed">{respuesta}</p>
            </details>
          ))}
        </div>
      </section>

      <section aria-labelledby="ayuda-contacto" className="mt-8 rounded-xl border border-gray-200 bg-white p-5">
        <h2 id="ayuda-contacto" className="text-base font-semibold text-[#1c2634]">
          ¿Necesitas más ayuda?
        </h2>
        {hayContacto ? (
          <dl className="mt-3 space-y-2 text-sm">
            {correo && (
              <div className="flex gap-2">
                <dt className="font-medium text-gray-600">Correo:</dt>
                <dd>
                  <a href={`mailto:${correo}`} className="text-[#0056D2] underline">
                    {correo}
                  </a>
                </dd>
              </div>
            )}
            {telefono && (
              <div className="flex gap-2">
                <dt className="font-medium text-gray-600">Teléfono:</dt>
                <dd>
                  <a href={`tel:${telefono.replace(/[^\d+]/g, "")}`} className="text-[#0056D2] underline">
                    {telefono}
                  </a>
                </dd>
              </div>
            )}
            {horario && (
              <div className="flex gap-2">
                <dt className="font-medium text-gray-600">Horario:</dt>
                <dd className="text-gray-700">{horario}</dd>
              </div>
            )}
          </dl>
        ) : (
          <p className="mt-2 text-sm text-gray-700">
            Comunícate con el área de Capacitación de tu empresa.
          </p>
        )}
      </section>
    </div>
  );
}
