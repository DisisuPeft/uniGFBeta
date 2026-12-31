import { apiSlice } from "@/redux/services/apiSlice";
import { PaginatedResponse } from "../types/paginated";
import {
  Curso, CursoForm,
  Modulo, ModuloForm,
  Tema, TemaForm,
  ContenidoBloque, BloqueForm,
  ContenidoBloqueItem, ContenidoBloqueItemForm,
  Evaluacion, EvaluacionForm,
  Pregunta, PreguntaForm,
  OpcionPregunta, OpcionPreguntaForm,
} from "../types/capacitacion/types";

const capacitacionApiSlice = apiSlice.injectEndpoints({
  endpoints: (builder) => ({
    // ==========================================================
    // CURSOS  — /capacitacion/cursos/
    // ==========================================================

    // Lista paginada del dashboard. page_size se envía explícito para que la
    // tabla calcule las páginas con el mismo tamaño que usa el servidor.
    getCursos: builder.query<
      PaginatedResponse<Curso>,
      { page?: number; pageSize?: number; search?: string } | void
    >({
      query: (args) => {
        const params = new URLSearchParams();
        if (args?.page && args.page > 1) params.set("page", String(args.page));
        if (args?.pageSize) params.set("page_size", String(args.pageSize));
        if (args?.search?.trim()) params.set("search", args.search.trim());
        const qs = params.toString();
        return `/capacitacion/cursos/${qs ? `?${qs}` : ""}`;
      },
      providesTags: [{ type: "Curso", id: "LIST" }],
    }),
    // Variante catálogo (sin paginar) — para selects.
    // El backend no siempre respeta `pagination=false`, normalizamos por si acaso.
    getCursosCatalogo: builder.query<Curso[], void>({
      query: () => "/capacitacion/cursos/?pagination=false",
      transformResponse: (response: Curso[] | PaginatedResponse<Curso>) =>
        Array.isArray(response) ? response : response.results,
      providesTags: [{ type: "Curso", id: "LIST" }],
    }),
    getCurso: builder.query<Curso, number>({
      query: (id) => `/capacitacion/cursos/${id}/`,
      providesTags: (_, __, id) => [{ type: "Curso", id }],
    }),
    createCurso: builder.mutation<Curso, CursoForm>({
      query: (body) => ({ url: "/capacitacion/cursos/", method: "POST", body }),
      invalidatesTags: [{ type: "Curso", id: "LIST" }],
    }),
    updateCurso: builder.mutation<
    Curso,
        { id: number; body: Partial<CursoForm> | FormData }
      >({
        query: ({ id, body }) => ({
          url: `/capacitacion/cursos/${id}/`,
          method: "PATCH",
          body,
        }),
        invalidatesTags: (_, __, { id }) => [
          { type: "Curso", id },
          { type: "Curso", id: "LIST" },
        ],
      }),
    deleteCurso: builder.mutation<void, number>({
      query: (id) => ({ url: `/capacitacion/cursos/${id}/`, method: "DELETE" }),
      invalidatesTags: [{ type: "Curso", id: "LIST" }],
    }),

    // ==========================================================
    // MÓDULOS  — /capacitacion/modulos/
    // ==========================================================

    getModulosByCurso: builder.query<Modulo[], number>({
      query: (cursoId) => `/capacitacion/modulos/?curso=${cursoId}&pagination=false`,
      transformResponse: (response: Modulo[] | PaginatedResponse<Modulo>) =>
        Array.isArray(response) ? response : response.results,
      providesTags: [{ type: "Modulo", id: "LIST" }],
    }),
    createModulo: builder.mutation<Modulo, ModuloForm>({
      query: (body) => ({ url: "/capacitacion/modulos/", method: "POST", body }),
      invalidatesTags: [{ type: "Modulo", id: "LIST" }],
    }),
    updateModulo: builder.mutation<Modulo, { id: number; body: Partial<ModuloForm> }>({
      query: ({ id, body }) => ({ url: `/capacitacion/modulos/${id}/`, method: "PATCH", body }),
      invalidatesTags: [{ type: "Modulo", id: "LIST" }],
    }),
    deleteModulo: builder.mutation<void, number>({
      query: (id) => ({ url: `/capacitacion/modulos/${id}/`, method: "DELETE" }),
      invalidatesTags: [{ type: "Modulo", id: "LIST" }],
    }),

    // ==========================================================
    // TEMAS  — /capacitacion/temas/
    // ==========================================================

    getTemasByModulo: builder.query<Tema[], number>({
      query: (moduloId) => `/capacitacion/temas/?modulo=${moduloId}&pagination=false`,
      transformResponse: (response: Tema[] | PaginatedResponse<Tema>) =>
        Array.isArray(response) ? response : response.results,
      providesTags: [{ type: "Tema", id: "LIST" }],
    }),
    createTema: builder.mutation<Tema, TemaForm>({
      query: (body) => ({ url: "/capacitacion/temas/", method: "POST", body }),
      invalidatesTags: [{ type: "Tema", id: "LIST" }],
    }),
    updateTema: builder.mutation<Tema, { id: number; body: Partial<TemaForm> }>({
      query: ({ id, body }) => ({ url: `/capacitacion/temas/${id}/`, method: "PATCH", body }),
      invalidatesTags: [{ type: "Tema", id: "LIST" }],
    }),
    deleteTema: builder.mutation<void, number>({
      query: (id) => ({ url: `/capacitacion/temas/${id}/`, method: "DELETE" }),
      invalidatesTags: [{ type: "Tema", id: "LIST" }],
    }),

    // ==========================================================
    // BLOQUES DE CONTENIDO  — /capacitacion/bloques/
    // ==========================================================

    getBloquesByTema: builder.query<ContenidoBloque[], number>({
      query: (temaId) => `/capacitacion/bloques/?tema=${temaId}&pagination=false`,
      transformResponse: (response: ContenidoBloque[] | PaginatedResponse<ContenidoBloque>) =>
        Array.isArray(response) ? response : response.results,
      providesTags: [{ type: "ContenidoBloque", id: "LIST" }],
    }),
    createBloque: builder.mutation<ContenidoBloque, BloqueForm | FormData>({
      query: (body) => ({ url: "/capacitacion/bloques/", method: "POST", body }),
      invalidatesTags: [{ type: "ContenidoBloque", id: "LIST" }],
    }),
    updateBloque: builder.mutation<ContenidoBloque, { id: number; body: Partial<BloqueForm> | FormData }>({
      query: ({ id, body }) => ({ url: `/capacitacion/bloques/${id}/`, method: "PATCH", body }),
      invalidatesTags: [{ type: "ContenidoBloque", id: "LIST" }],
    }),
    deleteBloque: builder.mutation<void, number>({
      query: (id) => ({ url: `/capacitacion/bloques/${id}/`, method: "DELETE" }),
      invalidatesTags: [{ type: "ContenidoBloque", id: "LIST" }],
    }),
    reordenarBloques: builder.mutation<
      ContenidoBloque[],
      { tema: number; orden: { id: number; orden: number }[] }
    >({
      query: (body) => ({ url: "/capacitacion/bloques/reordenar/", method: "PATCH", body }),
      invalidatesTags: [{ type: "ContenidoBloque", id: "LIST" }],
    }),

    // ==========================================================
    // ÍTEMS DE BLOQUE (paneles/diapositivas/tarjetas)  — /capacitacion/bloque-items/
    // ==========================================================

    getBloqueItemsByBloque: builder.query<ContenidoBloqueItem[], number>({
      query: (bloqueId) => `/capacitacion/bloque-items/?bloque=${bloqueId}&pagination=false`,
      transformResponse: (response: ContenidoBloqueItem[] | PaginatedResponse<ContenidoBloqueItem>) =>
        Array.isArray(response) ? response : response.results,
      providesTags: [{ type: "ContenidoBloque", id: "LIST" }],
    }),
    createBloqueItem: builder.mutation<ContenidoBloqueItem, ContenidoBloqueItemForm | FormData>({
      query: (body) => ({ url: "/capacitacion/bloque-items/", method: "POST", body }),
      invalidatesTags: [{ type: "ContenidoBloque", id: "LIST" }],
    }),
    updateBloqueItem: builder.mutation<
      ContenidoBloqueItem,
      { id: number; body: Partial<ContenidoBloqueItemForm> | FormData }
    >({
      query: ({ id, body }) => ({ url: `/capacitacion/bloque-items/${id}/`, method: "PATCH", body }),
      invalidatesTags: [{ type: "ContenidoBloque", id: "LIST" }],
    }),
    deleteBloqueItem: builder.mutation<void, number>({
      query: (id) => ({ url: `/capacitacion/bloque-items/${id}/`, method: "DELETE" }),
      invalidatesTags: [{ type: "ContenidoBloque", id: "LIST" }],
    }),
    reordenarBloqueItems: builder.mutation<
      ContenidoBloqueItem[],
      { bloque: number; orden: { id: number; orden: number }[] }
    >({
      query: (body) => ({ url: "/capacitacion/bloque-items/reordenar/", method: "PATCH", body }),
      invalidatesTags: [{ type: "ContenidoBloque", id: "LIST" }],
    }),

    // ==========================================================
    // EVALUACIONES  — /capacitacion/evaluaciones/
    // ==========================================================

    getEvaluacionesByCurso: builder.query<Evaluacion[], number>({
      query: (cursoId) => `/capacitacion/evaluaciones/?curso=${cursoId}&pagination=false`,
      transformResponse: (response: Evaluacion[] | PaginatedResponse<Evaluacion>) =>
        Array.isArray(response) ? response : response.results,
      providesTags: [{ type: "Evaluacion", id: "LIST" }],
    }),
    getEvaluacionesByModulo: builder.query<Evaluacion[], number>({
      query: (moduloId) => `/capacitacion/evaluaciones/?modulo=${moduloId}&pagination=false`,
      transformResponse: (response: Evaluacion[] | PaginatedResponse<Evaluacion>) =>
        Array.isArray(response) ? response : response.results,
      providesTags: [{ type: "Evaluacion", id: "LIST" }],
    }),
    createEvaluacion: builder.mutation<Evaluacion, EvaluacionForm>({
      query: (body) => ({ url: "/capacitacion/evaluaciones/", method: "POST", body }),
      invalidatesTags: [{ type: "Evaluacion", id: "LIST" }],
    }),
    updateEvaluacion: builder.mutation<Evaluacion, { id: number; body: Partial<EvaluacionForm> }>({
      query: ({ id, body }) => ({ url: `/capacitacion/evaluaciones/${id}/`, method: "PATCH", body }),
      invalidatesTags: [{ type: "Evaluacion", id: "LIST" }],
    }),
    deleteEvaluacion: builder.mutation<void, number>({
      query: (id) => ({ url: `/capacitacion/evaluaciones/${id}/`, method: "DELETE" }),
      invalidatesTags: [{ type: "Evaluacion", id: "LIST" }],
    }),

    // ==========================================================
    // PREGUNTAS  — /capacitacion/preguntas/
    // ==========================================================

    getPreguntasByEvaluacion: builder.query<Pregunta[], number>({
      query: (evaluacionId) => `/capacitacion/preguntas/?evaluacion=${evaluacionId}&pagination=false`,
      transformResponse: (response: Pregunta[] | PaginatedResponse<Pregunta>) =>
        Array.isArray(response) ? response : response.results,
      providesTags: [{ type: "Pregunta", id: "LIST" }],
    }),
    createPregunta: builder.mutation<Pregunta, PreguntaForm>({
      query: (body) => ({ url: "/capacitacion/preguntas/", method: "POST", body }),
      invalidatesTags: [{ type: "Pregunta", id: "LIST" }],
    }),
    updatePregunta: builder.mutation<Pregunta, { id: number; body: Partial<PreguntaForm> }>({
      query: ({ id, body }) => ({ url: `/capacitacion/preguntas/${id}/`, method: "PATCH", body }),
      invalidatesTags: [{ type: "Pregunta", id: "LIST" }],
    }),
    deletePregunta: builder.mutation<void, number>({
      query: (id) => ({ url: `/capacitacion/preguntas/${id}/`, method: "DELETE" }),
      invalidatesTags: [{ type: "Pregunta", id: "LIST" }],
    }),

    // ==========================================================
    // OPCIONES DE PREGUNTA  — /capacitacion/opciones/
    // ==========================================================

    getOpcionesByPregunta: builder.query<OpcionPregunta[], number>({
      query: (preguntaId) => `/capacitacion/opciones/?pregunta=${preguntaId}&pagination=false`,
      transformResponse: (response: OpcionPregunta[] | PaginatedResponse<OpcionPregunta>) =>
        Array.isArray(response) ? response : response.results,
      providesTags: [{ type: "OpcionPregunta", id: "LIST" }],
    }),
    createOpcion: builder.mutation<OpcionPregunta, OpcionPreguntaForm>({
      query: (body) => ({ url: "/capacitacion/opciones/", method: "POST", body }),
      invalidatesTags: [{ type: "OpcionPregunta", id: "LIST" }],
    }),
    updateOpcion: builder.mutation<OpcionPregunta, { id: number; body: Partial<OpcionPreguntaForm> }>({
      query: ({ id, body }) => ({ url: `/capacitacion/opciones/${id}/`, method: "PATCH", body }),
      invalidatesTags: [{ type: "OpcionPregunta", id: "LIST" }],
    }),
    deleteOpcion: builder.mutation<void, number>({
      query: (id) => ({ url: `/capacitacion/opciones/${id}/`, method: "DELETE" }),
      invalidatesTags: [{ type: "OpcionPregunta", id: "LIST" }],
    }),
  }),
});

