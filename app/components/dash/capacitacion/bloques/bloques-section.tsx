"use client";

import { useEffect, useRef, useState } from "react";
import { Trash2, X } from "lucide-react";
import Swal from "sweetalert2";
import {
  DndContext,
  closestCenter,
  PointerSensor,
  KeyboardSensor,
  useSensor,
  useSensors,
  type DragEndEvent,
  type Announcements,
  type ScreenReaderInstructions,
  type UniqueIdentifier,
} from "@dnd-kit/core";
import {
  SortableContext,
  verticalListSortingStrategy,
  arrayMove,
  sortableKeyboardCoordinates,
} from "@dnd-kit/sortable";
import { restrictToVerticalAxis, restrictToParentElement } from "@dnd-kit/modifiers";
import {
  useGetBloquesByTemaQuery,
  useCreateBloqueMutation,
  useUpdateBloqueMutation,
  useDeleteBloqueMutation,
  useReordenarBloquesMutation,
  useCreateBloqueItemMutation,
} from "@/redux/features/capacitacion/capacitacionApiSlice";
import {
  ContenidoBloque,
  ContenidoBloqueItem,
  BloqueForm,
} from "@/redux/features/types/capacitacion/types";
import { TipoBloque } from "@/redux/features/types/catalagos/cat";
import { BloqueContenido } from "@/redux/features/types/capacitacion/plataforma-types";
import { Sheet, SheetContent, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { Cats, IconBtn, AddBtn } from "../shared-ui";
import {
  bloqueIcon,
  isItemsTipo,
  normalizeTipo,
  esEdicionEnLienzo,
  tipoImplementado,
  pieDe,
  pieReversoDe,
  appendPieDeImagen,
  mensajeDeError,
} from "./bloque-utils";
import { BloqueFormFields } from "./bloque-form-fields";
import { LiveItemsEditor } from "./bloque-item-editors";
import { LienzoBloqueCard, DraftBloqueCard } from "./lienzo-bloque-card";
import BloqueRenderer from "@/app/components/plataforma/bloque-renderer";

export function fileFieldFor(tipoCodigo: string): "video_archivo" | "imagen_archivo" {
  return ["texto-imagen", "texto-elemento-dinamico", "solo-imagen"].includes(normalizeTipo(tipoCodigo))
    ? "imagen_archivo"
    : "video_archivo";
}

// Adapta ContenidoBloque (editor) a BloqueContenido (plataforma, solo lectura)
// para reutilizar BloqueRenderer tal cual en la vista previa en vivo. Los
// campos relevantes son estructuralmente idénticos entre ambos tipos.
export function toBloqueContenido(b: ContenidoBloque): BloqueContenido {
  return {
    id: b.id,
    tema: b.tema,
    tipo_nombre: b.tipo_nombre,
    tipo_codigo: b.tipo_codigo,
    orden: b.orden,
    texto: b.texto ?? "",
    variante: b.variante ?? "",
    items: b.items,
    filas: b.filas,
    video_url: b.video_url,
    video_stream_url: b.video_stream_url ?? null,
    imagen_url: b.imagen_url,
    imagen_archivo: b.imagen_archivo,
    embed_url: b.embed_url ?? "",
    imagen_descripcion: b.imagen_descripcion ?? "",
    imagen_fuente: b.imagen_fuente ?? "",
    imagen_fecha: b.imagen_fecha ?? "",
    orientacion_imagen: b.orientacion_imagen ?? "horizontal",
    bloque_items: b.bloque_items,
    respuesta_verdadero: b.respuesta_verdadero ?? null,
    explicacion: b.explicacion ?? "",
  };
}

// Combina el bloque guardado con lo que el instructor está editando ahora
// mismo (form, aún sin guardar; liveItems, ítems en edición vía
// LiveItemsEditor) para alimentar BloqueRenderer en vivo. Función pura, sin
// llamadas de red — reusa el mismo mapeo campo a campo que toBloqueContenido.
// `form` solo trae un campo cuando el instructor lo tocó o inicializó, así
// que su valor gana sobre `bloque` cuando está definido (incluida una
// cadena/array vacíos, que son ediciones válidas, no "sin tocar").
// `videoLocalUrl`: object URL del MP4 recién elegido (aún sin subir), para
// que el instructor vea el video antes de guardar.
export function buildPreviewBloque(
  bloque: ContenidoBloque,
  form: Partial<BloqueForm>,
  liveItems: ContenidoBloqueItem[] | null,
  videoLocalUrl: string | null = null,
): BloqueContenido {
  const base = toBloqueContenido(bloque);
  // Si el instructor cambió a un enlace distinto, el archivo guardado ya no
  // debe tapar ese enlace en la vista previa (VideoBloque prioriza streamUrl).
  const cambioAEnlace = !!form.video_url && form.video_url !== (base.video_url ?? "");
  return {
    ...base,
    video_stream_url: videoLocalUrl ?? (cambioAEnlace ? null : base.video_stream_url),
    texto: form.texto !== undefined ? (form.texto ?? "") : base.texto,
    variante: form.variante !== undefined ? (form.variante ?? "") : base.variante,
    items: form.items !== undefined ? form.items : base.items,
    filas: form.filas !== undefined ? form.filas : base.filas,
    video_url: form.video_url !== undefined ? form.video_url : base.video_url,
    imagen_url: form.imagen_url !== undefined ? form.imagen_url : base.imagen_url,
    embed_url: form.embed_url !== undefined ? (form.embed_url ?? "") : base.embed_url,
    imagen_descripcion: form.imagen_descripcion ?? base.imagen_descripcion,
imagen_fuente: form.imagen_fuente ?? base.imagen_fuente,
imagen_fecha: form.imagen_fecha ?? base.imagen_fecha,
orientacion_imagen:
  form.orientacion_imagen ?? base.orientacion_imagen ?? "horizontal",
    respuesta_verdadero:
      form.respuesta_verdadero !== undefined ? form.respuesta_verdadero : base.respuesta_verdadero,
    explicacion: form.explicacion ?? base.explicacion,
    // Un cambio explícito de imagen_url (incluida una cadena vacía, "quitar
    // imagen") reemplaza al archivo subido anteriormente — si no se anula
    // aquí, BloqueRenderer cae de vuelta a imagen_archivo (su fallback para
    // mostrar imágenes subidas por archivo) y "quitar imagen" parecería no
    // hacer nada en el lienzo.
    imagen_archivo: form.imagen_url !== undefined ? null : base.imagen_archivo,
    bloque_items: liveItems !== null ? liveItems : base.bloque_items,
  };
}

// ── Biblioteca de bloques ───────────────────────────────────────

function LibraryPanel({
  cats,
  onAdd,
  adding,
}: {
  cats: Cats;
  onAdd: (t: TipoBloque) => void;
  adding: boolean;
}) {
  return (
    <div className="p-2 space-y-1">
      <p className="text-[11px] font-semibold text-gray-600 uppercase tracking-wider px-1 pb-1">
        Agregar bloque
      </p>
      {cats.tiposBloque.filter((t) => tipoImplementado(t.codigo)).map((t) => {
        const BIcon = bloqueIcon(t.codigo);
        return (
          <button
            key={t.id}
            type="button"
            disabled={adding}
            onClick={() => onAdd(t)}
            className="w-full flex items-center gap-2 px-2.5 py-2 text-xs text-left rounded-lg border border-gray-200 bg-white hover:border-[#0056D2] hover:bg-[#F0F6FF] transition-colors disabled:opacity-50"
          >
            <BIcon className="w-3.5 h-3.5 text-gray-500 flex-shrink-0" />
            <span className="text-gray-700">{t.nombre}</span>
          </button>
        );
      })}
    </div>
  );
}

// ── Panel de propiedades (edición contextual) ──────────────────

function PropertiesPanel({
  bloque,
  onSaved,
  onDeleted,
  onClose,
  registerCloseGuard,
}: {
  bloque: ContenidoBloque;
  onSaved: () => void;
  onDeleted: () => void;
  onClose: () => void;
  // El Sheet también se puede cerrar con clic afuera o Escape, sin pasar por
  // los botones "Cerrar"/X de este panel — este registro deja que el
  // orquestador corra el mismo guardado antes de permitir que el Sheet se
  // cierre por esa vía (ver Sheet.onOpenChange más abajo).
  registerCloseGuard: (fn: (() => Promise<boolean>) | null) => void;
}) {
  const [updateBloque, { isLoading: saving }] = useUpdateBloqueMutation();
  const [deleteBloque] = useDeleteBloqueMutation();
  const [form, setForm] = useState<Partial<BloqueForm>>({
  texto: bloque.texto ?? "",
  variante: bloque.variante ?? "",
  items: bloque.items ?? [],
  filas: bloque.filas ?? [],
  video_url: bloque.video_url ?? "",
  imagen_url: bloque.imagen_url ?? "",
  orientacion_imagen: bloque.orientacion_imagen ?? "horizontal",
  ...pieDe(bloque),
});
  const [file, setFile] = useState<File | null>(null);
  const [formDirty, setFormDirty] = useState(false);
  // Refleja en vivo lo que LiveItemsEditor tiene en edición (título/texto/
  // imagen/sub-ítems de cada panel/tarjeta/diapositiva), SIN esperar a que
  // cada fila se guarde — antes de esto, el Sheet no tenía ninguna vista
  // previa real: solo el formulario, nunca el carrusel/las tarjetas. null =
  // "usa lo ya guardado" (bloque.bloque_items), igual que buildPreviewBloque
  // espera.
  const [liveItems, setLiveItems] = useState<ContenidoBloqueItem[] | null>(null);
  const tipoCodigo = normalizeTipo(bloque.tipo_codigo) || "texto";
  // El botón "Cerrar" guarda todo antes de salir (ver handleCloseAttempt) —
  // los ítems (paneles/tarjetas/presentación) tienen su propio sistema de
  // guardado por fila (LiveItemsEditor), independiente del "Guardar" de este
  // panel; sin esto, cerrar el Sheet con una fila a medio editar perdía ese
  // cambio en silencio.
  const saveAllItemsRef = useRef<(() => Promise<boolean>) | null>(null);

  function wrappedSetForm(updater: React.SetStateAction<Partial<BloqueForm>>) {
    setFormDirty(true);
    setForm(updater);
  }

  async function handleSave(): Promise<boolean> {
    if (!formDirty) return true;
    try {
      let body: Partial<BloqueForm> | FormData = form;
      if (file) {
        const fd = new FormData();
        if (form.texto) fd.append("texto", form.texto);
        if (form.variante) fd.append("variante", form.variante);
        fd.append(fileFieldFor(tipoCodigo), file);

if (fileFieldFor(tipoCodigo) === "imagen_archivo") {
  appendPieDeImagen(fd, form);
  fd.append(
    "orientacion_imagen",
    form.orientacion_imagen ?? "horizontal",
  );
}

body = fd;
      }
      await updateBloque({ id: bloque.id, body }).unwrap();
      setFile(null);
      setFormDirty(false);
      onSaved();
      return true;
    } catch (err) {
      Swal.fire({ icon: "error", title: "Error", text: mensajeDeError(err, "No se pudo guardar.") });
      return false;
    }
  }

  // Siempre intenta guardar TODO (texto/variante del bloque + cualquier
  // ítem con cambios pendientes) antes de cerrar. Si algo falla, el error ya
  // se mostró arriba y el Sheet se queda abierto — nunca se pierde el
  // cambio en silencio.
  async function trySaveAll(): Promise<boolean> {
    if (!(await handleSave())) return false;
    if (saveAllItemsRef.current && !(await saveAllItemsRef.current())) return false;
    return true;
  }

  async function handleCloseAttempt() {
    if (await trySaveAll()) onClose();
  }

  useEffect(() => {
    registerCloseGuard(trySaveAll);
    return () => registerCloseGuard(null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [formDirty, form, file]);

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

  return (
    <div className="h-full flex flex-col">
      <div className="flex items-center justify-between px-3 py-2.5 border-b border-gray-100">
        <p className="text-xs font-semibold text-gray-700">Propiedades del bloque</p>
        <button
          onClick={handleCloseAttempt}
          aria-label="Cerrar"
          title="Cerrar"
          className="p-1 text-gray-500 hover:text-gray-700 lg:hidden"
        >
          <X className="w-4 h-4" />
        </button>
      </div>
      <div className="flex-1 overflow-y-auto p-3 space-y-3">
        {isItemsTipo(tipoCodigo) && (
          <div>
            <p className="text-[11px] font-semibold text-gray-500 uppercase tracking-wider mb-1.5">
              Vista previa
            </p>
            {/* Sin pointer-events-none a propósito: a diferencia de la
                tarjeta colapsada del lienzo, aquí SÍ se puede navegar el
                carrusel (flechas/puntos) para probarlo — antes de esto, el
                Sheet no mostraba ningún resultado visual mientras se edita,
                solo el formulario. */}
            <div className="border border-gray-200 rounded-xl p-3 bg-gray-50/40">
              <BloqueRenderer
                bloque={buildPreviewBloque(bloque, form, liveItems)}
                vacioPlaceholder
              />
            </div>
          </div>
        )}
        <BloqueFormFields
          tipoCodigo={tipoCodigo}
          form={form}
          setForm={wrappedSetForm}
          onFileChange={(f) => {
            setFile(f);
            if (f) setFormDirty(true);
          }}
        />
        {isItemsTipo(tipoCodigo) && (
          <div className="pt-2 border-t border-gray-100">
            <LiveItemsEditor
              tipoCodigo={tipoCodigo}
              bloqueId={bloque.id}
              items={bloque.bloque_items ?? []}
              onLiveChange={setLiveItems}
              onRegisterSaveAll={(fn) => {
                saveAllItemsRef.current = fn;
              }}
            />
          </div>
        )}
      </div>
      <div className="flex items-center justify-between gap-2 px-3 py-2.5 border-t border-gray-100">
        <div className="flex gap-2">
          <button
            onClick={handleSave}
            disabled={saving}
            className="px-3 py-1.5 text-xs font-medium text-white bg-[#1c2634] rounded-lg disabled:opacity-50"
          >
            {saving ? "Guardando…" : "Guardar"}
          </button>
          <button
            onClick={handleCloseAttempt}
            className="px-3 py-1.5 text-xs text-gray-600 bg-gray-100 rounded-lg"
            title="Guarda cualquier cambio pendiente (del bloque y de sus ítems) y cierra"
          >
            Cerrar
          </button>
        </div>
        <IconBtn onClick={handleDelete} danger title="Eliminar bloque">
          <Trash2 className="w-3.5 h-3.5" />
        </IconBtn>
      </div>
    </div>
  );
}

// ── Orquestador ─────────────────────────────────────────────────

export function BloquesSection({ temaId, cats }: { temaId: number; cats: Cats }) {
  const { data } = useGetBloquesByTemaQuery(temaId);
  const [createBloque, { isLoading: adding }] = useCreateBloqueMutation();
  const [createBloqueItem] = useCreateBloqueItemMutation();
  const [reordenarBloques] = useReordenarBloquesMutation();

  // Sentinela de selección para el borrador local (ver DraftBloqueCard) — no
  // puede coincidir con un id real del backend (siempre positivo).
  const DRAFT_ID = -1;

  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [draftTipo, setDraftTipo] = useState<TipoBloque | null>(null);
  const [librarySheetOpen, setLibrarySheetOpen] = useState(false);
  const [propertiesSheetOpen, setPropertiesSheetOpen] = useState(false);
  // Guard que PropertiesPanel registra mientras está abierto — ver
  // registerCloseGuard ahí. Se usa cuando el Sheet se cierra por su cuenta
  // (clic afuera / Escape), no solo por los botones del propio panel.
  const propertiesCloseGuardRef = useRef<(() => Promise<boolean>) | null>(null);

  const bloques = [...(data ?? [])].sort((a, b) => a.orden - b.orden);
  const selected = bloques.find((b) => b.id === selectedId) ?? null;

  // El bloque seleccionado (si es de edición en lienzo) registra aquí su
  // propio handleSave mientras está abierto. Cambiar de selección sin pasar
  // por el botón "Guardar y cerrar" de esa tarjeta (p.ej. clicar otro bloque,
  // o agregar uno nuevo) pasa primero por este guardado — así nunca se pierde
  // una edición sin guardar de forma silenciosa al cambiar de bloque.
  const saveCurrentRef = useRef<(() => Promise<boolean>) | null>(null);
  // Último destino anunciado al reordenar con teclado (ver anunciosLector).
  const ultimoDestinoRef = useRef<UniqueIdentifier | null>(null);

  async function trySelect(id: number | null): Promise<boolean> {
    if (selectedId !== null && selectedId !== id && saveCurrentRef.current) {
      const ok = await saveCurrentRef.current();
      if (!ok) return false;
    }
    setSelectedId(id);
    return true;
  }

  // A diferencia de trySelect, siempre resuelve lo que esté abierto antes de
  // continuar — incluso si ya es el propio borrador (selectedId === DRAFT_ID
  // en ambos casos): cambiar de tipo de borrador sin guardar/descartar el
  // anterior perdería su contenido silenciosamente, el mismo bug que el
  // guardia de #1 ya evita para bloques reales.
  async function startDraft(t: TipoBloque): Promise<boolean> {
    if (saveCurrentRef.current) {
      const ok = await saveCurrentRef.current();
      if (!ok) return false;
    }
    saveCurrentRef.current = null;
    setSelectedId(DRAFT_ID);
    setDraftTipo(t);
    return true;
  }

  // Un bloque recién creado se agrega al final del lienzo — si ya hay varios
  // bloques, queda fuera de la vista y nada indica que el clic en la
  // biblioteca sí funcionó. createBloque invalida la lista y el refetch que
  // la trae de vuelta resuelve en un render posterior (no inmediato), así que
  // se reintenta un poco hasta que el bloque aparezca realmente en el DOM —
  // es una acción puntual disparada por el clic del usuario, no un efecto
  // de sincronización, por eso no usa useEffect.
  function scrollToElementWhenReady(elementId: string, attemptsLeft = 20) {
    const el = document.getElementById(elementId);
    if (el) {
      el.scrollIntoView({ behavior: "smooth", block: "center" });
    } else if (attemptsLeft > 0) {
      setTimeout(() => scrollToElementWhenReady(elementId, attemptsLeft - 1), 100);
    }
  }

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 4 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  );

  // Anuncios para lectores de pantalla al reordenar (por defecto dnd-kit los
  // da en inglés y con el id interno: "Picked up draggable item 900"). Aquí se
  // nombra el bloque por su tipo y su posición, que es lo que el instructor ve.
  function describir(id: UniqueIdentifier): string {
    const i = bloques.findIndex((b) => b.id === id);
    const nombre = bloques[i]?.tipo_nombre?.trim();
    return nombre ? `el bloque ${i + 1} (${nombre})` : `el bloque ${i + 1}`;
  }
  function posicion(id: UniqueIdentifier | undefined): string {
    const i = bloques.findIndex((b) => b.id === id);
    return `la posición ${i + 1} de ${bloques.length}`;
  }
  const mayuscula = (t: string) => t.charAt(0).toUpperCase() + t.slice(1);
  const instruccionesLector: ScreenReaderInstructions = {
    draggable:
      "Para reordenar este bloque, presiona Espacio o Enter para tomarlo. " +
      "Usa las flechas arriba y abajo para moverlo, Espacio o Enter para soltarlo " +
      "en la nueva posición, o Escape para cancelar.",
  };
  const anunciosLector: Announcements = {
    onDragStart: ({ active }) => {
      ultimoDestinoRef.current = active.id;
      return `Tomaste ${describir(active.id)}. Está en ${posicion(active.id)}.`;
    },
    // dnd-kit también avisa "sobre sí mismo" justo al tomarlo y en cada
    // re-medición: solo se anuncia un cambio real de posición, para no tapar
    // el "Tomaste…" ni decir "se movió" cuando no se movió.
    onDragOver: ({ active, over }) => {
      const destino = over?.id ?? null;
      if (destino === ultimoDestinoRef.current) return undefined;
      ultimoDestinoRef.current = destino;
      if (destino === null) return `${mayuscula(describir(active.id))} está fuera de la lista.`;
      if (destino === active.id)
        return `${mayuscula(describir(active.id))} volvió a su posición original, ${posicion(active.id)}.`;
      return `${mayuscula(describir(active.id))} se movió a ${posicion(destino)}.`;
    },
    onDragEnd: ({ active, over }) =>
      over
        ? `Soltaste ${describir(active.id)} en ${posicion(over.id)}.`
        : `Soltaste ${describir(active.id)} fuera de la lista; no se movió.`,
    onDragCancel: ({ active }) =>
      `Movimiento cancelado. ${mayuscula(describir(active.id))} vuelve a ${posicion(active.id)}.`,
  };

  async function handleDragEnd(event: DragEndEvent) {
    const { active, over } = event;
    if (!over || active.id === over.id) return;
    const oldIndex = bloques.findIndex((b) => b.id === active.id);
    const newIndex = bloques.findIndex((b) => b.id === over.id);
    if (oldIndex === -1 || newIndex === -1) return;
    const arr = arrayMove(bloques, oldIndex, newIndex);
    try {
      await reordenarBloques({
        tema: temaId,
        orden: arr.map((b, k) => ({ id: b.id, orden: k + 1 })),
      }).unwrap();
    } catch {
      Swal.fire({ icon: "error", title: "Error", text: "No se pudo reordenar." });
    }
  }

  // Clic en la biblioteca. Para los tipos cubiertos por lienzo-wysiwyg, ya no
  // se crea el bloque de inmediato: se abre como borrador puramente local
  // (DraftBloqueCard) y el POST real ocurre en el primer guardado — un clic
  // que el usuario no llega a usar no deja basura en el backend. Los tipos
  // fuera de ese alcance (tarjetas/paneles/presentaciones) ya dependen de
  // tener un bloque.id real desde el principio para poder crear sus propios
  // ítems, así que siguen creando de inmediato y abriendo el Sheet de
  // propiedades, igual que antes de esta spec.
  async function handleAddFromLibrary(t: TipoBloque) {
    if (esEdicionEnLienzo(t.codigo)) {
      const started = await startDraft(t);
      if (started) {
        setLibrarySheetOpen(false);
        scrollToElementWhenReady("bloque-draft");
      }
      return;
    }
    try {
      const created = await createBloque({
        tema: temaId,
        tipo: t.id,
        orden: bloques.length + 1,
        texto: "",
      }).unwrap();
      const switched = await trySelect(created.id);
      setLibrarySheetOpen(false);
      if (switched) {
        scrollToElementWhenReady(`bloque-${created.id}`);
        setPropertiesSheetOpen(true);
      }
    } catch {
      Swal.fire({ icon: "error", title: "Error", text: "No se pudo crear el bloque." });
    }
  }

  async function handleDuplicate(b: ContenidoBloque) {
    try {
      const created = await createBloque({
        tema: temaId,
        tipo: b.tipo,
        orden: bloques.length + 1,
        texto: b.texto,
        variante: b.variante,
        items: b.items,
        filas: b.filas,
        video_url: b.video_url,
        imagen_url: b.imagen_url,
        orientacion_imagen: b.orientacion_imagen ?? "horizontal",
        embed_url: b.embed_url,
        ...pieDe(b),
      } as BloqueForm).unwrap();

      const items = b.bloque_items ?? [];
      let failures = 0;
      for (let i = 0; i < items.length; i++) {
        const it = items[i];
        try {
          await createBloqueItem({
            bloque: created.id,
            orden: i + 1,
            titulo: it.titulo,
            texto: it.texto,
            imagen_url: it.imagen_url,
            ...pieDe(it),
            imagen_reverso_url: it.imagen_reverso_url ?? "",
            ...pieReversoDe(it),
            items: it.items,
          }).unwrap();
        } catch {
          failures++;
        }
      }
      if (failures > 0) {
        Swal.fire({
          icon: "warning",
          title: "Bloque duplicado con advertencias",
          text: `${failures} elemento(s) no se pudieron copiar.`,
        });
      }
    } catch {
      Swal.fire({ icon: "error", title: "Error", text: "No se pudo duplicar el bloque." });
    }
  }

  return (
    <div className="space-y-2">
      <p className="text-xs font-semibold text-gray-600 uppercase tracking-wider">
        Bloques de contenido
      </p>

      <div className="flex flex-col lg:flex-row gap-3 items-start">
        {/* Biblioteca — fija en pantallas anchas, hoja en móvil */}
        <div className="hidden lg:block lg:w-48 flex-shrink-0 border border-gray-200 rounded-lg bg-gray-50/40">
          <LibraryPanel cats={cats} onAdd={handleAddFromLibrary} adding={adding} />
        </div>
        <div className="lg:hidden">
          <AddBtn label="Agregar bloque" onClick={() => setLibrarySheetOpen(true)} />
        </div>
        <Sheet open={librarySheetOpen} onOpenChange={setLibrarySheetOpen}>
          <SheetContent side="left">
            <SheetHeader>
              <SheetTitle>Agregar bloque</SheetTitle>
            </SheetHeader>
            <LibraryPanel cats={cats} onAdd={handleAddFromLibrary} adding={adding} />
          </SheetContent>
        </Sheet>

        {/* Canvas */}
        <div className="flex-1 min-w-0 w-full space-y-1.5">
          {bloques.length === 0 && !draftTipo && (
            <p className="text-xs text-gray-500 py-6 text-center border border-dashed border-gray-200 rounded-lg">
              Agrega el primer bloque desde la biblioteca.
            </p>
          )}
          {bloques.length > 0 && (
            <DndContext
              sensors={sensors}
              collisionDetection={closestCenter}
              modifiers={[restrictToVerticalAxis, restrictToParentElement]}
              onDragEnd={handleDragEnd}
              accessibility={{ announcements: anunciosLector, screenReaderInstructions: instruccionesLector }}
            >
              <SortableContext items={bloques.map((b) => b.id)} strategy={verticalListSortingStrategy}>
                {bloques.map((b) => (
                  <LienzoBloqueCard
                    key={b.id}
                    bloque={b}
                    selected={b.id === selectedId}
                    onSelect={async () => {
                      if (esEdicionEnLienzo(b.tipo_codigo)) {
                        await trySelect(selectedId === b.id ? null : b.id);
                      } else if (await trySelect(b.id)) {
                        setPropertiesSheetOpen(true);
                      }
                    }}
                    registerSave={(fn) => {
                      saveCurrentRef.current = fn;
                    }}
                    onSaved={() => {}}
                    onDeleted={() => setSelectedId((id) => (id === b.id ? null : id))}
                    onDuplicate={() => handleDuplicate(b)}
                  />
                ))}
              </SortableContext>
            </DndContext>
          )}
          {/* Borrador local — no entra al DndContext (sin id real, no se
              puede reordenar todavía), siempre al final del lienzo. */}
          {draftTipo && selectedId === DRAFT_ID && (
            <DraftBloqueCard
              tipo={draftTipo}
              temaId={temaId}
              orden={bloques.length + 1}
              registerSave={(fn) => {
                saveCurrentRef.current = fn;
              }}
              onCreated={(created) => {
                // "Guardar y cerrar" debe cerrar también la primera vez: si
                // en cambio reabriéramos el bloque ya creado, seleccionado,
                // el usuario vería la tarjeta "sin cerrar" pese al botón —
                // y de paso, cualquier imagen recién subida por archivo no
                // se ve hasta que el bloque está colapsado (ver
                // buildPreviewBloque). Cuando esto se dispara en cambio
                // porque el usuario seleccionó OTRO bloque (resolveDraft vía
                // trySelect), ese trySelect sobreescribe selectedId con el
                // destino real justo después — este `null` es solo el valor
                // correcto para el cierre explícito.
                setDraftTipo(null);
                setSelectedId(null);
                scrollToElementWhenReady(`bloque-${created.id}`);
              }}
              onDiscard={() => {
                setDraftTipo(null);
                setSelectedId(null);
              }}
            />
          )}
        </div>

        {/* Propiedades — solo para tipos fuera de alcance de lienzo-wysiwyg
            (tarjetas/paneles/presentaciones); los demás se editan inline en
            el propio lienzo, sin Sheet. */}
        <Sheet
          open={propertiesSheetOpen && !!selected && !esEdicionEnLienzo(selected.tipo_codigo)}
          onOpenChange={(open) => {
            if (open) {
              setPropertiesSheetOpen(true);
              return;
            }
            // Cierre por clic afuera / Escape: pasa por el mismo guardado
            // que los botones del panel antes de dejar que el Sheet cierre.
            (async () => {
              const ok = propertiesCloseGuardRef.current
                ? await propertiesCloseGuardRef.current()
                : true;
              if (!ok) return;
              setPropertiesSheetOpen(false);
              setSelectedId(null);
            })();
          }}
        >
          <SheetContent side="right" className="p-0 sm:max-w-sm lg:max-w-3xl">
            {selected && !esEdicionEnLienzo(selected.tipo_codigo) && (
              <PropertiesPanel
                key={selected.id}
                bloque={selected}
                onSaved={() => {}}
                onDeleted={() => {
                  setSelectedId(null);
                  setPropertiesSheetOpen(false);
                }}
                onClose={() => {
                  setPropertiesSheetOpen(false);
                  setSelectedId(null);
                }}
                registerCloseGuard={(fn) => {
                  propertiesCloseGuardRef.current = fn;
                }}
              />
            )}
          </SheetContent>
        </Sheet>
      </div>
    </div>
  );
}
