// Progreso del colaborador

export interface MiInscripcion {
  id: number;
  curso: number;
  curso_titulo: string;
  inscrito_at: string;
  completado_at: string | null;
  activo: boolean;
}

export interface MiProgresoTema {
  id: number;
  tema: number;
  tema_titulo: string;
  completado_at: string;
  activo: boolean;
}

export interface MiResultadoEvaluacion {
  id: number;
  evaluacion: number;
  evaluacion_titulo: string;
  correctas: number;
  total: number;
  puntaje: number;
  presentado_at: string;
  activo: boolean;
}

// Contenido del curso (solo lectura)

export interface CompetenciaCurso {
  nombre: string;
  codigo: string;
  icono: string;
  color: string;
  nivel: string;
}

export interface CursoPlataforma {
  id: number;
  titulo: string;
  descripcion: string;
  duracion_horas: number;
  imagen: string | null;
  banner: string | null;
  status_nombre: string;
  imagen_imparte: string | null;
  competencias: CompetenciaCurso[];
  inscrito: boolean;
  progreso: {
    completados: number;
    total: number;
    porcentaje: number;
  };
}

export interface ModuloPlataforma {
  id: number;
  curso: number;
  titulo: string;
  descripcion: string;
  orden: number;
  horas_teoricas: number;
  horas_practicas: number;
  tiene_evaluacion: boolean;
  progreso: {
    completados: number;
    total: number;
    porcentaje: number;
  };
}

export interface TemaPlataforma {
  id: number;
  modulo: number;
  titulo: string;
  duracion_estimada: string;
  tipo_nombre: string;
  orden: number;
}

export interface ContenidoBloqueItemPlataforma {
  id: number;
  bloque: number;
  orden: number;
  titulo: string | null;
  texto: string | null;
  imagen_url: string | null;
  imagen_archivo: string | null;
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

export interface BloqueContenido {
  id: number;
  tema: number;
  tipo_nombre: string;
  tipo_codigo: string;
  orden: number;
  texto: string;
  variante: string;
  items: unknown[] | null;
  filas: unknown[] | null;
  video_url: string | null;
  video_stream_url: string | null;
  imagen_url: string | null;
  orientacion_imagen?: "horizontal" | "vertical";
  // El backend guarda el archivo subido aquí en vez de imagen_url cuando la
  // imagen viene de "Seleccionar archivo" (no de una URL externa) — ver
  // redux/features/types/capacitacion/types.ts para el mismo campo del lado
  // del editor.
  imagen_archivo: string | null;
  // Pie de imagen: obligatorio (descripción) cuando hay imagen; fuente y
  // fecha son opcionales. La descripción también sirve como texto alternativo.
  imagen_descripcion?: string;
  imagen_fuente?: string;
  imagen_fecha?: string;
  // Bloque tipo "embed" (Canva u otro iframe-embed) — texto libre, "" cuando
  // no hay embed, igual que video_url/imagen_url (nunca null).
  embed_url: string;
  bloque_items: ContenidoBloqueItemPlataforma[] | null;
  // "Verdadero o falso" (R16). Al colaborador le llegan las opciones sin
  // decir cuál es la correcta; el editor sí conoce respuesta_verdadero y la
  // explicación (para simular el resultado en la vista previa).
  opciones?: OpcionPlataforma[];
  respuesta_verdadero?: boolean | null;
  explicacion?: string;
}

// Respuesta a un bloque "Verdadero o falso": el servidor dice si acertó, cuál
// era la opción correcta y la explicación.
export interface MiRespuestaBloque {
  id: number;
  bloque: number;
  opcion_seleccionada: number;
  es_correcta: boolean;
  explicacion: string;
  opcion_correcta: number | null;
}

// Avisos automáticos (R17), calculados en el servidor.
export interface Aviso {
  id: string;
  tipo: "curso_disponible" | "convocatoria_por_cerrar" | "curso_completado" | "resultado_evaluacion";
  titulo: string;
  mensaje: string;
  fecha: string;
  enlace: string;
  leido: boolean;
}
export interface MisAvisos {
  no_leidos: number;
  results: Aviso[];
}

// Perfil del usuario (R18), solo lectura.
export interface PerfilUsuario {
  num_colab: string | null;
  nombre_completo: string;
  email: string;
  telefono: string | null;
  empresa: string | null;
  dependencia: string | null;
  departamento: string | null;
  puesto: string | null;
  roles: string[];
  fecha_alta: string | null;
}

export interface EvaluacionPlataforma {
  id: number;
  titulo: string;
  tipo_nombre: string;
  puntaje_minimo: string;
  // Límite de intentos por colaborador — varía por evaluación, nunca
  // hardcodear un número fijo en el frontend. Los intentos restantes se
  // calculan contando cuántos MiResultadoEvaluacion existen para esta
  // evaluación en /capacitacion/mis-resultados/ y restando a este valor.
  intentos_maximos: number;
  curso: number | null;
  modulo: number | null;
}

export interface OpcionPlataforma {
  id: number;
  texto: string;
  orden: number;
  es_correcta?: boolean;
}

export interface PreguntaConOpciones {
  id: number;
  evaluacion: number;
  texto: string;
  orden: number;
  opciones: OpcionPlataforma[];
}
