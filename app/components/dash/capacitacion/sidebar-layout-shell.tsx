"use client";

import { useEffect, useState } from "react";
import CapacitacionSidebar from "./capacitacion-sidebar";

const STORAGE_KEY = "capacitacion-sidebar-collapsed";

// Ancho fijo del sidebar de escritorio en cada uno de los dos layouts que lo
// usan (dashboard/capacitacion y plataforma): "main" siempre tenía un
// md:ml-60 fijo, pegado al ancho real del sidebar. Colapsar el sidebar sin
// mover este margen en el mismo golpe dejaría un hueco en blanco (expandido)
// o el contenido tapado por el sidebar (colapsado) — por eso el estado vive
// aquí, un nivel arriba de ambos, y no dentro de CapacitacionSidebar solo.
export function SidebarLayoutShell({
  children,
  mainClassName,
}: {
  children: React.ReactNode;
  mainClassName: string;
}) {
  const [collapsed, setCollapsed] = useState(false);

  // Leído después del montaje (no en el estado inicial): localStorage no
  // existe durante el render de servidor, y leerlo ahí produciría un
  // mismatch de hidratación entre servidor y cliente.
  useEffect(() => {
    // Lectura única de un valor externo al montar, no una suscripción — no
    // hay a qué suscribirse para "localStorage cambió" en otra pestaña, y
    // leerlo en el initializer de useState rompería la hidratación (el
    // render de servidor nunca ve localStorage).
    // eslint-disable-next-line react-hooks/set-state-in-effect
    if (localStorage.getItem(STORAGE_KEY) === "1") setCollapsed(true);
  }, []);

  function toggleCollapsed() {
    setCollapsed((c) => {
      const next = !c;
      localStorage.setItem(STORAGE_KEY, next ? "1" : "0");
      return next;
    });
  }

  return (
    <>
      <CapacitacionSidebar collapsed={collapsed} onToggleCollapsed={toggleCollapsed} />
      <main className={`${mainClassName} ${collapsed ? "md:ml-16" : "md:ml-60"}`}>
        {children}
      </main>
    </>
  );
}
