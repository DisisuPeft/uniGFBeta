import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { CursoPlataforma, MiInscripcion } from "@/redux/features/types/capacitacion/plataforma-types";
import { curso } from "./fixtures";

// Estado simulado de la API, por test.
const api = vi.hoisted(() => ({
  cursos: [] as CursoPlataforma[],
  inscripciones: [] as MiInscripcion[],
  verify: undefined as undefined | { superuser: boolean; roles: { nombre: string }[] },
  user: { nombre_completo: "Iván Llaven" } as undefined | { nombre_completo?: string },
  inscribirse: vi.fn(),
  push: vi.fn(),
  swal: vi.fn(),
}));

vi.mock("sweetalert2", () => ({ default: { fire: api.swal } }));

vi.mock("@/redux/features/capacitacion/plataformaApiSlice", () => ({
  useGetMisCursosQuery: () => ({ data: api.cursos, isLoading: false }),
  useGetMisInscripcionesQuery: () => ({ data: api.inscripciones }),
  useInscribirseACursoMutation: () => [api.inscribirse, { isLoading: false }],
}));
vi.mock("@/redux/features/auth/authApiSlice", () => ({
  useRetrieveUserQuery: () => ({ data: api.user }),
  useVerifyUserQuery: () => ({ data: api.verify }),
}));
vi.mock("@/redux/features/competencias/competenciasApiSlice", () => ({
  useGetMiPerfilQuery: () => ({ data: [] }),
  useIniciarRutaMutation: () => [vi.fn(), { isLoading: false }],
}));
vi.mock("next/navigation", () => ({ useRouter: () => ({ push: api.push }) }));

const { default: MisCursosDash } = await import("@/app/components/plataforma/mis-cursos-dash");

const ADMIN = { superuser: false, roles: [{ nombre: "Administrador" }] };
const COLABORADOR = { superuser: false, roles: [{ nombre: "Colaborador" }] };

function inscripcion(cursoId: number, completado_at: string | null = null): MiInscripcion {
  return { id: cursoId, curso: cursoId, curso_titulo: "", inscrito_at: "2026-12-01T00:00:00Z", completado_at, activo: true };
}

beforeEach(() => {
  api.cursos = [];
  api.inscripciones = [];
  api.verify = COLABORADOR;
  api.user = { nombre_completo: "Iván Llaven" };
  api.inscribirse.mockReset().mockReturnValue({ unwrap: () => Promise.resolve({}) });
  api.swal.mockReset();
});

describe("Vista de plataforma · R12 revisión de maquetación", () => {
  beforeEach(() => {
    api.cursos = [
      curso({ id: 1, titulo: "Análisis de Datos", inscrito: true }),
      curso({ id: 2, titulo: "Curso de Inducción GF", inscrito: false }),
    ];
    api.inscripciones = [inscripcion(1)];
  });

  it("muestra todos los cursos que devuelve la API, no solo uno", () => {
    render(<MisCursosDash />);
    expect(screen.getByText("Análisis de Datos")).toBeInTheDocument();
    expect(screen.getByText("Curso de Inducción GF")).toBeInTheDocument();
  });

  it("un administrador puede abrir un curso nuevo sin inscribirse", () => {
    api.verify = ADMIN;
    render(<MisCursosDash />);
    const revisar = screen.getByRole("link", { name: "Revisar" });
    expect(revisar).toHaveAttribute("href", "/plataforma/curso/2");
    expect(revisar).toHaveAccessibleDescription(/sin inscribirse/i);
  });

  it("el superusuario también entra en modo revisión", () => {
    api.verify = { superuser: true, roles: [] };
    render(<MisCursosDash />);
    expect(screen.getByRole("link", { name: "Revisar" })).toBeInTheDocument();
  });

  it("un colaborador no ve 'Revisar': debe inscribirse", () => {
    render(<MisCursosDash />);
    expect(screen.queryByRole("link", { name: "Revisar" })).toBeNull();
  });

  it("al colaborador, el botón de inscripción inscribe al curso correcto", async () => {
    render(<MisCursosDash />);
    await userEvent.click(screen.getByRole("button", { name: "Inscribirme en Curso de Inducción GF" }));
    expect(api.inscribirse).toHaveBeenCalledWith({ curso: 2 });
    expect(api.swal).not.toHaveBeenCalled();
  });

  it("si la inscripción falla, muestra el motivo que da el servidor", async () => {
    api.inscribirse.mockReturnValue({
      unwrap: () => Promise.reject({ status: 400, data: { detail: "No hay un periodo abierto para este curso." } }),
    });
    render(<MisCursosDash />);
    await userEvent.click(screen.getByRole("button", { name: "Inscribirme en Curso de Inducción GF" }));
    expect(api.swal).toHaveBeenCalledWith(
      expect.objectContaining({ icon: "error", title: "No se pudo inscribir", text: "No hay un periodo abierto para este curso." }),
    );
  });

  it("un curso con inscripción sigue mostrando 'Continuar' también al admin", () => {
    api.verify = ADMIN;
    render(<MisCursosDash />);
    expect(screen.getByRole("link", { name: "Continuar" })).toHaveAttribute("href", "/plataforma/curso/1");
  });

  it("la vista de lista también ofrece 'Revisar' al admin", async () => {
    api.verify = ADMIN;
    const { container } = render(<MisCursosDash />);
    const [, botonLista] = container.querySelectorAll<HTMLButtonElement>(".hidden.sm\\:flex button");
    await userEvent.click(botonLista);
    expect(screen.getByRole("link", { name: "Revisar" })).toHaveAttribute("href", "/plataforma/curso/2");
  });
});

