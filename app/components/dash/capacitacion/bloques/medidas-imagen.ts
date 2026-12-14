import { normalizeTipo } from "./bloque-utils";

// Medidas de referencia de las imágenes de contenido (reporte dic 2026, R14):
// por tipo de bloque, la proporción, la medida recomendada y el peso máximo.
// El editor las muestra junto a cada carga y rechaza un archivo más pesado o
// en otro formato antes de subirlo; el backend aplica la misma regla.
// Mantener en sync con capacitacion/medidas_imagen.py (backend).

const MB = 1024 * 1024;

export interface MedidaImagen {
  nombre: string;
  proporcion: string;
  ancho: number;
  alto: number;
  pesoMax: number;
}

const MEDIDAS: Record<string, MedidaImagen> = {
  "texto-imagen": { nombre: "Texto con imagen", proporcion: "16:9", ancho: 1600, alto: 900, pesoMax: 2 * MB },
  "texto-elemento-dinamico": {
    nombre: "Texto con elemento dinámico", proporcion: "16:9", ancho: 1600, alto: 900, pesoMax: 2 * MB,
  },
  "solo-imagen": { nombre: "Solo imagen", proporcion: "16:9", ancho: 1920, alto: 1080, pesoMax: 3 * MB },
  "texto-presentacion": { nombre: "Diapositiva", proporcion: "16:9", ancho: 1600, alto: 900, pesoMax: 2 * MB },
  "texto-presentacion-paneles": { nombre: "Diapositiva", proporcion: "16:9", ancho: 1600, alto: 900, pesoMax: 2 * MB },
  // Formato compacto, con el texto al lado (reporte, apartado 4, opción B).
  "texto-paneles": { nombre: "Panel", proporcion: "4:3", ancho: 1280, alto: 960, pesoMax: 1.5 * MB },
  "texto-tarjetas": { nombre: "Tarjeta", proporcion: "4:3", ancho: 800, alto: 600, pesoMax: 1 * MB },
};
const MEDIDA_POR_DEFECTO: MedidaImagen = { nombre: "Imagen", proporcion: "16:9", ancho: 1600, alto: 900, pesoMax: 2 * MB };

export const FORMATOS_IMAGEN = "image/jpeg,image/png,image/webp";

export function medidaPara(tipoCodigo: string | null | undefined): MedidaImagen {
  return MEDIDAS[normalizeTipo(tipoCodigo)] ?? MEDIDA_POR_DEFECTO;
}

function mb(bytes: number): string {
  return `${Number((bytes / MB).toFixed(1))} MB`;
}

export function textoRecomendacion(m: MedidaImagen): string {
  return `Recomendado: ${m.ancho} × ${m.alto} px (${m.proporcion}), JPG, PNG o WebP, máximo ${mb(m.pesoMax)}.`;
}

// Mensaje de error para un archivo elegido, o null si cumple.
export function errorDeArchivo(archivo: File, m: MedidaImagen): string | null {
  if (!FORMATOS_IMAGEN.split(",").includes(archivo.type)) {
    return `Formato no permitido. ${textoRecomendacion(m)}`;
  }
  if (archivo.size > m.pesoMax) {
    return `La imagen pesa ${mb(archivo.size)} y el máximo para «${m.nombre}» es ${mb(m.pesoMax)}. ${textoRecomendacion(m)}`;
  }
  return null;
}
