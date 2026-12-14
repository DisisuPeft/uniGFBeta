"use client";

import { cloneElement, isValidElement, useId } from "react";
import { Plus } from "lucide-react";
import Swal from "sweetalert2";
import {
  TipoBloque,
  TipoTema,
  TipoEvaluacion,
  StatusCurso,
} from "@/redux/features/types/catalagos/cat";

export type Cats = {
  statusList: StatusCurso[];
  tiposTema: TipoTema[];
  tiposBloque: TipoBloque[];
  tiposEvaluacion: TipoEvaluacion[];
  nivelesComp: { id: number; nombre: string }[];
  competencias: { id: number; nombre: string }[];
};

// Helpers de UI compartidos por las distintas secciones del editor de cursos
// (info del curso, módulos, temas, bloques, evaluaciones, competencias).

export const inputCls =
  "w-full px-3 py-2 text-sm border border-gray-200 rounded-lg focus:outline-none focus:border-[#0056D2] focus:ring-1 focus:ring-[#0056D2]/20 transition-colors placeholder:text-gray-400 bg-white";

export const selectCls =
  "w-full px-3 py-2 text-sm border border-gray-200 rounded-lg focus:outline-none focus:border-[#0056D2] transition-colors bg-white text-gray-700";

export function Field({
  label,
  required,
  children,
}: {
  label: string;
  required?: boolean;
  children: React.ReactNode;
}) {
  // Asocia la etiqueta con su control (input/select/textarea) para que los
  // lectores de pantalla anuncien el campo por su nombre y un clic en la
  // etiqueta lo enfoque. Otros hijos (p.ej. el editor enriquecido) se dejan
  // tal cual: no son controles etiquetables.
  const autoId = useId();
  const esControl =
    isValidElement<{ id?: string }>(children) &&
    typeof children.type === "string" &&
    ["input", "select", "textarea"].includes(children.type);
  const id = esControl ? (children.props.id ?? autoId) : undefined;
  return (
    <div>
      <label htmlFor={id} className="text-xs font-medium text-gray-600 mb-1 block">
        {label} {required && <span className="text-red-500">*</span>}
      </label>
      {esControl ? cloneElement(children, { id }) : children}
    </div>
  );
}

export function SectionCard({
  title,
  icon: Icon,
  children,
}: {
  title: string;
  icon: React.ElementType;
  children: React.ReactNode;
}) {
  return (
    <div className="bg-white rounded-xl border border-gray-200 overflow-hidden">
      <div className="flex items-center gap-2.5 px-5 py-3.5 border-b border-gray-100 bg-gray-50/60">
        <Icon className="w-4 h-4 text-gray-500" />
        <h2 className="text-sm font-semibold text-gray-700">{title}</h2>
      </div>
      <div className="p-5">{children}</div>
    </div>
  );
}

export function IconBtn({
  onClick,
  title,
  children,
  danger,
}: {
  onClick: () => void;
  title?: string;
  children: React.ReactNode;
  danger?: boolean;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      title={title}
      className={`p-1.5 rounded-lg transition-colors ${danger ? "hover:bg-red-50 text-gray-500 hover:text-red-500" : "hover:bg-gray-100 text-gray-500 hover:text-gray-600"}`}
    >
      {children}
    </button>
  );
}

export function AddBtn({ onClick, label }: { onClick: () => void; label: string }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-[#0056D2] bg-[#F0F6FF] rounded-lg hover:bg-[#e0edff] transition-colors"
    >
      <Plus className="w-3.5 h-3.5" />
      {label}
    </button>
  );
}

// Reordenamiento par-a-par genérico (módulos, temas, preguntas, opciones) —
// los bloques y sus ítems usan los endpoints de reordenamiento en lote en su
// lugar (ver bloques/bloques-section.tsx).
//
// Son tres PATCH (con un orden temporal para no chocar con la restricción
// única de orden). Si alguno falla, se intenta deshacer lo ya aplicado para
// no dejar un elemento con el orden temporal (+1000), y se avisa al usuario.
// Nunca rechaza: devuelve false si no se pudo reordenar.
export async function swapOrden<T extends { id: number; orden: number }>(
  a: T,
  b: T,
  updateFn: (arg: { id: number; body: { orden: number } }) => {
    unwrap: () => Promise<unknown>;
  },
): Promise<boolean> {
  const temp = Math.max(a.orden, b.orden) + 1000;
  const pasos = [
    { id: a.id, orden: temp, previo: a.orden },
    { id: b.id, orden: a.orden, previo: b.orden },
    { id: a.id, orden: b.orden, previo: temp },
  ];
  let hechos = 0;
  try {
    for (const p of pasos) {
      await updateFn({ id: p.id, body: { orden: p.orden } }).unwrap();
      hechos++;
    }
    return true;
  } catch {
    // Deshace en orden inverso; a vuelve siempre a su orden original.
    const deshacer = pasos.slice(0, hechos).reverse();
    for (const p of deshacer) {
      const orden = p.id === a.id ? a.orden : p.previo;
      await updateFn({ id: p.id, body: { orden } }).unwrap().catch(() => {});
    }
    Swal.fire({ icon: "error", title: "Error", text: "No se pudo cambiar el orden. Intenta de nuevo." });
    return false;
  }
}
