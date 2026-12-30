import RequireAuth from "../utils/auth/require-auth";

export default function AyudaLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <RequireAuth
      allowedRoles={[
        "Administrador",
        "Vendedor",
        "Tutor",
        "Colaborador",
        "Guest",
      ]}
    >
      {children}
    </RequireAuth>
  );
}