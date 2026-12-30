// Ayuda: preguntas frecuentes y contacto de soporte.
//
// El contacto puede configurarse mediante variables de entorno:
//   NEXT_PUBLIC_SOPORTE_CORREO
//   NEXT_PUBLIC_SOPORTE_TELEFONO
//   NEXT_PUBLIC_SOPORTE_HORARIO

export const CONTACTO_SOPORTE = {
  correo:
    process.env.NEXT_PUBLIC_SOPORTE_CORREO?.trim() ||
    "atencion.academy@gfarrera.com",

  telefono:
    process.env.NEXT_PUBLIC_SOPORTE_TELEFONO?.trim() ||
    "961 236 7379",

  horario:
    process.env.NEXT_PUBLIC_SOPORTE_HORARIO?.trim() || "",
};

const PREGUNTAS: {
  categoria: string;
  preguntas: {
    pregunta: string;
    respuesta: string;
  }[];
}[] = [
  {
    categoria: "Acceso",
    preguntas: [
      {
        pregunta: "1. ¿Cómo ingreso por primera vez?",
        respuesta:
          "Escribe tu número de empleado y la contraseña que recibiste por correo. Si acabas de integrarte a Grupo Farrera, tendrás acceso una vez que cuentes con número de empleado.",
      },
      {
        pregunta:
          "2. ¿Qué hago si no puedo entrar o no recuerdo mi contraseña?",
        respuesta:
          "Revisa que tu número de empleado esté completo y que la contraseña no tenga espacios. Respeta mayúsculas y minúsculas. Si aún no puedes entrar, pide ayuda por cualquier canal de apoyo.",
      },
    ],
  },
  {
    categoria: "Cursos",
    preguntas: [
      {
        pregunta: "3. ¿Cómo me inscribo a un curso?",
        respuesta:
          "Elige la capacitación que te interese en “Explorar más” o en “Cursos” y presiona el botón “Inscribirme”. La campana de notificaciones te avisa cuando hay un programa disponible y cuando una convocatoria está por cerrar.",
      },
      {
        pregunta: "4. ¿Cómo avanzo en un programa?",
        respuesta:
          "Abre cada tema, revisa su contenido y presiona “Marcar como completado”. Si incluye un video, el botón se activa cuando este termina. Consulta tu avance en “Tu progreso”.",
      },
      {
        pregunta: "5. ¿Por qué no puedo pasar al siguiente tema?",
        respuesta:
          "Revisa primero que el tema actual esté marcado como completado. Si el botón para marcarlo no está activo, reproduce el video hasta el final. Si aún no puedes avanzar, pide ayuda por cualquier canal de apoyo.",
      },
      {
        pregunta:
          "6. ¿Puedo pausar una capacitación y continuar otro día?",
        respuesta:
          "Sí. Los temas que marcaste como completados quedan guardados y puedes retomar el programa más adelante. Antes de salir, termina el tema en el que te encuentras y márcalo como completado.",
      },
    ],
  },
  {
    categoria: "Evaluaciones",
    preguntas: [
      {
        pregunta: "7. ¿Qué pasa si no apruebo una evaluación?",
        respuesta:
          "Mientras te queden intentos, puedes presentarla de nuevo con el botón “Reintentar”. El número de intentos aparece en el propio examen y la calificación mínima aprobatoria es 8.",
      },
      {
        pregunta: "8. ¿Cómo sé que terminé un curso?",
        respuesta:
          "Una capacitación queda concluida cuando completas todos los temas y apruebas las evaluaciones.",
      },
    ],
  },
  {
    categoria: "Tu cuenta",
    preguntas: [
      {
        pregunta: "9. ¿Qué avisos recibo en la campana?",
        respuesta:
          "Te avisa sobre los cursos disponibles para ti, las convocatorias por cerrar de los programas en los que te inscribiste y las capacitaciones que completaste. Para quitar el contador, elige “Marcar todo como leído”.",
      },
      {
        pregunta: "10. ¿Cómo actualizo mis datos personales?",
        respuesta:
          "Presiona tu nombre, en la parte superior derecha, y entra a “Ver perfil” para consultar tus datos. No es posible editarlos desde la plataforma. Si encuentras un error, pide ayuda por cualquier canal de apoyo.",
      },
    ],
  },
];

export default function AyudaView() {
  const { correo, telefono, horario } = CONTACTO_SOPORTE;

  return (
    <div className="max-w-3xl mx-auto p-4 sm:p-8">
      {/* Encabezado */}
      <h1 className="text-2xl font-bold text-[#1c2634]">
        Ayuda
      </h1>

      <p className="mt-1 text-sm text-gray-600">
        Respuestas a las dudas más comunes sobre la plataforma.
      </p>

      {/* Preguntas frecuentes */}
      <section aria-labelledby="ayuda-faq" className="mt-8">
        <h2
          id="ayuda-faq"
          className="text-base font-semibold text-[#1c2634]"
        >
          Preguntas frecuentes
        </h2>

        <div className="mt-4 space-y-6">
          {PREGUNTAS.map(({ categoria, preguntas }) => (
            <div key={categoria}>
              {/* Categoría */}
              <h3 className="mb-2 text-sm font-semibold text-[#1c2634]">
                {categoria}
              </h3>

              {/* Preguntas de la categoría */}
              <div className="divide-y divide-gray-100 rounded-xl border border-gray-200 bg-white">
                {preguntas.map(({ pregunta, respuesta }) => (
                  <details
                    key={pregunta}
                    className="group px-5 py-3"
                  >
                    <summary className="cursor-pointer list-none text-sm font-medium text-[#1c2634] flex items-center justify-between gap-3 min-h-8">
                      {pregunta}

                      <span
                        aria-hidden
                        className="text-gray-500 transition-transform group-open:rotate-45 text-lg leading-none"
                      >
                        +
                      </span>
                    </summary>

                    <p className="mt-2 text-sm text-gray-700 leading-relaxed">
                      {respuesta}
                    </p>
                  </details>
                ))}
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* Contacto de soporte */}
      <section
        aria-labelledby="ayuda-contacto"
        className="mt-8 rounded-xl border border-gray-200 bg-white p-5"
      >
        <h2
          id="ayuda-contacto"
          className="text-base font-semibold text-[#1c2634]"
        >
          ¿Necesitas más ayuda?
        </h2>

        <p className="mt-2 text-sm text-gray-700">
          Envía un correo o llama a nuestro equipo de soporte.
        </p>

        <dl className="mt-4 space-y-3 text-sm">
          {/* Correo */}
          <div className="flex items-center gap-2">
            <dt className="font-medium text-gray-600">
              Correo:
            </dt>

            <dd>
              <a
                href={`mailto:${correo}`}
                className="text-[#0056D2] hover:underline"
              >
                {correo}
              </a>
            </dd>
          </div>

          {/* Teléfono */}
          <div className="flex items-center gap-2">
            <dt className="font-medium text-gray-600">
              Teléfono:
            </dt>

            <dd>
              <a
                href={`tel:${telefono.replace(/[^\d+]/g, "")}`}
                className="text-[#0056D2] hover:underline"
              >
                {telefono}
              </a>
            </dd>
          </div>

          {/* Horario */}
          {horario && (
            <div className="flex items-center gap-2">
              <dt className="font-medium text-gray-600">
                Horario:
              </dt>

              <dd className="text-gray-700">
                {horario}
              </dd>
            </div>
          )}
        </dl>
      </section>
    </div>
  );
}