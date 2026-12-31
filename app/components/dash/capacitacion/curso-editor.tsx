"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import {
  ArrowLeft,
  ChevronDown,
  ChevronRight,
  Plus,
  Trash2,
  Edit2,
  CheckCircle2,
  Circle,
  BookOpen,
  Loader2,
  Check,
  X,
  ClipboardList,
  Zap,
  Settings2,
  Menu,
  Image,
} from "lucide-react";
import Swal from "sweetalert2";
import {
  useGetCursoQuery,
  useUpdateCursoMutation,
  useGetModulosByCursoQuery,
  useCreateModuloMutation,
  useUpdateModuloMutation,
  useDeleteModuloMutation,
  useGetTemasByModuloQuery,
  useCreateTemaMutation,
  useUpdateTemaMutation,
  useDeleteTemaMutation,
  useGetBloquesByTemaQuery,
  useGetEvaluacionesByCursoQuery,
  useGetEvaluacionesByModuloQuery,
  useCreateEvaluacionMutation,
  useDeleteEvaluacionMutation,
  useGetPreguntasByEvaluacionQuery,
  useCreatePreguntaMutation,
  useUpdatePreguntaMutation,
  useDeletePreguntaMutation,
  useGetOpcionesByPreguntaQuery,
  useCreateOpcionMutation,
  useUpdateOpcionMutation,
  useDeleteOpcionMutation,
} from "@/redux/features/capacitacion/capacitacionApiSlice";
import {
  useGetStatusCursoCatalogoQuery,
  useGetTiposTemaCatalogoQuery,
  useGetTiposBloqueCatalogoQuery,
  useGetTiposEvaluacionCatalogoQuery,
  useGetNivelesCompetenciaCatalogoQuery,
} from "@/redux/features/catalogos/genericosApiSlice";
import {
  useGetCompetenciasCursoQuery,
  useCreateCompetenciaCursoMutation,
  useDeleteCompetenciaCursoMutation,
  useGetCompetenciasCatalogoQuery,
} from "@/redux/features/competencias/competenciasApiSlice";
import {
  Curso,
  CursoForm,
  Modulo,
  Tema,
  TemaForm,
  Evaluacion,
  Pregunta,
  OpcionPregunta,
} from "@/redux/features/types/capacitacion/types";
import { StatusCurso } from "@/redux/features/types/catalagos/cat";
import {
  inputCls,
  selectCls,
  Field,
  SectionCard,
  IconBtn,
  AddBtn,
  swapOrden,
  Cats,
} from "./shared-ui";
import { Sheet, SheetContent, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { BloquesSection } from "./bloques/bloques-section";

// ── Selección activa en el editor ────────────────────────────────

type Selection =
  | { kind: "info" }
  | { kind: "tema"; moduloId: number; temaId: number }
  | { kind: "evalModulo"; moduloId: number }
  | { kind: "evalFinal" }
  | { kind: "competencias" }
  | { kind: "imagen" };

// ── Main Editor ───────────────────────────────────────────────

export default function CursoEditorView({ cursoId }: { cursoId: number }) {
  const router = useRouter();
  const { data: curso, isLoading } = useGetCursoQuery(cursoId);
  const { data: statusList } = useGetStatusCursoCatalogoQuery();
  const { data: tiposTema } = useGetTiposTemaCatalogoQuery();
  const { data: tiposBloque } = useGetTiposBloqueCatalogoQuery();
  const { data: tiposEvaluacion } = useGetTiposEvaluacionCatalogoQuery();
  const { data: nivelesComp } = useGetNivelesCompetenciaCatalogoQuery();
  const { data: competencias } = useGetCompetenciasCatalogoQuery();
  const { data: modulos } = useGetModulosByCursoQuery(cursoId);

  const [selection, setSelection] = useState<Selection>({ kind: "info" });
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [configOpen, setConfigOpen] = useState(false);


// Mutation para actualizar el curso
const [updateCurso] = useUpdateCursoMutation();

// Guardar o reemplazar la imagen de quién imparte el curso
async function guardarImagenCurso(file: File): Promise<void> {
  const formData = new FormData();

  formData.append("imagen_imparte", file);

  await updateCurso({
    id: cursoId,
    body: formData,
  }).unwrap();
}

// Eliminar la imagen de quién imparte el curso
async function eliminarImagenCurso(): Promise<void> {
  await updateCurso({
    id: cursoId,
    body: {
      imagen_imparte: null,
    },
  }).unwrap();
}

  if (isLoading || !curso) {
    return (
      <div className="flex items-center justify-center min-h-[60vh]">
        <Loader2 className="w-6 h-6 animate-spin text-gray-500" />
      </div>
    );
  }

  const cats: Cats = {
    statusList: statusList ?? [],
    tiposTema: tiposTema ?? [],
    tiposBloque: tiposBloque ?? [],
    tiposEvaluacion: tiposEvaluacion ?? [],
    nivelesComp: nivelesComp ?? [],
    competencias: competencias ?? [],
  };

  const STATUS_CLS: Record<string, string> = {
    borrador: "bg-white/10 text-gray-200",
    publicado: "bg-emerald-500/15 text-emerald-300",
    archivado: "bg-red-500/15 text-red-300",
  };
  const statusCls =
    STATUS_CLS[curso.status_nombre?.toLowerCase()] ?? "bg-white/10 text-gray-200";

  return (
    <div className="-m-6 sm:-m-8 w-[calc(100%+3rem)] sm:w-[calc(100%+4rem)] h-[calc(100vh-56px)] flex flex-col bg-[#F4F5F7] overflow-hidden">
      {/* TOP BAR */}
      <div className="h-14 flex-shrink-0 flex items-center justify-between gap-3 px-4 sm:px-6 bg-[#1A1D23] text-white">
        <div className="flex items-center gap-3 min-w-0">
          <button
            onClick={() => router.push("/dashboard/capacitacion/cursos")}
            title="Volver a cursos"
            aria-label="Volver a cursos"
            className="p-1.5 -ml-1.5 rounded-lg hover:bg-white/10 text-gray-300 flex-shrink-0 transition-colors"
          >
            <ArrowLeft className="w-4 h-4" />
          </button>
          <button
            onClick={() => setSidebarOpen(true)}
            aria-label="Abrir estructura del curso"
            title="Estructura del curso"
            className="lg:hidden p-1.5 rounded-lg hover:bg-white/10 text-gray-300 flex-shrink-0 transition-colors"
          >
            <Menu className="w-4 h-4" />
          </button>
          <div className="min-w-0">
            <p className="text-[11px] text-gray-300 leading-none">
              Farrera Academy / Cursos
            </p>
            <p className="text-sm font-semibold leading-tight truncate max-w-[50vw]">
              {curso.titulo}
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2 flex-shrink-0">
          <span
            className={`text-xs font-medium px-2.5 py-1 rounded-full ${statusCls}`}
          >
            {curso.status_nombre}
          </span>
          <button
            onClick={() => setConfigOpen(true)}
            className="flex items-center gap-1.5 text-xs font-medium border border-white/15 hover:bg-white/10 rounded-lg px-3 py-1.5 transition-colors"
          >
            <Settings2 className="w-3.5 h-3.5" />
            Configurar
          </button>
        </div>
      </div>

      {/* BODY: 3 columns */}
      <div className="flex-1 flex min-h-0">
        {/* LEFT: estructura del curso — fija en desktop, hoja en móvil */}
        <div className="hidden lg:flex lg:w-[300px] flex-shrink-0 bg-white border-r border-gray-200 flex-col">
          <EstructuraSidebar
            cursoId={cursoId}
            modulos={modulos ?? []}
            selection={selection}
            onSelect={setSelection}
            cats={cats}
          />
        </div>
        <Sheet open={sidebarOpen} onOpenChange={setSidebarOpen}>
          <SheetContent side="left" className="p-0 w-[300px]">
            <EstructuraSidebar
              cursoId={cursoId}
              modulos={modulos ?? []}
              selection={selection}
              onSelect={(s) => {
                setSelection(s);
                setSidebarOpen(false);
              }}
              cats={cats}
            />
          </SheetContent>
        </Sheet>

        {/* CENTER */}
        <div className="flex-1 min-w-0 overflow-y-auto">
          <CenterPanel
             selection={selection}
              cursoId={cursoId}
              curso={curso}
              modulos={modulos ?? []}
              cats={cats}
              onSelect={setSelection}
              imagenActual={curso.imagen_imparte ?? null}
              onGuardarImagen={guardarImagenCurso}
              onEliminarImagen={eliminarImagenCurso}
          />
        </div>

        {/* RIGHT: propiedades — solo para una lección seleccionada */}
        <div className="hidden xl:flex xl:w-[280px] flex-shrink-0 bg-white border-l border-gray-200 overflow-y-auto">
          {selection.kind === "tema" ? (
            <LeccionPropertiesPanel
              key={selection.temaId}
              moduloId={selection.moduloId}
              temaId={selection.temaId}
              cats={cats}
              onDeleted={() => setSelection({ kind: "info" })}
            />
          ) : (
            <p className="p-4 text-xs text-gray-500">
              Selecciona una lección para ver sus propiedades.
            </p>
          )}
        </div>
      </div>

      {/* Configuración del curso */}
      <Sheet open={configOpen} onOpenChange={setConfigOpen}>
        <SheetContent side="right" className="sm:max-w-md">
          <SheetHeader>
            <SheetTitle>Configuración del curso</SheetTitle>
          </SheetHeader>
          <div className="px-4 pb-4">
            <CursoInfoForm
              curso={curso}
              statusList={cats.statusList}
              onDone={() => setConfigOpen(false)}
            />
          </div>
        </SheetContent>
      </Sheet>
    </div>
  );
}

// ── Sidebar: estructura del curso ───────────────────────────────

function SidebarLeafButton({
  label,
  active,
  onClick,
}: {
  label: string;
  active: boolean;
  onClick: () => void;
}) {
  return (
    <button
      onClick={onClick}
      className={`w-full text-left px-2.5 py-2 rounded-lg text-[13px] font-medium transition-colors ${
        active ? "bg-[#EEF0FF] text-[#2B2FBD]" : "text-gray-600 hover:bg-gray-50"
      }`}
    >
      {label}
    </button>
  );
}

function EstructuraSidebar({
  cursoId,
  modulos,
  selection,
  onSelect,
  cats,
}: {
  cursoId: number;
  modulos: Modulo[];
  selection: Selection;
  onSelect: (s: Selection) => void;
  cats: Cats;
}) {
  const [createModulo, { isLoading: adding }] = useCreateModuloMutation();
  const [updateModulo] = useUpdateModuloMutation();
  const [showForm, setShowForm] = useState(false);
  const [newTitulo, setNewTitulo] = useState("");
  const [lastCreatedModuloId, setLastCreatedModuloId] = useState<number | null>(
    null,
  );

  const ordered = [...modulos].sort((a, b) => a.orden - b.orden);

  async function handleAdd() {
    if (!newTitulo.trim()) return;
    try {
      const created = await createModulo({
        titulo: newTitulo.trim(),
        curso: cursoId,
        orden: ordered.length + 1,
        horas_teoricas: "0.00",
        horas_practicas: "0.00",
        tiene_evaluacion: false,
        activo: true,
      }).unwrap();
      setLastCreatedModuloId(created.id);
      setNewTitulo("");
      setShowForm(false);
    } catch {
      Swal.fire({
        icon: "error",
        title: "Error",
        text: "No se pudo crear el módulo.",
      });
    }
  }

  return (
  <div className="flex flex-col h-full">
    {/* INFORMACIÓN DEL CURSO */}
    <div className="px-3 pt-3 pb-2">
      <SidebarLeafButton
        label="Información del curso"
        active={selection.kind === "info"}
        onClick={() => onSelect({ kind: "info" })}
      />
    </div>

    {/* IMAGEN DE QUIÉN IMPARTE EL CURSO */}
    <div className="px-4 py-3 flex flex-col gap-2.5 border-b border-gray-100">
      <p className="text-[11px] font-bold tracking-wide text-gray-500 uppercase">
        Imagen de quién imparte
      </p>

      <button
        type="button"
        onClick={() => onSelect({ kind: "imagen" })}
        className={`w-full border-[1.5px] border-dashed text-xs font-semibold py-2.5 rounded-lg transition-colors ${
          selection.kind === "imagen"
            ? "border-[#5B5FEF] bg-[#F0F1FF] text-[#5B5FEF]"
            : "border-gray-300 text-[#5B5FEF] hover:bg-[#F0F1FF]"
        }`}
      >
        + Agregar imagen
      </button>
    </div>

    {/* ESTRUCTURA DEL CURSO */}
    <div className="px-4 py-3 flex flex-col gap-2.5 border-b border-gray-100">
      <p className="text-[11px] font-bold tracking-wide text-gray-500 uppercase">
        Estructura del curso
      </p>

      {showForm ? (
        <div className="flex flex-col gap-2">
          <input
            autoFocus
            value={newTitulo}
            onChange={(e) => setNewTitulo(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                e.preventDefault();
                handleAdd();
              }

              if (e.key === "Escape") {
                setShowForm(false);
              }
            }}
            placeholder="Título del módulo"
            aria-label="Título del módulo"
            className={inputCls}
          />

          <div className="flex gap-2">
            <button
              onClick={handleAdd}
              disabled={adding || !newTitulo.trim()}
              className="flex-1 px-3 py-1.5 text-xs font-semibold text-white bg-[#5B5FEF] rounded-lg disabled:opacity-50 transition-colors"
            >
              {adding ? "…" : "Agregar"}
            </button>

            <button
              onClick={() => setShowForm(false)}
              className="px-3 py-1.5 text-xs text-gray-500 bg-gray-100 rounded-lg transition-colors"
            >
              Cancelar
            </button>
          </div>
        </div>
      ) : (
        <button
          onClick={() => setShowForm(true)}
          className="w-full border-[1.5px] border-dashed border-gray-300 text-[#5B5FEF] text-xs font-semibold py-2.5 rounded-lg hover:bg-[#F0F1FF] transition-colors"
        >
          + Agregar módulo
        </button>
      )}
    </div>

    {/* LISTA DE MÓDULOS */}
    <div className="flex-1 overflow-y-auto px-2.5 py-2 space-y-1">
      {ordered.map((m, idx) => (
        <ModuloNode
          key={m.id}
          modulo={m}
          isFirst={idx === 0}
          isLast={idx === ordered.length - 1}
          defaultExpanded={m.id === lastCreatedModuloId}
          selection={selection}
          onSelect={onSelect}
          onMoveUp={() =>
            swapOrden(m, ordered[idx - 1], updateModulo)
          }
          onMoveDown={() =>
            swapOrden(m, ordered[idx + 1], updateModulo)
          }
          cats={cats}
        />
      ))}
    </div>

    {/* EVALUACIÓN Y COMPETENCIAS */}
    <div className="border-t border-gray-100 px-2.5 py-2 space-y-1">
      <SidebarLeafButton
        label="Evaluación final"
        active={selection.kind === "evalFinal"}
        onClick={() => onSelect({ kind: "evalFinal" })}
      />

      <SidebarLeafButton
        label="Competencias del curso"
        active={selection.kind === "competencias"}
        onClick={() => onSelect({ kind: "competencias" })}
      />
    </div>
  </div>
);
}

