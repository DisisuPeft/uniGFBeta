import { useEffect, useMemo } from "react";
import {
  AlignLeft,
  Info,
  List,
  Table2,
  PlayCircle,
  Image as ImageIcon,
  GalleryHorizontal,
  LayoutPanelTop,
  LayoutGrid,
  Wand2,
  Link2,
  CircleHelp,
} from "lucide-react";
import DOMPurify from "isomorphic-dompurify";
import { ContenidoBloque } from "@/redux/features/types/capacitacion/types";

// Única allowlist de formato enriquecido del proyecto (bold/italic/underline/
// link/bulleted-list/párrafos y su alineación) — compartida por guardado
// (RichTextEditable.onChange) y por render (BloqueRenderer, modo lectura).
// Nunca se define en otro lugar. "p" es necesario porque Tiptap envuelve cada
// párrafo en <p> — sin permitirlo, dos párrafos escritos con Enter se
// guardaban concatenados sin ningún separador (bug real, ver decisions.md).
// Todo lugar donde se inserta este HTML con dangerouslySetInnerHTML debe
// envolver en un contenedor que pueda contener <p> válidamente (<div>,
// <blockquote>), nunca en otro <p>/<h2>/<h3> (HTML inválido — el navegador
// cierra el tag exterior antes de tiempo).
// Debe coincidir con _TAGS_PERMITIDOS de common/sanitizar_html.py (backend).
const RICH_TEXT_ALLOWED_TAGS = [
  "p",
  "b",
  "strong",
  "i",
  "em",
  "u",
  "a",
  "ul",
  "ol",
  "li",
  "br",
  "span",
];

const RICH_TEXT_ALLOWED_ATTR = ["href", "class", "style"];

// Alineación de párrafos (reporte dic 2026, R08): se guarda como clase del
// <p>. Solo estas dos clases exactas, y solo en <p> — igual que
// CLASES_DE_ALINEACION en common/sanitizar_html.py (backend). Cualquier otra
// clase se descarta: una clase libre permitiría inyectar estilos arbitrarios.
export const ALINEACIONES = ["center", "justify"] as const;
export type Alineacion = (typeof ALINEACIONES)[number];
const CLASES_DE_ALINEACION: string[] = ALINEACIONES.map((a) => `text-${a}`);
const TAMANOS_FUENTE_PERMITIDOS = [
  "14px",
  "16px",
  "20px",
  "24px",
  "28px",
  "32px",
];

DOMPurify.removeHooks("uponSanitizeAttribute");

DOMPurify.addHook("uponSanitizeAttribute", (node, data) => {
  // Permitir únicamente los tamaños de fuente autorizados en span.
  if (data.attrName === "style") {
    const match = data.attrValue.match(
      /^\s*font-size\s*:\s*(14|16|20|24|28|32)px\s*;?\s*$/i
    );

    const tamano = match ? `${match[1]}px` : null;

    if (
      node.tagName === "SPAN" &&
      tamano &&
      TAMANOS_FUENTE_PERMITIDOS.includes(tamano)
    ) {
      data.attrValue = `font-size: ${tamano};`;
    } else {
      data.keepAttr = false;
    }

    return;
  }

  // Conservar únicamente las clases de alineación autorizadas.
  if (data.attrName === "class") {
    const valor = data.attrValue.trim();

    if (
      node.tagName === "P" &&
      CLASES_DE_ALINEACION.includes(valor)
    ) {
      data.attrValue = valor;
    } else {
      data.keepAttr = false;
    }
  }
});

// Al pegar desde Google Docs/Word la alineación llega como estilo en línea
// (style="text-align: center"), que el saneamiento elimina. Se traduce antes
// a la clase permitida para no perder el centrado/justificado al pegar.
export function alineacionDesdeEstilo(html: string): string {
  if (!html || typeof DOMParser === "undefined") return html;
  const doc = new DOMParser().parseFromString(html, "text/html");
  doc.querySelectorAll<HTMLElement>("p").forEach((p) => {
    const alineacion = p.style.textAlign;
    if ((ALINEACIONES as readonly string[]).includes(alineacion)) {
      p.className = `text-${alineacion}`;
    }
  });
  return doc.body.innerHTML;
}

