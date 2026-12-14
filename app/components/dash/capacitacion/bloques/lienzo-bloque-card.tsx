"use client";

import { createElement, useEffect, useState } from "react";
import { Trash2, Edit2, Copy, GripVertical, Check } from "lucide-react";
import Swal from "sweetalert2";
import { useSortable } from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import {
  useUpdateBloqueMutation,
  useDeleteBloqueMutation,
  useCreateBloqueMutation,
} from "@/redux/features/capacitacion/capacitacionApiSlice";
import { ContenidoBloque, BloqueForm } from "@/redux/features/types/capacitacion/types";
import { TipoBloque } from "@/redux/features/types/catalagos/cat";
import BloqueRenderer from "@/app/components/plataforma/bloque-renderer";
import { IconBtn } from "../shared-ui";
import {
  normalizeTipo,
  esEdicionEnLienzo,
  bloqueIcon,
  useFilePreviewUrl,
  pieDe,
  faltaPieDeImagen,
  appendPieDeImagen,
  mensajeDeError,
  MENSAJE_PIE_FALTANTE,
  camposVerdaderoFalso,
  faltaRespuestaCorrecta,
  MENSAJE_RESPUESTA_FALTANTE,
} from "./bloque-utils";
import { toBloqueContenido, buildPreviewBloque, fileFieldFor } from "./bloques-section";

// Ícono + nombre del tipo de bloque, para la cabecera de la tarjeta (colapsada
// o expandida) — permite identificar cada bloque en el lienzo sin tener que
// abrirlo. Componente propio (no una const con el ícono en el cuerpo de
// LienzoBloqueCard) para que el ícono se resuelva dentro de su propio closure,
// igual que ya hace LibraryPanel en bloques-section.tsx.
function TipoBadge({ tipoCodigo, tipoNombre }: { tipoCodigo: string; tipoNombre: string }) {
  return (
    <>
      {createElement(bloqueIcon(tipoCodigo), { className: "w-3.5 h-3.5 text-gray-500 flex-shrink-0" })}
      <span className="text-[11px] font-medium text-gray-500 truncate">{tipoNombre}</span>
    </>
  );
}

