"use client";

import { useEffect, useId, useRef, useState } from "react";
import {
  ChevronLeft, ChevronRight, X, Bold, Italic, Underline as UnderlineIcon, List as ListIcon, Link2, ZoomIn,
  AlignLeft, AlignCenter, AlignJustify, RefreshCw, CheckCircle2, XCircle,
} from "lucide-react";
import { EditorContent, Extension, Mark, useEditor } from "@tiptap/react";
import StarterKit from "@tiptap/starter-kit";
import Underline from "@tiptap/extension-underline";
import Link from "@tiptap/extension-link";
import {
  ALINEACIONES,
  alineacionDesdeEstilo,
  sanitizeRichText,
  stripRichTextTags,
  type Alineacion,
} from "@/app/components/dash/capacitacion/bloques/bloque-utils";
import {
  errorDeArchivo,
  FORMATOS_IMAGEN,
  medidaPara,
  textoRecomendacion,
  type MedidaImagen,
} from "@/app/components/dash/capacitacion/bloques/medidas-imagen";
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
  onPieChange?: (pie: PieDeImagen) => void;
  onRespuestaVerdaderoChange?: (respuesta: boolean) => void;
  onExplicacionChange?: (explicacion: string) => void;
}

// Pie de imagen: referencia de toda imagen de contenido. La descripción es
// obligatoria cuando hay imagen (el backend la exige) y también se usa como
// texto alternativo; fuente y fecha son opcionales (p. ej. "Archivo INEGI",
// "Marzo 2024").
export interface PieDeImagen {
  imagen_descripcion: string;
  imagen_fuente: string;
  imagen_fecha: string;
}

export function piePartes(pie: Partial<PieDeImagen> | null | undefined): string[] {
  if (!pie) return [];
  const partes: string[] = [];
  const d = pie.imagen_descripcion?.trim();
  const f = pie.imagen_fuente?.trim();
  const t = pie.imagen_fecha?.trim();
  if (d) partes.push(d);
  if (f) partes.push(`Fuente: ${f}`);
  if (t) partes.push(t);
  return partes;
}

// Contenido del <figcaption>: "Descripción · Fuente: X · Fecha".
export function PieDeImagenTexto({
  pie,
  className = "",
}: {
  pie: Partial<PieDeImagen> | null | undefined;
  className?: string;
}) {
  const partes = piePartes(pie);
  if (!partes.length) return null;
  return (
    <figcaption className={`text-xs text-gray-600 leading-snug ${className}`}>
      {partes.join(" · ")}
    </figcaption>
  );
}

// Campos del pie de imagen para el editor (bloques y sus ítems). Se muestran
// solo cuando hay imagen; la descripción vacía se marca como inválida.
export function PieDeImagenEdicion({
  pie,
  onChange,
  etiqueta = "imagen",
}: {
  pie: Partial<PieDeImagen>;
  onChange: (pie: PieDeImagen) => void;
  etiqueta?: string;
}) {
  const valor: PieDeImagen = {
    imagen_descripcion: pie.imagen_descripcion ?? "",
    imagen_fuente: pie.imagen_fuente ?? "",
    imagen_fecha: pie.imagen_fecha ?? "",
  };
  const faltaDescripcion = !valor.imagen_descripcion.trim();
  const errorId = useId();
  const set = (campo: keyof PieDeImagen, v: string) => onChange({ ...valor, [campo]: v });
  const input =
    "w-full border rounded-lg px-2.5 py-1.5 text-xs focus:outline-none focus:ring-1 focus:ring-blue-400";
  return (
    <fieldset className="rounded-lg border border-gray-200 bg-gray-50 p-2.5 space-y-2">
      <legend className="px-1 text-xs font-semibold text-gray-700">
        Pie de {etiqueta}
      </legend>
      <label className="block text-xs text-gray-700">
        Descripción <span aria-hidden="true" className="text-red-600">*</span>
        <input
          type="text"
          value={valor.imagen_descripcion}
          onChange={(e) => set("imagen_descripcion", e.target.value)}
          maxLength={300}
          required
          aria-invalid={faltaDescripcion}
          aria-describedby={faltaDescripcion ? errorId : undefined}
          placeholder="¿Qué muestra la imagen?"
          className={`${input} mt-0.5 ${faltaDescripcion ? "border-red-400" : "border-gray-300"}`}
        />
      </label>
      {faltaDescripcion && (
        <p id={errorId} className="text-xs text-red-700">
          La descripción del pie de {etiqueta} es obligatoria.
        </p>
      )}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
        <label className="block text-xs text-gray-700">
          Fuente (opcional)
          <input
            type="text"
            value={valor.imagen_fuente}
            onChange={(e) => set("imagen_fuente", e.target.value)}
            maxLength={200}
            placeholder="Autor, archivo o sitio"
            className={`${input} mt-0.5 border-gray-300`}
          />
        </label>
        <label className="block text-xs text-gray-700">
          Fecha (opcional)
          <input
            type="text"
            value={valor.imagen_fecha}
            onChange={(e) => set("imagen_fecha", e.target.value)}
            maxLength={100}
            placeholder="Ej. Marzo 2024"
            className={`${input} mt-0.5 border-gray-300`}
          />
        </label>
      </div>
    </fieldset>
  );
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
  // "Verdadero o falso" (R16): la plataforma manda la respuesta al servidor y
  // recibe el resultado. Sin esta función (editor, vista previa) el resultado
  // se simula con la respuesta correcta que el editor ya conoce.
  onResponderQuiz?: (bloqueId: number, opcionId: number) => Promise<ResultadoQuiz>;
}

