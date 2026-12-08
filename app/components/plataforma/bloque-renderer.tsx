"use client";

import { useEffect, useRef, useState } from "react";
import { ChevronLeft, ChevronRight, X, Bold, Italic, Underline as UnderlineIcon, List as ListIcon, Link2, ZoomIn } from "lucide-react";
import { EditorContent, useEditor } from "@tiptap/react";
import StarterKit from "@tiptap/starter-kit";
import Underline from "@tiptap/extension-underline";
import Link from "@tiptap/extension-link";
import { sanitizeRichText, stripRichTextTags } from "@/app/components/dash/capacitacion/bloques/bloque-utils";
import {
  BloqueContenido,
  ContenidoBloqueItemPlataforma,
} from "@/redux/features/types/capacitacion/plataforma-types";

// Canal de edición directa sobre el render (lienzo WYSIWYG). Ausente/undefined
// en todo consumidor de solo lectura (plataforma del alumno, PreviewPane, y el
// propio editor cuando el bloque no está seleccionado) — el render en esos
// casos es idéntico al que existía antes de este modo. Cada callback recibe
// el valor nuevo COMPLETO (nunca un diff) y nunca dispara una llamada de red
// — sigue siendo el mismo estado local (form/liveItems) que ya existía.
interface ModoEdicion {
  onTextoChange?: (texto: string) => void;
  onImagenChange?: (v: { url?: string; archivo?: File }) => void;
  onVideoChange?: (v: { url?: string; archivo?: File }) => void;
  onItemsChange?: (items: string[]) => void;
  onFilasChange?: (filas: Record<string, string>[]) => void;
  onVarianteChange?: (variante: string) => void;
  onEmbedUrlChange?: (url: string) => void;
}

interface Props {
  bloque: BloqueContenido;
  onVideoEnd?: () => void;
  // Cuando es true, las ramas que hoy devuelven `null` por falta de
  // contenido muestran un mensaje visible en su lugar. Por defecto (false u
  // omitido) el comportamiento es idéntico al actual — lo usa el editor en
  // vivo (bloques-section.tsx), nunca la plataforma del alumno ni PreviewPane.
  vacioPlaceholder?: boolean;
  modoEdicion?: ModoEdicion;
}