// Reemplazo directo de la antigua SortableBloqueCard dentro del mismo
// <SortableContext> (bloques-section.tsx) — conserva exactamente el mismo
// mecanismo de arrastre (useSortable) para que reordenar bloques siga
// funcionando igual que antes de esta spec (lienzo-wysiwyg, Non-goals).
//
// Para los tipos cubiertos por lienzo-wysiwyg (esEdicionEnLienzo), seleccionar
// el bloque lo expande en el propio lienzo con BloqueRenderer en modoEdicion —
// nada de formulario lateral. Para los tipos fuera de alcance (tarjetas,
// paneles, presentaciones), seleccionar solo resalta la tarjeta; la edición
// real sigue ocurriendo en el Sheet de PropertiesPanel, sin cambios.
export function LienzoBloqueCard({
  bloque,
  selected,
  onSelect,
  onSaved,
  onDeleted,
  onDuplicate,
  registerSave,
}: {
  bloque: ContenidoBloque;
  selected: boolean;
  onSelect: () => void;
  onSaved: () => void;
  onDeleted: () => void;
  onDuplicate: () => void;
  // El orquestador (BloquesSection) guarda aquí la referencia a handleSave
  // mientras este bloque está seleccionado y es editable en lienzo, para
  // poder guardarlo antes de cambiar la selección a otro bloque sin pasar
  // por el botón "Guardar y cerrar" de esta tarjeta.
  registerSave: (fn: (() => Promise<boolean>) | null) => void;
}) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({
    id: bloque.id,
  });
  const style = { transform: CSS.Transform.toString(transform), transition };

  const [updateBloque, { isLoading: saving }] = useUpdateBloqueMutation();
  const [deleteBloque] = useDeleteBloqueMutation();
  const tipoCodigo = normalizeTipo(bloque.tipo_codigo) || "texto";
  const editableEnLienzo = esEdicionEnLienzo(tipoCodigo);

  // imagen_url NO se precarga aquí (a diferencia de los demás campos): su
  // valor en `form` se usa en buildPreviewBloque como señal de "el usuario
  // tocó la imagen" para decidir si anular imagen_archivo (ver comentario en
  // buildPreviewBloque). Si se precargara, quedaría "definido" desde el
  // montaje en TODOS los bloques, y cualquier imagen subida por archivo
  // dejaría de mostrarse en cuanto el bloque se abre para editar otra cosa.
  const [form, setForm] = useState<Partial<BloqueForm>>({
    texto: bloque.texto ?? "",
    variante: bloque.variante ?? "",
    items: bloque.items ?? [],
    filas: bloque.filas ?? [],
    video_url: bloque.video_url ?? "",
    embed_url: bloque.embed_url ?? "",
    ...pieDe(bloque),
    ...camposVerdaderoFalso(bloque),
  });
  const [file, setFile] = useState<File | null>(null);
  const filePreviewUrl = useFilePreviewUrl(file);
  const esImagen = fileFieldFor(tipoCodigo) === "imagen_archivo";
  // form.imagen_url solo existe cuando el usuario tocó la imagen (ver arriba).
  const tieneImagen =
    esImagen &&
    (!!file ||
      (form.imagen_url !== undefined
        ? !!form.imagen_url
        : !!(bloque.imagen_url || bloque.imagen_archivo)));

  async function handleSave(): Promise<boolean> {
    if (faltaRespuestaCorrecta(tipoCodigo, form)) {
      Swal.fire({ icon: "warning", title: "Falta la respuesta correcta", text: MENSAJE_RESPUESTA_FALTANTE });
      return false;
    }
    if (faltaPieDeImagen(tieneImagen, form)) {
      Swal.fire({ icon: "warning", title: "Falta el pie de imagen", text: MENSAJE_PIE_FALTANTE });
      return false;
    }
    try {
      let body: Partial<BloqueForm> | FormData = form;
      if (file) {
        const fd = new FormData();
        if (form.texto) fd.append("texto", form.texto);
        if (form.variante) fd.append("variante", form.variante);
        fd.append(fileFieldFor(tipoCodigo), file);
        if (esImagen) appendPieDeImagen(fd, form);
        body = fd;
      }
      await updateBloque({ id: bloque.id, body }).unwrap();
      setFile(null);
      onSaved();
      return true;
    } catch (err) {
      Swal.fire({ icon: "error", title: "Error", text: mensajeDeError(err, "No se pudo guardar.") });
      return false;
    }
  }

  async function handleSaveAndClose() {
    if (!(await handleSave())) return;
    // Ya se guardó: se retira el guardado registrado para que al cerrar
    // (onSelect → trySelect) el orquestador no vuelva a enviar el mismo PATCH.
    registerSave(null);
    onSelect();
  }

  // Mientras este bloque está abierto y es editable en lienzo, el
  // orquestador puede guardarlo por su cuenta (p.ej. al seleccionar otro
  // bloque) — se registra en cada render porque handleSave cierra sobre
  // form/file, que cambian con cada edición.
  useEffect(() => {
    if (!selected || !editableEnLienzo) return;
    registerSave(handleSave);
    return () => registerSave(null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selected, editableEnLienzo, form, file]);

  async function handleDelete() {
    const r = await Swal.fire({
      icon: "warning",
      title: "¿Eliminar bloque?",
      showCancelButton: true,
      cancelButtonText: "Cancelar",
      confirmButtonText: "Sí",
      confirmButtonColor: "#dc2626",
    });
    if (!r.isConfirmed) return;
    try {
      await deleteBloque(bloque.id).unwrap();
      onDeleted();
    } catch {
      Swal.fire({ icon: "error", title: "Error", text: "No se pudo eliminar." });
    }
  }

  const dragHandle = (
    <button
      type="button"
      {...attributes}
      {...listeners}
      className="p-1 text-gray-300 hover:text-gray-500 cursor-grab active:cursor-grabbing flex-shrink-0"
      title="Arrastrar para reordenar"
    >
      <GripVertical className="w-3.5 h-3.5" />
    </button>
  );

  // No seleccionado, o seleccionado pero fuera de alcance de esta spec
  // (tarjetas/paneles/presentaciones siguen editándose en el Sheet): render
  // de solo lectura, igual que SortableBloqueCard antes de esta spec.
  //
  // vacioPlaceholder siempre va en true aquí (ya no depende de `selected`):
  // la regla es "¿tiene contenido?", no "¿está seleccionado?" — un bloque
  // vacío debe mostrar su mensaje de estado vacío sin importar si está
  // colapsado, nunca una tarjeta en blanco.
  if (!selected || !editableEnLienzo) {
    return (
      <div
        id={`bloque-${bloque.id}`}
        ref={setNodeRef}
        style={style}
        className={`border rounded-lg bg-white transition-colors ${
          selected ? "border-[#0056D2] ring-1 ring-[#0056D2]/30" : "border-gray-200"
        } ${isDragging ? "opacity-60 z-10" : ""}`}
      >
        <div className="flex items-center justify-between px-2 py-1.5 border-b border-gray-100">
          <div className="flex items-center gap-1.5 min-w-0">
            {dragHandle}
            <TipoBadge tipoCodigo={tipoCodigo} tipoNombre={bloque.tipo_nombre} />
          </div>
          <div className="flex items-center gap-0.5 flex-shrink-0">
            <IconBtn onClick={onSelect} title="Editar">
              <Edit2 className="w-3 h-3" />
            </IconBtn>
            <IconBtn onClick={onDuplicate} title="Duplicar">
              <Copy className="w-3 h-3" />
            </IconBtn>
            <IconBtn onClick={handleDelete} danger title="Eliminar">
              <Trash2 className="w-3 h-3" />
            </IconBtn>
          </div>
        </div>
        {/* div, no button: BloqueRenderer puede contener sus propios botones
            (ej. lightbox de imagen) — anidar <button> dentro de <button> es
            HTML inválido y rompe el comportamiento de clic */}
        <div
          role="button"
          tabIndex={0}
          onClick={onSelect}
          onKeyDown={(e) => (e.key === "Enter" || e.key === " ") && onSelect()}
          className="px-2 py-2 text-left cursor-pointer"
        >
          <div className="pointer-events-none">
            <BloqueRenderer bloque={toBloqueContenido(bloque)} vacioPlaceholder />
          </div>
        </div>
      </div>
    );
  }

  // Seleccionado y cubierto por lienzo-wysiwyg: edición directa sobre el
  // render real, sin formulario lateral.
  return (
    <div
      id={`bloque-${bloque.id}`}
      ref={setNodeRef}
      style={style}
      className={`border rounded-lg bg-white border-[#0056D2] ring-1 ring-[#0056D2]/30 ${
        isDragging ? "opacity-60 z-10" : ""
      }`}
    >
      <div className="flex items-center justify-between px-2 py-1.5 border-b border-gray-100">
        <div className="flex items-center gap-1.5 min-w-0">
          {dragHandle}
          <TipoBadge tipoCodigo={tipoCodigo} tipoNombre={bloque.tipo_nombre} />
        </div>
        <div className="flex items-center gap-1.5 flex-shrink-0">
          {tipoCodigo === "texto-elemento-dinamico" && (
            <label className="flex items-center gap-1 text-[11px] text-gray-500">
              Modo de imagen:
              <select
                value={form.variante ?? ""}
                onChange={(e) => setForm((f) => ({ ...f, variante: e.target.value }))}
                className="text-xs border border-gray-200 rounded-lg px-1.5 py-1"
              >
                <option value="">Simple</option>
                <option value="dinamico">Interactivo (clic para ampliar)</option>
              </select>
            </label>
          )}
          <button
            type="button"
            onClick={handleSaveAndClose}
            disabled={saving}
            className="flex items-center gap-1 px-2.5 py-1 text-xs font-medium text-white bg-[#1c2634] rounded-lg disabled:opacity-50"
            title="Guarda los cambios y colapsa el bloque"
          >
            {saving ? (
              "Guardando…"
            ) : (
              <>
                <Check className="w-3 h-3" />
                Guardar y cerrar
              </>
            )}
          </button>
          <IconBtn onClick={onDuplicate} title="Duplicar">
            <Copy className="w-3 h-3" />
          </IconBtn>
          <IconBtn onClick={handleDelete} danger title="Eliminar">
            <Trash2 className="w-3 h-3" />
          </IconBtn>
        </div>
      </div>
      <div className="p-3">
        {/* outline-dashed solo en el elemento con foco real — ver constitución
            de la spec, indicador de selección/edición (plan §0) */}
        <div className="[&_[contenteditable]:focus]:outline [&_[contenteditable]:focus]:outline-dashed [&_[contenteditable]:focus]:outline-[#0056D2]/50 [&_[contenteditable]:focus]:rounded">
          <BloqueRenderer
            bloque={buildPreviewBloque(bloque, { ...form, imagen_url: filePreviewUrl ?? form.imagen_url }, null, fileFieldFor(tipoCodigo) === "video_archivo" ? filePreviewUrl : null)}
            vacioPlaceholder
            modoEdicion={{
              onTextoChange: (texto) => setForm((f) => ({ ...f, texto })),
              onImagenChange: (v) => {
                if (v.archivo) {
                  setFile(v.archivo);
                } else if (v.url !== undefined) {
                  setForm((f) => ({ ...f, imagen_url: v.url }));
                  setFile(null);
                }
              },
              onVideoChange: (v) => {
                if (v.archivo) {
                  setFile(v.archivo);
                } else if (v.url !== undefined) {
                  setForm((f) => ({ ...f, video_url: v.url }));
                  setFile(null);
                }
              },
              onItemsChange: (items) => setForm((f) => ({ ...f, items })),
              onFilasChange: (filas) => setForm((f) => ({ ...f, filas })),
              onVarianteChange: (variante) => setForm((f) => ({ ...f, variante })),
              onEmbedUrlChange: (embed_url) => setForm((f) => ({ ...f, embed_url })),
              onPieChange: (pie) => setForm((f) => ({ ...f, ...pie })),
              onRespuestaVerdaderoChange: (respuesta_verdadero) => setForm((f) => ({ ...f, respuesta_verdadero })),
              onExplicacionChange: (explicacion) => setForm((f) => ({ ...f, explicacion })),
            }}
          />
        </div>
      </div>
    </div>
  );
}