// Se registra una sola vez al cargar el módulo: fuerza rel/target seguros en
// todo <a> y tira cualquier href que no sea http(s)/mailto (bloquea
// "javascript:" y cualquier otro esquema ejecutable). removeHooks primero
// evita duplicar el callback si el módulo se vuelve a evaluar (Fast Refresh).
DOMPurify.removeHooks("afterSanitizeAttributes");
DOMPurify.addHook("afterSanitizeAttributes", (node) => {
  // No usar `instanceof Element`: en el render de servidor (jsdom vía
  // isomorphic-dompurify) el global `Element` del proceso de Node no existe
  // — `tagName` identifica el nodo igual en cualquiera de los dos DOM.
  if (node.tagName !== "A") return;
  const href = node.getAttribute("href");
  if (href && /^(https?:|mailto:)/i.test(href)) {
    node.setAttribute("rel", "noopener noreferrer");
    node.setAttribute("target", "_blank");
  } else {
    node.removeAttribute("href");
  }
});

// Única envoltura de DOMPurify en todo el proyecto — guardado y render pasan
// por aquí, nunca por su propio allowlist. Idempotente; un string sin ninguna
// etiqueta (todo el contenido guardado antes de esta funcionalidad) pasa sin
// cambios.
export function sanitizeRichText(html: string | null | undefined): string {
  if (!html) return "";
  return DOMPurify.sanitize(html, {
    ALLOWED_TAGS: RICH_TEXT_ALLOWED_TAGS,
    ALLOWED_ATTR: RICH_TEXT_ALLOWED_ATTR,
  });
}

// Un atributo alt/title no puede contener HTML — el navegador lo muestra tal
// cual, tags incluidos. Como "texto" ahora puede traer el HTML de
// RichTextEditable (antes era siempre texto plano), todo lugar que reuse
// "texto" como alt (p.ej. la imagen de texto-imagen) debe pasar por aquí, no
// por sanitizeRichText — sin esto, un lector de pantalla leería literalmente
// "<p><strong>Hola</strong></p>".
export function stripRichTextTags(html: string | null | undefined): string {
  if (!html) return "";
  return DOMPurify.sanitize(html, { ALLOWED_TAGS: [] });
}

// Vista previa local de un archivo recién elegido (aún sin subir): sin esto,
// elegir una imagen no muestra nada hasta guardar — el usuario no tiene
// ninguna señal de que sí seleccionó algo. object URL, revocado cuando el
// archivo cambia o el componente se desmonta.
export function useFilePreviewUrl(file: File | null): string | null {
  const url = useMemo(() => (file ? URL.createObjectURL(file) : null), [file]);
  useEffect(() => {
    return () => {
      if (url) URL.revokeObjectURL(url);
    };
  }, [url]);
  return url;
}

// tipo_codigo es la llave estable que manda el backend (ya viene en minúsculas
// con guiones, p.ej. "texto-imagen"); solo normalizamos mayúsculas/espacios
// por si acaso. Nunca usar tipo_nombre para dispatch — puede cambiar si se
// edita el catálogo.
export function normalizeTipo(s: string | null | undefined): string {
  return (s ?? "").toLowerCase().trim();
}

// Tipos cuyo contenido vive en registros ContenidoBloqueItem (bloque_items),
// no en campos planos del bloque.
export const ITEM_TIPOS = [
  "texto-paneles",
  "texto-presentacion",
  "texto-presentacion-paneles",
  "texto-tarjetas",
];
export function isItemsTipo(tipoCodigo: string | null | undefined): boolean {
  return ITEM_TIPOS.includes(normalizeTipo(tipoCodigo));
}