function ModuloNode({
  modulo,
  isFirst,
  isLast,
  defaultExpanded,
  selection,
  onSelect,
  onMoveUp,
  onMoveDown,
  cats,
}: {
  modulo: Modulo;
  isFirst: boolean;
  isLast: boolean;
  defaultExpanded: boolean;
  selection: Selection;
  onSelect: (s: Selection) => void;
  onMoveUp: () => void;
  onMoveDown: () => void;
  cats: Cats;
}) {
  const [expanded, setExpanded] = useState(defaultExpanded);
  const [editing, setEditing] = useState(false);
  const [titulo, setTitulo] = useState(modulo.titulo);
  const [updateModulo] = useUpdateModuloMutation();
  const [deleteModulo] = useDeleteModuloMutation();

  const { data } = useGetTemasByModuloQuery(modulo.id, { skip: !expanded });
  const temas = [...(data ?? [])].sort((a, b) => a.orden - b.orden);

  async function handleSaveTitulo() {
    if (!titulo.trim() || titulo === modulo.titulo) {
      setEditing(false);
      return;
    }
    try {
      await updateModulo({ id: modulo.id, body: { titulo: titulo.trim() } }).unwrap();
    } catch {
      Swal.fire({ icon: "error", title: "Error", text: "No se pudo guardar." });
    } finally {
      setEditing(false);
    }
  }

  async function handleDelete() {
    const r = await Swal.fire({
      icon: "warning",
      title: "¿Eliminar módulo?",
      text: `"${modulo.titulo}" y todo su contenido se eliminarán.`,
      showCancelButton: true,
      confirmButtonText: "Sí, eliminar",
      cancelButtonText: "Cancelar",
      confirmButtonColor: "#dc2626",
    });
    if (!r.isConfirmed) return;
    try {
      await deleteModulo(modulo.id).unwrap();
      // Si lo abierto (lección o evaluación) era de este módulo, ya no existe.
      if (
        (selection.kind === "tema" || selection.kind === "evalModulo") &&
        selection.moduloId === modulo.id
      ) {
        onSelect({ kind: "info" });
      }
    } catch {
      Swal.fire({ icon: "error", title: "Error", text: "No se pudo eliminar." });
    }
  }

  return (
    <div>
      <div className="group flex items-center gap-2 px-2 py-2 rounded-lg hover:bg-gray-50 transition-colors">
        {editing ? (
          <>
            <ChevronRight className="w-3 h-3 text-gray-500 flex-shrink-0" />
            <span className="w-[22px] h-[22px] rounded-md bg-[#EEF0FF] text-[#4B4FD6] text-[11px] font-bold flex items-center justify-center flex-shrink-0">
              {modulo.orden}
            </span>
            <input
              autoFocus
              value={titulo}
              aria-label="Título del módulo"
              onChange={(e) => setTitulo(e.target.value)}
              onBlur={handleSaveTitulo}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.preventDefault();
                  handleSaveTitulo();
                }
                if (e.key === "Escape") {
                  setTitulo(modulo.titulo);
                  setEditing(false);
                }
              }}
              className="flex-1 min-w-0 text-[13.5px] font-semibold px-2 py-1 border border-[#5B5FEF] rounded-md focus:outline-none"
            />
          </>
        ) : (
          <button
            type="button"
            onClick={() => setExpanded((v) => !v)}
            aria-expanded={expanded}
            className="flex-1 min-w-0 flex items-center gap-2 text-left rounded-md focus-visible:outline-2 focus-visible:outline-[#5B5FEF]"
          >
            {expanded ? (
              <ChevronDown className="w-3 h-3 text-gray-500 flex-shrink-0" />
            ) : (
              <ChevronRight className="w-3 h-3 text-gray-500 flex-shrink-0" />
            )}
            <span className="w-[22px] h-[22px] rounded-md bg-[#EEF0FF] text-[#4B4FD6] text-[11px] font-bold flex items-center justify-center flex-shrink-0">
              {modulo.orden}
            </span>
            <span className="flex-1 min-w-0 text-[13.5px] font-semibold text-gray-800 truncate">
              {modulo.titulo}
            </span>
          </button>
        )}
        {!editing && (
          // Visibles también al llegar con el teclado (focus-within), no solo
          // al pasar el mouse.
          <div className="flex items-center gap-0.5 flex-shrink-0 opacity-0 group-hover:opacity-100 focus-within:opacity-100 transition-opacity">
            {!isFirst && (
              <IconBtn onClick={onMoveUp} title="Subir">
                <ChevronDown className="w-3 h-3 rotate-180" />
              </IconBtn>
            )}
            {!isLast && (
              <IconBtn onClick={onMoveDown} title="Bajar">
                <ChevronDown className="w-3 h-3" />
              </IconBtn>
            )}
            <IconBtn onClick={() => setEditing(true)} title="Renombrar">
              <Edit2 className="w-3 h-3" />
            </IconBtn>
            <IconBtn onClick={handleDelete} danger title="Eliminar">
              <Trash2 className="w-3 h-3" />
            </IconBtn>
          </div>
        )}
      </div>

      {expanded && (
        <div className="pl-[30px] pb-1.5 flex flex-col gap-0.5">
          {temas.map((t) => (
            <TemaLeaf
              key={t.id}
              tema={t}
              active={selection.kind === "tema" && selection.temaId === t.id}
              onSelect={() => onSelect({ kind: "tema", moduloId: modulo.id, temaId: t.id })}
            />
          ))}
          <AddTemaInline
            moduloId={modulo.id}
            ordenBase={temas.length}
            cats={cats}
            onCreated={(id) => onSelect({ kind: "tema", moduloId: modulo.id, temaId: id })}
          />
          {modulo.tiene_evaluacion ? (
            <SidebarLeafButton
              label="Evaluación del módulo"
              active={selection.kind === "evalModulo" && selection.moduloId === modulo.id}
              onClick={() => onSelect({ kind: "evalModulo", moduloId: modulo.id })}
            />
          ) : (
            <button
              onClick={() => onSelect({ kind: "evalModulo", moduloId: modulo.id })}
              className="flex items-center gap-1.5 px-2.5 py-1.5 text-[12px] font-semibold text-[#5B5FEF] hover:bg-[#F0F1FF] rounded-lg transition-colors"
            >
              <Plus className="w-3 h-3" />
              Agregar evaluación
            </button>
          )}
        </div>
      )}
    </div>
  );
}