describe("Vista de plataforma · búsqueda y filtros", () => {
  beforeEach(() => {
    api.cursos = [
      curso({ id: 1, titulo: "Excel básico", inscrito: true, progreso: { completados: 1, total: 4, porcentaje: 25 } }),
      curso({ id: 2, titulo: "Liderazgo", inscrito: true, progreso: { completados: 4, total: 4, porcentaje: 100 } }),
      curso({ id: 3, titulo: "Seguridad", inscrito: false }),
    ];
    api.inscripciones = [inscripcion(1), inscripcion(2, "2026-12-10T00:00:00Z")];
  });

  it("la búsqueda filtra por título sin distinguir mayúsculas", async () => {
    render(<MisCursosDash />);
    await userEvent.type(screen.getByPlaceholderText("Buscar cursos..."), "EXCEL");
    expect(screen.getByText("Excel básico")).toBeInTheDocument();
    expect(screen.queryByText("Liderazgo")).toBeNull();
  });

  it("una búsqueda sin resultados lo explica", async () => {
    render(<MisCursosDash />);
    await userEvent.type(screen.getByPlaceholderText("Buscar cursos..."), "zzz");
    expect(screen.getByText(/no se encontraron cursos/i)).toBeInTheDocument();
  });

  it("'En progreso' muestra los cursos iniciados y no terminados", async () => {
    render(<MisCursosDash />);
    await userEvent.selectOptions(screen.getByRole("combobox"), "in_progress");
    expect(screen.getByText("Excel básico")).toBeInTheDocument();
    expect(screen.queryByText("Liderazgo")).toBeNull();
    expect(screen.queryByText("Seguridad")).toBeNull();
  });

  it("'Completados' muestra solo los terminados", async () => {
    render(<MisCursosDash />);
    await userEvent.selectOptions(screen.getByRole("combobox"), "completed");
    expect(screen.getByText("Liderazgo")).toBeInTheDocument();
    expect(screen.queryByText("Excel básico")).toBeNull();
    expect(screen.queryByText("Seguridad")).toBeNull();
  });

  it("'No iniciados' muestra los cursos sin inscripción", async () => {
    render(<MisCursosDash />);
    await userEvent.selectOptions(screen.getByRole("combobox"), "not_started");
    expect(screen.getByText("Seguridad")).toBeInTheDocument();
    expect(screen.queryByText("Excel básico")).toBeNull();
  });
});

describe("Vista de plataforma · saludo y accesibilidad", () => {
  it("saluda con el nombre del usuario", () => {
    render(<MisCursosDash />);
    expect(screen.getByText(/¡Hola, Iván!/)).toBeInTheDocument();
  });

  it("no inventa un nombre cuando el usuario aún no carga", () => {
    api.user = undefined;
    render(<MisCursosDash />);
    expect(screen.queryByText(/Martha/)).toBeNull();
    expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent(/^¡Hola!$/);
  });

  it.each([
    ["nombre vacío", ""],
    ["solo espacios", "   "],
  ])("con %s saluda sin nombre (sin coma colgando)", (_caso, nombre_completo) => {
    api.user = { nombre_completo };
    render(<MisCursosDash />);
    expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent(/^¡Hola!$/);
  });

  it("toma el primer nombre aunque haya espacios de más", () => {
    api.user = { nombre_completo: "  Alejandra   Molina " };
    render(<MisCursosDash />);
    expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent(/^¡Hola, Alejandra!$/);
  });

  it("el filtro de estado tiene nombre accesible", () => {
    render(<MisCursosDash />);
    expect(screen.getByRole("combobox")).toHaveAccessibleName();
  });

  it("los botones de vista cuadrícula/lista tienen nombre accesible", () => {
    const { container } = render(<MisCursosDash />);
    const botones = container.querySelectorAll<HTMLButtonElement>(".hidden.sm\\:flex button");
    expect(botones).toHaveLength(2);
    botones.forEach((b) => expect(b).toHaveAccessibleName());
  });

  it("el buscador tiene nombre accesible (no solo placeholder)", () => {
    render(<MisCursosDash />);
    const input = screen.getByPlaceholderText<HTMLInputElement>("Buscar cursos...");
    expect(input.getAttribute("aria-label") ?? input.labels?.[0]?.textContent).toBeTruthy();
  });
});
