"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import Swal from "sweetalert2";

import {
  useGetTemaQuery,
  useGetBloquesQuery,
  useGetTemasQuery,
  useGetModulosQuery,
  useGetEvaluacionesQuery,
  useGetMisProgresosQuery,
  useMarcarTemaCompletadoMutation,
  useGetCursoPlataformaQuery,
  useResponderBloqueMutation,
} from "@/redux/features/capacitacion/plataformaApiSlice";

import BloqueRenderer, {
  type ResultadoQuiz,
} from "@/app/components/plataforma/bloque-renderer";

import {
  ArrowLeft,
  ChevronRight,
  ChevronUp,
  CheckCircle,
  Check,
  Play,
  Minus,
  TrendingUp,
} from "lucide-react";

export default function TemaClient({
  cursoId,
  temaId,
}: {
  cursoId: number;
  temaId: number;
}) {
   const router = useRouter();
  // ============================================================
  // ESTADOS
  // ============================================================

  const [videosTerminados, setVideosTerminados] =
  useState<number[]>([]);

  const [progresoMinimizado, setProgresoMinimizado] =
    useState(true);

  // Reiniciar la validación al cambiar de tema
  useEffect(() => {
    setVideosTerminados([]);
  }, [temaId]);

  // ============================================================
  // CONSULTAS
  // ============================================================

  const { data: curso } =
    useGetCursoPlataformaQuery(cursoId);

  const {
    data: tema,
    isLoading: loadingTema,
  } = useGetTemaQuery(temaId);

  const {
    data: bloquesData,
    isLoading: loadingBloques,
  } = useGetBloquesQuery({
    tema: temaId,
  });

  const {
    data: temasModuloData,
    isFetching: cargandoTemasModulo,
    isError: errorTemasModulo,
  } = useGetTemasQuery(
    { modulo: tema?.modulo ?? 0 },
    { skip: !tema?.modulo }
  );

  const { data: progresosData } =
    useGetMisProgresosQuery();

  const [
    marcarCompletado,
    { isLoading: marcando },
  ] = useMarcarTemaCompletadoMutation();

  const [responderBloque] =
    useResponderBloqueMutation();

  const bloques = bloquesData ?? [];

  // ============================================================
  // RESPONDER QUIZ
  // ============================================================

  async function responderQuiz(
    bloqueId: number,
    opcionId: number
  ): Promise<ResultadoQuiz> {

    const r = await responderBloque({
      bloque: bloqueId,
      opcion_seleccionada: opcionId,
    }).unwrap();

    const bloque = bloques.find(
      (b) => b.id === bloqueId
    );

    const correcta = bloque?.opciones?.find(
      (o) => o.id === r.opcion_correcta
    );

    return {
      correcta: r.es_correcta,
      respuestaCorrecta: correcta?.texto ?? null,
      explicacion: r.explicacion ?? "",
    };
  }

  // ============================================================
  // PROGRESO Y VALIDACIÓN
  // ============================================================

  const progresos = progresosData?.results ?? [];

  const completado = progresos.some(
    (p) => p.tema === temaId
  );

  const bloquesVideo = bloques.filter((b) => {
    const codigo =
      b.tipo_codigo?.toLowerCase().trim();

    return (
      codigo === "video" ||
      codigo === "texto-video"
    );
  });

  const hasVideo = bloquesVideo.length > 0;

  const videoEnded =
    bloquesVideo.every((b) =>
      videosTerminados.includes(b.id)
    );

  const canComplete =
    completado || !hasVideo || videoEnded;

  // ============================================================
  // NAVEGACIÓN ENTRE TEMAS
  // ============================================================

  const temasModulo = [...(temasModuloData ?? [])].sort((a, b) => a.orden - b.orden);

  const currentIndex = temasModulo.findIndex(
    (t) => t.id === temaId
  );

  const siguienteTema =
    currentIndex >= 0 &&
    currentIndex < temasModulo.length - 1
      ? temasModulo[currentIndex + 1]
      : null;

  const temaAnterior =
    currentIndex > 0
      ? temasModulo[currentIndex - 1]
      : null;

  // ============================================================
  // SIGUIENTE MÓDULO
  // ============================================================

  const {
    data: modulosData,
    isFetching: cargandoModulos,
    isError: errorModulos,
  } = useGetModulosQuery({
    curso: cursoId,
  });

  const modulos = [
    ...(modulosData ?? []),
  ].sort((a, b) => a.orden - b.orden);

  const moduloIndex = modulos.findIndex(
    (m) => m.id === tema?.modulo
  );

  const siguienteModulo =
    moduloIndex >= 0 &&
    moduloIndex < modulos.length - 1
      ? modulos[moduloIndex + 1]
      : null;

  // ============================================================
  // EVALUACIONES
  // ============================================================

  const {
      data: evalsModuloData,
      isFetching: cargandoEvalsModulo,
      isError: errorEvalsModulo,
    } = useGetEvaluacionesQuery(
      { modulo: tema?.modulo ?? 0 },
      { skip: !tema?.modulo }
    );

  const evalsModulo =
    evalsModuloData ?? [];

  const {
    data: temasSiguienteModuloData,
    isFetching: cargandoSiguienteModulo,
    isError: errorSiguienteModulo,
  } = useGetTemasQuery(
    { modulo: siguienteModulo?.id ?? 0 },
    { skip: !siguienteModulo }
  );

  const primerTemaSiguienteModulo = [
    ...(temasSiguienteModuloData ?? []),
  ].sort(
    (a, b) => a.orden - b.orden
  )[0];

  const {
    data: evalsCursoData,
    isFetching: cargandoEvalsCurso,
    isError: errorEvalsCurso,
  } = useGetEvaluacionesQuery({
    curso: cursoId,
  });

  const evalsCurso =
    evalsCursoData ?? [];

  // ============================================================
  // DETERMINAR SIGUIENTE PASO
  // ============================================================

  const siguientePaso = siguienteTema
    ? {
        tipo: "tema" as const,
        id: siguienteTema.id,
        label: "Siguiente tema",
      }
    : evalsModulo.length > 0
      ? {
          tipo: "evaluacion" as const,
          id: evalsModulo[0].id,
          label: "Ir a la evaluación del módulo",
        }
      : primerTemaSiguienteModulo
        ? {
            tipo: "tema" as const,
            id: primerTemaSiguienteModulo.id,
            label: "Siguiente módulo",
          }
        : evalsCurso.length > 0
          ? {
              tipo: "evaluacion" as const,
              id: evalsCurso[0].id,
              label: "Ir a la evaluación final",
            }
          : {
              tipo: "resumen" as const,
            };

  // ============================================================
  // PROGRESO GLOBAL DEL CURSO
  // ============================================================

    const errorNavegacion =
  errorTemasModulo ||
  errorModulos ||
  errorEvalsModulo ||
  errorEvalsCurso ||
  errorSiguienteModulo;

const navegacionCargando =
  !errorNavegacion &&
  (
    !tema?.modulo ||
    !temasModuloData ||
    !modulosData ||
    !evalsModuloData ||
    !evalsCursoData ||
    cargandoTemasModulo ||
    cargandoModulos ||
    cargandoEvalsModulo ||
    cargandoEvalsCurso ||
    cargandoSiguienteModulo ||
    currentIndex === -1 ||
    Boolean(
      siguienteModulo &&
      !temasSiguienteModuloData
    )
  );
    
  const totalTemas =
    curso?.progreso?.total ?? 0;

  const temasCompletados =
    curso?.progreso?.completados ?? 0;

  const progresoPorcentaje =
    curso?.progreso?.porcentaje ?? 0;

  const porcentajeSeguro = Math.min(
    100,
    Math.max(0, progresoPorcentaje)
  );



  // ============================================================
  // COMPLETAR TEMA
  // ============================================================

  const handleCompletar = async () => {
    if (
      completado ||
      marcando ||
      !canComplete
    ) {
      return;
    }

    if (errorNavegacion) {
      await Swal.fire({
        icon: "error",
        title: "No se pudo continuar",
        text: "No fue posible cargar la información del curso. Recarga la página e inténtalo nuevamente.",
        confirmButtonColor: "#0056D2",
      });

      return;
    }

    if (navegacionCargando) {
      return;
    }

    try {
      // Guardar el progreso del tema.
      await marcarCompletado({
        tema: temaId,
        curso: cursoId,
      }).unwrap();

      // Si existe otro tema, avanzar directamente.
      if (siguienteTema) {
        router.push(
          `/plataforma/curso/${cursoId}/tema/${siguienteTema.id}`
        );

        return;
      }

      // Terminó el último tema del módulo.
      await Swal.fire({
        icon: "success",
        title: "¡Felicidades!",
        text: "Muchas gracias por completar las actividades del módulo.",
        confirmButtonText: "Continuar",
        confirmButtonColor: "#0056D2",
        allowOutsideClick: false,
        allowEscapeKey: false,
      });

      // Ir a la evaluación del módulo.
      if (evalsModulo.length > 0) {
        router.push(
          `/plataforma/curso/${cursoId}/evaluacion/${evalsModulo[0].id}`
        );

        return;
      }

      // Ir al primer tema del siguiente módulo.
      if (primerTemaSiguienteModulo) {
        router.push(
          `/plataforma/curso/${cursoId}/tema/${primerTemaSiguienteModulo.id}`
        );

        return;
      }

      // Ir a la evaluación final del curso.
      if (evalsCurso.length > 0) {
        router.push(
          `/plataforma/curso/${cursoId}/evaluacion/${evalsCurso[0].id}`
        );

        return;
      }

      // Regresar al resumen del curso.
      router.push(
        `/plataforma/curso/${cursoId}`
      );

    } catch (error) {
      console.error(
        "Error al completar el tema:",
        error
      );

      await Swal.fire({
        icon: "error",
        title: "No se pudo completar el tema",
        text: "Ocurrió un error. Inténtalo nuevamente.",
        confirmButtonColor: "#0056D2",
      });
    }
  };

  // ============================================================
  // LOADING
  // ============================================================

  if (loadingTema || loadingBloques) {
    return (
      <div className="flex justify-center items-center min-h-[400px]">

        <div
          className="
            w-8 h-8
            border-4 border-[#0056D2]
            border-t-transparent
            rounded-full animate-spin
          "
        />

      </div>
    );
  }

  // ============================================================
  // RENDER
  // ============================================================

  return (
    <div className="w-full max-w-[1600px] mx-auto px-4 sm:px-6 lg:px-6 py-8">

      <div
        className="
          flex flex-col lg:flex-row
          gap-5 lg:gap-6
          items-start
        "
      >

        {/* =====================================================
            SIDEBAR IZQUIERDO
            CONTENIDO DEL TEMA
        ====================================================== */}

        <aside
          className="
            w-full lg:w-[240px]
            flex-shrink-0
            lg:sticky lg:top-6
          "
        >

          <div
            className="
              bg-white
              border border-slate-200/70
              rounded-xl
              p-3
              shadow-sm
            "
          >

            <div className="px-2 mb-3">

              <h3
                className="
                  text-[14px]
                  font-bold text-slate-900
                "
              >
                Contenido del tema
              </h3>

              <p
                className="
                  mt-1 text-[11px]
                  text-slate-400
                "
              >
                Navegación del módulo
              </p>

            </div>

            {/* LISTA DE TEMAS */}

            <div
              className="
                space-y-1
                max-h-[320px]
                lg:max-h-[calc(100vh-150px)]
                overflow-y-auto
                pr-1
              "
            >

              {temasModulo.map((t) => {

                const isActive =
                  t.id === temaId;

                const isCompleted =
                  progresos.some(
                    (p) => p.tema === t.id
                  );

                return (
                  <Link
                    key={t.id}
                    href={`/plataforma/curso/${cursoId}/tema/${t.id}`}
                    aria-current={
                      isActive ? "page" : undefined
                    }
                    className={`
                      flex items-center
                      gap-2.5
                      px-2.5 py-2
                      rounded-lg
                      transition-colors
                      ${
                        isActive
                          ? "bg-[#f0f4ff]"
                          : "hover:bg-slate-50"
                      }
                    `}
                  >

                    {/* ESTADO DEL TEMA */}

                    {isCompleted ? (

                      <div
                        className="
                          w-5 h-5
                          rounded-full
                          bg-emerald-500
                          flex items-center justify-center
                          flex-shrink-0
                        "
                      >
                        <Check
                          className="
                            w-3.5 h-3.5
                            text-white
                          "
                        />
                      </div>

                    ) : isActive ? (

                      <div
                        className="
                          w-5 h-5
                          rounded-full
                          bg-[#0056D2]
                          flex items-center justify-center
                          flex-shrink-0
                        "
                      >
                        <Play
                          className="
                            w-3 h-3
                            text-white ml-0.5
                          "
                        />
                      </div>

                    ) : (

                      <div
                        className="
                          w-5 h-5
                          rounded-full
                          border-2 border-slate-200
                          flex-shrink-0
                        "
                      />

                    )}

                    {/* TÍTULO */}

                    <span
                      className={`
                        text-[13px]
                        font-medium
                        line-clamp-2
                        ${
                          isActive
                            ? "text-[#0056D2]"
                            : isCompleted
                              ? "text-slate-700"
                              : "text-slate-500"
                        }
                      `}
                    >
                      {t.titulo}
                    </span>

                  </Link>
                );
              })}

            </div>

          </div>

        </aside>

        {/* =====================================================
            CONTENIDO PRINCIPAL
        ====================================================== */}

        <main className="flex-1 min-w-0 w-full">

          <div
            className="
              bg-white
              border border-slate-200/60
              rounded-2xl
              p-6 sm:p-10 lg:p-12
              shadow-sm
            "
          >

            {/* ENCABEZADO DEL TEMA */}

            <div className="mb-8">

              {tema?.tipo_nombre && (

                <span
                  className="
                    inline-block
                    text-[13px]
                    font-bold
                    text-[#0056D2]
                    tracking-widest
                    uppercase
                    mb-3
                  "
                >

                  {tema.tipo_nombre}

                  {tema.duracion_estimada &&
                    ` - ${tema.duracion_estimada}`}

                </span>

              )}

              <h1
                className="
                  text-3xl lg:text-[40px]
                  font-extrabold
                  text-[#111827]
                  leading-tight
                  tracking-tight
                "
              >
                {tema?.titulo}
              </h1>

            </div>

            {/* =================================================
                BLOQUES DINÁMICOS
            ================================================== */}

            <div
              className="
                prose prose-slate
                max-w-none
                text-slate-600
                text-[16px]
                leading-relaxed
              "
            >

              {bloques.length === 0 ? (

                <p
                  className="
                    text-slate-400
                    py-12 text-center
                  "
                >
                  Este tema no tiene contenido aún.
                </p>

              ) : (

                bloques.map((bloque) => (

                  <BloqueRenderer
                    key={bloque.id}
                    bloque={bloque}
                    onVideoEnd={() =>
                      setVideosTerminados((prev) =>
                        prev.includes(bloque.id)
                          ? prev
                          : [...prev, bloque.id]
                      )
                    }
                    onResponderQuiz={responderQuiz}
                  />
                ))

              )}

            </div>

          </div>

          {/* ===================================================
              NAVEGACIÓN Y ACCIONES FINALES
          ==================================================== */}

          <div
            className="
              mt-10 pt-8
              border-t border-slate-200/60
              flex flex-col sm:flex-row
              sm:items-center
              justify-between
              gap-6
              lg:pr-30
            "
          >

            {/* VOLVER AL CURSO */}

            <Link
              href={`/plataforma/curso/${cursoId}`}
              className="
                flex items-center gap-2
                text-[14px]
                text-slate-500
                hover:text-[#0056D2]
                font-semibold
                transition-colors
              "
            >

              <ArrowLeft className="w-4 h-4" />

              Volver al curso

            </Link>

            {/* SIGUIENTE PASO */}

            {completado ? (

            navegacionCargando ? (

              <div className="flex items-center gap-2 text-gray-500">
                <div className="
                  w-5 h-5
                  border-2 border-gray-400
                  border-t-transparent
                  rounded-full
                  animate-spin
                " />

                Cargando siguiente paso...
              </div>

            ) : errorNavegacion ? (

              <button
                onClick={() => router.refresh()}
                className="
                  flex items-center gap-2
                  px-6 py-3
                  bg-amber-50
                  text-amber-700
                  rounded-xl
                  font-bold
                  hover:bg-amber-100
                "
              >
                Reintentar cargar el siguiente paso
              </button>

            ) : siguientePaso.tipo === "resumen" ? (

                <Link
                  href={`/plataforma/curso/${cursoId}`}
                  className="
                    flex items-center gap-2
                    px-6 py-3
                    bg-emerald-50
                    text-emerald-700
                    text-[15px]
                    font-bold
                    rounded-xl
                    hover:bg-emerald-100
                    transition-colors
                  "
                >

                  Ver resumen del curso

                  <CheckCircle className="w-4 h-4" />

                </Link>

              ) : (

                <Link
                  href={
                    siguientePaso.tipo === "evaluacion"
                      ? `/plataforma/curso/${cursoId}/evaluacion/${siguientePaso.id}`
                      : `/plataforma/curso/${cursoId}/tema/${siguientePaso.id}`
                  }
                  className="
                    flex items-center gap-2
                    px-6 py-3
                    bg-[#0056D2]
                    text-white
                    text-[15px]
                    font-bold
                    rounded-xl
                    hover:bg-[#0047b3]
                    transition-all
                    shadow-[0_4px_12px_rgba(0,86,210,0.2)]
                  "
                >

                  {siguientePaso.label}

                  <ChevronRight className="w-4 h-4" />

                </Link>

              )

            ) : (

              <div
                className="
                  flex flex-col sm:flex-row
                  sm:items-center gap-4
                "
              >

                {/* COMPLETAR TEMA */}

                <button
                  onClick={handleCompletar}
                  disabled={
                    marcando ||
                    !canComplete ||
                    navegacionCargando
                  }
                  className="
                    inline-flex
                    justify-center items-center
                    gap-2
                    px-8 py-3.5
                    bg-[#0056D2]
                    text-white
                    text-[15px]
                    font-bold
                    rounded-xl
                    hover:bg-[#0047b3]
                    disabled:opacity-50
                    disabled:cursor-not-allowed
                    transition-all
                    shadow-[0_4px_12px_rgba(0,86,210,0.2)]
                  "
                >

                  {marcando ? (

                    <div
                      className="
                        w-5 h-5
                        border-2 border-white
                        border-t-transparent
                        rounded-full animate-spin
                      "
                    />

                  ) : (

                    <CheckCircle className="w-5 h-5" />

                  )}

                  Marcar como completado

                </button>

                {/* VALIDACIÓN DE VIDEO */}

                {hasVideo && !videoEnded && (

                  <p
                    className="
                      text-[14px]
                      text-amber-700
                      font-medium
                      bg-amber-50
                      border border-amber-100
                      px-4 py-2
                      rounded-xl
                    "
                  >
                    Termina el video para continuar
                  </p>

                )}

              </div>

            )}

          </div>

        </main>

      </div>

      {/* =======================================================
          WIDGET FLOTANTE DE PROGRESO
          ESQUINA INFERIOR DERECHA
      ======================================================== */}

      {progresoMinimizado ? (

        /* =====================================================
            VERSIÓN MINIMIZADA
        ====================================================== */

        <button
          type="button"
          onClick={() =>
            setProgresoMinimizado(false)
          }
          aria-label="Mostrar progreso"
          title="Mostrar progreso"
          className="
            fixed bottom-5 right-5 z-40
            flex items-center gap-2
            rounded-full
            border border-slate-200
            bg-white
            px-3 py-2
            shadow-md
            hover:shadow-lg
            hover:border-[#0056D2]/30
            transition-all
          "
        >

          <CheckCircle
            className="h-4 w-4 text-[#0056D2]"
          />

          <span
            className="
              text-xs font-bold
              text-slate-700
            "
          >
            {porcentajeSeguro}%
          </span>

          <ChevronUp
            className="h-3 w-3 text-slate-400"
          />

        </button>

      ) : (

        /* VERSIÓN NORMAL VERTICAL */

        <div
          className="
            fixed bottom-5 right-5 z-40
            w-[180px]
            rounded-xl
            border border-slate-200
            bg-white
            p-4
            shadow-lg shadow-slate-900/10
          "
        >

          {/* ENCABEZADO */}

          <div className="flex items-center justify-between mb-3">

            <div className="flex items-center gap-1.5">

              <TrendingUp className="h-4 w-4 text-[#0056D2]" />

              <span className="text-xs font-bold text-slate-800">
                Tu progreso
              </span>

            </div>

            {/* MINIMIZAR */}

            <button
              type="button"
              onClick={() => setProgresoMinimizado(true)}
              aria-label="Minimizar progreso"
              title="Minimizar"
              className="
                rounded-md p-1
                text-slate-400
                hover:bg-slate-100
                hover:text-slate-700
                transition-colors
              "
            >

              <Minus className="h-4 w-4" />

            </button>

          </div>

          {/* CANTIDAD DE TEMAS */}

          <p className="text-2xl font-extrabold text-slate-900">

            {temasCompletados} de {totalTemas}

          </p>

          {/* TEMAS COMPLETADOS */}

          <p className="mt-1 text-xs text-slate-400">

            Temas completados

          </p>

          {/* PORCENTAJE */}

          <p className="mt-3 text-sm font-bold text-[#0056D2]">

            {porcentajeSeguro}%

          </p>

          {/* BARRA DE PROGRESO */}

          <div
            className="
              mt-1.5
              h-1.5 w-full
              rounded-full
              bg-slate-100
              overflow-hidden
            "
          >

            <div
              className="
                h-full
                rounded-full
                bg-[#0056D2]
                transition-all duration-500
              "
              style={{
                width: `${porcentajeSeguro}%`,
              }}
            />

          </div>

        </div>

      )}

    </div>
  );
}