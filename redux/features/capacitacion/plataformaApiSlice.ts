import { apiSlice } from "@/redux/services/apiSlice";
import { PaginatedResponse } from "../types/paginated";
import {
  MiInscripcion,
  MiProgresoTema,
  MiResultadoEvaluacion,
  CursoPlataforma,
  ModuloPlataforma,
  TemaPlataforma,
  BloqueContenido,
  EvaluacionPlataforma,
  PreguntaConOpciones,
  MiRespuestaBloque,
  MisAvisos,
  PerfilUsuario,
} from "../types/capacitacion/plataforma-types";

const plataformaApiSlice = apiSlice.injectEndpoints({
  endpoints: (builder) => ({
    // --- Catálogo de cursos (vista del colaborador, incluye inscrito + competencias) ---

    getCursosPlataforma: builder.query<CursoPlataforma[], void>({
      query: () => "/capacitacion/ver/cursos/?pagination=false",
      transformResponse: (response: CursoPlataforma[] | PaginatedResponse<CursoPlataforma>) =>
        Array.isArray(response) ? response : response.results,
      providesTags: [{ type: "Curso", id: "PLATAFORMA-LIST" }],
    }),

    getCursoPlataforma: builder.query<CursoPlataforma, number>({
      query: (id) => `/capacitacion/ver/cursos/${id}/`,
      providesTags: (_, __, id) => [{ type: "Curso", id: `PLATAFORMA-${id}` }],
    }),

    getMisCursos: builder.query<CursoPlataforma[], void>({
      query: () => "/capacitacion/mis-cursos/?pagination=false",
      transformResponse: (response: CursoPlataforma[] | PaginatedResponse<CursoPlataforma>) =>
        Array.isArray(response) ? response : response.results,
      providesTags: [{ type: "Curso", id: "MIS-CURSOS" }],
    }),

    // --- Contenido del curso (solo lectura) ---

    getModulos: builder.query<ModuloPlataforma[], { curso: number }>({
      query: ({ curso }) => `/capacitacion/ver/modulos/?curso=${curso}&pagination=false`,
      transformResponse: (response: ModuloPlataforma[] | PaginatedResponse<ModuloPlataforma>) =>
        Array.isArray(response) ? response : response.results,
      providesTags: (_, __, { curso }) => [{ type: "Modulo", id: `PLATAFORMA-CURSO-${curso}` }],
    }),

    getTemas: builder.query<TemaPlataforma[], { modulo: number }>({
      query: ({ modulo }) => `/capacitacion/ver/temas/?modulo=${modulo}&pagination=false`,
      transformResponse: (response: TemaPlataforma[] | PaginatedResponse<TemaPlataforma>) =>
        Array.isArray(response) ? response : response.results,
      providesTags: (_, __, { modulo }) => [{ type: "Tema", id: `PLATAFORMA-MODULO-${modulo}` }],
    }),

    getTema: builder.query<TemaPlataforma, number>({
      query: (id) => `/capacitacion/ver/temas/${id}/`,
      providesTags: (_, __, id) => [{ type: "Tema", id: `PLATAFORMA-${id}` }],
    }),

    getBloques: builder.query<BloqueContenido[], { tema: number }>({
      query: ({ tema }) => `/capacitacion/ver/bloques/?tema=${tema}&pagination=false`,
      transformResponse: (response: BloqueContenido[] | PaginatedResponse<BloqueContenido>) =>
        Array.isArray(response) ? response : response.results,
      providesTags: (_, __, { tema }) => [
        { type: "ContenidoBloque", id: `PLATAFORMA-TEMA-${tema}` },
      ],
    }),

    getEvaluaciones: builder.query<
      EvaluacionPlataforma[],
      { curso?: number; modulo?: number }
    >({
      query: ({ curso, modulo }) => {
        if (curso) return `/capacitacion/ver/evaluaciones/?curso=${curso}&pagination=false`;
        if (modulo) return `/capacitacion/ver/evaluaciones/?modulo=${modulo}&pagination=false`;
        return `/capacitacion/ver/evaluaciones/?pagination=false`;
      },
      transformResponse: (response: EvaluacionPlataforma[] | PaginatedResponse<EvaluacionPlataforma>) =>
        Array.isArray(response) ? response : response.results,
      providesTags: [{ type: "Evaluacion", id: "PLATAFORMA-LIST" }],
    }),

    getEvaluacion: builder.query<EvaluacionPlataforma, number>({
      query: (id) => `/capacitacion/ver/evaluaciones/${id}/`,
      providesTags: (_, __, id) => [{ type: "Evaluacion", id: `PLATAFORMA-${id}` }],
    }),

    // Preguntas con opciones anidadas — no hay endpoint separado para opciones
    getPreguntas: builder.query<PreguntaConOpciones[], { evaluacion: number }>({
      query: ({ evaluacion }) => `/capacitacion/ver/preguntas/?evaluacion=${evaluacion}&pagination=false`,
      transformResponse: (response: PreguntaConOpciones[] | PaginatedResponse<PreguntaConOpciones>) =>
        Array.isArray(response) ? response : response.results,
      providesTags: (_, __, { evaluacion }) => [
        { type: "Pregunta", id: `PLATAFORMA-EVAL-${evaluacion}` },
      ],
    }),

    // --- Inscripciones ---

    getMisInscripciones: builder.query<MiInscripcion[], void>({
      query: () => "/capacitacion/mis-inscripciones/?pagination=false",
      transformResponse: (response: MiInscripcion[] | PaginatedResponse<MiInscripcion>) =>
        Array.isArray(response) ? response : response.results,
      providesTags: [{ type: "MiInscripcion", id: "LIST" }],
    }),

    inscribirseACurso: builder.mutation<MiInscripcion, { curso: number }>({
      query: (body) => ({ url: "/capacitacion/mis-inscripciones/", method: "POST", body }),
      invalidatesTags: (_, __, { curso }) => [
        { type: "MiInscripcion", id: "LIST" },
        // Refrescar cursos para que inscrito:true se refleje sin recargar
        { type: "Curso", id: "PLATAFORMA-LIST" },
        { type: "Curso", id: "MIS-CURSOS" },
        { type: "Curso", id: `PLATAFORMA-${curso}` },
      ],
    }),

    marcarCursoCompletado: builder.mutation<
      MiInscripcion,
      { id: number; completado_at: string }
    >({
      query: ({ id, completado_at }) => ({
        url: `/capacitacion/mis-inscripciones/${id}/`,
        method: "PATCH",
        body: { completado_at },
      }),
      invalidatesTags: [
        { type: "MiInscripcion", id: "LIST" },
        { type: "Curso", id: "PLATAFORMA-LIST" },
        { type: "Curso", id: "MIS-CURSOS" },
        { type: "MiPerfil", id: "GAP" },
      ],
    }),

    // --- Progreso de temas ---

    getMisProgresos: builder.query<PaginatedResponse<MiProgresoTema>, void>({
      query: () => "/capacitacion/mis-progresos/",
      providesTags: [{ type: "MiProgreso", id: "LIST" }],
    }),

    // completado_at lo pone el backend con auto_now_add
    marcarTemaCompletado: builder.mutation<MiProgresoTema, { tema: number; curso: number }>({
      query: ({ tema }) => ({ url: "/capacitacion/mis-progresos/", method: "POST", body: { tema } }),
      invalidatesTags: (_, __, { curso }) => [
        { type: "MiProgreso", id: "LIST" },
        { type: "Curso", id: "PLATAFORMA-LIST" },
        { type: "Curso", id: "MIS-CURSOS" },
        { type: "Curso", id: `PLATAFORMA-${curso}` },
        { type: "Modulo" },
      ],
    }),

    // --- Resultados de evaluación ---

    getMisResultados: builder.query<PaginatedResponse<MiResultadoEvaluacion>, void>({
      query: () => "/capacitacion/mis-resultados/",
      providesTags: [{ type: "MiResultado", id: "LIST" }],
    }),

    enviarResultado: builder.mutation<
      MiResultadoEvaluacion,
      { evaluacion: number; respuestas: Array<{ pregunta: number; opcion: number }>; cursoId?: number }
    >({
      query: ({ evaluacion, respuestas }) => ({
        url: "/capacitacion/mis-resultados/",
        method: "POST",
        body: { evaluacion, respuestas },
      }),
      invalidatesTags: (_, __, { cursoId }) => [
        { type: "MiResultado", id: "LIST" },
        ...(cursoId
          ? ([
              { type: "Curso", id: "PLATAFORMA-LIST" },
              { type: "Curso", id: `PLATAFORMA-${cursoId}` },
              { type: "Modulo", id: `PLATAFORMA-CURSO-${cursoId}` },
            ] as const)
          : []),
      ],
    }),

    // --- Bloque "Verdadero o falso" (R16) ---

    responderBloque: builder.mutation<MiRespuestaBloque, { bloque: number; opcion_seleccionada: number }>({
      query: (body) => ({ url: "/capacitacion/mis-respuestas-bloque/", method: "POST", body }),
    }),

    // --- Avisos (R17) ---

    getMisAvisos: builder.query<MisAvisos, void>({
      query: () => "/capacitacion/mis-avisos/",
      providesTags: [{ type: "MiAviso", id: "LIST" }],
    }),

    marcarAvisosLeidos: builder.mutation<void, void>({
      query: () => ({ url: "/capacitacion/mis-avisos/marcar-leidos/", method: "POST" }),
      invalidatesTags: [{ type: "MiAviso", id: "LIST" }],
    }),

    // --- Perfil del usuario (R18), solo lectura ---

    getPerfilUsuario: builder.query<PerfilUsuario, void>({
      query: () => "/user/me/perfil/",
    }),
  }),
});

export const {
  // catálogo
  useGetCursosPlataformaQuery,
  useGetCursoPlataformaQuery,
  useGetMisCursosQuery,
  // contenido
  useGetModulosQuery,
  useGetTemasQuery,
  useGetTemaQuery,
  useGetBloquesQuery,
  useGetEvaluacionesQuery,
  useGetEvaluacionQuery,
  useGetPreguntasQuery,
  // inscripciones
  useGetMisInscripcionesQuery,
  useInscribirseACursoMutation,
  useMarcarCursoCompletadoMutation,
  // progreso
  useGetMisProgresosQuery,
  useMarcarTemaCompletadoMutation,
  // resultados
  useGetMisResultadosQuery,
  useEnviarResultadoMutation,
  // verdadero o falso
  useResponderBloqueMutation,
  // avisos
  useGetMisAvisosQuery,
  useMarcarAvisosLeidosMutation,
  // perfil
  useGetPerfilUsuarioQuery,
} = plataformaApiSlice;