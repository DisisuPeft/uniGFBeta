import type { ContenidoBloque } from "@/redux/features/types/capacitacion/types";
import type { BloqueContenido, CursoPlataforma } from "@/redux/features/types/capacitacion/plataforma-types";

export function bloqueEditor(over: Partial<ContenidoBloque> = {}): ContenidoBloque {
  return {
    id: 10,
    tema: 1,
    tipo: 3,
    tipo_nombre: "Video",
    tipo_codigo: "video",
    orden: 1,
    texto: "",
    variante: "",
    items: null,
    filas: null,
    video_url: "",
    video_stream_url: null,
    imagen_url: "",
    imagen_archivo: null,
    embed_url: "",
    bloque_items: [],
    ...over,
  };
}

export function bloquePlataforma(over: Partial<BloqueContenido> = {}): BloqueContenido {
  return {
    id: 20,
    tema: 1,
    tipo_nombre: "Texto",
    tipo_codigo: "texto",
    orden: 1,
    texto: "",
    variante: "",
    items: null,
    filas: null,
    video_url: null,
    video_stream_url: null,
    imagen_url: null,
    imagen_archivo: null,
    embed_url: "",
    bloque_items: null,
    ...over,
  };
}

export function curso(over: Partial<CursoPlataforma> = {}): CursoPlataforma {
  return {
    id: 1,
    titulo: "Curso",
    descripcion: "",
    duracion_horas: 2,
    imagen: null,
    banner: null,
    status_nombre: "Publicado",
    inscrito: false,
    progreso: { completados: 0, total: 0, porcentaje: 0 },
    competencias: [],
    ...over,
  };
}
