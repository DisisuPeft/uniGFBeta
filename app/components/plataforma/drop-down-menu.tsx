"use client";

import { useState, useRef, useEffect, useId } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useRetrieveUserQuery } from "@/redux/features/auth/authApiSlice";
import Logout from "@/app/utils/auth/logout";
import { User, Settings, HelpCircle } from "lucide-react";

export function UserMenu() {
  const [isOpen, setIsOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);
  const botonRef = useRef<HTMLButtonElement>(null);
  const menuId = useId();
  const { data: user } = useRetrieveUserQuery();
  // Perfil y ayuda (R18/R19) existen en las dos áreas: /plataforma solo
  // admite Colaborador/Guest/Administrador y /dashboard a Vendedor/Tutor.
  const pathname = usePathname() ?? "";
  const area = pathname.startsWith("/dashboard") ? "/dashboard" : "/plataforma";

  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      if (menuRef.current && !menuRef.current.contains(event.target as Node)) {
        setIsOpen(false);
      }
    }
    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        setIsOpen(false);
        botonRef.current?.focus();
      }
    }
    if (isOpen) {
      document.addEventListener("mousedown", handleClickOutside);
      document.addEventListener("keydown", handleKeyDown);
      return () => {
        document.removeEventListener("mousedown", handleClickOutside);
        document.removeEventListener("keydown", handleKeyDown);
      };
    }
  }, [isOpen]);

  const configModule = user?.modulos_accesibles?.find((m) =>
    m.href === "/dashboard/configuracion"
  );
  const configHref = configModule
    ? `/dashboard/configuracion?ref=${configModule.uuid}`
    : "/dashboard/configuracion";

  const initials = user?.nombre_completo
    ? user.nombre_completo
        .split(" ")
        .slice(0, 2)
        .map((n: string) => n[0])
        .join("")
        .toUpperCase()
    : "?";

  return (
    <div className="relative" ref={menuRef}>
      {/* Avatar button */}
      <button
        ref={botonRef}
        type="button"
        aria-label="Menú de usuario"
        aria-expanded={isOpen}
        aria-controls={menuId}
        onClick={() => setIsOpen(!isOpen)}
        className="w-8 h-8 rounded-full bg-[#1c2634] flex items-center justify-center text-white text-xs font-bold hover:bg-[#1c2634]/90 transition-colors focus:outline-none focus:ring-2 focus:ring-[#1c2634]/20 focus:ring-offset-2"
      >
        {initials}
      </button>

      {/* Dropdown menu */}
      {isOpen && (
        // fixed, no absolute: la barra superior tiene overflow-hidden (para
        // que el logo no la desborde) y recortaba el menú absoluto.
        <nav
          id={menuId}
          aria-label="Opciones de la cuenta"
          className="fixed right-2 sm:right-4 top-14 mt-1 w-56 bg-white rounded-xl shadow-lg border border-gray-100 py-1.5 z-50"
        >
          {/* User info */}
          <div className="px-4 py-3 border-b border-gray-100">
            <p className="text-sm font-semibold text-[#1c2634] truncate">
              {user?.nombre_completo}
            </p>
            <p className="text-xs text-[#333333]/45 truncate mt-0.5">
              {user?.email}
            </p>
          </div>

          {/* Menu items */}
          <div className="py-1">
            <Link
              href={`${area}/perfil`}
              onClick={() => setIsOpen(false)}
              className="flex items-center gap-3 px-4 py-2 text-sm text-[#333333]/70 hover:bg-[#1c2634]/5 hover:text-[#1c2634] transition-colors"
            >
              <User className="w-4 h-4 text-[#1c2634]/30" />
              Ver perfil
            </Link>

            <Link
              href={`${area}/ayuda`}
              onClick={() => setIsOpen(false)}
              className="flex items-center gap-3 px-4 py-2 text-sm text-[#333333]/70 hover:bg-[#1c2634]/5 hover:text-[#1c2634] transition-colors"
            >
              <HelpCircle className="w-4 h-4 text-[#1c2634]/30" />
              Ayuda
            </Link>

            <Link
              href={configHref}
              onClick={() => setIsOpen(false)}
              className="flex items-center gap-3 px-4 py-2 text-sm text-[#333333]/70 hover:bg-[#1c2634]/5 hover:text-[#1c2634] transition-colors"
            >
              <Settings className="w-4 h-4 text-[#1c2634]/30" />
              Configuración
            </Link>
          </div>

          <div className="border-t border-gray-100 my-1" />

          <Logout />
        </nav>
      )}
    </div>
  );
}