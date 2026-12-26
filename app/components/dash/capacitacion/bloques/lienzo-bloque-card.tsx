"use client";

import {
  createElement,
  useEffect,
  useState,
  type Dispatch,
  type SetStateAction,
} from "react";

import {
  Trash2,
  Edit2,
  Copy,
  GripVertical,
  Check,
  RectangleHorizontal,
  RectangleVertical,
} from "lucide-react";

import Swal from "sweetalert2";
import { useSortable } from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";

import {
  useUpdateBloqueMutation,
  useDeleteBloqueMutation,
  useCreateBloqueMutation,
} from "@/redux/features/capacitacion/capacitacionApiSlice";

import {
  ContenidoBloque,
  BloqueForm,
} from "@/redux/features/types/capacitacion/types";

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

import {
  toBloqueContenido,
  buildPreviewBloque,
  fileFieldFor,
} from "./bloques-section";


// ============================================================
// ORIENTACIÓN DE LA IMAGEN
// ============================================================

function OrientacionImagen({
  form,
  setForm,
}: {
  form: Partial<BloqueForm>;
  setForm: Dispatch<SetStateAction<Partial<BloqueForm>>>;
}) {
  const orientacion =
    form.orientacion_imagen ?? "horizontal";

  return (
    <div className="mb-3 space-y-2">
      <p className="text-xs font-semibold text-gray-600">
        Orientación de la imagen
      </p>

      <div className="flex gap-2">

        {/* HORIZONTAL */}

        <button
          type="button"
          aria-pressed={orientacion === "horizontal"}
          onClick={() =>
            setForm((f) => ({
              ...f,
              orientacion_imagen: "horizontal",
            }))
          }
          className={`flex flex-1 items-center justify-center gap-2 rounded-lg border px-3 py-2 text-xs transition-colors ${
            orientacion === "horizontal"
              ? "border-blue-600 bg-blue-50 text-blue-600"
              : "border-gray-200 text-gray-600 hover:bg-gray-50"
          }`}
        >
          <RectangleHorizontal className="h-5 w-5" />

          Horizontal (16:9)
        </button>

        {/* VERTICAL */}

        <button
          type="button"
          aria-pressed={orientacion === "vertical"}
          onClick={() =>
            setForm((f) => ({
              ...f,
              orientacion_imagen: "vertical",
            }))
          }
          className={`flex flex-1 items-center justify-center gap-2 rounded-lg border px-3 py-2 text-xs transition-colors ${
            orientacion === "vertical"
              ? "border-blue-600 bg-blue-50 text-blue-600"
              : "border-gray-200 text-gray-600 hover:bg-gray-50"
          }`}
        >
          <RectangleVertical className="h-5 w-5" />

          Vertical (3:4)
        </button>

      </div>
    </div>
  );
}


// ============================================================
// IDENTIFICADOR DEL TIPO DE BLOQUE
// ============================================================

function TipoBadge({
  tipoCodigo,
  tipoNombre,
}: {
  tipoCodigo: string;
  tipoNombre: string;
}) {
  return (
    <>
      {createElement(bloqueIcon(tipoCodigo), {
        className:
          "w-3.5 h-3.5 text-gray-500 flex-shrink-0",
      })}

      <span className="text-[11px] font-medium text-gray-500 truncate">
        {tipoNombre}
      </span>
    </>
  );
}


