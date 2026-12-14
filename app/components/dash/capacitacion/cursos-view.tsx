"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { TbPlus, TbBook } from "react-icons/tb";
import { Clock, BookMarked, Edit2, Trash2 } from "lucide-react";
import Swal from "sweetalert2";
import { DataTable } from "@/app/utils/data-table";
import { ColumnDef } from "@tanstack/react-table";
import ConfigDrawer from "../configuracion/config-drawer";
import { ActiveBadge } from "../configuracion/departamentos-view";
import {
  useGetCursosQuery,
  useCreateCursoMutation,
  useUpdateCursoMutation,
  useDeleteCursoMutation,
} from "@/redux/features/capacitacion/capacitacionApiSlice";
import { useGetStatusCursoCatalogoQuery } from "@/redux/features/catalogos/genericosApiSlice";
import { Curso, CursoForm } from "@/redux/features/types/capacitacion/types";

const FORM_ID = "curso-form";
// Tamaño de página pedido al servidor (?page_size=) y usado por la tabla para
// calcular las páginas: tiene que ser el mismo número en ambos lados.
const PAGE_SIZE = 10;
const EMPTY: CursoForm = {
  titulo: "",
  descripcion: "",
  duracion_horas: "0.00",
  status: 1,
  activo: true,
};

const STATUS_CLS: Record<string, string> = {
  borrador: "bg-gray-100 text-gray-600",
  publicado: "bg-emerald-50 text-emerald-700",
  archivado: "bg-red-50 text-red-600",
};