function TemaLeaf({
  tema,
  active,
  onSelect,
}: {
  tema: Tema;
  active: boolean;
  onSelect: () => void;
}) {
  return (
    <button
      onClick={onSelect}
      style={{ borderLeft: active ? "2.5px solid #5B5FEF" : "2.5px solid transparent" }}
      className={`flex items-center gap-2 px-2.5 py-1.5 rounded-lg text-left transition-colors ${
        active ? "bg-[#EEF0FF]" : "hover:bg-gray-50"
      }`}
    >
      <span
        className={`w-[6px] h-[6px] rounded-full flex-shrink-0 ${
          tema.activo ? "bg-emerald-400" : "bg-gray-300"
        }`}
      />
      <span
        className={`flex-1 min-w-0 text-[13px] truncate ${
          active ? "text-[#2B2FBD] font-semibold" : "text-gray-700 font-medium"
        }`}
      >
        {tema.titulo}
      </span>
      {tema.duracion_estimada && (
        <span className="text-[10.5px] text-gray-600 flex-shrink-0">
          {tema.duracion_estimada}
        </span>
      )}
    </button>
  );
}

function AddTemaInline({
  moduloId,
  ordenBase,
  cats,
  onCreated,
}: {
  moduloId: number;
  ordenBase: number;
  cats: Cats;
  onCreated: (id: number) => void;
}) {
  const [createTema, { isLoading: adding }] = useCreateTemaMutation();
  const [showForm, setShowForm] = useState(false);
  const [titulo, setTitulo] = useState("");

  async function handleAdd() {
    if (!titulo.trim()) return;
    try {
      const created = await createTema({
        titulo: titulo.trim(),
        modulo: moduloId,
        orden: ordenBase + 1,
        tipo: cats.tiposTema[0]?.id ?? 1,
      }).unwrap();
      setTitulo("");
      setShowForm(false);
      onCreated(created.id);
    } catch {
      Swal.fire({
        icon: "error",
        title: "Error",
        text: "No se pudo crear la lección.",
      });
    }
  }

  if (!showForm) {
    return (
      <button
        onClick={() => setShowForm(true)}
        className="flex items-center gap-1.5 px-2.5 py-1.5 text-[12px] font-semibold text-[#5B5FEF] hover:bg-[#F0F1FF] rounded-lg transition-colors"
      >
        <Plus className="w-3 h-3" />
        Agregar lección
      </button>
    );
  }

  return (
    <div className="px-1 py-1 flex flex-col gap-1.5">
      <input
        autoFocus
        value={titulo}
        onChange={(e) => setTitulo(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Enter") {
            e.preventDefault();
            handleAdd();
          }
          if (e.key === "Escape") setShowForm(false);
        }}
        placeholder="Título de la lección"
        aria-label="Título de la lección"
        className={inputCls + " text-xs py-1.5"}
      />
      <div className="flex gap-1.5">
        <button
          onClick={handleAdd}
          disabled={adding || !titulo.trim()}
          className="flex-1 px-2 py-1 text-[11px] font-semibold text-white bg-[#5B5FEF] rounded-md disabled:opacity-50 transition-colors"
        >
          {adding ? "…" : "Agregar"}
        </button>
        <button
          onClick={() => setShowForm(false)}
          className="px-2 py-1 text-[11px] text-gray-500 bg-gray-100 rounded-md transition-colors"
        >
          Cancelar
        </button>
      </div>
    </div>
  );
}

