import { MiInscripcion } from "@/redux/features/types/capacitacion/plataforma-types";
import { useVerifyUserQuery } from "@/redux/features/auth/authApiSlice";
import { sweetAlert } from "@/sweetalert/sweetalerts";

// Administrador o superusuario: puede abrir cualquier curso en la Vista de
// plataforma sin inscribirse, para revisar su maquetación (reporte dic 2026,
// R12). Mismo criterio que nav-bar.tsx.
export function useEsAdmin(): boolean {
  const { data: verify } = useVerifyUserQuery();
  return !!(verify?.superuser || verify?.roles.some((r) => r.nombre === "Administrador"));
}

// Un único set de marcadores genéricos — mismo criterio en todas las vistas
// que muestran una tarjeta de curso, para que el mismo curso.id resuelva
// siempre al mismo marcador, sin importar desde qué vista se renderice.
const PLACEHOLDER_IMAGES = [
  "/assets/hero-image.jpg",
  "/assets/place2.jpg",
  "/assets/plataforma-img.png",
  "/assets/vista-cursos.jpg",
  "/assets/hero/thales-hero.webp",
];

export function resolveCursoImagen(curso: { imagen: string | null; id: number }): string {
  if (curso.imagen) return curso.imagen;
  return PLACEHOLDER_IMAGES[curso.id % PLACEHOLDER_IMAGES.length];
}

// La lista cruda de /capacitacion/mis-inscripciones/ trae una fila por
// inscripción, sin deduplicar. Cuando una vista necesita "la" inscripción de
// un curso directamente desde esa lista, debe elegir la más reciente —
// criterio confirmado por backend: inscrito_at descendente, id como
// desempate (02-DOCS/wiki/backend-contracts.md, "Inscripción recency").
export function resolveInscripcionActual(
  inscripciones: MiInscripcion[],
  cursoId: number,
): MiInscripcion | undefined {
  return inscripciones
    .filter((i) => i.curso === cursoId)
    .sort((a, b) => {
      if (a.inscrito_at !== b.inscrito_at) {
        return a.inscrito_at < b.inscrito_at ? 1 : -1;
      }
      return b.id - a.id;
    })[0];
}

export type ResultadoInscripcion = "inscrito" | "ya-inscrito" | "error";

type InscribirseFn = (args: { curso: number }) => { unwrap: () => Promise<unknown> };

// Mensaje del backend (`detail`, p.ej. "No hay un periodo abierto para este
// curso.") o uno genérico si no hubo respuesta (sin red, 500…).
export function mensajeErrorInscripcion(error: unknown): string {
  const data = (error as { data?: unknown } | null)?.data;
  const detail = (data as { detail?: unknown } | null)?.detail;
  return typeof detail === "string" && detail
    ? detail
    : "No se pudo completar la inscripción. Intenta de nuevo en unos minutos.";
}

// Inscribe y, si falla, se lo dice al usuario — antes el error se perdía en
// silencio y el botón simplemente "no hacía nada". "Ya estás inscrito" no es
// un error para el usuario: se reporta aparte para que la vista navegue.
export async function inscribirConAviso(
  inscribirse: InscribirseFn,
  cursoId: number,
): Promise<ResultadoInscripcion> {
  try {
    await inscribirse({ curso: cursoId }).unwrap();
    return "inscrito";
  } catch (error) {
    const mensaje = mensajeErrorInscripcion(error);
    if (/ya est[aá]s inscrito/i.test(mensaje)) return "ya-inscrito";
    sweetAlert("error", mensaje, "No se pudo inscribir");
    return "error";
  }
}