export default function CursosCapacitacionView() {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  // DataTable escribe ?page= y ?search= en la URL; aquí se leen para pedir
  // al servidor la página y el filtro correctos.
  const page = Math.max(1, Number(searchParams.get("page") ?? "1") || 1);
  const search = searchParams.get("search") ?? "";
  const { data, isLoading, isFetching, error } = useGetCursosQuery({ page, pageSize: PAGE_SIZE, search });

  // Una página que ya no existe (p.ej. se borró el último curso de la última
  // página, o el enlace es viejo) responde 404: se vuelve a la página 1.
  const paginaInexistente =
    page > 1 && !!error && "status" in error && error.status === 404;
  useEffect(() => {
    if (!paginaInexistente) return;
    const params = new URLSearchParams(searchParams.toString());
    params.delete("page");
    router.replace(`${pathname}${params.size ? `?${params}` : ""}`);
  }, [paginaInexistente, pathname, router, searchParams]);
  const { data: statusList } = useGetStatusCursoCatalogoQuery();
  const [create, { isLoading: creating }] = useCreateCursoMutation();
  const [update, { isLoading: updating }] = useUpdateCursoMutation();
  const [remove] = useDeleteCursoMutation();

  const [drawerOpen, setDrawerOpen] = useState(false);
  const [selected, setSelected] = useState<Curso | null>(null);
  const [form, setForm] = useState<CursoForm>(EMPTY);

  const isEditing = !!selected;
  const isSaving = creating || updating;

  function openCreate() {
    setSelected(null);
    setForm({ ...EMPTY, status: statusList?.[0]?.id ?? 1 });
    setDrawerOpen(true);
  }
  const openEdit = useCallback((c: Curso) => {
    setSelected(c);
    setForm({
      titulo: c.titulo,
      descripcion: c.descripcion ?? "",
      duracion_horas: c.duracion_horas,
      status: c.status,
      activo: c.activo,
    });
    setDrawerOpen(true);
  }, [setSelected, setForm, setDrawerOpen]);
  function closeDrawer() {
    setDrawerOpen(false);
    setSelected(null);
    setForm(EMPTY);
  }

  async function handleSubmit(ev: React.FormEvent<HTMLFormElement>) {
    ev.preventDefault();
    try {
      if (isEditing) {
        await update({ id: selected!.id, body: form }).unwrap();
        Swal.fire({ icon: "success", title: "Curso actualizado", timer: 1500, showConfirmButton: false });
        closeDrawer();
      } else {
        const newCurso = await create(form).unwrap();
        closeDrawer();
        router.push(`/dashboard/capacitacion/cursos/${newCurso.id}`);
      }
    } catch {
      Swal.fire({ icon: "error", title: "Error", text: "No se pudo guardar." });
    }
  }

  const handleDelete = useCallback(async (c: Curso) => {
    const result = await Swal.fire({
      icon: "warning",
      title: "¿Eliminar curso?",
      text: `"${c.titulo}" será eliminado.`,
      showCancelButton: true,
      confirmButtonText: "Sí, eliminar",
      cancelButtonText: "Cancelar",
      confirmButtonColor: "#dc2626",
    });
    if (!result.isConfirmed) return;
    try {
      await remove(c.id).unwrap();
      Swal.fire({ icon: "success", title: "Eliminado", timer: 1500, showConfirmButton: false });
    } catch {
      Swal.fire({ icon: "error", title: "Error", text: "No se pudo eliminar." });
    }
  }, [remove]);

  // Memorizadas: si se recrearan en cada render, react-table volvería a
  // montar las celdas (botones incluidos) con cada cambio de estado — p.ej.
  // al abrir el panel — y el foco no podría volver al botón "Editar" que lo
  // abrió, porque ese botón ya no existiría.
  const columns = useMemo<ColumnDef<Curso>[]>(() => [
    {
      id: "titulo",
      header: "Curso",
      cell: ({ row: { original: c } }) => (
        <div className="max-w-xs">
          <p className="text-sm font-medium text-gray-900 line-clamp-1">{c.titulo}</p>
          <p className="text-xs text-gray-400 line-clamp-1">{c.descripcion ?? "Sin descripción"}</p>
        </div>
      ),
    },
    {
      id: "status",
      header: "Estado",
      cell: ({ row: { original: c } }) => {
        const cls = STATUS_CLS[c.status_nombre?.toLowerCase()] ?? "bg-gray-100 text-gray-600";
        return (
          <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium ${cls}`}>
            {c.status_nombre}
          </span>
        );
      },
    },
    {
      id: "duracion",
      header: "Duración",
      cell: ({ row: { original: c } }) => (
        <div className="flex items-center gap-1.5 text-sm text-gray-500 font-medium">
          <Clock className="w-4 h-4 flex-shrink-0 text-gray-400" />
          {c.duracion_horas} hrs
        </div>
      ),
    },
    {
      id: "activo",
      header: "Activo",
      cell: ({ row: { original: c } }) => <ActiveBadge activo={c.activo} />,
    },
    {
      id: "acciones",
      header: "",
      cell: ({ row: { original: c } }) => (
        <div className="flex items-center justify-end gap-2">
          <button
            onClick={() => router.push(`/dashboard/capacitacion/cursos/${c.id}`)}
            className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-[#0056D2] bg-[#F0F6FF] rounded-lg hover:bg-[#e0edff] hover:shadow-sm transition-all"
          >
            <BookMarked className="w-3.5 h-3.5" />
            Editor
          </button>
          <button
            onClick={() => openEdit(c)}
            aria-label={`Editar ${c.titulo}`}
            title="Editar"
            className="p-2 rounded-lg text-gray-400 hover:text-[#0056D2] hover:bg-blue-50 transition-colors"
          >
            <Edit2 className="w-4.5 h-4.5" />
          </button>
          <button
            onClick={() => handleDelete(c)}
            aria-label={`Eliminar ${c.titulo}`}
            title="Eliminar"
            className="p-2 rounded-lg text-gray-400 hover:text-red-600 hover:bg-red-50 transition-colors"
          >
            <Trash2 className="w-4.5 h-4.5" />
          </button>
        </div>
      ),
    },
  ], [router, openEdit, handleDelete]);

  return (
    <div className="p-6 sm:p-8 max-w-6xl mx-auto space-y-8">
      {/* Header section with bottom border to anchor it */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-6 border-b border-gray-200">
        <div>
          <h1 className="text-2xl font-bold text-gray-900 tracking-tight">Cursos de Capacitación</h1>
          <p className="text-sm text-gray-500 mt-1">
            Catálogo de cursos disponibles para la organización
          </p>
        </div>
        <button
          onClick={openCreate}
          className="flex items-center gap-2 px-4 py-2 bg-[#0056D2] text-white text-sm font-semibold rounded-lg shadow-sm hover:bg-[#0047b3] hover:shadow transition-all duration-200"
        >
          <TbPlus className="w-4 h-4" />
          Nuevo curso
        </button>
      </div>

      {/* Stat Card with elegant crisp shadow */}
      <div className="bg-white rounded-xl border border-gray-200 shadow-sm p-5 flex items-center gap-5 w-fit">
        <div className="w-12 h-12 bg-blue-50/80 rounded-lg flex items-center justify-center border border-blue-100/50">
          <TbBook className="w-6 h-6 text-[#0056D2]" />
        </div>
        <div>
          <p className="text-3xl font-bold tracking-tight text-gray-900">{data?.count ?? 0}</p>
          <p className="text-xs font-medium text-gray-500 uppercase tracking-wider mt-0.5">
            {search.trim() ? "Cursos encontrados" : "Total cursos"}
          </p>
        </div>
      </div>

      <DataTable
        columns={columns}
        data={data?.results ?? []}
        isLoading={isLoading || (isFetching && !data)}
        count={data?.count ?? 0}
        pageSize={PAGE_SIZE}
        filters={[{ type: "search", key: "search", placeholder: "Buscar curso…" }]}
        emptyIcon={TbBook}
        emptyMessage={
          search.trim()
            ? `Ningún curso coincide con «${search.trim()}»`
            : "No hay cursos registrados"
        }
      />

      <ConfigDrawer
        open={drawerOpen}
        onClose={closeDrawer}
        title={isEditing ? "Editar curso" : "Nuevo curso"}
        formId={FORM_ID}
        isLoading={isSaving}
      >
        <form id={FORM_ID} onSubmit={handleSubmit} className="space-y-4">
          <Field label="Título" required>
            <input
              required
              value={form.titulo}
              onChange={(e) => setForm((f) => ({ ...f, titulo: e.target.value }))}
              placeholder="Gestión de Equipos de Alto Rendimiento"
              className={inputCls}
            />
          </Field>
          <Field label="Descripción">
            <textarea
              value={form.descripcion ?? ""}
              onChange={(e) => setForm((f) => ({ ...f, descripcion: e.target.value }))}
              placeholder="Breve descripción del curso…"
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
              onChange={(e) => setForm((f) => ({ ...f, duracion_horas: e.target.value }))}
              className={inputCls}
            />
          </Field>
          <Field label="Estado">
            <select
              value={form.status ?? 1}
              onChange={(e) => setForm((f) => ({ ...f, status: Number(e.target.value) }))}
              className={inputCls}
            >
              {statusList?.map((s) => (
                <option key={s.id} value={s.id}>{s.nombre}</option>
              ))}
            </select>
          </Field>
          <Field label="Activo">
            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={() => setForm((f) => ({ ...f, activo: !f.activo }))}
                className={`relative inline-flex h-6 w-11 items-center rounded-full transition-colors ${form.activo ? "bg-emerald-500" : "bg-gray-300"}`}
              >
                <span className={`inline-block h-4 w-4 transform rounded-full bg-white shadow transition-transform ${form.activo ? "translate-x-6" : "translate-x-1"}`} />
              </button>
              <span className="text-sm text-gray-600">{form.activo ? "Activo" : "Inactivo"}</span>
            </div>
          </Field>
        </form>
      </ConfigDrawer>
    </div>
  );
}

const inputCls =
  "w-full px-3 py-2 text-sm border border-gray-200 rounded-lg focus:outline-none focus:border-[#0056D2] focus:ring-1 focus:ring-[#0056D2]/20 transition-colors placeholder:text-gray-400 bg-white";

function Field({ label, required, children }: { label: string; required?: boolean; children: React.ReactNode }) {
  return (
    <div>
      <label className="text-sm font-medium text-gray-700 mb-1.5 block">
        {label} {required && <span className="text-red-500">*</span>}
      </label>
      {children}
    </div>
  );
}