// ── Center panel ─────────────────────────────────────────────────

function CenterPanel({
  selection,
  cursoId,
  curso,
  modulos,
  cats,
  onSelect,
  imagenActual,
  onGuardarImagen,
  onEliminarImagen,
}: {
  selection: Selection;
  cursoId: number;
  curso: Curso;
  modulos: Modulo[];
  cats: Cats;
  onSelect: (s: Selection) => void;
  imagenActual: string | null;
  onGuardarImagen: (file: File) => Promise<void>;
  onEliminarImagen: () => Promise<void>;
}) {
  if (selection.kind === "info") {
    return <InfoLanding curso={curso} />;
  }

  if (selection.kind === "evalFinal") {
    return (
      <div className="max-w-3xl mx-auto p-6 sm:p-10">
        <EvaluacionFinalSection cursoId={cursoId} cats={cats} />
      </div>
    );
  }

  if (selection.kind === "competencias") {
    return (
      <div className="max-w-3xl mx-auto p-6 sm:p-10">
        <CompetenciasSection cursoId={cursoId} cats={cats} />
      </div>
    );
  }

  if (selection.kind === "imagen") {
    return (
      <div className="max-w-3xl mx-auto p-6 sm:p-10">
        <ImagenCursoSection
          imagenActual={imagenActual}
          onGuardar={onGuardarImagen}
          onEliminar={onEliminarImagen}
        />
      </div>
    );
  }

  if (selection.kind === "evalModulo") {
    const mod = modulos.find((m) => m.id === selection.moduloId);
    return (
      <div className="max-w-3xl mx-auto p-6 sm:p-10 space-y-4">
        <div className="text-xs text-gray-600">
          {mod?.titulo ?? "Módulo"} <span className="mx-1">/</span>
          <span className="text-[#4B4FD6] font-medium">Evaluación del módulo</span>
        </div>
        <SectionCard title="Evaluación del módulo" icon={ClipboardList}>
          <EvaluacionModuloSection
            moduloId={selection.moduloId}
            tieneEvaluacion={!!mod?.tiene_evaluacion}
            cats={cats}
          />
        </SectionCard>
      </div>
    );
  }

  // selection.kind === "tema"
  const mod = modulos.find((m) => m.id === selection.moduloId);
  return (
    <TemaCenterPanel
      key={selection.temaId}
      moduloId={selection.moduloId}
      temaId={selection.temaId}
      moduloTitulo={mod?.titulo ?? "Módulo"}
      cats={cats}
      onGone={() => onSelect({ kind: "info" })}
    />
  );
}

function TemaCenterPanel({
  moduloId,
  temaId,
  moduloTitulo,
  cats,
  onGone,
}: {
  moduloId: number;
  temaId: number;
  moduloTitulo: string;
  cats: Cats;
  onGone: () => void;
}) {
  const { data } = useGetTemasByModuloQuery(moduloId);
  const tema = (data ?? []).find((t) => t.id === temaId);
  const [propsSheetOpen, setPropsSheetOpen] = useState(false);

  if (!tema) {
    return (
      <div className="flex items-center justify-center h-full">
        <Loader2 className="w-5 h-5 animate-spin text-gray-300" />
      </div>
    );
  }

  return (
    <div className="max-w-3xl mx-auto">
      <div className="px-6 sm:px-10 pt-7 pb-4 border-b border-gray-200 bg-white flex items-start justify-between gap-3">
        <div>
          <div className="text-xs text-gray-500 flex items-center gap-1.5">
            <span>{moduloTitulo}</span>
            <span>/</span>
            <span className="text-[#4B4FD6] font-medium">{tema.titulo}</span>
          </div>
          <div className="flex items-center gap-2.5 mt-1">
            <h1 className="text-lg font-bold text-gray-900">{tema.titulo}</h1>
            {!tema.activo && (
              <span className="text-[11px] font-semibold px-2 py-0.5 rounded-full bg-gray-100 text-gray-600">
                Oculta
              </span>
            )}
          </div>
        </div>
        <button
          onClick={() => setPropsSheetOpen(true)}
          className="xl:hidden flex-shrink-0 flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium border border-gray-200 rounded-lg text-gray-600 hover:bg-gray-50 transition-colors"
        >
          <Settings2 className="w-3.5 h-3.5" />
          Propiedades
        </button>
      </div>

      <div className="px-6 sm:px-10 py-7">
        <BloquesSection temaId={tema.id} cats={cats} />
      </div>

      <Sheet open={propsSheetOpen} onOpenChange={setPropsSheetOpen}>
        <SheetContent side="right" className="p-0">
          <LeccionPropertiesPanel moduloId={moduloId} temaId={temaId} cats={cats} onDeleted={onGone} />
        </SheetContent>
      </Sheet>
    </div>
  );
}

// ── Right panel: propiedades de la lección ──────────────────────

