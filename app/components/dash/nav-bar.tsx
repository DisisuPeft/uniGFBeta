"use client";

import Link from "next/link";
import Image from "next/image";
import { LayoutGrid } from "lucide-react";
import Badge from "../plataforma/badge";
import { UserMenu } from "../plataforma/drop-down-menu";
import { useVerifyUserQuery } from "@/redux/features/auth/authApiSlice";

export default function Navbar() {
  const { data: verify } = useVerifyUserQuery();
  const esAdmin =
    verify?.superuser || verify?.roles.some((r) => r.nombre === "Administrador");

  return (
    <header className="sticky top-0 z-50 bg-white border-b border-gray-100">
      {/* h-14: varios layouts debajo (sidebar, páginas de capacitación) dan
          por hecho esta altura exacta (56px) en sus propios cálculos — no
          cambiarla sin actualizar esos sitios también. overflow-hidden como
          respaldo: el logo nunca debe poder desbordarse fuera de esta barra
          (si lo hace, invade la primera fila del sidebar de abajo e
          intercepta sus clics, como pasó cuando esto medía h-[120px]). */}
      <div className="flex justify-between items-center h-14 px-4 sm:px-6 gap-4 overflow-hidden">
        {/* Logo */}
        <Link href="/dashboard" className="flex items-center shrink-0">
          <Image
            src="/assets/logo/f-academy-crop.webp"
            alt="Farrera Academy"
            width={245}
            height={89}
            loading="eager"
            className="h-12 w-auto object-contain"
          />
        </Link>

        {/* Right actions */}
        <div className="flex items-center gap-1.5">
          {esAdmin && (
            <Link
              href="/plataforma"
              title="Ver vista de plataforma"
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-sm font-medium text-slate-500 hover:bg-slate-50 hover:text-slate-900 transition-colors"
            >
              <LayoutGrid size={16} />
              <span className="hidden sm:inline">Vista de plataforma</span>
            </Link>
          )}
          <Badge />
          <UserMenu />
        </div>
      </div>
    </header>
  );
}
