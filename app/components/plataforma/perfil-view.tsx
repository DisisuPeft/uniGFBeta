"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useGetPerfilUsuarioQuery } from "@/redux/features/capacitacion/plataformaApiSlice";

// "Mi perfil" (reporte dic 2026, R18): solo lectura. Los datos los mantiene
// el área de Capacitación / Recursos Humanos; aquí solo se consultan.

function fechaLarga(iso: string | null): string | null {
  if (!iso) return null;
  const d = new Date(`${iso.slice(0, 10)}T00:00:00`);
  if (Number.isNaN(d.getTime())) return null;
  return d.toLocaleDateString("es-MX", { day: "numeric", month: "long", year: "numeric" });
}

function Dato({ etiqueta, valor }: { etiqueta: string; valor: string | null | undefined }) {
  return (
    <div className="py-3 sm:grid sm:grid-cols-3 sm:gap-4">
      <dt className="text-sm font-medium text-gray-600">{etiqueta}</dt>
      <dd className="mt-0.5 text-sm text-[#1c2634] sm:col-span-2 sm:mt-0 break-words">
        {valor?.trim() ? valor : <span className="text-gray-500">Sin registrar</span>}
      </dd>
    </div>
  );
}

export default function PerfilView() {
  const { data: perfil, isLoading, isError } = useGetPerfilUsuarioQuery();
  const area = (usePathname() ?? "").startsWith("/dashboard") ? "/dashboard" : "/plataforma";

  if (isLoading) {
    return <p className="p-6 text-sm text-gray-600">Cargando tu perfil…</p>;
  }
  if (isError || !perfil) {
    return (
      <p role="alert" className="p-6 text-sm text-red-700">
        No se pudo cargar tu perfil. Inténtalo de nuevo más tarde.
      </p>
    );
  }

  const iniciales =
    perfil.nombre_completo
      .split(" ")
      .filter(Boolean)
      .slice(0, 2)
      .map((n) => n[0])
      .join("")
      .toUpperCase() || "?";

  return (
    <div className="max-w-3xl mx-auto p-4 sm:p-8">
      <div className="flex items-center gap-4">
        <div
          aria-hidden
          className="w-14 h-14 rounded-full bg-[#1c2634] flex items-center justify-center text-white text-lg font-bold"
        >
          {iniciales}
        </div>
        <div className="min-w-0">
          <h1 className="text-2xl font-bold text-[#1c2634] break-words">{perfil.nombre_completo || "Mi perfil"}</h1>
          <p className="text-sm text-gray-600">{perfil.puesto ?? "Mi perfil"}</p>
        </div>
      </div>

      <section aria-labelledby="perfil-cuenta" className="mt-8 rounded-xl border border-gray-200 bg-white px-5">
        <h2 id="perfil-cuenta" className="pt-4 text-base font-semibold text-[#1c2634]">
          Datos de la cuenta
        </h2>
        <dl className="divide-y divide-gray-100">
          <Dato etiqueta="Número de colaborador" valor={perfil.num_colab} />
          <Dato etiqueta="Correo" valor={perfil.email} />
          <Dato etiqueta="Teléfono" valor={perfil.telefono} />
          <Dato etiqueta="Roles" valor={perfil.roles.join(", ")} />
          <Dato etiqueta="Fecha de alta" valor={fechaLarga(perfil.fecha_alta)} />
        </dl>
      </section>

      <section aria-labelledby="perfil-org" className="mt-6 rounded-xl border border-gray-200 bg-white px-5">
        <h2 id="perfil-org" className="pt-4 text-base font-semibold text-[#1c2634]">
          Organización
        </h2>
        <dl className="divide-y divide-gray-100">
          <Dato etiqueta="Empresa" valor={perfil.empresa} />
          <Dato etiqueta="Dependencia" valor={perfil.dependencia} />
          <Dato etiqueta="Departamento" valor={perfil.departamento} />
          <Dato etiqueta="Puesto" valor={perfil.puesto} />
        </dl>
      </section>

      <p className="mt-6 text-sm text-gray-600">
        Si algún dato es incorrecto, pide la corrección al área de Capacitación.{" "}
        <Link href={`${area}/ayuda`} className="text-[#0056D2] underline">
          Ver ayuda
        </Link>
      </p>
    </div>
  );
}