export interface ResultadoQuiz {
  correcta: boolean;
  // Texto de la opción correcta ("Verdadero"/"Falso"), si el servidor la dio.
  respuestaCorrecta: string | null;
  explicacion: string;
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
// Alineación de párrafos (R08) sin dependencias nuevas: un atributo global
// del párrafo que se guarda como class="text-center|text-justify" — las
// únicas clases que dejan pasar los dos saneadores (frontend y backend).
const AlineacionDeParrafo = Extension.create({
  name: "alineacionDeParrafo",
  addGlobalAttributes() {
    return [
      {
        types: ["paragraph"],
        attributes: {
          alineacion: {
            default: null,
            parseHTML: (el: HTMLElement) =>
              ALINEACIONES.find((a) => el.classList.contains(`text-${a}`)) ?? null,
            renderHTML: (attrs: { alineacion?: Alineacion | null }) =>
              attrs.alineacion ? { class: `text-${attrs.alineacion}` } : {},
          },
        },
      },
    ];
  },
});

// Tamaños de fuente permitidos en el editor.
const TAMANOS_FUENTE = [
  "14px",
  "16px",
  "20px",
  "24px",
  "28px",
  "32px",
];

const TamanoDeFuente = Mark.create({
  name: "tamanoFuente",

  addAttributes() {
    return {
      size: {
        default: null,

        parseHTML: (element) => {
          const size = element.style.fontSize;

          return TAMANOS_FUENTE.includes(size)
            ? size
            : null;
        },

        renderHTML: (attributes) => {
          if (!attributes.size) {
            return {};
          }

          return {
            style: `font-size: ${attributes.size}`,
          };
        },
      },
    };
  },

  parseHTML() {
    return [
      {
        tag: "span[style]",
        getAttrs: (element) => {
          if (typeof element === "string") {
            return false;
          }

          return TAMANOS_FUENTE.includes(
            element.style.fontSize
          )
            ? {}
            : false;
        },
      },
    ];
  },

  renderHTML({ HTMLAttributes }) {
    return ["span", HTMLAttributes, 0];
  },
});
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
      StarterKit.configure({
        link: false,
        underline: false,
      }),
      Underline,
      Link,
      AlineacionDeParrafo,
      TamanoDeFuente,
    ],
        content: value,
    immediatelyRender: false,
    editorProps: {
      // Limpia al pegar, no solo al guardar (plan §7): evita que el
      // instructor vea por un instante formato externo que luego
      // desaparece al salir del campo.
      transformPastedHTML: (html: string) => sanitizeRichText(alineacionDesdeEstilo(html)),
      // Nombre accesible del área de texto (role="textbox" de ProseMirror):
      // sin él, un lector de pantalla solo anuncia "cuadro de texto".
      attributes: {
        "aria-label": placeholder.replace(/…$/, ""),
        "aria-multiline": "true",
      },
    },
    onUpdate: ({ editor }) => {
      const html = editor.getHTML();
      onChange(html);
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
        <select
          value={editor.getAttributes("tamanoFuente").size ?? ""}
          onChange={(e) => {
            const size = e.target.value;

            if (size) {
              editor
                .chain()
                .focus()
                .setMark("tamanoFuente", { size })
                .run();
            } else {
              editor
                .chain()
                .focus()
                .unsetMark("tamanoFuente")
                .run();
            }
          }}
          aria-label="Tamaño de fuente"
          title="Tamaño de fuente"
          className="mx-1 h-7 cursor-pointer rounded-md border border-gray-200 bg-white px-1 text-xs text-gray-700 outline-none hover:border-gray-400 focus:border-[#0056D2]"
        >
          <option value="">Tamaño</option>

          {TAMANOS_FUENTE.map((size) => (
            <option key={size} value={size}>
              {size}
            </option>
          ))}
        </select>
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
        <span aria-hidden="true" className="mx-0.5 h-4 w-px bg-gray-200" />
        {([
          [null, "Alinear a la izquierda", AlignLeft],
          ["center", "Centrar", AlignCenter],
          ["justify", "Justificar", AlignJustify],
        ] as const).map(([alineacion, nombre, Icono]) => {
          const activa = alineacion
            ? editor.isActive("paragraph", { alineacion })
            : !ALINEACIONES.some((a) => editor.isActive("paragraph", { alineacion: a }));
          return (
            <button
              key={nombre}
              type="button"
              onMouseDown={noStealFocus}
              onClick={() => editor.chain().focus().updateAttributes("paragraph", { alineacion }).run()}
              className={btnCls(activa)}
              title={nombre}
              aria-label={nombre}
              aria-pressed={activa}
            >
              <Icono className="w-3.5 h-3.5" />
            </button>
          );
        })}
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
          className="outline-none [&_.ProseMirror]:outline-none [&_p]:my-0 [&_ul]:list-disc [&_ul]:pl-5 [&_ol]:list-decimal [&_ol]:pl-5 [&_a]:underline [&_a]:text-blue-600"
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
  medida,
}: {
  url: string | null;
  accept: string;
  itemLabel: string;
  urlPlaceholder: string;
  urlHint?: string;
  onChange: (v: { url?: string; archivo?: File }) => void;
  // Imágenes (R14): medida de referencia del tipo de bloque — se muestra y
  // se valida el archivo (formato y peso) antes de aceptarlo.
  medida?: MedidaImagen;
}) {
  const [open, setOpen] = useState(false);
  const [tab, setTab] = useState<"url" | "archivo">("url");
  const [urlDraft, setUrlDraft] = useState(url ?? "");
  const [fileName, setFileName] = useState<string | null>(null);
  const [errorArchivo, setErrorArchivo] = useState<string | null>(null);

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

      {medida && <p className="text-[11px] text-gray-600">{textoRecomendacion(medida)}</p>}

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
            accept={medida ? FORMATOS_IMAGEN : accept}
            className="hidden"
            onChange={(e) => {
              const file = e.target.files?.[0] ?? null;
              if (!file) return;
              const error = medida ? errorDeArchivo(file, medida) : null;
              setErrorArchivo(error);
              if (error) {
                e.target.value = "";
                return;
              }
              onChange({ archivo: file });
              setFileName(file.name);
              setUrlDraft("");
            }}
          />
        </label>
      )}
      {errorArchivo && (
        <p role="alert" className="text-xs text-red-700">
          {errorArchivo}
        </p>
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
  tipoCodigo,
}: {
  url: string | null;
  onImagenChange: (v: { url?: string; archivo?: File }) => void;
  tipoCodigo: string;
}) {
  return (
    <MediaEdicion
      url={url}
      accept="image/*"
      itemLabel="imagen"
      urlPlaceholder="https://…"
      onChange={onImagenChange}
      medida={medidaPara(tipoCodigo)}
    />
  );
}

