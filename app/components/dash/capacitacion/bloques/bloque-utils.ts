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
} from "lucide-react";
import DOMPurify from "isomorphic-dompurify";
import { ContenidoBloque } from "@/redux/features/types/capacitacion/types";

// Única allowlist de formato enriquecido del proyecto (bold/italic/underline/
// link/bulleted-list/párrafos) — compartida por guardado
// (RichTextEditable.onChange) y por render (BloqueRenderer, modo lectura).
// Nunca se define en otro lugar. "p" es necesario porque Tiptap envuelve cada
// párrafo en <p> — sin permitirlo, dos párrafos escritos con Enter se
// guardaban concatenados sin ningún separador (bug real, ver decisions.md).
// Todo lugar donde se inserta este HTML con dangerouslySetInnerHTML debe
// envolver en un contenedor que pueda contener <p> válidamente (<div>,
// <blockquote>), nunca en otro <p>/<h2>/<h3> (HTML inválido — el navegador
// cierra el tag exterior antes de tiempo).
const RICH_TEXT_ALLOWED_TAGS = ["p", "b", "strong", "i", "em", "u", "a", "ul", "li", "br"];
const RICH_TEXT_ALLOWED_ATTR = ["href"];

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
  "verdadero-falso",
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
      return ImageIcon;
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
