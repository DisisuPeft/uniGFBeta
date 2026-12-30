"use client";

import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { useState } from "react";
import Image from "next/image";
import {
  Menu,
  X,
  Home,
  BookOpen,
  Award,
  Compass,
  HelpCircle,
  PanelLeftClose,
  PanelLeftOpen,
} from "lucide-react";
import { TbBook, TbBolt } from "react-icons/tb";
import { useGetSidebarPestanasQuery } from "@/redux/features/sistema/sistemaApiSlice";

export default function CapacitacionSidebar({
  collapsed = false,
  onToggleCollapsed,
}: {
  // Solo afecta la versión de escritorio — el drawer móvil ya se abre/cierra
  // por completo, así que colapsarlo a solo íconos no aporta nada ahí.
  collapsed?: boolean;
  onToggleCollapsed?: () => void;
}) {
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const ref = searchParams.get("ref") ?? "";
  const [open, setOpen] = useState(false);

  const { data: pestanas = [] } = useGetSidebarPestanasQuery(ref, {
    skip: !ref,
  });

  const isPlatformPage = pathname.startsWith("/plataforma");

  // Si estamos en la plataforma o no hay pestañas dinámicas, usamos las pestañas estáticas del mockup
  const links = isPlatformPage || (pestanas.length === 0 && !ref)
    ? [
        {
          uuid: "cursos",
          nombre: "Cursos",
          href: "/plataforma",
          icon: BookOpen,
        },
        {
          uuid: "competencias",
          nombre: "Competencias",
          href: "/plataforma/competencias",
          icon: Award,
        },
        {
          uuid: "explorar",
          nombre: "Explorar más",
          href: "/plataforma/explorar",
          icon: Compass,
        },
      ]
    : pestanas.map((p) => ({
        uuid: p.uuid,
        nombre: p.nombre === "Capactiación" ? "Capacitación" : p.nombre,
        href: ref ? `${p.href}?ref=${ref}` : p.href,
        icon: p.nombre.toLowerCase().includes("competencia") ? Award : BookOpen,
      }));

  // El drawer móvil siempre pasa isCollapsed=false (ver comentario en la
  // firma) — solo el sidebar de escritorio llama a esto con `collapsed`.
  function renderNavLinks(isCollapsed: boolean) {
    return links.map((link) => {
      const isActive = pathname === link.href || (link.href !== "/plataforma" && pathname.startsWith(link.href));
      const Icon = link.icon;

      return (
        <Link
          key={link.uuid}
          href={link.href}
          onClick={() => setOpen(false)}
          title={isCollapsed ? link.nombre : undefined}
          className={`flex items-center text-sm rounded-xl transition-all duration-300 ${
            isCollapsed ? "justify-center px-0 py-2.5" : "gap-3 px-4 py-2.5"
          } ${
            isActive
              ? "bg-[#f0f4ff] text-[#0056D2] font-bold"
              : "text-slate-500 hover:bg-slate-50 hover:text-slate-900 font-medium"
          }`}
        >
          <Icon
            className={`w-[18px] h-[18px] flex-shrink-0 ${isActive ? "text-[#0056D2]" : "text-slate-400"}`}
            strokeWidth={2.0}
          />
          {!isCollapsed && link.nombre}
        </Link>
      );
    });
  }

  // flex-1 min-h-0, no h-full: en el sidebar de escritorio este bloque ahora
  // comparte columna con el botón de colapsar de arriba — h-full se mediría
  // contra el 100% del contenedor fijo completo (ignorando al hermano) y
  // desbordaría por esa misma altura. En el drawer móvil (sin ese hermano)
  // flex-1 simplemente no hace nada, inofensivo.
  function renderSidebarContent(isCollapsed: boolean) {
  return (
    <div className="flex flex-col flex-1 min-h-0 bg-white">
      {/* Inicio */}
      <div className="px-3 pt-4">
        <Link
          href="/dashboard"
          onClick={() => setOpen(false)}
          title={isCollapsed ? "Inicio" : undefined}
          className={`flex items-center text-sm rounded-xl transition-all duration-300 ${
            isCollapsed
              ? "justify-center px-0 py-2.5"
              : "gap-3 px-4 py-2.5"
          } ${
            pathname === "/dashboard"
              ? "bg-slate-100 text-slate-900 font-bold"
              : "text-slate-500 hover:bg-slate-50 hover:text-slate-900 font-medium"
          }`}
        >
          <Home
            className="w-[18px] h-[18px] flex-shrink-0 text-slate-400"
            strokeWidth={2}
          />

          {!isCollapsed && "Inicio"}
        </Link>
      </div>

      <div className="border-t border-gray-100 my-4 mx-4" />

      {/* Título */}
      {!isCollapsed && (
        <div className="px-7 mb-2">
          <span className="text-[11px] font-bold text-slate-500 uppercase tracking-wider">
            Capacitación
          </span>
        </div>
      )}

      {/* Navegación */}
      <nav className="flex-1 px-3 space-y-1 overflow-y-auto">
        {renderNavLinks(isCollapsed)}
      </nav>

      {/* Tarjeta de Farrera Academy */}
      {!isCollapsed && (
        <div className="p-4 mt-auto flex justify-center w-full">
          <div className="relative w-[208px] h-[277px]">
            <Image
              src="/assets/farrera-academy-card.png"
              alt="Farrera Academy Card"
              fill
              sizes="208px"
              priority
              className="object-contain"
            />
          </div>
        </div>
        
      )}

      {/* Botones inferiores */}
      <div className="border-t border-gray-100 p-3">
        <Link
          href="/ayuda"
          onClick={() => setOpen(false)}
          title={isCollapsed ? "Ayuda" : undefined}
          aria-label="Ayuda"
          className={`flex items-center text-sm rounded-xl transition-all duration-300 ${
            isCollapsed
              ? "justify-center px-0 py-2.5"
              : "gap-3 px-4 py-2.5"
          } ${
            pathname === "/ayuda"
              ? "bg-[#f0f4ff] text-[#0056D2] font-bold"
              : "text-slate-500 hover:bg-slate-50 hover:text-slate-900 font-medium"
          }`}
        >
          <HelpCircle
            className={`w-[18px] h-[18px] flex-shrink-0 ${
              pathname === "/ayuda"
                ? "text-[#0056D2]"
                : "text-slate-400"
            }`}
            strokeWidth={2}
          />

          {!isCollapsed && "Ayuda"}
        </Link>
      </div>
    </div>
  );
}

  return (
    <>
      {/* Mobile toggle */}
      <button
        className="md:hidden fixed top-[60px] left-3 z-50 p-2 rounded-lg bg-white border border-gray-200 shadow-sm text-gray-600"
        onClick={() => setOpen(true)}
        aria-label="Abrir menú"
      >
        <Menu size={18} />
      </button>

      {/* Mobile drawer — siempre expandido, nunca solo íconos: ya se abre y
          cierra por completo, colapsarlo encima no aporta nada. */}
      {open && (
        <div className="fixed inset-0 z-40 md:hidden">
          <div
            className="absolute inset-0 bg-gray-900/40 backdrop-blur-sm"
            onClick={() => setOpen(false)}
          />
          <div className="relative flex flex-col w-64 h-full bg-white border-r border-gray-200 shadow-xl">
            <div className="flex items-center justify-between h-14 px-5 border-b border-gray-200 bg-white">
              <div className="flex items-center gap-2.5">
                <TbBook className="w-5 h-5 text-slate-900" />
                <span className="text-sm font-bold text-slate-900">
                  Capacitación
                </span>
              </div>
              <button
                onClick={() => setOpen(false)}
                className="p-1.5 rounded-md hover:bg-gray-100 text-gray-500"
              >
                <X size={16} />
              </button>
            </div>
            <div className="flex-1 overflow-y-auto">
              {renderSidebarContent(false)}
            </div>
          </div>
        </div>
      )}

      {/* Desktop sidebar */}
      <div
        className={`hidden md:flex md:flex-col md:fixed md:top-14 md:bottom-0 border-r border-gray-200 bg-white z-10 transition-all duration-200 ${
          collapsed ? "md:w-16" : "md:w-60"
        }`}
      >
        {onToggleCollapsed && (
          // border-b + pb-3 (no solo padding): colapsado, este botón y el
          // ícono de "Inicio" quedan como dos cuadritos centrados y pegados
          // en la misma columna angosta, con el mismo estilo de hover — sin
          // una línea separándolos es fácil tocar "Inicio" pensando que es
          // el botón de colapsar.
          <div
            className={`flex pt-3 pb-3 px-3 mb-1 border-b border-gray-100 ${collapsed ? "justify-center" : "justify-end"}`}
          >
            <button
              type="button"
              onClick={onToggleCollapsed}
              title={collapsed ? "Expandir menú" : "Colapsar menú"}
              aria-label={collapsed ? "Expandir menú" : "Colapsar menú"}
              className="p-1.5 rounded-lg text-slate-400 hover:bg-slate-50 hover:text-slate-600 transition-colors"
            >
              {collapsed ? <PanelLeftOpen size={16} /> : <PanelLeftClose size={16} />}
            </button>
          </div>
        )}
        {renderSidebarContent(collapsed)}
      </div>
      
    </>
  );
}