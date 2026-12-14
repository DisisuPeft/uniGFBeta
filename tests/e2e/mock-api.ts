import type { Page, Route } from "@playwright/test";

export const API_HOST = "http://api.e2e.test";

export type Rol = "Administrador" | "Colaborador";

export interface Escenario {
  superuser?: boolean;
  roles: Rol[];
  nombre?: string;
  cursos: Record<string, unknown>[];
  inscripciones?: Record<string, unknown>[];
  modulos?: Record<string, unknown>[];
  temas?: Record<string, unknown>[];
  bloques?: Record<string, unknown>[];
  // Avisos (R17): estado inicial; "marcar-leidos" los marca todos.
  avisos?: { id: string; tipo: string; titulo: string; mensaje: string; fecha: string; enlace: string; leido: boolean }[];
  // Perfil (R18), /user/me/perfil/.
  perfil?: Record<string, unknown>;
  // "Verdadero o falso" (R16): por bloque, la opción correcta y la
  // explicación que el servidor devuelve al responder. Si `sinInscripcion`,
  // responde 400 como el backend cuando el usuario no está inscrito.
  quiz?: Record<number, { correcta: number; explicacion: string }>;
  sinInscripcion?: boolean;
}

export function curso(id: number, titulo: string, extra: Record<string, unknown> = {}) {
  return {
    id, titulo, descripcion: "Descripción de prueba", duracion_horas: 2,
    imagen: null, banner: null, status_nombre: "Publicado", competencias: [],
    inscrito: false, progreso: { completados: 0, total: 0, porcentaje: 0 }, ...extra,
  };
}

/**
 * Simula el backend de Django para el navegador. Devuelve la lista de
 * endpoints no contemplados (respondidos con []), útil para detectar
 * llamadas nuevas que el escenario debería cubrir.
 */
export async function mockApi(page: Page, e: Escenario) {
  const noContemplados: string[] = [];
  const llamadas: { method: string; path: string; body: string | null }[] = [];
  const json = (route: Route, data: unknown, status = 200) =>
    route.fulfill({
      status,
      contentType: "application/json",
      headers: { "access-control-allow-origin": "http://localhost:3100", "access-control-allow-credentials": "true" },
      body: JSON.stringify(data),
    });

  await page.route(`${API_HOST}/**`, async (route) => {
    const req = route.request();
    const url = new URL(req.url());
    const path = url.pathname.replace(/^\/api/, "");
    const method = req.method();
    if (method === "OPTIONS") {
      return route.fulfill({
        status: 204,
        headers: {
          "access-control-allow-origin": "http://localhost:3100",
          "access-control-allow-credentials": "true",
          "access-control-allow-methods": "GET,POST,PATCH,PUT,DELETE",
          "access-control-allow-headers": "content-type,authorization",
        },
      });
    }
    llamadas.push({ method, path, body: req.postData() });

    if (path === "/auth/verify/") return json(route, {});
    if (path === "/auth/roles/")
      return json(route, { superuser: !!e.superuser, roles: e.roles.map((nombre, i) => ({ id: i + 1, nombre })) });
    if (path === "/user/me/")
      return json(route, { id: 1, nombre_completo: e.nombre ?? "Iván Llaven", email: "ivan@example.test", roles: [] });
    if (path === "/capacitacion/mis-cursos/" || path === "/capacitacion/ver/cursos/") return json(route, e.cursos);
    const cursoMatch = path.match(/^\/capacitacion\/ver\/cursos\/(\d+)\/$/);
    if (cursoMatch) return json(route, e.cursos.find((c) => String(c.id) === cursoMatch[1]) ?? {}, cursoMatch ? 200 : 404);
    if (path === "/capacitacion/mis-inscripciones/")
      return method === "POST" ? json(route, { detail: "No hay un periodo abierto para este curso." }, 400) : json(route, e.inscripciones ?? []);
    if (path === "/capacitacion/mis-progresos/") return json(route, { count: 0, results: [] });
    if (path === "/capacitacion/mis-resultados/") return json(route, { count: 0, results: [] });
    if (path === "/capacitacion/ver/modulos/") return json(route, e.modulos ?? []);
    if (path === "/capacitacion/ver/temas/")
      return json(route, (e.temas ?? []).filter((t) => String(t.modulo) === url.searchParams.get("modulo")));
    const temaMatch = path.match(/^\/capacitacion\/ver\/temas\/(\d+)\/$/);
    if (temaMatch) return json(route, (e.temas ?? []).find((t) => String(t.id) === temaMatch[1]) ?? {});
    if (path === "/capacitacion/ver/bloques/")
      return json(route, (e.bloques ?? []).filter((b) => String(b.tema) === url.searchParams.get("tema")));
    if (path === "/capacitacion/ver/evaluaciones/") return json(route, []);
    if (path === "/capacitacion/mis-avisos/") {
      const avisos = e.avisos ?? [];
      return json(route, { no_leidos: avisos.filter((a) => !a.leido).length, results: avisos });
    }
    if (path === "/capacitacion/mis-avisos/marcar-leidos/" && method === "POST") {
      for (const a of e.avisos ?? []) a.leido = true;
      return route.fulfill({
        status: 204,
        headers: { "access-control-allow-origin": "http://localhost:3100", "access-control-allow-credentials": "true" },
      });
    }
    if (path === "/user/me/perfil/") return json(route, e.perfil ?? {}, e.perfil ? 200 : 404);
    if (path === "/capacitacion/mis-respuestas-bloque/" && method === "POST") {
      if (e.sinInscripcion)
        return json(route, { non_field_errors: ["Necesitas estar inscrito en el curso para responder."] }, 400);
      const { bloque, opcion_seleccionada } = JSON.parse(req.postData() ?? "{}");
      const q = e.quiz?.[bloque];
      if (!q) return json(route, { bloque: ["Bloque no válido."] }, 400);
      return json(route, {
        id: 1, bloque, opcion_seleccionada, es_correcta: opcion_seleccionada === q.correcta,
        explicacion: q.explicacion, opcion_correcta: q.correcta,
      }, 201);
    }

    noContemplados.push(`${method} ${path}${url.search}`);
    return json(route, []);
  });

  return { noContemplados, llamadas };
}