function LeccionPropertiesPanel({
  moduloId,
  temaId,
  cats,
  onDeleted,
}: {
  moduloId: number;
  temaId: number;
  cats: Cats;
  // La lección borrada es la abierta: sin esto la selección seguiría
  // apuntando a ella y el panel central se quedaría cargando para siempre.
  onDeleted: () => void;
}) {
  const { data } = useGetTemasByModuloQuery(moduloId);
  const temas = [...(data ?? [])].sort((a, b) => a.orden - b.orden);
  const tema = temas.find((t) => t.id === temaId);
  const idx = temas.findIndex((t) => t.id === temaId);
  const { data: bloquesData } = useGetBloquesByTemaQuery(temaId);
  const [updateTema, { isLoading: saving }] = useUpdateTemaMutation();
  const [deleteTema] = useDeleteTemaMutation();
  const [guardado, setGuardado] = useState(false);

  const [form, setFormState] = useState<Partial<TemaForm>>(() => ({
    titulo: tema?.titulo ?? "",
    duracion_estimada: tema?.duracion_estimada ?? "",
    tipo: tema?.tipo ?? cats.tiposTema[0]?.id ?? 1,
    activo: tema?.activo ?? true,
  }));

  // Cualquier edición posterior oculta el aviso "Cambios guardados".
  const setForm: typeof setFormState = (v) => {
    setGuardado(false);
    setFormState(v);
  };

  if (!tema) {
    return <p className="p-4 text-xs text-gray-500">Cargando…</p>;
  }
  const activeTema = tema;

  async function handleSave() {
    try {
      await updateTema({ id: activeTema.id, body: form }).unwrap();
      setGuardado(true);
    } catch {
      Swal.fire({ icon: "error", title: "Error", text: "No se pudo guardar." });
    }
  }

  async function handleDelete() {
    const r = await Swal.fire({
      icon: "warning",
      title: "¿Eliminar lección?",
      text: `"${activeTema.titulo}"`,
      showCancelButton: true,
      cancelButtonText: "Cancelar",
      confirmButtonText: "Sí",
      confirmButtonColor: "#dc2626",
    });
    if (!r.isConfirmed) return;
    try {
      await deleteTema(activeTema.id).unwrap();
      onDeleted();
    } catch {
      Swal.fire({ icon: "error", title: "Error", text: "No se pudo eliminar la lección." });
    }
  }

  return (
    <div className="flex flex-col gap-5 p-4">
      <p className="text-[11px] font-bold tracking-wide text-gray-500 uppercase">
        Propiedades de la lección
      </p>

      <Field label="Título">
        <input
          value={form.titulo ?? ""}
          onChange={(e) => setForm((f) => ({ ...f, titulo: e.target.value }))}
          className={inputCls}
        />
      </Field>

      <Field label="Tipo">
        <select
          value={form.tipo}
          onChange={(e) => setForm((f) => ({ ...f, tipo: Number(e.target.value) }))}
          className={selectCls}
        >
          {cats.tiposTema.map((t) => (
            <option key={t.id} value={t.id}>
              {t.nombre}
            </option>
          ))}
        </select>
      </Field>

      <Field label="Duración estimada">
        <input
          value={form.duracion_estimada ?? ""}
          onChange={(e) =>
            setForm((f) => ({ ...f, duracion_estimada: e.target.value }))
          }
          placeholder="20 min"
          className={inputCls}
        />
      </Field>

      <label className="flex items-center gap-2 cursor-pointer">
        <input
          type="checkbox"
          checked={form.activo ?? true}
          onChange={(e) => setForm((f) => ({ ...f, activo: e.target.checked }))}
          className="rounded"
        />
        <span className="text-sm text-gray-600">Visible para estudiantes</span>
      </label>

      <button
        onClick={handleSave}
        disabled={saving}
        className="px-4 py-2 text-sm font-medium text-white bg-[#1c2634] rounded-lg disabled:opacity-50 transition-colors"
      >
        {saving ? "Guardando…" : "Guardar"}
      </button>
      <p role="status" className="-mt-3 text-xs text-emerald-700 min-h-4">
        {guardado && (
          <span className="inline-flex items-center gap-1">
            <Check className="w-3.5 h-3.5" /> Cambios guardados
          </span>
        )}
      </p>

      <hr className="border-gray-100" />

      <p className="text-[11px] font-bold tracking-wide text-gray-500 uppercase">
        Estado de la lección
      </p>
      <div className="flex flex-col gap-2.5 text-sm">
        <div className="flex justify-between">
          <span className="text-gray-500">Bloques</span>
          <span className="font-semibold text-gray-700">
            {bloquesData?.length ?? 0}
          </span>
        </div>
        <div className="flex justify-between">
          <span className="text-gray-500">Posición</span>
          <span className="font-semibold text-gray-700">
            {idx + 1} de {temas.length}
          </span>
        </div>
      </div>

      <div className="flex gap-2 pt-1">
        {idx > 0 && (
          <IconBtn onClick={() => swapOrden(tema, temas[idx - 1], updateTema)} title="Subir">
            <ChevronDown className="w-3.5 h-3.5 rotate-180" />
          </IconBtn>
        )}
        {idx < temas.length - 1 && (
          <IconBtn onClick={() => swapOrden(tema, temas[idx + 1], updateTema)} title="Bajar">
            <ChevronDown className="w-3.5 h-3.5" />
          </IconBtn>
        )}
        <IconBtn onClick={handleDelete} danger title="Eliminar lección">
          <Trash2 className="w-3.5 h-3.5" />
        </IconBtn>
      </div>
    </div>
  );
}

// -- funion par cargar imagenes de quien
function ImagenCursoSection({
  imagenActual,
  onGuardar,
  onEliminar,
}: {
  imagenActual?: string | null;
  onGuardar: (file: File) => Promise<void>;
  onEliminar: () => Promise<void>;
}) {
  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState<string | null>(
    imagenActual || null
  );
  const [loading, setLoading] = useState(false);

  function handleImage(
    e: React.ChangeEvent<HTMLInputElement>
  ) {
    const selected = e.target.files?.[0];

    if (!selected) return;

    setFile(selected);

    const reader = new FileReader();

    reader.onload = () => {
      setPreview(reader.result as string);
    };

    reader.readAsDataURL(selected);

    // Permite volver a seleccionar el mismo archivo
    e.target.value = "";
  }

  async function handleGuardar() {
    if (!file) return;

    try {
      setLoading(true);

      await onGuardar(file);

      setFile(null);

      await Swal.fire({
        icon: "success",
        title: "Imagen guardada",
        text: "La imagen se guardó correctamente.",
        timer: 1500,
        showConfirmButton: false,
      });
    } catch {
      await Swal.fire({
        icon: "error",
        title: "No se pudo guardar",
        text: "Ocurrió un error al guardar la imagen.",
      });
    } finally {
      setLoading(false);
    }
  }

  async function handleEliminar() {
    const result = await Swal.fire({
      icon: "warning",
      title: "¿Eliminar imagen?",
      text: "La imagen dejará de mostrarse en el curso.",
      showCancelButton: true,
      confirmButtonText: "Sí, eliminar",
      cancelButtonText: "Cancelar",
      confirmButtonColor: "#dc2626",
    });

    if (!result.isConfirmed) return;

    try {
      setLoading(true);

      await onEliminar();

      setFile(null);
      setPreview(null);

      await Swal.fire({
        icon: "success",
        title: "Imagen eliminada",
        timer: 1500,
        showConfirmButton: false,
      });
    } catch {
      await Swal.fire({
        icon: "error",
        title: "No se pudo eliminar la imagen",
      });
    } finally {
      setLoading(false);
    }
  }

  return (
    <SectionCard
      title="Quién imparte el curso"
      icon={Image}
    >
      <div className="space-y-4">
        <p className="text-sm text-gray-500">
          Agrega la imagen que aparecerá cuando el colaborador
          ingrese al curso.
        </p>

        <label className="flex flex-col items-center justify-center gap-3 p-8 border-2 border-dashed border-gray-300 rounded-xl cursor-pointer hover:border-[#5B5FEF] hover:bg-[#F0F1FF] transition-colors">

          {preview ? (
            <>
              <img
                src={preview}
                alt="Imagen del instructor"
                className="max-h-72 w-full rounded-lg object-contain"
              />

              <span className="text-sm font-semibold text-[#5B5FEF]">
                Cambiar imagen
              </span>
            </>
          ) : (
            <>
              <Plus className="w-8 h-8 text-[#5B5FEF]" />

              <span className="text-sm font-semibold text-gray-700">
                Seleccionar imagen
              </span>

              <span className="text-xs text-gray-500">
                PNG, JPG o WEBP
              </span>
            </>
          )}

          <input
            type="file"
            accept="image/png,image/jpeg,image/webp"
            onChange={handleImage}
            disabled={loading}
            className="hidden"
          />
        </label>

        {file && (
          <button
            type="button"
            onClick={handleGuardar}
            disabled={loading}
            className="flex items-center justify-center gap-2 w-full py-2.5 rounded-lg bg-[#5B5FEF] text-white text-sm font-semibold hover:bg-[#4B4FD6] disabled:opacity-50"
          >
            {loading ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                Guardando...
              </>
            ) : (
              <>
                <Check className="w-4 h-4" />
                Guardar imagen
              </>
            )}
          </button>
        )}

        {preview && (
          <button
            type="button"
            onClick={handleEliminar}
            disabled={loading}
            className="flex items-center justify-center gap-2 w-full py-2.5 rounded-lg border border-red-200 text-red-500 text-sm font-semibold hover:bg-red-50 disabled:opacity-50"
          >
            <Trash2 className="w-4 h-4" />
            Eliminar imagen
          </button>
        )}
      </div>
    </SectionCard>
  );
}

