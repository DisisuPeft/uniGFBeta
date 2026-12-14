import RequireAuth from "../utils/auth/require-auth";
import Navbar from "../components/plataforma/nav-bar";
import { SidebarLayoutShell } from "../components/dash/capacitacion/sidebar-layout-shell";

interface Children {
  children: React.ReactNode;
}
export default function Layout({ children }: Children) {
  // Administrador incluido: revisa la maquetación de los programas desde aquí
  // (reporte dic 2026, R12). Sin él, un admin que no es superusuario recibía 403.
  const allowedRoles = ["Colaborador", "Guest", "Administrador"];
  return (
    <RequireAuth allowedRoles={allowedRoles}>
      <div className="h-screen bg-white flex flex-col">
        {/* Navbar */}
        <Navbar />

        <div className="flex-1 flex relative overflow-hidden">
          <SidebarLayoutShell mainClassName="flex-1 overflow-y-auto bg-[#F9FAFB]">
            {children}
          </SidebarLayoutShell>
        </div>
      </div>
    </RequireAuth>
  );
}
