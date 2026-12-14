"use client";

import { useEffect, useId, useRef } from "react";
import { X } from "lucide-react";

interface Props {
  open: boolean;
  onClose: () => void;
  title: string;
  children: React.ReactNode;
  formId: string;
  isLoading?: boolean;
}

const ENFOCABLES =
  'a[href], button:not([disabled]), input:not([disabled]):not([type="hidden"]), select:not([disabled]), textarea:not([disabled]), [contenteditable="true"], [tabindex]:not([tabindex="-1"])';
const CAMPOS =
  'input:not([disabled]):not([type="hidden"]), select:not([disabled]), textarea:not([disabled]), [contenteditable="true"]';

// Panel lateral de formulario (cursos y vistas de configuración).
//
// Sigue montado al cerrarse para conservar la animación de salida, así que
// cerrado se marca `inert` + aria-hidden: sin eso, Tab entraba al formulario
// invisible y los lectores de pantalla lo seguían leyendo. Abierto es un
// diálogo modal: foco inicial en el primer campo, Tab no se sale del panel,
// Escape cierra y, al cerrar, el foco vuelve al botón que lo abrió.
export default function ConfigDrawer({
  open,
  onClose,
  title,
  children,
  formId,
  isLoading = false,
}: Props) {
  const tituloId = useId();
  const panelRef = useRef<HTMLDivElement>(null);

  // Solo depende de `open` (no de onClose, que las vistas recrean en cada
  // render): si dependiera, cada tecla re-ejecutaría el efecto y movería el foco.
  useEffect(() => {
    if (!open) return;
    const previo = document.activeElement as HTMLElement | null;
    const panel = panelRef.current;
    if (panel && !panel.contains(document.activeElement)) {
      const destino =
        panel.querySelector<HTMLElement>(`[data-drawer-contenido] :is(${CAMPOS})`) ??
        panel.querySelector<HTMLElement>(ENFOCABLES);
      destino?.focus();
    }
    return () => {
      if (previo && previo.isConnected) previo.focus();
    };
  }, [open]);

  function handleKeyDown(e: React.KeyboardEvent<HTMLDivElement>) {
    if (e.key === "Escape") {
      e.stopPropagation();
      onClose();
      return;
    }
    if (e.key !== "Tab" || !panelRef.current) return;
    const enfocables = Array.from(panelRef.current.querySelectorAll<HTMLElement>(ENFOCABLES)).filter(
      (el) => el.offsetParent !== null || el === document.activeElement,
    );
    if (!enfocables.length) return;
    const primero = enfocables[0];
    const ultimo = enfocables[enfocables.length - 1];
    if (e.shiftKey && document.activeElement === primero) {
      e.preventDefault();
      ultimo.focus();
    } else if (!e.shiftKey && document.activeElement === ultimo) {
      e.preventDefault();
      primero.focus();
    }
  }

  return (
    <div
      inert={!open}
      aria-hidden={!open}
      className={`fixed inset-0 z-50 transition-all duration-300 ${
        open ? "pointer-events-auto" : "pointer-events-none"
      }`}
    >
      {/* Backdrop */}
      <div
        className={`absolute inset-0 bg-gray-900/40 backdrop-blur-sm transition-opacity duration-300 ${
          open ? "opacity-100" : "opacity-0"
        }`}
        onClick={onClose}
      />

      {/* Panel */}
      <div
        ref={panelRef}
        role={open ? "dialog" : undefined}
        aria-modal={open ? true : undefined}
        aria-labelledby={open ? tituloId : undefined}
        onKeyDown={handleKeyDown}
        className={`absolute right-0 top-0 h-full w-full max-w-lg bg-white shadow-2xl flex flex-col transition-transform duration-300 ease-in-out ${
          open ? "translate-x-0" : "translate-x-full"
        }`}
      >
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-gray-100 flex-shrink-0">
          <h2 id={tituloId} className="text-base font-semibold text-[#1c2634]">{title}</h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar"
            title="Cerrar"
            className="p-1.5 rounded-lg hover:bg-gray-100 text-gray-500 hover:text-gray-700 transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Scrollable content */}
        <div data-drawer-contenido className="flex-1 overflow-y-auto px-6 py-5">{children}</div>

        {/* Footer */}
        <div className="flex items-center justify-end gap-3 px-6 py-4 border-t border-gray-100 flex-shrink-0">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 text-sm font-medium text-gray-600 bg-gray-100 rounded-lg hover:bg-gray-200 transition-colors"
          >
            Cancelar
          </button>
          <button
            type="submit"
            form={formId}
            disabled={isLoading}
            className="px-4 py-2 text-sm font-medium text-white bg-[#1c2634] rounded-lg hover:bg-[#1c2634]/90 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
          >
            {isLoading ? "Guardando…" : "Guardar"}
          </button>
        </div>
      </div>
    </div>
  );
}