export const {
  // — cursos —
  useGetCursosQuery,
  useGetCursosCatalogoQuery,
  useGetCursoQuery,
  useCreateCursoMutation,
  useUpdateCursoMutation,
  useDeleteCursoMutation,

  // — módulos —
  useGetModulosByCursoQuery,
  useCreateModuloMutation,
  useUpdateModuloMutation,
  useDeleteModuloMutation,

  // — temas —
  useGetTemasByModuloQuery,
  useCreateTemaMutation,
  useUpdateTemaMutation,
  useDeleteTemaMutation,

  // — bloques —
  useGetBloquesByTemaQuery,
  useCreateBloqueMutation,
  useUpdateBloqueMutation,
  useDeleteBloqueMutation,
  useReordenarBloquesMutation,

  // — ítems de bloque —
  useGetBloqueItemsByBloqueQuery,
  useCreateBloqueItemMutation,
  useUpdateBloqueItemMutation,
  useDeleteBloqueItemMutation,
  useReordenarBloqueItemsMutation,

  // — evaluaciones —
  useGetEvaluacionesByCursoQuery,
  useGetEvaluacionesByModuloQuery,
  useCreateEvaluacionMutation,
  useUpdateEvaluacionMutation,
  useDeleteEvaluacionMutation,

  // — preguntas —
  useGetPreguntasByEvaluacionQuery,
  useCreatePreguntaMutation,
  useUpdatePreguntaMutation,
  useDeletePreguntaMutation,

  // — opciones —
  useGetOpcionesByPreguntaQuery,
  useCreateOpcionMutation,
  useUpdateOpcionMutation,
  useDeleteOpcionMutation,
} = capacitacionApiSlice;