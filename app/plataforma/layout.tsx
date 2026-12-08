import RequireAuth from "../utils/auth/require-auth";
import Navbar from "../components/plataforma/nav-bar";
import { SidebarLayoutShell } from "../components/dash/capacitacion/sidebar-layout-shell";

interface Children {
  children: React.ReactNode;
}
export default function Layout({ children }: Children) {
  const allowedRoles = ["Colaborador", "Guest"];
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
