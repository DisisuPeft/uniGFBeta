import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { MiInscripcion } from "@/redux/features/types/capacitacion/plataforma-types";
import { curso } from "./fixtures";

const api = vi.hoisted(() => ({
  inscripciones: [] as MiInscripcion[],
  verify: undefined as undefined | { superuser: boolean; roles: { nombre: string }[] },
  inscribirse: vi.fn(),
  push: vi.fn(),
  swal: vi.fn(),
}));

vi.mock("sweetalert2", () => ({ default: { fire: api.swal } }));

const MODULO = {
  id: 7, curso: 2, titulo: "Bienvenida", descripcion: "", orden: 1,
  horas_teoricas: 1, horas_practicas: 0, tiene_evaluacion: false,
  progreso: { completados: 0, total: 2, porcentaje: 0 },
};
const TEMAS = [
  { id: 71, modulo: 7, titulo: "Quiénes somos", tipo_nombre: "Teórico", duracion_estimada: "10 min", orden: 1 },
  { id: 72, modulo: 7, titulo: "Nuestros valores", tipo_nombre: "Práctico", duracion_estimada: "", orden: 2 },
];

vi.mock("@/redux/features/capacitacion/plataformaApiSlice", () => ({
  useGetCursoPlataformaQuery: () => ({
    data: curso({ id: 2, titulo: "Curso de Inducción GF", inscrito: api.inscripciones.length > 0 }),
    isLoading: false,
  }),
  useGetModulosQuery: () => ({ data: [MODULO] }),
  useGetTemasQuery: () => ({ data: TEMAS }),
  useGetEvaluacionesQuery: () => ({ data: [] }),
  useGetMisInscripcionesQuery: () => ({ data: api.inscripciones }),
  useGetMisProgresosQuery: () => ({ data: { results: [] } }),
  useInscribirseACursoMutation: () => [api.inscribirse, { isLoading: false }],
  useMarcarCursoCompletadoMutation: () => [vi.fn()],
}));
vi.mock("@/redux/features/auth/authApiSlice", () => ({
  useVerifyUserQuery: () => ({ data: api.verify }),
}));
vi.mock("next/navigation", () => ({ useRouter: () => ({ push: api.push }) }));

const { default: CursoOverviewClient } = await import("@/app/components/plataforma/curso-overview-client");

beforeEach(() => {
  api.inscripciones = [];
  api.verify = { superuser: false, roles: [{ nombre: "Colaborador" }] };
  api.inscribirse.mockReset().mockReturnValue({ unwrap: () => Promise.resolve({}) });
  api.push.mockReset();
  api.swal.mockReset();
});

describe("Página del curso · administrador sin inscripción (R12)", () => {
  beforeEach(() => {
    api.verify = { superuser: false, roles: [{ nombre: "Administrador" }] };
  });

  it("ofrece 'Revisar curso' en vez de 'Inscribirse'", () => {
    render(<CursoOverviewClient cursoId={2} />);
    expect(screen.getByRole("button", { name: "Revisar curso" })).toBeEnabled();
    expect(screen.queryByRole("button", { name: "Inscribirse" })).toBeNull();
  });

  it("'Revisar curso' abre el primer tema", async () => {
    render(<CursoOverviewClient cursoId={2} />);
    await userEvent.click(screen.getByRole("button", { name: "Revisar curso" }));
    expect(api.push).toHaveBeenCalledWith("/plataforma/curso/2/tema/71");
    expect(api.inscribirse).not.toHaveBeenCalled();
  });

  it("todos los temas son navegables", () => {
    render(<CursoOverviewClient cursoId={2} />);
    expect(screen.getByRole("link", { name: /Quiénes somos/ })).toHaveAttribute("href", "/plataforma/curso/2/tema/71");
    expect(screen.getByRole("link", { name: /Nuestros valores/ })).toHaveAttribute("href", "/plataforma/curso/2/tema/72");
  });
});

describe("Página del curso · colaborador", () => {
  it("sin inscripción, los temas están bloqueados y se ofrece inscribirse", async () => {
    render(<CursoOverviewClient cursoId={2} />);
    expect(screen.queryByRole("link", { name: /Quiénes somos/ })).toBeNull();
    expect(screen.getByText("Quiénes somos")).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Inscribirse" }));
    expect(api.inscribirse).toHaveBeenCalledWith({ curso: 2 });
  });

  it("si no hay periodo abierto, se lo explica al colaborador", async () => {
    api.inscribirse.mockReturnValue({
      unwrap: () => Promise.reject({ status: 400, data: { detail: "No hay un periodo abierto para este curso." } }),
    });
    render(<CursoOverviewClient cursoId={2} />);
    await userEvent.click(screen.getByRole("button", { name: "Inscribirse" }));
    expect(api.swal).toHaveBeenCalledWith(expect.objectContaining({ icon: "error", text: "No hay un periodo abierto para este curso." }));
  });

  it("el módulo anuncia el contenido que controla", () => {
    render(<CursoOverviewClient cursoId={2} />);
    const boton = screen.getByRole("button", { name: /Bienvenida/ });
    expect(document.getElementById(boton.getAttribute("aria-controls")!)).toHaveTextContent("Quiénes somos");
  });

  it("inscrito, puede continuar y navegar los temas", async () => {
    api.inscripciones = [
      { id: 1, curso: 2, curso_titulo: "", inscrito_at: "2026-12-01T00:00:00Z", completado_at: null, activo: true },
    ];
    render(<CursoOverviewClient cursoId={2} />);
    expect(screen.getByRole("link", { name: /Quiénes somos/ })).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Continuar curso" }));
    expect(api.push).toHaveBeenCalledWith("/plataforma/curso/2/tema/71");
  });

  it("los módulos se pueden plegar y desplegar", async () => {
    render(<CursoOverviewClient cursoId={2} />);
    expect(screen.getByText("Quiénes somos")).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: /Bienvenida/ }));
    expect(screen.queryByText("Quiénes somos")).toBeNull();
  });

  it("el botón del módulo anuncia si está expandido (aria-expanded)", () => {
    render(<CursoOverviewClient cursoId={2} />);
    expect(screen.getByRole("button", { name: /Bienvenida/ })).toHaveAttribute("aria-expanded", "true");
  });

  it("un tema bloqueado explica por qué (no solo opacidad)", () => {
    render(<CursoOverviewClient cursoId={2} />);
    const bloqueado = screen.getByText("Quiénes somos").parentElement!;
    expect(bloqueado.getAttribute("aria-disabled") ?? bloqueado.getAttribute("title")).toBeTruthy();
  });
});
