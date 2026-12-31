// ── Curso ─────────────────────────────────────────────────────
export interface Curso {
  id: number;
  titulo: string;
  descripcion: string | null;
  duracion_horas: string;
  imagen: string | null;
  banner: string | null;
  imagen_imparte: string | null;
  status: number;
  status_nombre: string;
  activo: boolean;
  creado_at: string;
  actualizado_at: string;
}

export interface CursoForm {
  titulo: string;
  descripcion?: string | null;
  duracion_horas?: string;
  imagen_imparte?: File | null;
  status?: number;
  activo?: boolean;
}

// ── Módulo ────────────────────────────────────────────────────
export interface Modulo {
  id: number;
  curso: number;
  titulo: string;
  descripcion: string | null;
  orden: number;
  horas_teoricas: string;
  horas_practicas: string;
  tiene_evaluacion: boolean;
  activo: boolean;
}
export interface ModuloForm {
  curso: number;
  titulo: string;
  descripcion?: string | null;
  orden: number;
  horas_teoricas?: string;
  horas_practicas?: string;
  tiene_evaluacion?: boolean;
  activo?: boolean;
}

// ── Tema ──────────────────────────────────────────────────────
export interface Tema {
  id: number;
  modulo: number;
  titulo: string;
  duracion_estimada: string | null;
  tipo: number;
  tipo_nombre: string;
  orden: number;
  activo: boolean;
}
export interface TemaForm {
  modulo: number;
  titulo: string;
  duracion_estimada?: string | null;
  tipo: number;
  orden: number;
  activo?: boolean;
}

// ── ContenidoBloque ───────────────────────────────────────────
export interface ContenidoBloqueItem {
  id: number;
  bloque: number;
  orden: number;
  titulo: string | null;
  texto: string | null;
  imagen_url: string | null;
  orientacion_imagen?: "horizontal" | "vertical";
  // Cuando la imagen del ítem se sube como archivo (en vez de URL externa),
  // el backend la devuelve aquí en lugar de en imagen_url.
  imagen_archivo: string | null;
  // Pie de imagen: obligatorio (descripción) cuando hay imagen; fuente y
  // fecha son opcionales. La descripción también sirve como texto alternativo.
  imagen_descripcion?: string;
  imagen_fuente?: string;
  imagen_fecha?: string;
  // Segunda imagen (reverso) de una tarjeta — R07. Con ella, la tarjeta se
  // puede voltear: frente = imagen + título; reverso = esta imagen + texto.
  imagen_reverso_url?: string | null;
  imagen_reverso_archivo?: string | null;
  imagen_reverso_descripcion?: string;
  imagen_reverso_fuente?: string;
  imagen_reverso_fecha?: string;
  items: string[] | null;
}
export interface ContenidoBloqueItemForm {
  bloque: number;
  orden: number;
  titulo?: string | null;
  texto?: string | null;
  imagen_url?: string | null;
  //propiedas para formato de iamgen
  orientacion_imagen?: "horizontal" | "vertical";
  imagen_descripcion?: string;
  imagen_fuente?: string;
  imagen_fecha?: string;
  imagen_reverso_url?: string | null;
  imagen_reverso_descripcion?: string;
  imagen_reverso_fuente?: string;
  imagen_reverso_fecha?: string;
  items?: string[] | null;
}

export interface ContenidoBloque {
  id: number;
  tema: number;
  tipo: number;
  tipo_nombre: string;
  tipo_codigo: string;
  orden: number;
  texto: string | null;
  variante: string | null;
  items: string[] | null;
  filas: Record<string, string>[] | null;
  video_url: string | null;
  // URL reproducible del MP4 subido (null si no hay archivo). Opcional porque
  // los borradores locales del lienzo todavía no la tienen.
  video_stream_url?: string | null;
  //propiedad para formato de orientacion imagen
  orientacion_imagen?: "horizontal" | "vertical";
  imagen_url: string | null;
  // Cuando la imagen del bloque se sube como archivo (en vez de URL externa),
  // el backend la devuelve aquí en lugar de en imagen_url — mismo patrón que
  // ContenidoBloqueItem.imagen_archivo arriba.
  imagen_archivo: string | null;
  // Pie de imagen: obligatorio (descripción) cuando hay imagen; fuente y
  // fecha son opcionales. La descripción también sirve como texto alternativo.
  imagen_descripcion?: string;
  imagen_fuente?: string;
  imagen_fecha?: string;
  // Bloque tipo "embed" (Canva u otro iframe-embed) — texto libre, "" cuando
  // no hay embed (nunca null), igual que video_url/imagen_url.
  embed_url: string;
  bloque_items: ContenidoBloqueItem[] | null;
  // "Verdadero o falso" (R16): cuál es la respuesta correcta (null mientras
  // no se elija) y la explicación que se muestra después de responder.
  respuesta_verdadero?: boolean | null;
  explicacion?: string;
}
export interface BloqueForm {
  tema: number;
  tipo: number;
  orden: number;
  texto?: string | null;
  variante?: string | null;
  items?: string[] | null;
  filas?: Record<string, string>[] | null;
  video_url?: string | null;
  imagen_url?: string | null;
  //propiedad para direccion de imagen formato
  orientacion_imagen?: "horizontal" | "vertical";
  imagen_descripcion?: string;
  imagen_fuente?: string;
  imagen_fecha?: string;
  embed_url?: string | null;
  respuesta_verdadero?: boolean | null;
  explicacion?: string;
}

// ── Evaluación ────────────────────────────────────────────────
export interface Evaluacion {
  id: number;
  titulo: string;
  tipo: number;
  tipo_nombre: string;
  puntaje_minimo: string;
  modulo: number | null;
  curso: number | null;
  activo: boolean;
}
export interface EvaluacionForm {
  titulo: string;
  tipo: number;
  puntaje_minimo?: string;
  modulo?: number | null;
  curso?: number | null;
  activo?: boolean;
}

// ── Pregunta ──────────────────────────────────────────────────
export interface Pregunta {
  id: number;
  evaluacion: number;
  texto: string;
  orden: number;
  activo: boolean;
}
export interface PreguntaForm {
  evaluacion: number;
  texto: string;
  orden: number;
  activo?: boolean;
}

// ── OpcionPregunta ────────────────────────────────────────────
export interface OpcionPregunta {
  id: number;
  pregunta: number;
  texto: string;
  orden: number;
  es_correcta: boolean;
}
export interface OpcionPreguntaForm {
  pregunta: number;
  texto: string;
  orden: number;
  es_correcta: boolean;
}