// La imagen real nunca se recorta (object-contain): detrás, la misma imagen
// ampliada y con blur rellena el espacio sobrante en vez de dejarlo en blanco
// o estirar/recortar la imagen principal para llenar el ancho.
function ImagenConFondoDifuminado({
  url,
  alt,
  orientacion = "horizontal",
}: {
  url: string;
  alt: string;
  orientacion?: "horizontal" | "vertical";
}) {
  const esVertical = orientacion === "vertical";

  return (
    <div
      className={`relative overflow-hidden rounded-xl bg-gray-100 ${
        esVertical
          ? "aspect-[3/4] w-full max-w-sm mx-auto"
          : "aspect-video w-full"
      }`}
    >
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={url}
        alt={alt}
        className="absolute inset-0 h-full w-full object-cover"
      />
    </div>
  );
}

function ImagenBloque({
  tipoCodigo,
  url,
  texto,
  items,
  dinamico,
  vacioPlaceholder,
  modoEdicion,
  pie,
  orientacion = "horizontal",
}: {
  tipoCodigo: string;
  url: string | null;
  texto: string | null;
  items: string[] | null;
  dinamico: boolean;
  vacioPlaceholder?: boolean;
  modoEdicion?: ModoEdicion;
  pie?: Partial<BloqueContenido>;
  orientacion?: "horizontal" | "vertical";
}) {
  const [open, setOpen] = useState(false);
  const hasItems = !!items?.length;
  // La descripción del pie es el texto alternativo; si un bloque antiguo no
  // la tiene, se cae al texto del bloque como antes.
  const alt = pie?.imagen_descripcion?.trim() || stripRichTextTags(texto);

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
        alt={alt}
        className="max-w-full max-h-full rounded-lg object-contain"
        onClick={(e) => e.stopPropagation()}
      />
    </div>
  );

  if (modoEdicion) {
    return (
      <div className="my-5 not-prose space-y-2">
        {url && <ImagenConFondoDifuminado url={url} alt={alt} orientacion={orientacion} />}
        {/* Siempre visible, nunca solo al pasar el mouse (group-hover): en
            pantallas táctiles no hay hover, así que un admin en tablet no
            tenía ninguna forma de descubrir que podía cambiar la imagen ya
            puesta. */}
        <ImagenEdicion
          url={url}
          tipoCodigo={tipoCodigo}
          onImagenChange={(v) => modoEdicion.onImagenChange?.(v)}
        />
        {url && (
          <PieDeImagenEdicion
            pie={pie ?? {}}
            onChange={(v) => modoEdicion.onPieChange?.(v)}
          />
        )}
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
        <figure className="m-0">
          <button
            type="button"
            onClick={() => dinamico && setOpen(true)}
            className={`block w-full rounded-xl overflow-hidden ${dinamico ? "cursor-zoom-in" : "cursor-default"}`}
          >
            <ImagenConFondoDifuminado url={url} alt={alt} orientacion={orientacion} />
          </button>
          <PieDeImagenTexto pie={pie} className="mt-1.5" />
        </figure>
      )}
      {texto && (
        <div
          className={`text-sm text-gray-700 leading-relaxed [&_p]:my-0 [&_ul]:list-disc [&_ul]:pl-5 [&_ol]:list-decimal [&_ol]:pl-5 [&_a]:underline ${url ? "mt-2" : ""}`}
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

// "Verdadero o falso" (R16): una afirmación, dos botones y, al responder, si
// acertó, cuál era la respuesta correcta y una explicación breve. Se puede
// volver a intentar; cada intento queda registrado en el servidor.
const OPCIONES_VF = ["Verdadero", "Falso"] as const;

function mensajeDeErrorQuiz(err: unknown): string {
  const data = (err as { data?: unknown } | null)?.data;
  if (typeof data === "string" && data.trim()) return data;
  if (data && typeof data === "object") {
    for (const valor of Object.values(data as Record<string, unknown>)) {
      if (typeof valor === "string") return valor;
      if (Array.isArray(valor) && typeof valor[0] === "string") return valor[0];
    }
  }
  return "No se pudo registrar tu respuesta. Inténtalo de nuevo.";
}

function VerdaderoFalsoBloque({
  bloque,
  modoEdicion,
  vacioPlaceholder,
  onResponder,
}: {
  bloque: BloqueContenido;
  modoEdicion?: ModoEdicion;
  vacioPlaceholder?: boolean;
  onResponder?: (bloqueId: number, opcionId: number) => Promise<ResultadoQuiz>;
}) {
  const idBase = useId();
  const [resultado, setResultado] = useState<ResultadoQuiz | null>(null);
  const [elegida, setElegida] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [enviando, setEnviando] = useState(false);

  if (modoEdicion) {
    const respuesta = bloque.respuesta_verdadero;
    return (
      <div className="my-5 not-prose space-y-3 rounded-xl border border-gray-200 bg-gray-50 p-4">
        <RichTextEditable
          value={bloque.texto ?? ""}
          onChange={(v) => modoEdicion.onTextoChange?.(v)}
          variante="prosa"
          placeholder="Escribe la afirmación que el colaborador debe calificar…"
          className="text-sm text-gray-800 leading-relaxed"
        />
        <fieldset>
          <legend className="text-xs font-semibold text-gray-700">Respuesta correcta</legend>
          <div className="mt-1 flex gap-4">
            {OPCIONES_VF.map((op) => (
              <label key={op} className="flex items-center gap-1.5 text-sm text-gray-700">
                <input
                  type="radio"
                  name={`${idBase}-respuesta`}
                  checked={respuesta === (op === "Verdadero")}
                  onChange={() => modoEdicion.onRespuestaVerdaderoChange?.(op === "Verdadero")}
                />
                {op}
              </label>
            ))}
          </div>
          {respuesta == null && (
            <p className="mt-1 text-xs text-amber-700">Elige cuál es la respuesta correcta.</p>
          )}
        </fieldset>
        <div>
          <label htmlFor={`${idBase}-explicacion`} className="text-xs font-semibold text-gray-700">
            Explicación (se muestra después de responder)
          </label>
          <textarea
            id={`${idBase}-explicacion`}
            value={bloque.explicacion ?? ""}
            onChange={(e) => modoEdicion.onExplicacionChange?.(e.target.value)}
            rows={2}
            placeholder="Por qué la respuesta es esa, en una o dos frases."
            className="mt-1 w-full rounded-md border border-gray-300 bg-white p-2 text-sm"
          />
        </div>
      </div>
    );
  }

  if (!stripRichTextTags(bloque.texto).trim()) {
    return vacioPlaceholder ? <EstadoVacio mensaje="Esta pregunta no tiene afirmación todavía." /> : null;
  }

  async function responder(op: (typeof OPCIONES_VF)[number]) {
    setElegida(op);
    setError(null);
    if (onResponder) {
      const opcion = bloque.opciones?.find((o) => o.texto === op);
      if (!opcion) {
        setError("Esta pregunta todavía no tiene sus respuestas configuradas.");
        return;
      }
      setEnviando(true);
      try {
        setResultado(await onResponder(bloque.id, opcion.id));
      } catch (err) {
        setError(mensajeDeErrorQuiz(err));
      } finally {
        setEnviando(false);
      }
      return;
    }
    // Vista previa del editor: se simula con la respuesta que ya conoce.
    if (bloque.respuesta_verdadero == null) {
      setError("Vista previa: todavía no se eligió la respuesta correcta.");
      return;
    }
    const correcta = bloque.respuesta_verdadero ? "Verdadero" : "Falso";
    setResultado({ correcta: op === correcta, respuestaCorrecta: correcta, explicacion: bloque.explicacion ?? "" });
  }

  return (
    <div className="my-5 not-prose rounded-xl border border-gray-200 bg-white p-4">
      <p className="text-xs font-semibold uppercase tracking-wide text-[#0056D2]">Verdadero o falso</p>
      <div
        id={`${idBase}-afirmacion`}
        className="mt-1 text-sm text-gray-800 leading-relaxed [&_p]:my-0 [&_a]:underline"
        dangerouslySetInnerHTML={{ __html: sanitizeRichText(bloque.texto) }}
      />
      {!resultado ? (
        <div role="group" aria-labelledby={`${idBase}-afirmacion`} className="mt-3 flex flex-wrap gap-2">
          {OPCIONES_VF.map((op) => (
            <button
              key={op}
              type="button"
              disabled={enviando}
              onClick={() => responder(op)}
              className="min-h-11 rounded-lg border border-[#0056D2] px-5 text-sm font-semibold text-[#0056D2] hover:bg-blue-50 disabled:opacity-60"
            >
              {op}
            </button>
          ))}
        </div>
      ) : null}
      <div role="status" aria-live="polite">
        {resultado && (
          <div
            className={`mt-3 rounded-lg border p-3 text-sm ${
              resultado.correcta ? "border-green-200 bg-green-50 text-green-900" : "border-red-200 bg-red-50 text-red-900"
            }`}
          >
            <p className="flex items-center gap-1.5 font-semibold">
              {resultado.correcta ? (
                <CheckCircle2 className="h-4 w-4" aria-hidden />
              ) : (
                <XCircle className="h-4 w-4" aria-hidden />
              )}
              {resultado.correcta ? "¡Correcto!" : "Incorrecto"}
            </p>
            <p className="mt-1">
              Respondiste: {elegida}.
              {!resultado.correcta && resultado.respuestaCorrecta && (
                <> La respuesta correcta es: {resultado.respuestaCorrecta}.</>
              )}
            </p>
            {resultado.explicacion && <p className="mt-1">{resultado.explicacion}</p>}
            <button
              type="button"
              onClick={() => {
                setResultado(null);
                setElegida(null);
              }}
              className="mt-2 text-sm font-semibold underline"
            >
              Intentar de nuevo
            </button>
          </div>
        )}
      </div>
      {error && (
        <p role="alert" className="mt-2 text-sm text-red-700">
          {error}
        </p>
      )}
    </div>
  );
}

// "Solo imagen" (R15): una imagen 16:9 con su pie, sin texto ni lista.
function SoloImagenBloque({
  url,
  pie,
  vacioPlaceholder,
  modoEdicion,
  orientacion = "horizontal",
}: {
  url: string | null;
  pie?: Partial<PieDeImagen>;
  vacioPlaceholder?: boolean;
  modoEdicion?: ModoEdicion;
  orientacion?: "horizontal" | "vertical";
}) {
  const alt = pie?.imagen_descripcion?.trim() ?? "";
  if (modoEdicion) {
    return (
      <div className="my-5 not-prose space-y-2">
        {url && <ImagenConFondoDifuminado url={url} alt={alt} orientacion={orientacion} />}
        <ImagenEdicion
          url={url}
          tipoCodigo="solo-imagen"
          onImagenChange={(v) => modoEdicion.onImagenChange?.(v)}
        />
        {url && (
          <PieDeImagenEdicion pie={pie ?? {}} onChange={(v) => modoEdicion.onPieChange?.(v)} />
        )}
      </div>
    );
  }
  if (!url) {
    return vacioPlaceholder ? <EstadoVacio mensaje="Este bloque no tiene imagen todavía." /> : null;
  }
  return (
    <figure className="my-5 not-prose m-0">
      <ImagenConFondoDifuminado url={url} alt={alt} orientacion={orientacion}/>
      <PieDeImagenTexto pie={pie} className="mt-1.5" />
    </figure>
  );
}

// Reporte dic 2026, apartado 4 (opción B): presentación y paneles conservan
// cada uno un uso propio.
//  - Presentación: avance en orden con flechas (sin dar la vuelta),
//    desplazamiento lateral, formato horizontal 16:9 y barra de progreso.
//  - Paneles: pestañas en cualquier orden, el contenido aparece de forma
//    gradual, formato compacto (imagen 4:3 con el texto al lado) y la pestaña
//    activa marcada como indicador.
function imagenDeItem(it: ContenidoBloqueItemPlataforma): string {
  return it.imagen_url || it.imagen_archivo || "";
}

function Presentacion({ slides }: { slides: ContenidoBloqueItemPlataforma[] }) {
  const [index, setIndex] = useState(0);
  const idBase = useId();
  if (!slides.length) return null;
  const actual = Math.min(index, slides.length - 1);
  const slide = slides[actual];
  const primera = actual === 0;
  const ultima = actual === slides.length - 1;
  const ir = (i: number) => setIndex(Math.max(0, Math.min(slides.length - 1, i)));

  return (
    <section
      aria-roledescription="presentación"
      aria-label="Presentación"
      className="not-prose"
      onKeyDown={(e) => {
        if (e.key === "ArrowRight") ir(actual + 1);
        if (e.key === "ArrowLeft") ir(actual - 1);
      }}
    >
      <div className="relative rounded-xl overflow-hidden bg-gray-900 aspect-video min-h-[220px]">
        <div
          className="flex h-full transition-transform duration-500 ease-out motion-reduce:transition-none"
          style={{ transform: `translateX(-${actual * 100}%)` }}
        >
          {slides.map((it, i) => {
            const img = imagenDeItem(it);
            const visible = i === actual;
            return (
              <div
                key={it.id ?? i}
                role="group"
                aria-roledescription="diapositiva"
                aria-label={`${i + 1} de ${slides.length}`}
                aria-hidden={!visible}
                inert={!visible}
                className="relative w-full h-full flex-shrink-0"
              >
                {img && (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={img}
                    alt={it.imagen_descripcion?.trim() || it.titulo || ""}
                    className="absolute inset-0 w-full h-full object-cover opacity-70"
                  />
                )}
                <div className="relative z-10 p-5 sm:px-14 flex flex-col justify-end h-full text-white bg-gradient-to-t from-black/60 to-transparent">
                  {it.titulo && <h4 className="text-lg font-bold mb-1">{it.titulo}</h4>}
                  {it.texto && <p className="text-sm text-white/90 mb-2">{it.texto}</p>}
                  {!!it.items?.length && (
                    <ol className="text-sm space-y-0.5 list-decimal list-inside text-white/90">
                      {it.items.map((x, j) => (
                        <li key={j}>{x}</li>
                      ))}
                    </ol>
                  )}
                </div>
              </div>
            );
          })}
        </div>

        {slides.length > 1 && (
          <>
            <button
              type="button"
              onClick={() => ir(actual - 1)}
              disabled={primera}
              className="absolute left-2 top-1/2 -translate-y-1/2 z-20 p-2 rounded-full bg-black/50 text-white hover:bg-black/70 disabled:opacity-30 disabled:cursor-not-allowed"
              title="Anterior"
              aria-label="Diapositiva anterior"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => ir(actual + 1)}
              disabled={ultima}
              className="absolute right-2 top-1/2 -translate-y-1/2 z-20 p-2 rounded-full bg-black/50 text-white hover:bg-black/70 disabled:opacity-30 disabled:cursor-not-allowed"
              title="Siguiente"
              aria-label="Siguiente diapositiva"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </>
        )}
      </div>
      {imagenDeItem(slide) && (
        <figure className="m-0">
          <PieDeImagenTexto pie={slide} className="mt-1.5" />
        </figure>
      )}

      {/* Progreso: barra + texto (el texto es lo que anuncia el lector). */}
      <div className="mt-2 flex items-center gap-3">
        <div aria-hidden className="h-1.5 flex-1 bg-gray-200 rounded-full overflow-hidden">
          <div
            className="h-full bg-[#0056D2] transition-all duration-500 motion-reduce:transition-none"
            style={{ width: `${((actual + 1) / slides.length) * 100}%` }}
          />
        </div>
        <p id={`${idBase}-progreso`} aria-live="polite" className="text-xs text-gray-600 tabular-nums">
          Diapositiva {actual + 1} de {slides.length}
        </p>
      </div>
    </section>
  );
}

function Paneles({ paneles }: { paneles: ContenidoBloqueItemPlataforma[] }) {
  const [index, setIndex] = useState(0);
  const idBase = useId();
  const tabsRef = useRef<(HTMLButtonElement | null)[]>([]);
  if (!paneles.length) return null;
  const actual = Math.min(index, paneles.length - 1);
  const panel = paneles[actual];
  const img = imagenDeItem(panel);
  const nombre = (it: ContenidoBloqueItemPlataforma, i: number) => it.titulo?.trim() || `Panel ${i + 1}`;

  function elegir(i: number) {
    const n = (i + paneles.length) % paneles.length;
    setIndex(n);
    tabsRef.current[n]?.focus();
  }

  return (
    <div className="not-prose rounded-xl border border-gray-200 bg-white overflow-hidden">
      {/* Patrón de pestañas WAI-ARIA: flechas, Inicio y Fin mueven el foco;
          solo la pestaña activa entra en el orden de tabulación. */}
      <div role="tablist" aria-label="Paneles" className="flex overflow-x-auto border-b border-gray-200 bg-gray-50">
        {paneles.map((it, i) => {
          const activa = i === actual;
          return (
            <button
              key={it.id ?? i}
              ref={(el) => {
                tabsRef.current[i] = el;
              }}
              type="button"
              role="tab"
              id={`${idBase}-tab-${i}`}
              aria-selected={activa}
              aria-controls={`${idBase}-panel`}
              tabIndex={activa ? 0 : -1}
              onClick={() => setIndex(i)}
              onKeyDown={(e) => {
                if (e.key === "ArrowRight") { e.preventDefault(); elegir(i + 1); }
                if (e.key === "ArrowLeft") { e.preventDefault(); elegir(i - 1); }
                if (e.key === "Home") { e.preventDefault(); elegir(0); }
                if (e.key === "End") { e.preventDefault(); elegir(paneles.length - 1); }
              }}
              className={`px-4 py-2.5 text-sm font-medium whitespace-nowrap border-b-2 -mb-px transition-colors ${
                activa
                  ? "border-[#0056D2] text-[#0056D2] bg-white"
                  : "border-transparent text-gray-600 hover:text-gray-900"
              }`}
            >
              {nombre(it, i)}
            </button>
          );
        })}
      </div>

      <div
        key={actual}
        role="tabpanel"
        id={`${idBase}-panel`}
        aria-labelledby={`${idBase}-tab-${actual}`}
        className={`p-4 grid gap-4 animate-in fade-in duration-500 motion-reduce:animate-none ${img ? "sm:grid-cols-2" : ""}`}
      >
        {img && (
          <figure className="m-0">
            <div className="aspect-[4/3] rounded-lg overflow-hidden bg-gray-100">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={img}
                alt={panel.imagen_descripcion?.trim() || panel.titulo || ""}
                className="w-full h-full object-contain"
              />
            </div>
            <PieDeImagenTexto pie={panel} className="mt-1.5" />
          </figure>
        )}
        <div className="min-w-0 text-gray-800">
          <h4 className="text-base font-bold text-gray-900">{nombre(panel, actual)}</h4>
          {panel.texto && <p className="mt-1 text-sm leading-relaxed">{panel.texto}</p>}
          {!!panel.items?.length && (
            <ul className="mt-2 text-sm space-y-1 list-disc pl-5">
              {panel.items.map((x, j) => (
                <li key={j}>{x}</li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </div>
  );
}

// Cara de una tarjeta: imagen de fondo atenuada y el texto encima.
function CaraDeTarjeta({
  imagen,
  alt,
  children,
  className = "",
}: {
  imagen: string;
  alt: string;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <div
      // 4:3 (R14), igual en el frente y el reverso de la tarjeta.
      className={`rounded-xl overflow-hidden bg-gray-900 aspect-[4/3] flex items-center justify-center text-center p-3 ${className}`}
    >
      {imagen && (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={imagen} alt={alt} className="absolute inset-0 w-full h-full object-cover opacity-50" />
      )}
      <div className="relative z-10">{children}</div>
    </div>
  );
}

// Tarjeta con segunda imagen (R07): se voltea con clic, Enter o Espacio.
// Frente = imagen + título; reverso = segunda imagen + texto. La cara oculta
// queda fuera del árbol accesible (aria-hidden) y el pie mostrado es el de la
// imagen visible.
function TarjetaGiratoria({ card }: { card: ContenidoBloqueItemPlataforma }) {
  const [volteada, setVolteada] = useState(false);
  const frente = card.imagen_url || card.imagen_archivo || "";
  const reverso = card.imagen_reverso_url || card.imagen_reverso_archivo || "";
  const pieReverso = {
    imagen_descripcion: card.imagen_reverso_descripcion,
    imagen_fuente: card.imagen_reverso_fuente,
    imagen_fecha: card.imagen_reverso_fecha,
  };
  const pista = (texto: string) => (
    <span className="absolute top-1.5 right-1.5 z-10 inline-flex items-center gap-1 rounded-full bg-black/50 px-1.5 py-0.5 text-[10px] font-medium text-white">
      <RefreshCw aria-hidden="true" className="w-3 h-3" />
      {texto}
    </span>
  );
  return (
    <figure className="m-0">
      <button
        type="button"
        aria-pressed={volteada}
        onClick={() => setVolteada((v) => !v)}
        className="block w-full rounded-xl [perspective:800px] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0056D2]"
      >
        <div
          className={`relative transition-transform duration-500 motion-reduce:transition-none [transform-style:preserve-3d] ${
            volteada ? "[transform:rotateY(180deg)]" : ""
          }`}
        >
          <div aria-hidden={volteada} className="relative [backface-visibility:hidden]">
            <CaraDeTarjeta imagen={frente} alt={card.imagen_descripcion?.trim() || card.titulo || ""}>
              <p className="text-white font-bold text-sm">{card.titulo}</p>
            </CaraDeTarjeta>
            {pista("Voltear")}
          </div>
          <div
            aria-hidden={!volteada}
            className="absolute inset-0 [backface-visibility:hidden] [transform:rotateY(180deg)]"
          >
            <CaraDeTarjeta
              imagen={reverso}
              alt={card.imagen_reverso_descripcion?.trim() || ""}
              className="h-full"
            >
              {card.texto ? (
                <p className="text-white text-xs">{card.texto}</p>
              ) : (
                <p className="text-white font-bold text-sm">{card.titulo}</p>
              )}
            </CaraDeTarjeta>
            {pista("Volver")}
          </div>
        </div>
      </button>
      <PieDeImagenTexto pie={volteada ? pieReverso : frente ? card : null} className="mt-1" />
    </figure>
  );
}

function TarjetasBloque({ tarjetas }: { tarjetas: ContenidoBloqueItemPlataforma[] }) {
  if (!tarjetas.length) return null;
  return (
    <div className="not-prose grid grid-cols-2 sm:grid-cols-3 gap-3">
      {tarjetas.map((card, i) =>
        card.imagen_reverso_url || card.imagen_reverso_archivo ? (
          <TarjetaGiratoria key={i} card={card} />
        ) : (
          <figure key={i} className="m-0">
            <CaraDeTarjeta
              imagen={card.imagen_url || card.imagen_archivo || ""}
              alt={card.imagen_descripcion?.trim() || card.titulo || ""}
              className="relative"
            >
              <p className="text-white font-bold text-sm">{card.titulo}</p>
              {card.texto && <p className="text-white/90 text-xs mt-1">{card.texto}</p>}
            </CaraDeTarjeta>
            {(card.imagen_url || card.imagen_archivo) && (
              <PieDeImagenTexto pie={card} className="mt-1" />
            )}
          </figure>
        ),
      )}
    </div>
  );
}

export default function BloqueRenderer({ bloque, onVideoEnd, vacioPlaceholder, modoEdicion, onResponderQuiz }: Props) {
  const tipo = normalizeTipo(bloque.tipo_codigo);
  const variante = bloque.variante?.toLowerCase();

  if (tipo === "verdadero-falso") {
    return (
      <VerdaderoFalsoBloque
        bloque={bloque}
        modoEdicion={modoEdicion}
        vacioPlaceholder={vacioPlaceholder}
        onResponder={onResponderQuiz}
      />
    );
  }

  if (tipo === "video" || tipo === "texto-video") {
    // "Texto con video" (R11) lleva además su texto enriquecido, con el mismo
    // formato que el resto de bloques (párrafos, negritas, enlaces,
    // alineación); "Video" sigue siendo solo el video.
    const conTexto = tipo === "texto-video";
    const tieneVideo = !!(bloque.video_url || bloque.video_stream_url);
    if (modoEdicion) {
      return (
        <div className="my-5 space-y-2">
          {tieneVideo && (
            <VideoBloque url={bloque.video_url} streamUrl={bloque.video_stream_url} onEnded={onVideoEnd} />
          )}
          <VideoEdicion
            url={bloque.video_url}
            onVideoChange={(v) => modoEdicion.onVideoChange?.(v)}
          />
          {conTexto && (
            <RichTextEditable
              value={bloque.texto ?? ""}
              onChange={(v) => modoEdicion.onTextoChange?.(v)}
              variante="prosa"
              placeholder="Escribe un texto para acompañar el video…"
              className="text-sm text-gray-700 leading-relaxed"
            />
          )}
        </div>
      );
    }
    const texto = conTexto && bloque.texto ? sanitizeRichText(bloque.texto) : "";
    if (!tieneVideo && !texto) {
      return vacioPlaceholder ? <EstadoVacio mensaje="Este bloque no tiene video todavía." /> : null;
    }
    return (
      <div className="my-5">
        {tieneVideo && (
          <VideoBloque url={bloque.video_url} streamUrl={bloque.video_stream_url} onEnded={onVideoEnd} />
        )}
        {texto && (
          <div
            className={`text-sm text-gray-700 leading-relaxed [&_p]:my-0 [&_ul]:list-disc [&_ul]:pl-5 [&_ol]:list-decimal [&_ol]:pl-5 [&_a]:underline ${tieneVideo ? "mt-3" : ""}`}
            dangerouslySetInnerHTML={{ __html: texto }}
          />
        )}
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
        className={`my-4 border rounded-xl p-4 text-sm [&_p]:my-0 [&_ul]:list-disc [&_ul]:pl-5 [&_ol]:list-decimal [&_ol]:pl-5 [&_a]:underline ${styles[variante ?? "info"] ?? styles.info}`}
        dangerouslySetInnerHTML={{ __html: sanitizeRichText(bloque.texto) }}
      />
    );
  }

  if (tipo === "solo-imagen") {
    return (
      <SoloImagenBloque
        url={bloque.imagen_url || bloque.imagen_archivo}
        pie={bloque}
        vacioPlaceholder={vacioPlaceholder}
        modoEdicion={modoEdicion}
        orientacion={bloque.orientacion_imagen}
      />
    );
  }

  if (tipo === "texto-imagen" || tipo === "texto-elemento-dinamico") {
    return (
      <ImagenBloque
        tipoCodigo={tipo}
        url={bloque.imagen_url || bloque.imagen_archivo}
        texto={bloque.texto}
        items={bloque.items as string[] | null}
        dinamico={variante === "dinamico"}
        vacioPlaceholder={vacioPlaceholder}
        modoEdicion={modoEdicion}
        pie={bloque}
        orientacion={bloque.orientacion_imagen}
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
            className="text-sm text-gray-700 leading-relaxed [&_p]:my-0 [&_ul]:list-disc [&_ul]:pl-5 [&_ol]:list-decimal [&_ol]:pl-5 [&_a]:underline"
            dangerouslySetInnerHTML={{ __html: sanitizeRichText(bloque.texto) }}
          />
        )}
        {!!slides.length && (
          <div className={bloque.texto ? "mt-2" : ""}>
            {/* El bloque combinado "Texto con presentación y paneles" se
                muestra como presentación (sus ítems son diapositivas, 16:9). */}
            {tipo === "texto-paneles" ? <Paneles paneles={slides} /> : <Presentacion slides={slides} />}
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
            className="text-sm text-gray-700 leading-relaxed [&_p]:my-0 [&_ul]:list-disc [&_ul]:pl-5 [&_ol]:list-decimal [&_ol]:pl-5 [&_a]:underline"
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
        className="text-xl font-semibold text-gray-900 my-5 [&_p]:my-0 [&_ul]:list-disc [&_ul]:pl-5 [&_ol]:list-decimal [&_ol]:pl-5 [&_a]:underline"
        dangerouslySetInnerHTML={{ __html: sanitizeRichText(bloque.texto) }}
      />
    );
  }
  if (variante === "h2" || variante === "subtitulo") {
    return (
      <div
        className="text-lg font-semibold text-gray-800 my-4 [&_p]:my-0 [&_ul]:list-disc [&_ul]:pl-5 [&_ol]:list-decimal [&_ol]:pl-5 [&_a]:underline"
        dangerouslySetInnerHTML={{ __html: sanitizeRichText(bloque.texto) }}
      />
    );
  }
  if (variante === "cita" || variante === "quote") {
    return (
      <blockquote
        className="border-l-4 border-blue-400 pl-4 my-4 text-gray-600 italic text-sm [&_p]:my-0 [&_ul]:list-disc [&_ul]:pl-5 [&_ol]:list-decimal [&_ol]:pl-5 [&_a]:underline"
        dangerouslySetInnerHTML={{ __html: sanitizeRichText(bloque.texto) }}
      />
    );
  }
  if (variante === "alerta" || variante === "info") {
    return (
      <div
        className="my-4 bg-blue-50 border border-blue-200 rounded-xl p-4 text-sm text-blue-800 [&_p]:my-0 [&_ul]:list-disc [&_ul]:pl-5 [&_ol]:list-decimal [&_ol]:pl-5 [&_a]:underline"
        dangerouslySetInnerHTML={{ __html: sanitizeRichText(bloque.texto) }}
      />
    );
  }

  return (
    <div
      className="my-3 text-gray-700 text-sm leading-relaxed [&_p]:my-0 [&_ul]:list-disc [&_ul]:pl-5 [&_ol]:list-decimal [&_ol]:pl-5 [&_a]:underline"
      dangerouslySetInnerHTML={{ __html: sanitizeRichText(bloque.texto) }}
    />
  );
}