// ── Landing: información del curso ──────────────────────────────

function InfoLanding({ curso }: { curso: Curso }) {
  return (
    <div className="max-w-2xl mx-auto p-6 sm:p-10 space-y-5">
      <SectionCard title="Información del Curso" icon={BookOpen}>
        <CursoInfoDisplay curso={curso} />
      </SectionCard>
      <p className="text-sm text-gray-600 text-center pt-2">
        Selecciona una lección en el panel izquierdo para comenzar a editar su
        contenido.
      </p>
    </div>
  );
}

function CursoInfoDisplay({ curso }: { curso: Curso }) {
  const STATUS_CLS: Record<string, string> = {
    borrador: "bg-gray-100 text-gray-600",
    publicado: "bg-emerald-50 text-emerald-700",
    archivado: "bg-red-50 text-red-600",
  };
  const statusCls =
    STATUS_CLS[curso.status_nombre?.toLowerCase()] ?? "bg-gray-100 text-gray-600";

  return (
    <div className="space-y-1">
      <div className="flex items-center gap-2.5 flex-wrap">
        <h1 className="text-lg font-bold text-gray-900">{curso.titulo}</h1>
        <span
          className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium ${statusCls}`}
        >
          {curso.status_nombre}
        </span>
      </div>
      {curso.descripcion && (
        <p className="text-sm text-gray-500">{curso.descripcion}</p>
      )}
      <p className="text-xs text-gray-500">{curso.duracion_horas} horas totales</p>
    </div>
  );
}

function CursoInfoForm({
  curso,
  statusList,
  onDone,
}: {
  curso: Curso;
  statusList: StatusCurso[];
  onDone: () => void;
}) {
  const [update, { isLoading: saving }] = useUpdateCursoMutation();
  const [form, setForm] = useState<CursoForm>({
    titulo: curso.titulo,
    descripcion: curso.descripcion ?? "",
    duracion_horas: curso.duracion_horas,
    status: curso.status,
    activo: curso.activo,
  });

  const tituloVacio = !form.titulo.trim();

  async function handleSave() {
    if (tituloVacio) return;
    try {
      await update({ id: curso.id, body: { ...form, titulo: form.titulo.trim() } }).unwrap();
      onDone();
    } catch {
      Swal.fire({ icon: "error", title: "Error", text: "No se pudo guardar." });
    }
  }

  return (
    <div className="space-y-3">
      <Field label="Título" required>
        <input
          value={form.titulo}
          onChange={(e) => setForm((f) => ({ ...f, titulo: e.target.value }))}
          aria-invalid={tituloVacio}
          aria-describedby={tituloVacio ? "curso-titulo-error" : undefined}
          className={inputCls}
        />
        {tituloVacio && (
          <p id="curso-titulo-error" className="mt-1 text-xs text-red-600">
            El título es obligatorio.
          </p>
        )}
      </Field>
      <Field label="Descripción">
        <textarea
          value={form.descripcion ?? ""}
          onChange={(e) => setForm((f) => ({ ...f, descripcion: e.target.value }))}
          rows={3}
          className={inputCls + " resize-none"}
        />
      </Field>
      <Field label="Duración (horas)">
        <input
          type="number"
          min="0"
          step="0.5"
          value={form.duracion_horas}
          onChange={(e) =>
            setForm((f) => ({ ...f, duracion_horas: e.target.value }))
          }
          className={inputCls}
        />
      </Field>
      <Field label="Estado">
        <select
          value={form.status ?? 1}
          onChange={(e) => setForm((f) => ({ ...f, status: Number(e.target.value) }))}
          className={selectCls}
        >
          {statusList.map((s) => (
            <option key={s.id} value={s.id}>
              {s.nombre}
            </option>
          ))}
        </select>
      </Field>
      <div className="flex gap-2 pt-1">
        <button
          onClick={handleSave}
          disabled={saving || tituloVacio}
          className="px-4 py-2 text-sm font-medium text-white bg-[#1c2634] rounded-lg hover:bg-[#1c2634]/90 disabled:opacity-50 transition-colors"
        >
          {saving ? "Guardando…" : "Guardar"}
        </button>
        <button
          onClick={onDone}
          className="px-4 py-2 text-sm font-medium text-gray-600 bg-gray-100 rounded-lg hover:bg-gray-200 transition-colors"
        >
          Cancelar
        </button>
      </div>
    </div>
  );
}

// ── Evaluación por Módulo ─────────────────────────────────────

// tiene_evaluacion del módulo debe coincidir con que exista su evaluación:
// el backend suma 1 al total de progreso del módulo cuando está activo
// (serializers/colaborador.py), así que un módulo marcado sin evaluación real
// nunca llegaría al 100 % para el colaborador.
function EvaluacionModuloSection({
  moduloId,
  tieneEvaluacion,
  cats,
}: {
  moduloId: number;
  tieneEvaluacion: boolean;
  cats: Cats;
}) {
  const { data } = useGetEvaluacionesByModuloQuery(moduloId);
  const [createEval, { isLoading: creating }] = useCreateEvaluacionMutation();
  const [deleteEval] = useDeleteEvaluacionMutation();
  const [updateModulo] = useUpdateModuloMutation();

  const evals = data ?? [];
  const eval0 = evals[0] ?? null;

  async function handleCreate() {
    try {
      await createEval({
        titulo: "Evaluación del módulo",
        tipo: cats.tiposEvaluacion[0]?.id ?? 1,
        puntaje_minimo: "70.00",
        modulo: moduloId,
        activo: true,
      }).unwrap();
      if (!tieneEvaluacion) {
        await updateModulo({ id: moduloId, body: { tiene_evaluacion: true } }).unwrap();
      }
    } catch {
      Swal.fire({
        icon: "error",
        title: "Error",
        text: "No se pudo crear la evaluación.",
      });
    }
  }

  async function handleDelete() {
    if (!eval0) return;
    const r = await Swal.fire({
      icon: "warning",
      title: "¿Eliminar evaluación?",
      showCancelButton: true,
      cancelButtonText: "Cancelar",
      confirmButtonText: "Sí",
      confirmButtonColor: "#dc2626",
    });
    if (!r.isConfirmed) return;
    try {
      await deleteEval(eval0.id).unwrap();
      if (tieneEvaluacion) {
        await updateModulo({ id: moduloId, body: { tiene_evaluacion: false } }).unwrap();
      }
    } catch {
      Swal.fire({ icon: "error", title: "Error", text: "No se pudo eliminar la evaluación." });
    }
  }

  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between">
        <p className="text-xs font-semibold text-gray-500 uppercase tracking-wider">
          Evaluación del módulo
        </p>
        {eval0 && (
          <IconBtn onClick={handleDelete} danger title="Eliminar evaluación">
            <Trash2 className="w-3.5 h-3.5" />
          </IconBtn>
        )}
      </div>
      {eval0 ? (
        <EvaluacionEditor evaluacion={eval0} />
      ) : (
        <button
          onClick={handleCreate}
          disabled={creating}
          className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-[#0056D2] bg-[#F0F6FF] rounded-lg hover:bg-[#e0edff] disabled:opacity-50 transition-colors"
        >
          <Plus className="w-3.5 h-3.5" />
          {creating ? "Creando…" : "Crear evaluación"}
        </button>
      )}
    </div>
  );
}

// ── Evaluación Final del Curso ────────────────────────────────

function EvaluacionFinalSection({
  cursoId,
  cats,
}: {
  cursoId: number;
  cats: Cats;
}) {
  const { data } = useGetEvaluacionesByCursoQuery(cursoId);
  const [createEval, { isLoading: creating }] = useCreateEvaluacionMutation();
  const [deleteEval] = useDeleteEvaluacionMutation();

  const evals = data ?? [];
  const eval0 = evals[0] ?? null;

  async function handleCreate() {
    try {
      await createEval({
        titulo: "Evaluación final",
        tipo: cats.tiposEvaluacion[cats.tiposEvaluacion.length - 1]?.id ?? 1,
        puntaje_minimo: "80.00",
        curso: cursoId,
        activo: true,
      }).unwrap();
    } catch {
      Swal.fire({
        icon: "error",
        title: "Error",
        text: "No se pudo crear la evaluación.",
      });
    }
  }

  async function handleDelete() {
    if (!eval0) return;
    const r = await Swal.fire({
      icon: "warning",
      title: "¿Eliminar evaluación final?",
      showCancelButton: true,
      cancelButtonText: "Cancelar",
      confirmButtonText: "Sí",
      confirmButtonColor: "#dc2626",
    });
    if (r.isConfirmed)
      await deleteEval(eval0.id)
        .unwrap()
        .catch(() => {});
  }

  return (
    <SectionCard title="Evaluación Final" icon={ClipboardList}>
      {eval0 ? (
        <div className="space-y-3">
          <div className="flex items-center justify-between">
            <p className="text-sm font-medium text-gray-700">
              {eval0.titulo}{" "}
              <span className="text-xs text-gray-500">
                · puntaje mínimo {eval0.puntaje_minimo}
              </span>
            </p>
            <IconBtn onClick={handleDelete} danger title="Eliminar evaluación final">
              <Trash2 className="w-3.5 h-3.5" />
            </IconBtn>
          </div>
          <EvaluacionEditor evaluacion={eval0} />
        </div>
      ) : (
        <button
          onClick={handleCreate}
          disabled={creating}
          className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-[#0056D2] bg-[#F0F6FF] rounded-lg hover:bg-[#e0edff] disabled:opacity-50 transition-colors"
        >
          <Plus className="w-3.5 h-3.5" />
          {creating ? "Creando…" : "Crear evaluación final"}
        </button>
      )}
    </SectionCard>
  );
}

// ── Evaluación Editor ─────────────────────────────────────────

function EvaluacionEditor({ evaluacion }: { evaluacion: Evaluacion }) {
  const { data } = useGetPreguntasByEvaluacionQuery(evaluacion.id);
  const [createPregunta, { isLoading: adding }] = useCreatePreguntaMutation();
  const [deletePregunta] = useDeletePreguntaMutation();
  const [updatePregunta] = useUpdatePreguntaMutation();

  const [showForm, setShowForm] = useState(false);
  const [newTexto, setNewTexto] = useState("");

  const preguntas = [...(data ?? [])].sort(
    (a, b) => a.orden - b.orden,
  );

  async function handleAdd() {
    if (!newTexto.trim()) return;
    try {
      await createPregunta({
        evaluacion: evaluacion.id,
        texto: newTexto.trim(),
        orden: preguntas.length + 1,
        activo: true,
      }).unwrap();
      setNewTexto("");
      setShowForm(false);
    } catch {
      Swal.fire({
        icon: "error",
        title: "Error",
        text: "No se pudo agregar la pregunta.",
      });
    }
  }

  return (
    <div className="space-y-2">
      {preguntas.map((p, idx) => (
        <PreguntaCard
          key={p.id}
          pregunta={p}
          isFirst={idx === 0}
          isLast={idx === preguntas.length - 1}
          onMoveUp={() => swapOrden(p, preguntas[idx - 1], updatePregunta)}
          onMoveDown={() => swapOrden(p, preguntas[idx + 1], updatePregunta)}
          onDelete={async () => {
            const r = await Swal.fire({
              icon: "warning",
              title: "¿Eliminar pregunta?",
              showCancelButton: true,
              cancelButtonText: "Cancelar",
              confirmButtonText: "Sí",
              confirmButtonColor: "#dc2626",
            });
            if (r.isConfirmed)
              await deletePregunta(p.id)
                .unwrap()
                .catch(() => {});
          }}
        />
      ))}

      {showForm ? (
        <div className="border border-dashed border-gray-300 rounded-lg p-3 space-y-2 bg-white">
          <textarea
            autoFocus
            value={newTexto}
            onChange={(e) => setNewTexto(e.target.value)}
            placeholder="¿Cuál es la principal diferencia entre un líder y un jefe?"
            aria-label="Texto de la pregunta"
            rows={2}
            className={inputCls + " resize-none"}
          />
          <div className="flex gap-2">
            <button
              onClick={handleAdd}
              disabled={adding || !newTexto.trim()}
              className="px-3 py-1.5 text-xs font-medium text-white bg-[#1c2634] rounded-lg disabled:opacity-50"
            >
              {adding ? "…" : "Agregar pregunta"}
            </button>
            <button
              onClick={() => setShowForm(false)}
              className="px-3 py-1.5 text-xs text-gray-600 bg-gray-100 rounded-lg"
            >
              Cancelar
            </button>
          </div>
        </div>
      ) : (
        <AddBtn onClick={() => setShowForm(true)} label="Agregar pregunta" />
      )}
    </div>
  );
}

// ── Pregunta Card ─────────────────────────────────────────────

function PreguntaCard({
  pregunta,
  isFirst,
  isLast,
  onMoveUp,
  onMoveDown,
  onDelete,
}: {
  pregunta: Pregunta;
  isFirst: boolean;
  isLast: boolean;
  onMoveUp: () => void;
  onMoveDown: () => void;
  onDelete: () => void;
}) {
  const { data } = useGetOpcionesByPreguntaQuery(pregunta.id);
  const [createOpcion, { isLoading: addingOpt }] = useCreateOpcionMutation();
  const [updateOpcion] = useUpdateOpcionMutation();
  const [deleteOpcion] = useDeleteOpcionMutation();

  const [showOptForm, setShowOptForm] = useState(false);
  const [newOpt, setNewOpt] = useState("");
  const [newCorrect, setNewCorrect] = useState(false);

  const opciones = [...(data ?? [])].sort((a, b) => a.orden - b.orden);

  async function handleAddOpt() {
    if (!newOpt.trim()) return;
    try {
      await createOpcion({
        pregunta: pregunta.id,
        texto: newOpt.trim(),
        orden: opciones.length + 1,
        es_correcta: newCorrect,
      }).unwrap();
      setNewOpt("");
      setNewCorrect(false);
      setShowOptForm(false);
    } catch {
      Swal.fire({
        icon: "error",
        title: "Error",
        text: "No se pudo agregar la opción.",
      });
    }
  }

  async function toggleCorrect(opt: OpcionPregunta) {
    await updateOpcion({ id: opt.id, body: { es_correcta: !opt.es_correcta } })
      .unwrap()
      .catch(() => {});
  }

  return (
    <div className="border border-gray-200 rounded-lg bg-white p-3 space-y-2">
      <div className="flex items-start gap-2 justify-between">
        <p className="text-sm font-medium text-gray-800 flex-1">
          {pregunta.texto}
        </p>
        <div className="flex items-center gap-0.5 flex-shrink-0">
          {!isFirst && (
            <IconBtn onClick={onMoveUp} title="Subir pregunta">
              <ChevronDown className="w-3 h-3 rotate-180" />
            </IconBtn>
          )}
          {!isLast && (
            <IconBtn onClick={onMoveDown} title="Bajar pregunta">
              <ChevronDown className="w-3 h-3" />
            </IconBtn>
          )}
          <IconBtn onClick={onDelete} danger title="Eliminar pregunta">
            <Trash2 className="w-3 h-3" />
          </IconBtn>
        </div>
      </div>

      {/* Opciones */}
      <div className="space-y-1.5 pl-2">
        {opciones.map((opt) => (
          <div key={opt.id} className="flex items-center gap-2">
            <button
              onClick={() => toggleCorrect(opt)}
              className="flex-shrink-0"
              title="Marcar como correcta"
              aria-pressed={opt.es_correcta}
            >
              {opt.es_correcta ? (
                <CheckCircle2 className="w-4 h-4 text-emerald-500" />
              ) : (
                <Circle className="w-4 h-4 text-gray-300" />
              )}
            </button>
            <span className="flex-1 text-xs text-gray-700">{opt.texto}</span>
            <IconBtn
              onClick={() =>
                deleteOpcion(opt.id)
                  .unwrap()
                  .catch(() => {})
              }
              danger
              title="Eliminar opción"
            >
              <X className="w-3 h-3" />
            </IconBtn>
          </div>
        ))}

        {showOptForm ? (
          <div className="flex items-center gap-2 mt-1">
            <button
              onClick={() => setNewCorrect((v) => !v)}
              type="button"
              title="Marcar como correcta"
              aria-pressed={newCorrect}
            >
              {newCorrect ? (
                <CheckCircle2 className="w-4 h-4 text-emerald-500" />
              ) : (
                <Circle className="w-4 h-4 text-gray-300" />
              )}
            </button>
            <input
              autoFocus
              value={newOpt}
              onChange={(e) => setNewOpt(e.target.value)}
              placeholder="Texto de la opción…"
              aria-label="Texto de la opción"
              className={inputCls}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.preventDefault();
                  handleAddOpt();
                }
              }}
            />
            <button
              onClick={handleAddOpt}
              disabled={addingOpt || !newOpt.trim()}
              aria-label="Agregar opción"
              title="Agregar opción"
              className="p-1.5 rounded bg-[#1c2634] text-white disabled:opacity-50"
            >
              <Check className="w-3 h-3" />
            </button>
            <button
              onClick={() => setShowOptForm(false)}
              aria-label="Cancelar"
              title="Cancelar"
              className="p-1.5 rounded bg-gray-100 text-gray-600"
            >
              <X className="w-3 h-3" />
            </button>
          </div>
        ) : (
          <button
            onClick={() => setShowOptForm(true)}
            className="text-xs text-[#0056D2] hover:underline ml-6"
          >
            + Agregar opción
          </button>
        )}
      </div>
    </div>
  );
}

// ── Competencias del Curso ────────────────────────────────────

function CompetenciasSection({
  cursoId,
  cats,
}: {
  cursoId: number;
  cats: Cats;
}) {
  const { data: asocs } = useGetCompetenciasCursoQuery(cursoId);
  const [createAsoc, { isLoading: adding }] =
    useCreateCompetenciaCursoMutation();
  const [deleteAsoc] = useDeleteCompetenciaCursoMutation();

  const [showForm, setShowForm] = useState(false);
  const [compId, setCompId] = useState<number>(0);
  const [nivelId, setNivelId] = useState<number>(0);

  const lista = asocs?.results ?? [];
  const linkedIds = lista.map((a) => a.competencia);
  const disponibles = cats.competencias.filter(
    (c) => !linkedIds.includes(c.id),
  );

  async function handleAdd() {
    if (!compId || !nivelId) return;
    try {
      await createAsoc({
        competencia: compId,
        curso: cursoId,
        nivel: nivelId,
      }).unwrap();
      setCompId(0);
      setNivelId(0);
      setShowForm(false);
    } catch {
      Swal.fire({
        icon: "error",
        title: "Error",
        text: "No se pudo vincular la competencia.",
      });
    }
  }

  return (
    <SectionCard title="Competencias del Curso" icon={Zap}>
      <div className="space-y-3">
        {lista.length > 0 && (
          <ul className="space-y-2">
            {lista.map((item) => (
              <li
                key={item.id}
                className="flex items-center justify-between px-3 py-2 bg-gray-50 rounded-lg border border-gray-100"
              >
                <div>
                  <p className="text-sm font-medium text-gray-800">
                    {item.competencia_nombre}
                  </p>
                  <p className="text-xs text-gray-500">{item.nivel_nombre}</p>
                </div>
                <IconBtn
                  onClick={async () => {
                    const r = await Swal.fire({
                      icon: "warning",
                      title: "¿Quitar competencia?",
                      showCancelButton: true,
                      cancelButtonText: "Cancelar",
                      confirmButtonText: "Sí",
                      confirmButtonColor: "#dc2626",
                    });
                    if (r.isConfirmed)
                      await deleteAsoc(item.id)
                        .unwrap()
                        .catch(() => {});
                  }}
                  danger
                  title="Quitar competencia"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </IconBtn>
              </li>
            ))}
          </ul>
        )}

        {showForm ? (
          <div className="border border-gray-200 rounded-xl p-4 space-y-3 bg-white">
            <p className="text-sm font-medium text-gray-700">
              Vincular competencia
            </p>
            <Field label="Competencia">
              <select
                value={compId}
                onChange={(e) => setCompId(Number(e.target.value))}
                className={selectCls}
              >
                <option value={0}>Seleccionar competencia…</option>
                {disponibles.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.nombre}
                  </option>
                ))}
              </select>
            </Field>
            <Field label="Nivel que desarrolla">
              <select
                value={nivelId}
                onChange={(e) => setNivelId(Number(e.target.value))}
                className={selectCls}
              >
                <option value={0}>Seleccionar nivel…</option>
                {cats.nivelesComp.map((n) => (
                  <option key={n.id} value={n.id}>
                    {n.nombre}
                  </option>
                ))}
              </select>
            </Field>
            <div className="flex gap-2">
              <button
                onClick={handleAdd}
                disabled={!compId || !nivelId || adding}
                className="flex-1 py-2 text-sm font-medium text-white bg-[#1c2634] rounded-lg disabled:opacity-50 transition-colors"
              >
                {adding ? "Vinculando…" : "Vincular"}
              </button>
              <button
                onClick={() => setShowForm(false)}
                className="px-4 py-2 text-sm font-medium text-gray-600 bg-gray-100 rounded-lg hover:bg-gray-200 transition-colors"
              >
                Cancelar
              </button>
            </div>
          </div>
        ) : disponibles.length > 0 ? (
          <AddBtn
            onClick={() => setShowForm(true)}
            label="Vincular competencia"
          />
        ) : lista.length === 0 ? (
          <p className="text-sm text-gray-500">
            No hay competencias disponibles para vincular
          </p>
        ) : null}
      </div>
    </SectionCard>
  );
}