// Tipos que el catálogo del backend puede ofrecer pero que todavía no tienen
// ícono, campos de edición ni render propios (caen al "párrafo" genérico si
// se insertan) — se ocultan de "Agregar bloque" para que un admin no cree
// contenido que al alumno le va a aparecer roto o vacío. Confirmado contra
// bloque-utils/bloque-form-fields/bloque-renderer: ninguno de estos tiene
// caso propio en ninguno de los tres. Quitar de aquí en cuanto alguno se
// implemente de punta a punta.
const TIPOS_NO_IMPLEMENTADOS = [
  "texto-audio",
  "texto-documento",
  "texto-galeria",
  "acordeon",
  "tarjetas-giratorias",
  "aviso-destacado",
  "separador",
  "objetivos-aprendizaje",
  "opcion-multiple",
];
export function tipoImplementado(tipoCodigo: string | null | undefined): boolean {
  return !TIPOS_NO_IMPLEMENTADOS.includes(normalizeTipo(tipoCodigo));
}

// Tipos cubiertos por la spec lienzo-wysiwyg (edición directa en el lienzo,
// sin formulario lateral): exactamente los que NO tienen ítems con guardado
// propio. Los tipos con ítems (ITEM_TIPOS) siguen con el patrón de
// editor-bloques-vivo (formulario + preview en un Sheet) hasta que una spec
// futura extienda la edición directa a ellos.
export function esEdicionEnLienzo(tipoCodigo: string | null | undefined): boolean {
  return !isItemsTipo(tipoCodigo);
}
export function itemLabelFor(tipoCodigo: string | null | undefined): string {
  switch (normalizeTipo(tipoCodigo)) {
    case "texto-presentacion":
    case "texto-presentacion-paneles":
      return "Diapositiva";
    case "texto-paneles":
      return "Panel";
    case "texto-tarjetas":
      return "Tarjeta";
    default:
      return "Ítem";
  }
}

export function bloqueIcon(codigo: string | null | undefined) {
  switch (normalizeTipo(codigo)) {
    case "callout":
    case "alerta":
      return Info;
    case "lista":
    case "pasos":
      return List;
    case "tabla":
      return Table2;
    case "video":
    case "texto-video":
      return PlayCircle;
    case "texto-imagen":
    case "solo-imagen":
      return ImageIcon;
    case "verdadero-falso":
      return CircleHelp;
    case "texto-elemento-dinamico":
      return Wand2;
    case "texto-paneles":
      return LayoutPanelTop;
    case "texto-presentacion":
    case "texto-presentacion-paneles":
      return GalleryHorizontal;
    case "texto-tarjetas":
      return LayoutGrid;
    case "embed":
      return Link2;
    default:
      return AlignLeft;
  }
}

export function bloquePreview(b: ContenidoBloque): string {
  if (b.texto) return b.texto.slice(0, 70) + (b.texto.length > 70 ? "…" : "");
  if (b.video_url) return b.video_url.slice(0, 60) + "…";
  if (b.imagen_url) return b.imagen_url.slice(0, 60) + "…";
  if (b.bloque_items?.length)
    return `${b.bloque_items.length} elemento${b.bloque_items.length !== 1 ? "s" : ""}`;
  if (b.items)
    return `${b.items.length} ítem${b.items.length !== 1 ? "s" : ""}`;
  if (b.filas)
    return `${b.filas.length} fila${b.filas.length !== 1 ? "s" : ""}`;
  return "—";
}

// ── Pie de imagen ───────────────────────────────────────────────
// Toda imagen de contenido lleva pie: la descripción es obligatoria (el
// backend responde 400 sin ella) y fuente/fecha son opcionales.
export const CAMPOS_PIE_DE_IMAGEN = ["imagen_descripcion", "imagen_fuente", "imagen_fecha"] as const;
export const MENSAJE_PIE_FALTANTE =
  "Toda imagen necesita un pie de imagen: escribe al menos la descripción.";

type ConPie = {
  imagen_descripcion?: string | null;
  imagen_fuente?: string | null;
  imagen_fecha?: string | null;
};

export function pieDe(o: ConPie | null | undefined) {
  return {
    imagen_descripcion: o?.imagen_descripcion ?? "",
    imagen_fuente: o?.imagen_fuente ?? "",
    imagen_fecha: o?.imagen_fecha ?? "",
  };
}