// ============================================================
// TARJETA DE BLOQUE EXISTENTE
// ============================================================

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
  registerSave: (
    fn: (() => Promise<boolean>) | null
  ) => void;
}) {

  const {
    attributes,
    listeners,
    setNodeRef,
    transform,
    transition,
    isDragging,
  } = useSortable({
    id: bloque.id,
  });

  const style = {
    transform: CSS.Transform.toString(transform),
    transition,
  };

  const [updateBloque, { isLoading: saving }] =
    useUpdateBloqueMutation();

  const [deleteBloque] =
    useDeleteBloqueMutation();

  const tipoCodigo =
    normalizeTipo(bloque.tipo_codigo) || "texto";

  const editableEnLienzo =
    esEdicionEnLienzo(tipoCodigo);


  // ============================================================
  // ESTADO DEL FORMULARIO
  // ============================================================

  const [form, setForm] =
    useState<Partial<BloqueForm>>({
      texto: bloque.texto ?? "",

      variante: bloque.variante ?? "",

      orientacion_imagen:
        bloque.orientacion_imagen ?? "horizontal",

      items: bloque.items ?? [],

      filas: bloque.filas ?? [],

      video_url: bloque.video_url ?? "",

      embed_url: bloque.embed_url ?? "",

      ...pieDe(bloque),

      ...camposVerdaderoFalso(bloque),
    });

  const [file, setFile] =
    useState<File | null>(null);

  const filePreviewUrl =
    useFilePreviewUrl(file);

  const esImagen =
    fileFieldFor(tipoCodigo) === "imagen_archivo";

  const tieneImagen =
    esImagen &&
    (
      !!file ||
      (
        form.imagen_url !== undefined
          ? !!form.imagen_url
          : !!(
              bloque.imagen_url ||
              bloque.imagen_archivo
            )
      )
    );


  // ============================================================
  // GUARDAR BLOQUE
  // ============================================================

  async function handleSave(): Promise<boolean> {

    if (faltaRespuestaCorrecta(tipoCodigo, form)) {
      Swal.fire({
        icon: "warning",
        title: "Falta la respuesta correcta",
        text: MENSAJE_RESPUESTA_FALTANTE,
      });

      return false;
    }

    if (faltaPieDeImagen(tieneImagen, form)) {
      Swal.fire({
        icon: "warning",
        title: "Falta el pie de imagen",
        text: MENSAJE_PIE_FALTANTE,
      });

      return false;
    }

    try {
      let body: Partial<BloqueForm> | FormData =
        form;

      if (file) {
        const fd = new FormData();

        if (form.texto) {
          fd.append("texto", form.texto);
        }

        if (form.variante) {
          fd.append("variante", form.variante);
        }

        fd.append(
          fileFieldFor(tipoCodigo),
          file
        );

        if (esImagen) {
          appendPieDeImagen(fd, form);

          fd.append(
            "orientacion_imagen",
            form.orientacion_imagen ?? "horizontal"
          );
        }

        body = fd;
      }

      await updateBloque({
        id: bloque.id,
        body,
      }).unwrap();

      setFile(null);

      onSaved();

      return true;

    } catch (err) {

      Swal.fire({
        icon: "error",
        title: "Error",
        text: mensajeDeError(
          err,
          "No se pudo guardar."
        ),
      });

      return false;
    }
  }


  // ============================================================
  // GUARDAR Y CERRAR
  // ============================================================

  async function handleSaveAndClose() {
    if (!(await handleSave())) {
      return;
    }

    registerSave(null);

    onSelect();
  }


  // ============================================================
  // REGISTRAR GUARDADO AUTOMÁTICO
  // ============================================================

  useEffect(() => {

    if (!selected || !editableEnLienzo) {
      return;
    }

    registerSave(handleSave);

    return () => registerSave(null);

    // eslint-disable-next-line react-hooks/exhaustive-deps

  }, [
    selected,
    editableEnLienzo,
    form,
    file,
  ]);


  // ============================================================
  // ELIMINAR BLOQUE
  // ============================================================

  async function handleDelete() {

    const r = await Swal.fire({
      icon: "warning",
      title: "¿Eliminar bloque?",
      showCancelButton: true,
      cancelButtonText: "Cancelar",
      confirmButtonText: "Sí",
      confirmButtonColor: "#dc2626",
    });

    if (!r.isConfirmed) {
      return;
    }

    try {

      await deleteBloque(bloque.id).unwrap();

      onDeleted();

    } catch {

      Swal.fire({
        icon: "error",
        title: "Error",
        text: "No se pudo eliminar.",
      });
    }
  }


  // ============================================================
  // CONTROL DE ARRASTRE
  // ============================================================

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


  // ============================================================
  // BLOQUE COLAPSADO
  // ============================================================

  if (!selected || !editableEnLienzo) {

    return (
      <div
        id={`bloque-${bloque.id}`}
        ref={setNodeRef}
        style={style}
        className={`border rounded-lg bg-white transition-colors ${
          selected
            ? "border-[#0056D2] ring-1 ring-[#0056D2]/30"
            : "border-gray-200"
        } ${isDragging ? "opacity-60 z-10" : ""}`}
      >

        <div className="flex items-center justify-between px-2 py-1.5 border-b border-gray-100">

          <div className="flex items-center gap-1.5 min-w-0">

            {dragHandle}

            <TipoBadge
              tipoCodigo={tipoCodigo}
              tipoNombre={bloque.tipo_nombre}
            />

          </div>

          <div className="flex items-center gap-0.5 flex-shrink-0">

            <IconBtn
              onClick={onSelect}
              title="Editar"
            >
              <Edit2 className="w-3 h-3" />
            </IconBtn>

            <IconBtn
              onClick={onDuplicate}
              title="Duplicar"
            >
              <Copy className="w-3 h-3" />
            </IconBtn>

            <IconBtn
              onClick={handleDelete}
              danger
              title="Eliminar"
            >
              <Trash2 className="w-3 h-3" />
            </IconBtn>

          </div>

        </div>

        <div
          role="button"
          tabIndex={0}
          onClick={onSelect}
          onKeyDown={(e) =>
            (e.key === "Enter" || e.key === " ") &&
            onSelect()
          }
          className="px-2 py-2 text-left cursor-pointer"
        >

          <div className="pointer-events-none">

            <BloqueRenderer
              bloque={toBloqueContenido(bloque)}
              vacioPlaceholder
            />

          </div>

        </div>

      </div>
    );
  }


  // ============================================================
  // BLOQUE EXPANDIDO Y EDITABLE
  // ============================================================

  return (
    <div
      id={`bloque-${bloque.id}`}
      ref={setNodeRef}
      style={style}
      className={`border rounded-lg bg-white border-[#0056D2] ring-1 ring-[#0056D2]/30 ${
        isDragging ? "opacity-60 z-10" : ""
      }`}
    >

      {/* CABECERA */}

      <div className="flex items-center justify-between px-2 py-1.5 border-b border-gray-100">

        <div className="flex items-center gap-1.5 min-w-0">

          {dragHandle}

          <TipoBadge
            tipoCodigo={tipoCodigo}
            tipoNombre={bloque.tipo_nombre}
          />

        </div>

        <div className="flex items-center gap-1.5 flex-shrink-0">

          {tipoCodigo === "texto-elemento-dinamico" && (

            <label className="flex items-center gap-1 text-[11px] text-gray-500">

              Modo de imagen:

              <select
                value={form.variante ?? ""}
                onChange={(e) =>
                  setForm((f) => ({
                    ...f,
                    variante: e.target.value,
                  }))
                }
                className="text-xs border border-gray-200 rounded-lg px-1.5 py-1"
              >

                <option value="">
                  Simple
                </option>

                <option value="dinamico">
                  Interactivo (clic para ampliar)
                </option>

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

          <IconBtn
            onClick={onDuplicate}
            title="Duplicar"
          >
            <Copy className="w-3 h-3" />
          </IconBtn>

          <IconBtn
            onClick={handleDelete}
            danger
            title="Eliminar"
          >
            <Trash2 className="w-3 h-3" />
          </IconBtn>

        </div>

      </div>


      {/* CONTENIDO EDITABLE */}

      <div className="p-3">

        {/* ORIENTACIÓN SOLO PARA IMÁGENES */}

        {esImagen && (
          <OrientacionImagen
            form={form}
            setForm={setForm}
          />
        )}

        <div className="[&_[contenteditable]:focus]:outline [&_[contenteditable]:focus]:outline-dashed [&_[contenteditable]:focus]:outline-[#0056D2]/50 [&_[contenteditable]:focus]:rounded">

          <BloqueRenderer
            bloque={buildPreviewBloque(
              bloque,
              {
                ...form,
                imagen_url:
                  filePreviewUrl ?? form.imagen_url,
              },
              null,
              fileFieldFor(tipoCodigo) === "video_archivo"
                ? filePreviewUrl
                : null
            )}
            vacioPlaceholder
            modoEdicion={{

              onTextoChange: (texto) =>
                setForm((f) => ({
                  ...f,
                  texto,
                })),

              onImagenChange: (v) => {

                if (v.archivo) {

                  setFile(v.archivo);

                } else if (v.url !== undefined) {

                  setForm((f) => ({
                    ...f,
                    imagen_url: v.url,
                  }));

                  setFile(null);
                }
              },

              onVideoChange: (v) => {

                if (v.archivo) {

                  setFile(v.archivo);

                } else if (v.url !== undefined) {

                  setForm((f) => ({
                    ...f,
                    video_url: v.url,
                  }));

                  setFile(null);
                }
              },

              onItemsChange: (items) =>
                setForm((f) => ({
                  ...f,
                  items,
                })),

              onFilasChange: (filas) =>
                setForm((f) => ({
                  ...f,
                  filas,
                })),

              onVarianteChange: (variante) =>
                setForm((f) => ({
                  ...f,
                  variante,
                })),

              onEmbedUrlChange: (embed_url) =>
                setForm((f) => ({
                  ...f,
                  embed_url,
                })),

              onPieChange: (pie) =>
                setForm((f) => ({
                  ...f,
                  ...pie,
                })),

              onRespuestaVerdaderoChange:
                (respuesta_verdadero) =>
                  setForm((f) => ({
                    ...f,
                    respuesta_verdadero,
                  })),

              onExplicacionChange: (explicacion) =>
                setForm((f) => ({
                  ...f,
                  explicacion,
                })),

            }}
          />

        </div>

      </div>

    </div>
  );
}


// ============================================================
// BORRADOR DE BLOQUE NUEVO
// ============================================================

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
  onCreated: (
    created: ContenidoBloque
  ) => void;
  onDiscard: () => void;
  registerSave: (
    fn: (() => Promise<boolean>) | null
  ) => void;
}) {

  const [createBloque, { isLoading: saving }] =
    useCreateBloqueMutation();

  const tipoCodigo =
    normalizeTipo(tipo.codigo) || "texto";


  // ============================================================
  // ESTADO INICIAL
  // ============================================================

  const [form, setForm] =
    useState<Partial<BloqueForm>>({

      texto: "",

      variante: "",

      orientacion_imagen: "horizontal",

      items: [],

      filas: [],

      video_url: "",

      imagen_url: "",

      embed_url: "",

      ...pieDe(null),

      ...camposVerdaderoFalso({
        tipo_codigo: tipo.codigo,
      }),

    });

  const [file, setFile] =
    useState<File | null>(null);

  const filePreviewUrl =
    useFilePreviewUrl(file);


  // ============================================================
  // BLOQUE TEMPORAL
  // ============================================================

  const draftBloque: ContenidoBloque = {

    id: 0,

    tema: temaId,

    tipo: tipo.id,

    tipo_nombre: tipo.nombre,

    tipo_codigo: tipo.codigo,

    orden,

    texto: "",

    variante: "",

    orientacion_imagen: "horizontal",

    items: null,

    filas: null,

    video_url: null,

    imagen_url: null,

    imagen_archivo: null,

    embed_url: "",

    ...pieDe(null),

    bloque_items: null,

  };


  // ============================================================
  // VALIDAR SI EXISTE CONTENIDO
  // ============================================================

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


  const esImagen =
    fileFieldFor(tipoCodigo) === "imagen_archivo";

  const tieneImagen =
    esImagen && (
      !!file ||
      !!form.imagen_url
    );


  // ============================================================
  // CREAR BLOQUE
  // ============================================================

  async function handleCreate(): Promise<boolean> {

    if (faltaRespuestaCorrecta(tipoCodigo, form)) {

      Swal.fire({
        icon: "warning",
        title: "Falta la respuesta correcta",
        text: MENSAJE_RESPUESTA_FALTANTE,
      });

      return false;
    }

    if (faltaPieDeImagen(tieneImagen, form)) {

      Swal.fire({
        icon: "warning",
        title: "Falta el pie de imagen",
        text: MENSAJE_PIE_FALTANTE,
      });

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

        orientacion_imagen:
          form.orientacion_imagen ?? "horizontal",

        ...pieDe(form),

        ...camposVerdaderoFalso({
          tipo_codigo: tipoCodigo,
          ...form,
        }),

      };


      // GUARDADO MEDIANTE ARCHIVO

      if (file) {

        const fd = new FormData();

        fd.append("tema", String(temaId));

        fd.append("tipo", String(tipo.id));

        fd.append("orden", String(orden));

        if (form.texto) {

          fd.append("texto", form.texto);
        }

        if (form.variante) {

          fd.append("variante", form.variante);
        }

        fd.append(
          fileFieldFor(tipoCodigo),
          file
        );


        // ORIENTACIÓN Y PIE DE IMAGEN

        if (esImagen) {

          appendPieDeImagen(fd, form);

          fd.append(
            "orientacion_imagen",
            form.orientacion_imagen ?? "horizontal"
          );
        }

        body = fd;
      }


      const created =
        await createBloque(body).unwrap();

      onCreated(created);

      return true;

    } catch (err) {

      Swal.fire({
        icon: "error",
        title: "Error",
        text: mensajeDeError(
          err,
          "No se pudo crear el bloque."
        ),
      });

      return false;
    }
  }


  // ============================================================
  // RESOLVER BORRADOR
  // ============================================================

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


  // ============================================================
  // DESCARTAR BLOQUE
  // ============================================================

  async function handleDiscardClick() {

    if (hasContent) {

      const r = await Swal.fire({

        icon: "warning",

        title: "¿Descartar este bloque?",

        text:
          "No se ha guardado — se perderá lo que escribiste.",

        showCancelButton: true,

        cancelButtonText: "Cancelar",

        confirmButtonText: "Sí, descartar",

        confirmButtonColor: "#dc2626",

      });

      if (!r.isConfirmed) {
        return;
      }
    }

    onDiscard();
  }


  // ============================================================
  // RENDERIZADO DEL BORRADOR
  // ============================================================

  return (

    <div
      id="bloque-draft"
      className="border rounded-lg bg-white border-[#0056D2] ring-1 ring-[#0056D2]/30"
    >

      {/* CABECERA */}

      <div className="flex items-center justify-between px-2 py-1.5 border-b border-gray-100">

        <div className="flex items-center gap-1.5 min-w-0">

          <TipoBadge
            tipoCodigo={tipoCodigo}
            tipoNombre={tipo.nombre}
          />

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
                onChange={(e) =>
                  setForm((f) => ({
                    ...f,
                    variante: e.target.value,
                  }))
                }
                className="text-xs border border-gray-200 rounded-lg px-1.5 py-1"
              >

                <option value="">
                  Simple
                </option>

                <option value="dinamico">
                  Interactivo (clic para ampliar)
                </option>

              </select>

            </label>
          )}


          {/* GUARDAR */}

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


          {/* DESCARTAR */}

          <IconBtn
            onClick={handleDiscardClick}
            danger
            title="Descartar bloque"
          >

            <Trash2 className="w-3 h-3" />

          </IconBtn>

        </div>

      </div>


      {/* CONTENIDO DEL BORRADOR */}

      <div className="p-3">

        {/* ORIENTACIÓN SOLO PARA IMÁGENES */}

        {esImagen && (

          <OrientacionImagen
            form={form}
            setForm={setForm}
          />

        )}


        <div className="[&_[contenteditable]:focus]:outline [&_[contenteditable]:focus]:outline-dashed [&_[contenteditable]:focus]:outline-[#0056D2]/50 [&_[contenteditable]:focus]:rounded">

          <BloqueRenderer

            bloque={buildPreviewBloque(
              draftBloque,
              {
                ...form,

                imagen_url:
                  filePreviewUrl ?? form.imagen_url,
              },
              null,
              fileFieldFor(tipoCodigo) === "video_archivo"
                ? filePreviewUrl
                : null
            )}

            vacioPlaceholder

            modoEdicion={{

              onTextoChange: (texto) =>
                setForm((f) => ({
                  ...f,
                  texto,
                })),

              onImagenChange: (v) => {

                if (v.archivo) {

                  setFile(v.archivo);

                } else if (v.url !== undefined) {

                  setForm((f) => ({
                    ...f,
                    imagen_url: v.url,
                  }));

                  setFile(null);
                }
              },

              onVideoChange: (v) => {

                if (v.archivo) {

                  setFile(v.archivo);

                } else if (v.url !== undefined) {

                  setForm((f) => ({
                    ...f,
                    video_url: v.url,
                  }));

                  setFile(null);
                }
              },

              onItemsChange: (items) =>
                setForm((f) => ({
                  ...f,
                  items,
                })),

              onFilasChange: (filas) =>
                setForm((f) => ({
                  ...f,
                  filas,
                })),

              onVarianteChange: (variante) =>
                setForm((f) => ({
                  ...f,
                  variante,
                })),

              onEmbedUrlChange: (embed_url) =>
                setForm((f) => ({
                  ...f,
                  embed_url,
                })),

              onPieChange: (pie) =>
                setForm((f) => ({
                  ...f,
                  ...pie,
                })),

              onRespuestaVerdaderoChange:
                (respuesta_verdadero) =>
                  setForm((f) => ({
                    ...f,
                    respuesta_verdadero,
                  })),

              onExplicacionChange: (explicacion) =>
                setForm((f) => ({
                  ...f,
                  explicacion,
                })),

            }}

          />

        </div>

      </div>

    </div>
  );
}