// Borrador de bloque — solo para tipos editables en lienzo (esEdicionEnLienzo
// en bloques-section.tsx). Un clic en la biblioteca ya no crea el bloque de
// inmediato: abre este borrador puramente local (sin llamada de red) y el
// POST real a createBloque ocurre apenas en el primer guardado. Si el
// usuario nunca escribe nada y lo descarta (o cambia de selección sin haber
// tocado nada), nunca existió una llamada al backend que deshacer. No usa
// useSortable — mientras es un borrador no tiene id real, así que no entra
// al SortableContext ni es arrastrable.
export function DraftBloqueCard({
  tipo,
  temaId,
  orden,
  onCreated,
  onDiscard,
  registerSave,
}: {
  tipo: TipoBloque;
  temaId: number;
  orden: number;
  onCreated: (created: ContenidoBloque) => void;
  onDiscard: () => void;
  registerSave: (fn: (() => Promise<boolean>) | null) => void;
}) {
  const [createBloque, { isLoading: saving }] = useCreateBloqueMutation();
  const tipoCodigo = normalizeTipo(tipo.codigo) || "texto";

  const [form, setForm] = useState<Partial<BloqueForm>>({
    texto: "",
    variante: "",
    items: [],
    filas: [],
    video_url: "",
    imagen_url: "",
    embed_url: "",
    ...pieDe(null),
    ...camposVerdaderoFalso({ tipo_codigo: tipo.codigo }),
  });
  const [file, setFile] = useState<File | null>(null);
  const filePreviewUrl = useFilePreviewUrl(file);

  // Bloque "fantasma": solo alimenta BloqueRenderer en modoEdicion. id: 0
  // porque todavía no existe en el backend — toBloqueContenido/
  // buildPreviewBloque necesitan un ContenidoBloque completo para operar,
  // pero ninguno de sus otros campos se lee antes del primer guardado.
  const draftBloque: ContenidoBloque = {
    id: 0,
    tema: temaId,
    tipo: tipo.id,
    tipo_nombre: tipo.nombre,
    tipo_codigo: tipo.codigo,
    orden,
    texto: "",
    variante: "",
    items: null,
    filas: null,
    video_url: null,
    imagen_url: null,
    imagen_archivo: null,
    embed_url: "",
    ...pieDe(null),
    bloque_items: null,
  };

  const hasContent =
    !!form.texto ||
    !!form.video_url ||
    !!form.imagen_url ||
    !!form.embed_url ||
    (form.items?.length ?? 0) > 0 ||
    (form.filas?.length ?? 0) > 0 ||
    form.respuesta_verdadero != null ||
    !!form.explicacion ||
    !!file;
  const esImagen = fileFieldFor(tipoCodigo) === "imagen_archivo";
  const tieneImagen = esImagen && (!!file || !!form.imagen_url);

  async function handleCreate(): Promise<boolean> {
    if (faltaRespuestaCorrecta(tipoCodigo, form)) {
      Swal.fire({ icon: "warning", title: "Falta la respuesta correcta", text: MENSAJE_RESPUESTA_FALTANTE });
      return false;
    }
    if (faltaPieDeImagen(tieneImagen, form)) {
      Swal.fire({ icon: "warning", title: "Falta el pie de imagen", text: MENSAJE_PIE_FALTANTE });
      return false;
    }
    try {
      let body: BloqueForm | FormData = {
        tema: temaId,
        tipo: tipo.id,
        orden,
        texto: form.texto,
        variante: form.variante,
        items: form.items,
        filas: form.filas,
        video_url: form.video_url,
        imagen_url: form.imagen_url,
        embed_url: form.embed_url,
        ...pieDe(form),
        ...camposVerdaderoFalso({ tipo_codigo: tipoCodigo, ...form }),
      };
      if (file) {
        const fd = new FormData();
        fd.append("tema", String(temaId));
        fd.append("tipo", String(tipo.id));
        fd.append("orden", String(orden));
        if (form.texto) fd.append("texto", form.texto);
        if (form.variante) fd.append("variante", form.variante);
        fd.append(fileFieldFor(tipoCodigo), file);
        if (esImagen) appendPieDeImagen(fd, form);
        body = fd;
      }
      const created = await createBloque(body).unwrap();
      onCreated(created);
      return true;
    } catch (err) {
      Swal.fire({ icon: "error", title: "Error", text: mensajeDeError(err, "No se pudo crear el bloque.") });
      return false;
    }
  }

  // Resolución del borrador cuando el cambio de selección viene de afuera
  // (clic en otro bloque, u otro borrador) en vez del botón de esta tarjeta:
  // si nunca se escribió nada, se descarta sin tocar el backend; si hay
  // contenido, se guarda — igual que handleSave en una tarjeta ya persistida.
  async function resolveDraft(): Promise<boolean> {
    if (!hasContent) {
      onDiscard();
      return true;
    }
    return handleCreate();
  }

  useEffect(() => {
    registerSave(resolveDraft);
    return () => registerSave(null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [form, file]);

  async function handleDiscardClick() {
    if (hasContent) {
      const r = await Swal.fire({
        icon: "warning",
        title: "¿Descartar este bloque?",
        text: "No se ha guardado — se perderá lo que escribiste.",
        showCancelButton: true,
        cancelButtonText: "Cancelar",
        confirmButtonText: "Sí, descartar",
        confirmButtonColor: "#dc2626",
      });
      if (!r.isConfirmed) return;
    }
    onDiscard();
  }

  return (
    <div id="bloque-draft" className="border rounded-lg bg-white border-[#0056D2] ring-1 ring-[#0056D2]/30">
      <div className="flex items-center justify-between px-2 py-1.5 border-b border-gray-100">
        <div className="flex items-center gap-1.5 min-w-0">
          <TipoBadge tipoCodigo={tipoCodigo} tipoNombre={tipo.nombre} />
          <span className="text-[10px] font-medium text-amber-700 bg-amber-100 px-1.5 py-0.5 rounded-full flex-shrink-0">
            Sin guardar
          </span>
        </div>
        <div className="flex items-center gap-1.5 flex-shrink-0">
          {tipoCodigo === "texto-elemento-dinamico" && (
            <label className="flex items-center gap-1 text-[11px] text-gray-500">
              Modo de imagen:
              <select
                value={form.variante ?? ""}
                onChange={(e) => setForm((f) => ({ ...f, variante: e.target.value }))}
                className="text-xs border border-gray-200 rounded-lg px-1.5 py-1"
              >
                <option value="">Simple</option>
                <option value="dinamico">Interactivo (clic para ampliar)</option>
              </select>
            </label>
          )}
          <button
            type="button"
            onClick={handleCreate}
            disabled={saving}
            className="flex items-center gap-1 px-2.5 py-1 text-xs font-medium text-white bg-[#1c2634] rounded-lg disabled:opacity-50"
            title="Crea el bloque y lo colapsa"
          >
            {saving ? (
              "Guardando…"
            ) : (
              <>
                <Check className="w-3 h-3" />
                Guardar y cerrar
              </>
            )}
          </button>
          <IconBtn onClick={handleDiscardClick} danger title="Descartar bloque">
            <Trash2 className="w-3 h-3" />
          </IconBtn>
        </div>
      </div>
      <div className="p-3">
        <div className="[&_[contenteditable]:focus]:outline [&_[contenteditable]:focus]:outline-dashed [&_[contenteditable]:focus]:outline-[#0056D2]/50 [&_[contenteditable]:focus]:rounded">
          <BloqueRenderer
            bloque={buildPreviewBloque(draftBloque, { ...form, imagen_url: filePreviewUrl ?? form.imagen_url }, null, fileFieldFor(tipoCodigo) === "video_archivo" ? filePreviewUrl : null)}
            vacioPlaceholder
            modoEdicion={{
              onTextoChange: (texto) => setForm((f) => ({ ...f, texto })),
              onImagenChange: (v) => {
                if (v.archivo) {
                  setFile(v.archivo);
                } else if (v.url !== undefined) {
                  setForm((f) => ({ ...f, imagen_url: v.url }));
                  setFile(null);
                }
              },
              onVideoChange: (v) => {
                if (v.archivo) {
                  setFile(v.archivo);
                } else if (v.url !== undefined) {
                  setForm((f) => ({ ...f, video_url: v.url }));
                  setFile(null);
                }
              },
              onItemsChange: (items) => setForm((f) => ({ ...f, items })),
              onFilasChange: (filas) => setForm((f) => ({ ...f, filas })),
              onVarianteChange: (variante) => setForm((f) => ({ ...f, variante })),
              onEmbedUrlChange: (embed_url) => setForm((f) => ({ ...f, embed_url })),
              onPieChange: (pie) => setForm((f) => ({ ...f, ...pie })),
              onRespuestaVerdaderoChange: (respuesta_verdadero) => setForm((f) => ({ ...f, respuesta_verdadero })),
              onExplicacionChange: (explicacion) => setForm((f) => ({ ...f, explicacion })),
            }}
          />
        </div>
      </div>
    </div>
  );
}
