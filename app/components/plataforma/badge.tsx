"use client";

import { useEffect, useId, useRef, useState } from "react";
import Link from "next/link";
import { Award, BookOpen, CalendarClock, CheckCircle2 } from "lucide-react";
import {
  useGetMisAvisosQuery,
  useMarcarAvisosLeidosMutation,
} from "@/redux/features/capacitacion/plataformaApiSlice";
import type { Aviso } from "@/redux/features/types/capacitacion/plataforma-types";

// Avisos automáticos (reporte dic 2026, R17): la campana abre la lista de
// avisos que el servidor calcula de la capacitación (curso disponible,
// convocatoria por cerrar, curso completado, resultado de evaluación).

const ICONOS: Record<Aviso["tipo"], typeof BookOpen> = {
  curso_disponible: BookOpen,
  convocatoria_por_cerrar: CalendarClock,
  curso_completado: CheckCircle2,
  resultado_evaluacion: Award,
};

function fechaCorta(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  return d.toLocaleDateString("es-MX", { day: "numeric", month: "short" });
}

export default function Badge() {
  const [abierto, setAbierto] = useState(false);
  const contenedorRef = useRef<HTMLDivElement>(null);
  const botonRef = useRef<HTMLButtonElement>(null);
  const panelId = useId();
  // Se vuelve a consultar cada 5 minutos y al volver a la pestaña.
  const { data, isLoading, isError } = useGetMisAvisosQuery(undefined, {
    pollingInterval: 5 * 60 * 1000,
    refetchOnFocus: true,
  });
  const [marcarLeidos, { isLoading: marcando }] = useMarcarAvisosLeidosMutation();

  const avisos = data?.results ?? [];
  const noLeidos = data?.no_leidos ?? 0;

  useEffect(() => {
    if (!abierto) return;
    function alClicFuera(e: MouseEvent) {
      if (contenedorRef.current && !contenedorRef.current.contains(e.target as Node)) setAbierto(false);
    }
    function alTeclear(e: KeyboardEvent) {
      if (e.key === "Escape") {
        setAbierto(false);
        botonRef.current?.focus();
      }
    }
    document.addEventListener("mousedown", alClicFuera);
    document.addEventListener("keydown", alTeclear);
    return () => {
      document.removeEventListener("mousedown", alClicFuera);
      document.removeEventListener("keydown", alTeclear);
    };
  }, [abierto]);

  const etiqueta = noLeidos > 0 ? `Notificaciones (${noLeidos} sin leer)` : "Notificaciones";

  return (
    <div className="relative" ref={contenedorRef}>
      <button
        ref={botonRef}
        type="button"
        aria-label={etiqueta}
        title={etiqueta}
        aria-expanded={abierto}
        aria-controls={panelId}
        onClick={() => setAbierto((v) => !v)}
        className="relative p-2 text-[#333333]/60 hover:text-[#1c2634] hover:bg-[#1c2634]/5 rounded-lg transition-colors"
      >
        <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden>
          <path
            strokeLinecap="round"
            strokeLinejoin="round"
            strokeWidth={2}
            d="M15 17h5l-1.405-1.405A2.032 2.032 0 0118 14.158V11a6.002 6.002 0 00-4-5.659V5a2 2 0 10-4 0v.341C7.67 6.165 6 8.388 6 11v3.159c0 .538-.214 1.055-.595 1.436L4 17h5m6 0v1a3 3 0 11-6 0v-1m6 0H9"
          />
        </svg>
        {noLeidos > 0 && (
          <span
            aria-hidden
            className="absolute top-0.5 right-0.5 min-w-4 h-4 px-1 rounded-full bg-red-600 text-white text-[10px] font-bold leading-4 text-center"
          >
            {noLeidos > 9 ? "9+" : noLeidos}
          </span>
        )}
      </button>

      {abierto && (
        // fixed, no absolute: la barra superior tiene overflow-hidden (para
        // que el logo no la desborde) y recortaría un panel absoluto.
        <div
          id={panelId}
          role="dialog"
          aria-label="Notificaciones"
          className="fixed right-2 sm:right-4 top-14 mt-1 w-[min(22rem,calc(100vw-1rem))] max-h-[70vh] flex flex-col bg-white rounded-xl shadow-lg border border-gray-100 z-50"
        >
          <div className="flex items-center justify-between gap-2 px-4 py-3 border-b border-gray-100">
            <h2 className="text-sm font-semibold text-[#1c2634]">Notificaciones</h2>
            {noLeidos > 0 && (
              <button
                type="button"
                disabled={marcando}
                onClick={() => marcarLeidos()}
                className="text-xs font-medium text-[#0056D2] hover:underline disabled:opacity-60"
              >
                Marcar todo como leído
              </button>
            )}
          </div>
          <div className="overflow-y-auto">
            {isLoading ? (
              <p className="px-4 py-6 text-sm text-gray-600 text-center">Cargando…</p>
            ) : isError ? (
              <p role="alert" className="px-4 py-6 text-sm text-red-700 text-center">
                No se pudieron cargar las notificaciones.
              </p>
            ) : avisos.length === 0 ? (
              <p className="px-4 py-6 text-sm text-gray-600 text-center">No tienes notificaciones.</p>
            ) : (
              <ul>
                {avisos.map((a) => {
                  const Icono = ICONOS[a.tipo] ?? BookOpen;
                  return (
                    <li key={a.id} className="border-b border-gray-50 last:border-0">
                      <Link
                        href={a.enlace}
                        onClick={() => setAbierto(false)}
                        className={`flex gap-3 px-4 py-3 hover:bg-[#1c2634]/5 ${a.leido ? "" : "bg-blue-50/60"}`}
                      >
                        <Icono className="w-4 h-4 mt-0.5 flex-shrink-0 text-[#0056D2]" aria-hidden />
                        <span className="min-w-0">
                          <span className="block text-sm font-medium text-[#1c2634]">
                            {!a.leido && <span className="sr-only">Sin leer: </span>}
                            {a.titulo}
                          </span>
                          <span className="block text-xs text-gray-600 mt-0.5">{a.mensaje}</span>
                          <span className="block text-[11px] text-gray-500 mt-0.5">{fechaCorta(a.fecha)}</span>
                        </span>
                      </Link>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