export const MENSAJE_PIE_REVERSO_FALTANTE =
  "La segunda imagen de la tarjeta también necesita su pie: escribe al menos la descripción.";

type ConPieReverso = {
  imagen_reverso_descripcion?: string | null;
  imagen_reverso_fuente?: string | null;
  imagen_reverso_fecha?: string | null;
};

// El pie de la segunda imagen (reverso) de una tarjeta, con los nombres de
// campo de la API.
export function pieReversoDe(o: ConPieReverso | null | undefined) {
  return {
    imagen_reverso_descripcion: o?.imagen_reverso_descripcion ?? "",
    imagen_reverso_fuente: o?.imagen_reverso_fuente ?? "",
    imagen_reverso_fecha: o?.imagen_reverso_fecha ?? "",
  };
}

// Mismo pie con los nombres genéricos (imagen_*), para reutilizar los
// componentes del pie con la segunda imagen.
export function pieReversoComoPie(o: ConPieReverso | null | undefined) {
  const r = pieReversoDe(o);
  return {
    imagen_descripcion: r.imagen_reverso_descripcion,
    imagen_fuente: r.imagen_reverso_fuente,
    imagen_fecha: r.imagen_reverso_fecha,
  };
}

export function pieComoPieReverso(pie: ConPie) {
  return {
    imagen_reverso_descripcion: pie.imagen_descripcion ?? "",
    imagen_reverso_fuente: pie.imagen_fuente ?? "",
    imagen_reverso_fecha: pie.imagen_fecha ?? "",
  };
}

export function faltaPieDeImagen(tieneImagen: boolean, pie: ConPie | null | undefined): boolean {
  return tieneImagen && !(pie?.imagen_descripcion ?? "").trim();
}

export function appendPieDeImagen(fd: FormData, pie: ConPie | null | undefined) {
  for (const campo of CAMPOS_PIE_DE_IMAGEN) {
    fd.append(campo, (pie?.[campo] ?? "").trim());
  }
}

export function appendPieReverso(fd: FormData, pie: ConPieReverso | null | undefined) {
  const r = pieReversoDe(pie);
  for (const [campo, valor] of Object.entries(r)) fd.append(campo, valor.trim());
}

// Mensaje legible de un error de la API: si el backend rechazó por el pie de
// imagen, se muestra su mensaje en vez del genérico.
// "Verdadero o falso" (R16): campos propios del tipo. Solo se incluyen en el
// formulario de ese tipo, para no mandar campos ajenos en los demás bloques.
export const MENSAJE_RESPUESTA_FALTANTE =
  "Elige si la afirmación es verdadera o falsa antes de guardar la pregunta.";

export function camposVerdaderoFalso(b: {
  tipo_codigo?: string | null;
  respuesta_verdadero?: boolean | null;
  explicacion?: string | null;
}): { respuesta_verdadero?: boolean | null; explicacion?: string } {
  if (normalizeTipo(b.tipo_codigo) !== "verdadero-falso") return {};
  return { respuesta_verdadero: b.respuesta_verdadero ?? null, explicacion: b.explicacion ?? "" };
}

export function faltaRespuestaCorrecta(
  tipoCodigo: string | null | undefined,
  form: { respuesta_verdadero?: boolean | null },
): boolean {
  return normalizeTipo(tipoCodigo) === "verdadero-falso" && form.respuesta_verdadero == null;
}

export function mensajeDeError(err: unknown, porDefecto: string): string {
  const data = (err as { data?: Record<string, unknown> } | null)?.data;
  for (const campo of [
    "imagen_descripcion",
    "imagen_reverso_descripcion",
    "imagen_archivo",
    "imagen_reverso_archivo",
    "respuesta_verdadero",
    "explicacion",
  ]) {
    const pie = data?.[campo];
    if (Array.isArray(pie) && typeof pie[0] === "string") return pie[0];
    if (typeof pie === "string") return pie;
  }
  return porDefecto;
}