// Texto editable directamente sobre el render (contenteditable no
// controlado): React solo toca el DOM cuando el string entrante difiere del
// que el usuario ya escribió, así que el cursor nunca salta mientras se
// escribe — el valor que vuelve por `onChange` y el que se vuelve a pasar
// como `value` convergen al mismo string en cada vuelta.
function EditableTexto({
  value,
  onChange,
  placeholder,
  className,
}: {
  value: string;
  onChange: (v: string) => void;
  placeholder: string;
  className: string;
}) {
  const ref = useRef<HTMLDivElement>(null);

  // Verdaderamente no controlado: el contenido del DOM se siembra una sola
  // vez (al montar — este componente se desmonta/remonta cada vez que se
  // selecciona/deselecciona el bloque, así que un mount = un bloque). Nunca
  // se vuelve a escribir `value` en el DOM en renders posteriores: hacerlo
  // en cada tecleo (vía `{value}` como children, que sí se re-renderiza con
  // cada `onChange`→`setForm`) colapsa el cursor al inicio del texto en
  // cada pulsación, aunque el string entrante sea idéntico al ya escrito.
  useEffect(() => {
    if (ref.current && ref.current.textContent !== value) {
      ref.current.textContent = value;
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <div
      ref={ref}
      contentEditable
      suppressContentEditableWarning
      data-placeholder={placeholder}
      onInput={(e) => onChange(e.currentTarget.textContent ?? "")}
      className={`${className} outline-none empty:before:content-[attr(data-placeholder)] empty:before:opacity-50 empty:before:pointer-events-none`}
    />
  );
}

// Editor de texto enriquecido (negrita/cursiva/subrayado/enlace/lista con
// viñetas) que sustituye a EditableTexto en los campos cubiertos por esta
// funcionalidad. Tiptap es dueño de su propio modelo de documento y de su
// DOM — a diferencia de EditableTexto (un contentEditable no controlado que
// solo sabe de texto plano), nunca compite con React por quién escribe en el
// DOM, así que no puede reintroducir el bug del cursor que salta al inicio.
// El contenido inicial se siembra una sola vez (igual que EditableTexto): no
// se vuelve a escribir `value` en el editor en renders posteriores.
//
// La barra de formato es SIEMPRE visible (no flotante/contextual a la
// selección): el formato HTML no es algo que todo instructor sepa que puede
// agregar por su cuenta, así que el control tiene que anunciarse solo, no
// descubrirse seleccionando texto a ciegas.
export function RichTextEditable({
  value,
  onChange,
  variante,
  placeholder,
  className,
}: {
  value: string;
  onChange: (html: string) => void;
  variante: "prosa" | "corto";
  placeholder: string;
  className: string;
}) {
  const [isEmpty, setIsEmpty] = useState(!value);
  const [linkPopoverOpen, setLinkPopoverOpen] = useState(false);
  const [linkDraft, setLinkDraft] = useState("");
  const editor = useEditor({
    extensions: [
      StarterKit.configure({ heading: false, codeBlock: false, blockquote: false, horizontalRule: false }),
      Underline,
      Link.configure({ openOnClick: false, autolink: false }),
    ],
    content: value,
    immediatelyRender: false,
    editorProps: {
      // Limpia al pegar, no solo al guardar (plan §7): evita que el
      // instructor vea por un instante formato externo que luego
      // desaparece al salir del campo.
      transformPastedHTML: (html: string) => sanitizeRichText(html),
    },
    onUpdate: ({ editor }) => {
      setIsEmpty(editor.isEmpty);
      onChange(sanitizeRichText(editor.getHTML()));
    },
  }, []);

  // editor.isActive() no es reactivo por sí solo (mover el cursor sin
  // escribir no dispara ningún render) — este contador fuerza un re-render
  // en cada transacción/cambio de selección, así que los botones reflejan
  // el formato bajo el cursor en todo momento, no solo tras la última tecla.
  const [, forceRerender] = useState(0);
  useEffect(() => {
    if (!editor) return;
    const onChangeOrSelect = () => forceRerender((n) => n + 1);
    editor.on("transaction", onChangeOrSelect);
    editor.on("selectionUpdate", onChangeOrSelect);
    return () => {
      editor.off("transaction", onChangeOrSelect);
      editor.off("selectionUpdate", onChangeOrSelect);
    };
  }, [editor]);

  if (!editor) return null;

  const btnCls = (active: boolean) =>
    `p-1.5 rounded-md ${active ? "bg-gray-700 text-white" : "text-gray-500 hover:bg-gray-100 hover:text-gray-700"}`;

  // onMouseDown con preventDefault en cada botón (no solo onClick): sin esto,
  // el navegador mueve el foco del contentEditable al botón ANTES de que
  // dispare el click, colapsando la selección de Tiptap — el comando
  // (negrita/lista/etc.) termina aplicándose donde quedó el cursor después de
  // ese colapso (normalmente el inicio del documento), nunca al texto que el
  // usuario tenía realmente resaltado.
  const noStealFocus = (e: React.MouseEvent) => e.preventDefault();

  // Reemplaza window.prompt (diálogo nativo del navegador, fuera de estilo
  // con el resto de la app y sin validar nada) por un popover propio. La
  // selección de Tiptap vive en su estado interno, no en el foco del DOM —
  // perder el foco del contentEditable al abrir el popover no la colapsa, así
  // que "Aplicar" sigue aplicando al texto resaltado, igual que el prompt.
  function openLinkPopover() {
    setLinkDraft(editor!.getAttributes("link").href ?? "");
    setLinkPopoverOpen(true);
  }
  function applyLink() {
    const url = linkDraft.trim();
    if (url) editor!.chain().focus().setLink({ href: url }).run();
    else editor!.chain().focus().unsetLink().run();
    setLinkPopoverOpen(false);
  }
  function removeLink() {
    editor!.chain().focus().unsetLink().run();
    setLinkPopoverOpen(false);
  }

  return (
    <div className={className}>
      <div className="relative flex items-center gap-0.5 mb-1 p-0.5 bg-gray-50 border border-gray-200 rounded-lg w-fit">
        <button type="button" onMouseDown={noStealFocus} onClick={() => editor.chain().focus().toggleBold().run()} className={btnCls(editor.isActive("bold"))} title="Negrita" aria-label="Negrita" aria-pressed={editor.isActive("bold")}>
          <Bold className="w-3.5 h-3.5" />
        </button>
        <button type="button" onMouseDown={noStealFocus} onClick={() => editor.chain().focus().toggleItalic().run()} className={btnCls(editor.isActive("italic"))} title="Cursiva" aria-label="Cursiva" aria-pressed={editor.isActive("italic")}>
          <Italic className="w-3.5 h-3.5" />
        </button>
        <button type="button" onMouseDown={noStealFocus} onClick={() => editor.chain().focus().toggleUnderline().run()} className={btnCls(editor.isActive("underline"))} title="Subrayado" aria-label="Subrayado" aria-pressed={editor.isActive("underline")}>
          <UnderlineIcon className="w-3.5 h-3.5" />
        </button>
        <button
          type="button"
          onMouseDown={noStealFocus}
          onClick={openLinkPopover}
          className={btnCls(editor.isActive("link"))}
          title="Enlace"
          aria-label="Enlace"
          aria-pressed={editor.isActive("link")}
        >
          <Link2 className="w-3.5 h-3.5" />
        </button>
        {variante === "prosa" && (
          <button type="button" onMouseDown={noStealFocus} onClick={() => editor.chain().focus().toggleBulletList().run()} className={btnCls(editor.isActive("bulletList"))} title="Lista con viñetas" aria-label="Lista con viñetas" aria-pressed={editor.isActive("bulletList")}>
            <ListIcon className="w-3.5 h-3.5" />
          </button>
        )}
        {linkPopoverOpen && (
          // Sin onMouseDown={noStealFocus} en este contenedor (a diferencia
          // de los botones): el <input> sí necesita el foco/clic nativo del
          // navegador para poder escribir y mover el cursor dentro de él.
          // autoFocus ya lo enfoca al abrir, sin pasar por un clic del
          // usuario, así que no compite con la selección del editor.
          <div className="absolute left-0 top-full mt-1 z-20 flex items-center gap-1.5 p-1.5 bg-white border border-gray-200 rounded-lg shadow-md">
            <input
              autoFocus
              value={linkDraft}
              onChange={(e) => setLinkDraft(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.preventDefault();
                  applyLink();
                } else if (e.key === "Escape") {
                  setLinkPopoverOpen(false);
                }
              }}
              // Aplicar/Quitar previenen el robo de foco (noStealFocus), así
              // que no disparan este blur — solo un clic fuera del popover
              // (en el editor o en cualquier otro lado) lo hace, que es
              // exactamente cuándo debe cerrarse.
              onBlur={() => setLinkPopoverOpen(false)}
              placeholder="https://…"
              className="w-56 text-xs border border-gray-200 rounded-md px-2 py-1 outline-none focus:border-[#0056D2]"
            />
            <button
              type="button"
              onMouseDown={noStealFocus}
              onClick={applyLink}
              className="px-2 py-1 text-xs font-medium text-white bg-[#0056D2] rounded-md flex-shrink-0"
            >
              Aplicar
            </button>
            {editor.isActive("link") && (
              <button
                type="button"
                onMouseDown={noStealFocus}
                onClick={removeLink}
                className="px-1.5 py-1 text-xs text-red-600 hover:underline flex-shrink-0"
              >
                Quitar
              </button>
            )}
          </div>
        )}
      </div>
      <div className="relative">
        {isEmpty && (
          <span className="absolute inset-0 text-inherit opacity-50 pointer-events-none">
            {placeholder}
          </span>
        )}
        <EditorContent
          editor={editor}
          className="outline-none [&_.ProseMirror]:outline-none [&_p]:my-0 [&_ul]:list-disc [&_ul]:pl-5 [&_a]:underline [&_a]:text-blue-600"
        />
      </div>
    </div>
  );
}

function VariantePicker({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  const opciones: { v: string; dot: string; activeCls: string; label: string }[] = [
    { v: "info", dot: "bg-blue-500", activeCls: "bg-blue-50 text-blue-700 ring-1 ring-blue-300", label: "Info" },
    { v: "warning", dot: "bg-amber-500", activeCls: "bg-amber-50 text-amber-700 ring-1 ring-amber-300", label: "Advertencia" },
    { v: "success", dot: "bg-green-500", activeCls: "bg-green-50 text-green-700 ring-1 ring-green-300", label: "Éxito" },
    { v: "danger", dot: "bg-red-500", activeCls: "bg-red-50 text-red-700 ring-1 ring-red-300", label: "Peligro" },
  ];
  return (
    <div className="mt-2 flex items-center gap-1.5 flex-wrap">
      {opciones.map((o) => (
        <button
          key={o.v}
          type="button"
          onClick={() => onChange(o.v)}
          className={`flex items-center gap-1.5 px-2 py-1 rounded-full text-[11px] font-medium transition-colors ${
            value === o.v ? o.activeCls : "text-gray-500 hover:bg-gray-100"
          }`}
        >
          <span className={`w-2.5 h-2.5 rounded-full ${o.dot}`} />
          {o.label}
        </button>
      ))}
    </div>
  );
}

// Input normal (no EditableTexto): renombrar una columna solo debe aplicarse
// al terminar de escribir (blur/Enter), nunca tecla a tecla — EditableTexto
// dispara onChange en cada tecleo, y como el nombre de columna ES la key de
// React de esta celda (headers viene de Object.keys), cambiarla en cada
// tecleo remontaría el campo y perdería el foco a la primera letra escrita.
function EditableHeaderCell({ value, onCommit }: { value: string; onCommit: (v: string) => void }) {
  const [draft, setDraft] = useState(value);
  return (
    <input
      value={draft}
      onChange={(e) => setDraft(e.target.value)}
      onBlur={() => onCommit(draft.trim())}
      onKeyDown={(e) => {
        if (e.key === "Enter") e.currentTarget.blur();
      }}
      className="w-full bg-transparent outline-none font-semibold text-gray-600"
    />
  );
}

function EstadoVacio({ mensaje }: { mensaje: string }) {
  return (
    <p className="my-5 text-sm text-gray-400 italic text-center border border-dashed border-gray-200 rounded-xl p-4">
      {mensaje}
    </p>
  );
}

// tipo_codigo es la llave estable que manda el backend (minúsculas, con
// guiones). Nunca usar tipo_nombre para dispatch.
function normalizeTipo(s: string | null | undefined): string {
  return (s ?? "").toLowerCase().trim();
}

// Selector de medio (imagen/video) con dos pestañas explícitas — Enlace /
// Subir archivo — en vez de un input de URL y un input de archivo apilados
// sin relación visible entre ellos. Solo se ve un método a la vez, así que
// nunca queda ambiguo cuál de los dos se va a guardar; cambiar de pestaña o
// elegir un archivo limpia el borrador del otro método.
export function MediaEdicion({
  url,
  accept,
  itemLabel,
  urlPlaceholder,
  urlHint,
  onChange,
}: {
  url: string | null;
  accept: string;
  itemLabel: string;
  urlPlaceholder: string;
  urlHint?: string;
  onChange: (v: { url?: string; archivo?: File }) => void;
}) {
  const [open, setOpen] = useState(false);
  const [tab, setTab] = useState<"url" | "archivo">("url");
  const [urlDraft, setUrlDraft] = useState(url ?? "");
  const [fileName, setFileName] = useState<string | null>(null);

  if (!open) {
    return (
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="w-full rounded-xl border border-dashed border-gray-300 text-sm text-gray-500 hover:text-gray-700 hover:border-gray-400 py-3 text-center"
      >
        {url ? `Cambiar ${itemLabel}` : `Agregar ${itemLabel}`}
      </button>
    );
  }

  const tabCls = (t: "url" | "archivo") =>
    `px-2.5 py-1 text-xs font-medium rounded-md transition-colors ${
      tab === t ? "bg-white text-gray-800 shadow-sm" : "text-gray-500 hover:text-gray-700"
    }`;

  return (
    <div className="rounded-xl border border-gray-200 p-3 space-y-2 bg-gray-50/60">
      <div className="flex gap-0.5 p-0.5 bg-gray-100 rounded-lg w-fit">
        <button type="button" onClick={() => setTab("url")} className={tabCls("url")}>
          Enlace
        </button>
        <button type="button" onClick={() => setTab("archivo")} className={tabCls("archivo")}>
          Subir archivo
        </button>
      </div>

      {tab === "url" ? (
        <div className="space-y-1">
          <input
            value={urlDraft}
            onChange={(e) => setUrlDraft(e.target.value)}
            onBlur={() => urlDraft !== url && onChange({ url: urlDraft })}
            placeholder={urlPlaceholder}
            className="w-full text-sm border border-gray-200 rounded-lg px-2.5 py-1.5"
          />
          {urlHint && <p className="text-[11px] text-gray-400">{urlHint}</p>}
        </div>
      ) : (
        <label className="flex items-center gap-2.5 cursor-pointer">
          <span className="px-2.5 py-1.5 text-xs font-medium rounded-lg bg-[#F0F6FF] text-[#0056D2] flex-shrink-0">
            Elegir archivo
          </span>
          <span className="text-xs text-gray-500 truncate">
            {fileName ?? "Ningún archivo elegido"}
          </span>
          <input
            type="file"
            accept={accept}
            className="hidden"
            onChange={(e) => {
              const file = e.target.files?.[0] ?? null;
              if (!file) return;
              onChange({ archivo: file });
              setFileName(file.name);
              setUrlDraft("");
            }}
          />
        </label>
      )}

      <div className="flex justify-end gap-2">
        {url && (
          <button
            type="button"
            onClick={() => {
              onChange({ url: "" });
              setUrlDraft("");
              setFileName(null);
            }}
            className="text-xs text-red-600 hover:underline"
          >
            Quitar {itemLabel}
          </button>
        )}
        <button type="button" onClick={() => setOpen(false)} className="text-xs text-gray-500 hover:underline">
          Cerrar
        </button>
      </div>
    </div>
  );
}

function VideoEdicion({
  url,
  onVideoChange,
}: {
  url: string | null;
  onVideoChange: (v: { url?: string; archivo?: File }) => void;
}) {
  return (
    <MediaEdicion
      url={url}
      accept="video/*"
      itemLabel="video"
      urlPlaceholder="https://www.youtube.com/watch?v=…"
      urlHint="YouTube, Vimeo o el link directo a un archivo de video."
      onChange={onVideoChange}
    />
  );
}

// embed_url es texto libre (sin validación de dominio en backend, ver
// contrato) — solo texto, sin opción de subir archivo (no aplica a un embed).
function EmbedEdicion({
  url,
  onEmbedUrlChange,
}: {
  url: string | null;
  onEmbedUrlChange: (url: string) => void;
}) {
  const [open, setOpen] = useState(false);
  const [urlDraft, setUrlDraft] = useState(url ?? "");

  if (!open) {
    return (
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="w-full rounded-xl border border-dashed border-gray-300 text-sm text-gray-500 hover:text-gray-700 hover:border-gray-400 py-3 text-center"
      >
        {url ? "Cambiar embed" : "Agregar embed"}
      </button>
    );
  }

  return (
    <div className="rounded-xl border border-gray-200 p-3 space-y-2 bg-gray-50/60">
      <input
        value={urlDraft}
        onChange={(e) => setUrlDraft(e.target.value)}
        onPaste={(e) => {
          // Canva (y otros sitios) a veces dan el snippet de embed completo
          // (<div>…<iframe src="…">…</iframe></div>), no solo el link — un
          // admin que pega eso aquí probablemente quiere justo la URL, nunca
          // el HTML crudo (este campo nunca ejecuta HTML, solo guarda un
          // string para el src de nuestro propio iframe). Si el portapapeles
          // trae un <iframe src="…">, extraemos esa URL; si no, el pegado
          // normal sigue su curso (pegar un link ya lo deja igual que antes).
          const text = e.clipboardData.getData("text");
          const match = text.match(/<iframe[^>]*\ssrc=["']([^"']+)["']/i);
          if (match) {
            e.preventDefault();
            setUrlDraft(match[1]);
          }
        }}
        onBlur={() => urlDraft !== url && onEmbedUrlChange(urlDraft)}
        placeholder="https://www.canva.com/design/…/view?embed"
        className="w-full text-sm border border-gray-200 rounded-lg px-2.5 py-1.5"
      />
      <p className="text-[11px] text-gray-400">
        Usa el link de &quot;Insertar en un sitio web&quot; de Canva (termina en{" "}
        <code>?embed</code>), no el de &quot;Compartir&quot;. También puedes pegar el
        código de embed completo — se detecta el link solo.
      </p>
      <div className="flex justify-end gap-2">
        {url && (
          <button
            type="button"
            onClick={() => {
              onEmbedUrlChange("");
              setUrlDraft("");
            }}
            className="text-xs text-red-600 hover:underline"
          >
            Quitar embed
          </button>
        )}
        <button type="button" onClick={() => setOpen(false)} className="text-xs text-gray-500 hover:underline">
          Cerrar
        </button>
      </div>
    </div>
  );
}

// Un video externo (YouTube/Vimeo) corre en un iframe de otro origen: no hay
// evento "terminó" que podamos escuchar, ni siquiera cuando el embed falla y
// el propio YouTube muestra su botón "Mirar en YouTube" dentro del iframe
// (ese botón es contenido cross-origin, inaccesible para nosotros). La única
// señal que sí podemos capturar es el clic del propio alumno en ESTE enlace,
// que abre el video en una pestaña nueva — se toma como evidencia suficiente
// de que accedió al contenido y se desbloquea continuar.
function VideoExternoContinuar({ url, onEnded }: { url: string; onEnded?: () => void }) {
  if (!onEnded) return null;
  return (
    <a
      href={url}
      target="_blank"
      rel="noopener noreferrer"
      onClick={() => onEnded()}
      className="inline-flex items-center gap-1.5 text-sm font-medium text-[#0056D2] hover:underline"
    >
      Ya vi este video — continuar
    </a>
  );
}

function VideoBloque({ url, streamUrl, onEnded }: { url: string | null; streamUrl: string | null; onEnded?: () => void }) {
  if (streamUrl) {
    return (
      <div className="rounded-xl overflow-hidden bg-black">
        <video src={streamUrl} controls className="w-full max-h-[480px]" onEnded={onEnded} />
      </div>
    );
  }

  if (!url) return null;

  if (url.includes("youtube.com") || url.includes("youtu.be")) {
    const videoId = url.includes("youtu.be")
      ? url.split("/").pop()?.split("?")[0]
      : new URLSearchParams(url.split("?")[1]).get("v");
    return (
      <div className="space-y-2">
        <div className="relative w-full pb-[56.25%] h-0 rounded-xl overflow-hidden bg-black">
          <iframe
            className="absolute inset-0 w-full h-full"
            src={`https://www.youtube.com/embed/${videoId}`}
            allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
            allowFullScreen
          />
        </div>
        <VideoExternoContinuar url={url} onEnded={onEnded} />
      </div>
    );
  }

  if (url.includes("vimeo.com")) {
    const videoId = url.split("/").pop();
    return (
      <div className="space-y-2">
        <div className="relative w-full pb-[56.25%] h-0 rounded-xl overflow-hidden bg-black">
          <iframe
            className="absolute inset-0 w-full h-full"
            src={`https://player.vimeo.com/video/${videoId}`}
            allow="autoplay; fullscreen; picture-in-picture"
            allowFullScreen
          />
        </div>
        <VideoExternoContinuar url={url} onEnded={onEnded} />
      </div>
    );
  }

  return (
    <div className="rounded-xl overflow-hidden bg-black">
      <video src={url} controls className="w-full max-h-[480px]" onEnded={onEnded} />
    </div>
  );
}

function ImagenEdicion({
  url,
  onImagenChange,
}: {
  url: string | null;
  onImagenChange: (v: { url?: string; archivo?: File }) => void;
}) {
  return (
    <MediaEdicion
      url={url}
      accept="image/*"
      itemLabel="imagen"
      urlPlaceholder="https://…"
      onChange={onImagenChange}
    />
  );
}

// La imagen real nunca se recorta (object-contain): detrás, la misma imagen
// ampliada y con blur rellena el espacio sobrante en vez de dejarlo en blanco
// o estirar/recortar la imagen principal para llenar el ancho.
function ImagenConFondoDifuminado({ url, alt }: { url: string; alt: string }) {
  return (
    <div className="relative w-full h-80 overflow-hidden rounded-xl bg-gray-100">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={url}
        alt=""
        aria-hidden="true"
        className="absolute inset-0 w-full h-full object-cover scale-110 blur-2xl opacity-60"
      />
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={url}
        alt={alt}
        className="relative w-full h-full object-contain"
      />
    </div>
  );
}

function ImagenBloque({
  url,
  texto,
  items,
  dinamico,
  vacioPlaceholder,
  modoEdicion,
}: {
  url: string | null;
  texto: string | null;
  items: string[] | null;
  dinamico: boolean;
  vacioPlaceholder?: boolean;
  modoEdicion?: ModoEdicion;
}) {
  const [open, setOpen] = useState(false);
  const hasItems = !!items?.length;

  // Compartido entre edición y solo lectura: el lienzo deshabilita los clics
  // sobre la vista colapsada (pointer-events-none en LienzoBloqueCard, para
  // que el clic seleccione el bloque en vez de disparar algo adentro), así
  // que "Interactivo" era una opción invisible — el admin no tenía forma de
  // confirmar el efecto sin salir al curso como alumno. Este botón explícito
  // (solo visible mientras se edita, nunca en la vista colapsada) deja probar
  // el mismo lightbox que ve el alumno sin depender del clic sobre la imagen.
  const lightbox = url && dinamico && open && (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4"
      onClick={() => setOpen(false)}
    >
      <button
        type="button"
        onClick={() => setOpen(false)}
        className="absolute top-4 right-4 text-white/80 hover:text-white"
        title="Cerrar"
        aria-label="Cerrar"
      >
        <X className="w-6 h-6" />
      </button>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={url}
        alt={stripRichTextTags(texto)}
        className="max-w-full max-h-full rounded-lg object-contain"
        onClick={(e) => e.stopPropagation()}
      />
    </div>
  );

  if (modoEdicion) {
    return (
      <div className="my-5 not-prose space-y-2">
        {url && <ImagenConFondoDifuminado url={url} alt={stripRichTextTags(texto)} />}
        {/* Siempre visible, nunca solo al pasar el mouse (group-hover): en
            pantallas táctiles no hay hover, así que un admin en tablet no
            tenía ninguna forma de descubrir que podía cambiar la imagen ya
            puesta. */}
        <ImagenEdicion url={url} onImagenChange={(v) => modoEdicion.onImagenChange?.(v)} />
        {dinamico && url && (
          <button
            type="button"
            onClick={() => setOpen(true)}
            className="inline-flex items-center gap-1.5 text-xs font-medium text-[#0056D2] hover:underline"
          >
            <ZoomIn className="w-3.5 h-3.5" />
            Vista previa: así se ve el clic para ampliar
          </button>
        )}
        <RichTextEditable
          value={texto ?? ""}
          onChange={(v) => modoEdicion.onTextoChange?.(v)}
          variante="prosa"
          placeholder="Escribe un texto para acompañar la imagen…"
          className="text-sm text-gray-700 leading-relaxed"
        />
        {hasItems && (
          <ul className="space-y-1.5 text-gray-700">
            {items!.map((item, i) => (
              <li key={i} className="flex items-start gap-2 text-sm">
                <span className="mt-1.5 w-1.5 h-1.5 rounded-full bg-blue-500 flex-shrink-0" />
                {String(item)}
              </li>
            ))}
          </ul>
        )}
        {lightbox}
      </div>
    );
  }

  if (!url && !texto && !hasItems) {
    return vacioPlaceholder ? (
      <EstadoVacio mensaje="Este bloque no tiene imagen ni texto todavía." />
    ) : null;
  }

  return (
    <div className="my-5 not-prose">
      {url && (
        <button
          type="button"
          onClick={() => dinamico && setOpen(true)}
          className={`block w-full rounded-xl overflow-hidden ${dinamico ? "cursor-zoom-in" : "cursor-default"}`}
        >
          <ImagenConFondoDifuminado url={url} alt={stripRichTextTags(texto)} />
        </button>
      )}
      {texto && (
        <div
          className={`text-sm text-gray-700 leading-relaxed [&_p]:my-0 ${url ? "mt-2" : ""}`}
          dangerouslySetInnerHTML={{ __html: sanitizeRichText(texto) }}
        />
      )}
      {hasItems && (
        <ul className={`space-y-1.5 text-gray-700 ${url || texto ? "mt-3" : ""}`}>
          {items!.map((item, i) => (
            <li key={i} className="flex items-start gap-2 text-sm">
              <span className="mt-1.5 w-1.5 h-1.5 rounded-full bg-blue-500 flex-shrink-0" />
              {String(item)}
            </li>
          ))}
        </ul>
      )}

      {lightbox}
    </div>
  );
}

function SlideCarousel({
  slides,
  variant,
}: {
  slides: ContenidoBloqueItemPlataforma[];
  variant: "presentacion" | "panel";
}) {
  const [index, setIndex] = useState(0);
  if (!slides.length) return null;

  const slide = slides[index];
  const go = (dir: -1 | 1) =>
    setIndex((i) => (i + dir + slides.length) % slides.length);

  return (
    <div className="not-prose">
      <div className="relative rounded-xl overflow-hidden bg-gray-900 min-h-[220px]">
        {(slide.imagen_url || slide.imagen_archivo) && (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={slide.imagen_url || slide.imagen_archivo || ""}
            alt={slide.titulo ?? ""}
            className="absolute inset-0 w-full h-full object-cover opacity-70"
          />
        )}
        <div className="relative z-10 p-5 flex flex-col justify-end min-h-[220px] text-white">
          {slide.titulo && <h4 className="text-lg font-bold mb-1">{slide.titulo}</h4>}
          {slide.texto && <p className="text-sm text-white/90 mb-2">{slide.texto}</p>}
          {!!slide.items?.length && (
            <ol className="text-sm space-y-0.5 list-decimal list-inside text-white/90">
              {slide.items.map((it, i) => (
                <li key={i}>{it}</li>
              ))}
            </ol>
          )}
        </div>

        {slides.length > 1 && (
          <>
            <button
              type="button"
              onClick={() => go(-1)}
              className="absolute left-2 top-1/2 -translate-y-1/2 z-10 p-1.5 rounded-full bg-black/40 text-white hover:bg-black/60"
              title="Anterior"
              aria-label="Diapositiva anterior"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => go(1)}
              className="absolute right-2 top-1/2 -translate-y-1/2 z-10 p-1.5 rounded-full bg-black/40 text-white hover:bg-black/60"
              title="Siguiente"
              aria-label="Siguiente diapositiva"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </>
        )}
      </div>

      {variant === "panel" ? (
        <div className="mt-2 h-1.5 w-full bg-gray-200 rounded-full overflow-hidden">
          <div
            className="h-full bg-green-500 transition-all"
            style={{ width: `${((index + 1) / slides.length) * 100}%` }}
          />
        </div>
      ) : (
        slides.length > 1 && (
          <div className="mt-2 flex justify-center gap-1.5">
            {slides.map((_, i) => (
              <button
                key={i}
                type="button"
                onClick={() => setIndex(i)}
                className={`w-1.5 h-1.5 rounded-full transition-colors ${i === index ? "bg-gray-800" : "bg-gray-300"}`}
                title={`Ir a la diapositiva ${i + 1}`}
                aria-label={`Ir a la diapositiva ${i + 1}`}
              />
            ))}
          </div>
        )
      )}
    </div>
  );
}

function TarjetasBloque({ tarjetas }: { tarjetas: ContenidoBloqueItemPlataforma[] }) {
  if (!tarjetas.length) return null;
  return (
    <div className="not-prose grid grid-cols-2 sm:grid-cols-3 gap-3">
      {tarjetas.map((card, i) => (
        <div
          key={i}
          className="relative rounded-xl overflow-hidden bg-gray-900 min-h-[120px] flex items-center justify-center text-center p-3"
        >
          {(card.imagen_url || card.imagen_archivo) && (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={card.imagen_url || card.imagen_archivo || ""}
              alt={card.titulo ?? ""}
              className="absolute inset-0 w-full h-full object-cover opacity-50"
            />
          )}
          <div className="relative z-10">
            <p className="text-white font-bold text-sm">{card.titulo}</p>
            {card.texto && <p className="text-white/90 text-xs mt-1">{card.texto}</p>}
          </div>
        </div>
      ))}
    </div>
  );
}

export default function BloqueRenderer({ bloque, onVideoEnd, vacioPlaceholder, modoEdicion }: Props) {
  const tipo = normalizeTipo(bloque.tipo_codigo);
  const variante = bloque.variante?.toLowerCase();

  if (tipo === "video" || tipo === "texto-video") {
    if (modoEdicion) {
      return (
        <div className="my-5 space-y-2">
          {(bloque.video_url || bloque.video_stream_url) && (
            <VideoBloque url={bloque.video_url} streamUrl={bloque.video_stream_url} onEnded={onVideoEnd} />
          )}
          <VideoEdicion
            url={bloque.video_url}
            onVideoChange={(v) => modoEdicion.onVideoChange?.(v)}
          />
        </div>
      );
    }
    if (vacioPlaceholder && !bloque.video_url && !bloque.video_stream_url) {
      return <EstadoVacio mensaje="Este bloque no tiene video todavía." />;
    }
    return (
      <div className="my-5">
        <VideoBloque url={bloque.video_url} streamUrl={bloque.video_stream_url} onEnded={onVideoEnd} />
      </div>
    );
  }

  if (tipo === "embed") {
    if (modoEdicion) {
      return (
        <div className="my-5 space-y-2 not-prose">
          {bloque.embed_url && (
            <div className="space-y-1">
              <div className="relative w-full pb-[56.25%] h-0 rounded-xl overflow-hidden bg-gray-100">
                <iframe
                  className="absolute inset-0 w-full h-full"
                  src={bloque.embed_url}
                  loading="lazy"
                  allowFullScreen
                />
              </div>
              {/* Un sitio que bloquea insertarse aquí deja el iframe en
                  blanco sin ningún error detectable desde JS (X-Frame-Options
                  no dispara onError) — este enlace es la única forma honesta
                  de que el admin verifique si el embed realmente carga. */}
              <a
                href={bloque.embed_url}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-block text-xs text-[#0056D2] hover:underline"
              >
                ¿No ves nada arriba? Abrir en una pestaña nueva para comprobar el enlace
              </a>
            </div>
          )}
          <EmbedEdicion
            url={bloque.embed_url}
            onEmbedUrlChange={(url) => modoEdicion.onEmbedUrlChange?.(url)}
          />
        </div>
      );
    }
    if (!bloque.embed_url) {
      return vacioPlaceholder ? (
        <EstadoVacio mensaje="Este bloque no tiene un embed todavía." />
      ) : null;
    }
    return (
      <div className="my-5 not-prose relative w-full pb-[56.25%] h-0 rounded-xl overflow-hidden bg-gray-100">
        <iframe
          className="absolute inset-0 w-full h-full"
          src={bloque.embed_url}
          loading="lazy"
          allowFullScreen
        />
      </div>
    );
  }

  if (tipo === "lista" || tipo === "pasos") {
    const items = (bloque.items as string[] | null) ?? [];
    if (modoEdicion) {
      const onItemsChange = modoEdicion.onItemsChange ?? (() => {});
      return (
        <ul className="my-4 space-y-1.5 text-gray-700">
          {items.map((item, i) => (
            <li key={i} className="flex items-start gap-2 text-sm group">
              <span className="mt-1.5 w-1.5 h-1.5 rounded-full bg-blue-500 flex-shrink-0" />
              <EditableTexto
                value={item}
                onChange={(v) => onItemsChange(items.map((it, j) => (j === i ? v : it)))}
                placeholder="Elemento de la lista…"
                className="flex-1"
              />
              <button
                type="button"
                onClick={() => onItemsChange(items.filter((_, j) => j !== i))}
                className="opacity-40 group-hover:opacity-100 text-gray-300 hover:text-red-500 flex-shrink-0"
                title="Quitar elemento" aria-label="Quitar elemento"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </li>
          ))}
          <li>
            <button
              type="button"
              onClick={() => onItemsChange([...items, ""])}
              className="text-xs text-[#0056D2] hover:underline"
            >
              + Agregar elemento
            </button>
          </li>
        </ul>
      );
    }
    if (!items.length) {
      return vacioPlaceholder ? <EstadoVacio mensaje="Esta lista no tiene elementos todavía." /> : null;
    }
    return (
      <ul className="my-4 space-y-1.5 text-gray-700">
        {items.map((item, i) => (
          <li key={i} className="flex items-start gap-2 text-sm">
            <span className="mt-1.5 w-1.5 h-1.5 rounded-full bg-blue-500 flex-shrink-0" />
            {String(item)}
          </li>
        ))}
      </ul>
    );
  }

  if (tipo === "callout" || tipo === "alerta") {
    const styles: Record<string, string> = {
      info: "bg-blue-50 border-blue-200 text-blue-800",
      warning: "bg-amber-50 border-amber-200 text-amber-800",
      success: "bg-green-50 border-green-200 text-green-800",
      danger: "bg-red-50 border-red-200 text-red-800",
    };
    if (modoEdicion) {
      return (
        <div className={`my-4 border rounded-xl p-4 text-sm ${styles[variante ?? "info"] ?? styles.info}`}>
          <RichTextEditable
            value={bloque.texto ?? ""}
            onChange={(v) => modoEdicion.onTextoChange?.(v)}
            variante="prosa"
            placeholder="Escribe el texto del aviso…"
            className=""
          />
          <VariantePicker
            value={variante ?? "info"}
            onChange={(v) => modoEdicion.onVarianteChange?.(v)}
          />
        </div>
      );
    }
    if (vacioPlaceholder && !bloque.texto) {
      return <EstadoVacio mensaje="Este bloque no tiene texto todavía." />;
    }
    return (
      <div
        className={`my-4 border rounded-xl p-4 text-sm [&_p]:my-0 ${styles[variante ?? "info"] ?? styles.info}`}
        dangerouslySetInnerHTML={{ __html: sanitizeRichText(bloque.texto) }}
      />
    );
  }

  if (tipo === "texto-imagen" || tipo === "texto-elemento-dinamico") {
    return (
      <ImagenBloque
        url={bloque.imagen_url || bloque.imagen_archivo}
        texto={bloque.texto}
        items={bloque.items as string[] | null}
        dinamico={variante === "dinamico"}
        vacioPlaceholder={vacioPlaceholder}
        modoEdicion={modoEdicion}
      />
    );
  }

  if (tipo === "texto-paneles" || tipo === "texto-presentacion" || tipo === "texto-presentacion-paneles") {
    const slides = bloque.bloque_items ?? [];
    if (!bloque.texto && !slides.length) {
      return vacioPlaceholder ? <EstadoVacio mensaje="Este bloque no tiene paneles todavía." /> : null;
    }
    return (
      <div className="my-5">
        {bloque.texto && (
          <div
            className="text-sm text-gray-700 leading-relaxed [&_p]:my-0"
            dangerouslySetInnerHTML={{ __html: sanitizeRichText(bloque.texto) }}
          />
        )}
        {!!slides.length && (
          <div className={bloque.texto ? "mt-2" : ""}>
            <SlideCarousel
              slides={slides}
              variant={tipo === "texto-paneles" || tipo === "texto-presentacion-paneles" ? "panel" : "presentacion"}
            />
          </div>
        )}
      </div>
    );
  }

  if (tipo === "texto-tarjetas") {
    const tarjetas = bloque.bloque_items ?? [];
    if (!bloque.texto && !tarjetas.length) {
      return vacioPlaceholder ? <EstadoVacio mensaje="Este bloque no tiene tarjetas todavía." /> : null;
    }
    return (
      <div className="my-5">
        {bloque.texto && (
          <div
            className="text-sm text-gray-700 leading-relaxed [&_p]:my-0"
            dangerouslySetInnerHTML={{ __html: sanitizeRichText(bloque.texto) }}
          />
        )}
        {!!tarjetas.length && (
          <div className={bloque.texto ? "mt-2" : ""}>
            <TarjetasBloque tarjetas={tarjetas} />
          </div>
        )}
      </div>
    );
  }

  if (tipo === "tabla") {
    const filas = (bloque.filas as Record<string, string>[] | null) ?? [];
    if (modoEdicion) {
      const onFilasChange = modoEdicion.onFilasChange ?? (() => {});
      const headers = filas.length ? Object.keys(filas[0]) : ["columna1", "columna2"];

      function addColumn() {
        let n = headers.length + 1;
        while (headers.includes(`columna${n}`)) n++;
        const key = `columna${n}`;
        onFilasChange(filas.length ? filas.map((f) => ({ ...f, [key]: "" })) : [{ [key]: "" }]);
      }
      function removeColumn(h: string) {
        onFilasChange(
          filas.map((f) => {
            const rest = { ...f };
            delete rest[h];
            return rest;
          }),
        );
      }
      function renameColumn(h: string, nuevo: string) {
        if (!nuevo || nuevo === h || headers.includes(nuevo)) return;
        onFilasChange(
          filas.map((f) => {
            const rest: Record<string, string> = {};
            for (const k of Object.keys(f)) rest[k === h ? nuevo : k] = f[k];
            return rest;
          }),
        );
      }

      return (
        <div className="my-5 overflow-x-auto rounded-xl border border-gray-200">
          <table className="w-full text-sm text-left border-collapse">
            <thead className="bg-gray-50">
              <tr>
                {headers.map((h) => (
                  <th key={h} className="px-4 py-2.5 font-semibold text-gray-600 border-b border-gray-200 group">
                    <div className="flex items-center gap-1.5">
                      <EditableHeaderCell value={h} onCommit={(v) => renameColumn(h, v)} />
                      {headers.length > 1 && (
                        <button
                          type="button"
                          onClick={() => removeColumn(h)}
                          className="opacity-40 group-hover:opacity-100 text-gray-300 hover:text-red-500 flex-shrink-0"
                          title="Quitar columna" aria-label="Quitar columna"
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  </th>
                ))}
                <th className="w-8 border-b border-gray-200">
                  <button
                    type="button"
                    onClick={addColumn}
                    className="text-gray-400 hover:text-[#0056D2]"
                    title="Agregar columna" aria-label="Agregar columna"
                  >
                    +
                  </button>
                </th>
              </tr>
            </thead>
            <tbody>
              {filas.map((fila, i) => (
                <tr key={i} className="border-b border-gray-100 last:border-0 hover:bg-gray-50 group">
                  {headers.map((h) => (
                    <td key={h} className="px-4 py-2.5 text-gray-700">
                      <EditableTexto
                        value={fila[h] ?? ""}
                        onChange={(v) =>
                          onFilasChange(filas.map((f, j) => (j === i ? { ...f, [h]: v } : f)))
                        }
                        placeholder=""
                        className=""
                      />
                    </td>
                  ))}
                  <td className="px-2">
                    <button
                      type="button"
                      onClick={() => onFilasChange(filas.filter((_, j) => j !== i))}
                      className="opacity-40 group-hover:opacity-100 text-gray-300 hover:text-red-500"
                      title="Quitar fila" aria-label="Quitar fila"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          <button
            type="button"
            onClick={() =>
              onFilasChange([...filas, Object.fromEntries(headers.map((h) => [h, ""]))])
            }
            className="m-2 text-xs text-[#0056D2] hover:underline"
          >
            + Agregar fila
          </button>
        </div>
      );
    }
    if (!filas.length) {
      return vacioPlaceholder ? <EstadoVacio mensaje="Esta tabla no tiene filas todavía." /> : null;
    }
    const headers = Object.keys(filas[0]);
    return (
      <div className="my-5 overflow-x-auto rounded-xl border border-gray-200">
        <table className="w-full text-sm text-left border-collapse">
          <thead className="bg-gray-50">
            <tr>
              {headers.map((h) => (
                <th
                  key={h}
                  className="px-4 py-2.5 font-semibold text-gray-600 border-b border-gray-200"
                >
                  {h}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {filas.map((fila, i) => (
              <tr
                key={i}
                className="border-b border-gray-100 last:border-0 hover:bg-gray-50"
              >
                {headers.map((h) => (
                  <td key={h} className="px-4 py-2.5 text-gray-700">
                    {fila[h]}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    );
  }

  // Texto con variantes (h1/h2/cita/alerta-info y el párrafo por defecto)
  const variantWrapperCls: Record<string, string> =
    variante === "h1" || variante === "titulo"
      ? { div: "text-xl font-semibold text-gray-900 my-5" }
      : variante === "h2" || variante === "subtitulo"
        ? { div: "text-lg font-semibold text-gray-800 my-4" }
        : variante === "cita" || variante === "quote"
          ? { div: "border-l-4 border-blue-400 pl-4 my-4 text-gray-600 italic text-sm" }
          : variante === "alerta" || variante === "info"
            ? { div: "my-4 bg-blue-50 border border-blue-200 rounded-xl p-4 text-sm text-blue-800" }
            : { div: "my-3 text-gray-700 text-sm leading-relaxed" };

  if (modoEdicion) {
    return (
      <div className={variantWrapperCls.div}>
        <RichTextEditable
          value={bloque.texto ?? ""}
          onChange={(v) => modoEdicion.onTextoChange?.(v)}
          variante="prosa"
          placeholder="Escribe el contenido…"
          className=""
        />
      </div>
    );
  }

  if (vacioPlaceholder && !bloque.texto) {
    return <EstadoVacio mensaje="Este bloque no tiene contenido todavía." />;
  }
  // div, no h2/h3/p: el HTML saneado puede traer <p> anidado (un párrafo por
  // Enter) — un <p>/<h2>/<h3> no puede contener otro <p> válidamente (el
  // navegador cierra el tag exterior antes de tiempo y rompe el layout). El
  // peso visual del título/subtítulo se conserva por clase, no por la
  // etiqueta semántica.
  if (variante === "h1" || variante === "titulo") {
    return (
      <div
        className="text-xl font-semibold text-gray-900 my-5 [&_p]:my-0"
        dangerouslySetInnerHTML={{ __html: sanitizeRichText(bloque.texto) }}
      />
    );
  }
  if (variante === "h2" || variante === "subtitulo") {
    return (
      <div
        className="text-lg font-semibold text-gray-800 my-4 [&_p]:my-0"
        dangerouslySetInnerHTML={{ __html: sanitizeRichText(bloque.texto) }}
      />
    );
  }
  if (variante === "cita" || variante === "quote") {
    return (
      <blockquote
        className="border-l-4 border-blue-400 pl-4 my-4 text-gray-600 italic text-sm [&_p]:my-0"
        dangerouslySetInnerHTML={{ __html: sanitizeRichText(bloque.texto) }}
      />
    );
  }
  if (variante === "alerta" || variante === "info") {
    return (
      <div
        className="my-4 bg-blue-50 border border-blue-200 rounded-xl p-4 text-sm text-blue-800 [&_p]:my-0"
        dangerouslySetInnerHTML={{ __html: sanitizeRichText(bloque.texto) }}
      />
    );
  }

  return (
    <div
      className="my-3 text-gray-700 text-sm leading-relaxed [&_p]:my-0"
      dangerouslySetInnerHTML={{ __html: sanitizeRichText(bloque.texto) }}
    />
  );
}