import type { Page, Route } from "@playwright/test";
import { API_HOST } from "./mock-api";

// Backend simulado CON ESTADO para el editor de cursos del dashboard
// (/dashboard/capacitacion/cursos/[id]). A diferencia de mock-api.ts (solo
// lectura), aquí los POST/PATCH/DELETE modifican la "base de datos" en
// memoria, así que después de cada mutación RTK Query vuelve a pedir la lista
// y la pantalla muestra lo que realmente quedó guardado — igual que con Django.

type Fila = Record<string, unknown> & { id: number };

const ORIGEN = "http://localhost:3100";
/** PAGE_SIZE de REST_FRAMEWORK (el mismo que usan los tests del backend). */
export const PAGE_SIZE = 10;
export const CORS = { "access-control-allow-origin": ORIGEN, "access-control-allow-credentials": "true" };

export const CATALOGOS = {
  status: [
    { id: 1, nombre: "Borrador" },
    { id: 2, nombre: "Publicado" },
    { id: 3, nombre: "Archivado" },
  ],
  tiposTema: [
    { id: 1, nombre: "Teórico" },
    { id: 2, nombre: "Práctico" },
  ],
  tiposBloque: [
    { id: 1, nombre: "Texto", codigo: "texto" },
    { id: 2, nombre: "Aviso", codigo: "callout" },
    { id: 3, nombre: "Lista", codigo: "lista" },
    { id: 4, nombre: "Tabla", codigo: "tabla" },
    { id: 5, nombre: "Video", codigo: "video" },
    { id: 6, nombre: "Texto con imagen", codigo: "texto-imagen" },
    { id: 7, nombre: "Tarjetas", codigo: "texto-tarjetas" },
    { id: 8, nombre: "Presentación", codigo: "texto-presentacion" },
    { id: 10, nombre: "Texto con video", codigo: "texto-video" },
    { id: 11, nombre: "Verdadero o falso", codigo: "verdadero-falso" },
    { id: 12, nombre: "Solo imagen", codigo: "solo-imagen" },
    // No implementado en el frontend: NO debe ofrecerse en la biblioteca.
    { id: 9, nombre: "Audio", codigo: "texto-audio" },
  ],
  tiposEvaluacion: [
    { id: 1, nombre: "Diagnóstica" },
    { id: 2, nombre: "Final" },
  ],
  niveles: [
    { id: 1, nombre: "Básico" },
    { id: 2, nombre: "Avanzado" },
  ],
  competencias: [
    { id: 1, nombre: "Liderazgo" },
    { id: 2, nombre: "Comunicación" },
  ],
};

export interface BaseEditor {
  cursos: Fila[];
  modulos: Fila[];
  temas: Fila[];
  bloques: Fila[];
  "bloque-items": Fila[];
  evaluaciones: Fila[];
  preguntas: Fila[];
  opciones: Fila[];
  "competencias-cursos": Fila[];
}

export function baseEditor(over: Partial<BaseEditor> = {}): BaseEditor {
  return {
    cursos: [
      { id: 5, titulo: "Inducción GF", descripcion: "Bienvenida a Grupo Farrera", duracion_horas: "4.00",
        status: 1, status_nombre: "Borrador", activo: true },
    ],
    modulos: [
      { id: 50, curso: 5, titulo: "Bienvenida", orden: 1, horas_teoricas: "1.00", horas_practicas: "0.00", tiene_evaluacion: true, activo: true },
      { id: 51, curso: 5, titulo: "Políticas", orden: 2, horas_teoricas: "1.00", horas_practicas: "0.00", tiene_evaluacion: false, activo: true },
    ],
    temas: [
      { id: 500, modulo: 50, titulo: "Quiénes somos", orden: 1, tipo: 1, duracion_estimada: "10 min", activo: true },
      { id: 501, modulo: 50, titulo: "Organigrama", orden: 2, tipo: 1, duracion_estimada: "", activo: false },
    ],
    bloques: [
      { id: 900, tema: 500, tipo: 1, orden: 1, texto: "<p>Somos Grupo Farrera.</p>", variante: "" },
      { id: 901, tema: 500, tipo: 3, orden: 2, texto: "", variante: "", items: ["Servicio", "Integridad"] },
    ],
    "bloque-items": [],
    evaluaciones: [],
    preguntas: [],
    opciones: [],
    "competencias-cursos": [],
    ...over,
  };
}

// Campos que el serializer de Django agrega a cada recurso al leerlo.
function enriquecer(recurso: keyof BaseEditor, f: Fila, db: BaseEditor): Fila {
  if (recurso === "bloques") {
    const tipo = CATALOGOS.tiposBloque.find((t) => t.id === f.tipo);
    return {
      texto: "", variante: "", items: null, filas: null, video_url: "", video_stream_url: null,
      imagen_url: "", imagen_archivo: null, embed_url: "",
      imagen_descripcion: "", imagen_fuente: "", imagen_fecha: "",
      explicacion: "", respuesta_verdadero: null,
      ...f,
      tipo_nombre: tipo?.nombre ?? "", tipo_codigo: tipo?.codigo ?? "",
      bloque_items: db["bloque-items"].filter((i) => i.bloque === f.id).sort((a, b) => Number(a.orden) - Number(b.orden)),
    };
  }
  if (recurso === "cursos") {
    return { ...f, status_nombre: CATALOGOS.status.find((s) => s.id === f.status)?.nombre ?? "" };
  }
  if (recurso === "competencias-cursos") {
    return {
      ...f,
      competencia_nombre: CATALOGOS.competencias.find((c) => c.id === f.competencia)?.nombre ?? "",
      nivel_nombre: CATALOGOS.niveles.find((n) => n.id === f.nivel)?.nombre ?? "",
    };
  }
  return f;
}

const FILTROS: Partial<Record<keyof BaseEditor, string>> = {
  modulos: "curso", temas: "modulo", bloques: "tema", "bloque-items": "bloque",
  preguntas: "evaluacion", opciones: "pregunta", "competencias-cursos": "curso",
};

export interface Llamada { method: string; path: string; body: unknown }

// Campos de texto de un cuerpo multipart (FormData). Un campo de archivo se
// guarda como una URL de media ficticia, como haría el backend al subirlo.
export function camposMultipart(raw: string): Record<string, unknown> {
  const campos: Record<string, unknown> = {};
  const partes = raw.split(/-{2,}[^\r\n]*\r?\n/);
  for (const parte of partes) {
    const nombre = parte.match(/name="([^"]+)"/)?.[1];
    if (!nombre) continue;
    const archivo = parte.match(/filename="([^"]*)"/)?.[1];
    if (archivo !== undefined) {
      campos[nombre] = `/media/subidas/${archivo || "archivo"}`;
      continue;
    }
    const valor = parte.split(/\r?\n\r?\n/).slice(1).join("\n\n").replace(/\r?\n$/, "");
    if (["tema", "tipo", "orden", "bloque"].includes(nombre) && /^\d+$/.test(valor)) {
      campos[nombre] = Number(valor);
      continue;
    }
    if (nombre === "items" || nombre === "filas") {
      try { campos[nombre] = JSON.parse(valor); continue; } catch { /* texto plano */ }
    }
    campos[nombre] = valor;
  }
  return campos;
}

// Igual que PieDeImagenMixin en capacitacion/serializers/curso.py: toda imagen
// (URL o archivo) necesita descripción en su pie.
const MENSAJE_PIE_FALTANTE = "Toda imagen necesita un pie de imagen: escribe al menos la descripción.";
const MENSAJE_PIE_REVERSO_FALTANTE =
  "La segunda imagen de la tarjeta también necesita su pie: escribe al menos la descripción.";
function faltaPie(f: Fila, prefijo = "imagen"): boolean {
  const tieneImagen = !!f[`${prefijo}_url`] || !!f[`${prefijo}_archivo`];
  return tieneImagen && !String(f[`${prefijo}_descripcion`] ?? "").replace(/<[^>]*>/g, "").trim();
}
// Error 400 del serializer (imagen y, en ítems, la segunda imagen), o null.
function errorDePie(f: Fila): Record<string, string[]> | null {
  if (faltaPie(f)) return { imagen_descripcion: [MENSAJE_PIE_FALTANTE] };
  if (faltaPie(f, "imagen_reverso")) return { imagen_reverso_descripcion: [MENSAJE_PIE_REVERSO_FALTANTE] };
  return null;
}

export async function mockEditor(
  page: Page,
  db: BaseEditor = baseEditor(),
  opts: { fallar?: (l: Llamada) => boolean } = {},
) {
  const llamadas: Llamada[] = [];
  const noContemplados: string[] = [];
  let nextId = 10_000;

  const json = (route: Route, data: unknown, status = 200) =>
    route.fulfill({ status, contentType: "application/json", headers: CORS, body: JSON.stringify(data) });

  await page.route(`${API_HOST}/**`, async (route) => {
    const req = route.request();
    const url = new URL(req.url());
    const path = url.pathname.replace(/^\/api/, "");
    const method = req.method();
    if (method === "OPTIONS") {
      return route.fulfill({
        status: 204,
        headers: {
          ...CORS,
          "access-control-allow-methods": "GET,POST,PATCH,PUT,DELETE",
          "access-control-allow-headers": "content-type,authorization",
        },
      });
    }

    let body: unknown = null;
    const raw = req.postData();
    if (raw) {
      try { body = JSON.parse(raw); } catch { body = { __multipart: true, raw }; }
    }
    const esMultipart = !!(body as { __multipart?: boolean } | null)?.__multipart;
    const datosCuerpo: Record<string, unknown> = !body
      ? {}
      : esMultipart
        ? camposMultipart(raw!)
        : (body as Record<string, unknown>);
    const llamada = { method, path, body };
    llamadas.push(llamada);
    if (opts.fallar?.(llamada)) return json(route, { detail: "Error simulado" }, 500);

    // ── Sesión ──
    if (path === "/auth/verify/") return json(route, {});
    if (path === "/auth/roles/") return json(route, { superuser: false, roles: [{ id: 1, nombre: "Administrador" }] });
    if (path === "/user/me/") return json(route, { id: 1, nombre_completo: "Ana Admin", email: "ana@example.test", roles: [] });
    if (path === "/capacitacion/mis-avisos/") return json(route, { no_leidos: 0, results: [] });

    // ── Catálogos ──
    if (path === "/catalogos/status/") return json(route, CATALOGOS.status);
    if (path === "/catalogos/tipos-tema/") return json(route, CATALOGOS.tiposTema);
    if (path === "/catalogos/tipos-bloque/") return json(route, CATALOGOS.tiposBloque);
    if (path === "/catalogos/tipos-evaluacion/") return json(route, CATALOGOS.tiposEvaluacion);
    if (path === "/catalogos/niveles-competencia/") return json(route, CATALOGOS.niveles);
    if (path === "/competencias/competencias/") return json(route, CATALOGOS.competencias);

    // ── Reordenamientos en lote ──
    const reordenar = path.match(/^\/capacitacion\/(bloques|bloque-items)\/reordenar\/$/);
    if (reordenar && method === "PATCH") {
      const tabla = db[reordenar[1] as "bloques" | "bloque-items"];
      for (const { id, orden } of (body as { orden: { id: number; orden: number }[] }).orden) {
        const f = tabla.find((x) => x.id === id);
        if (f) f.orden = orden;
      }
      return json(route, { ok: true });
    }

    // ── CRUD genérico ──
    const m = path.match(/^\/(?:capacitacion|competencias)\/([a-z-]+)\/(?:(\d+)\/)?$/);
    const recurso = m?.[1] as keyof BaseEditor | undefined;
    if (m && recurso && recurso in db) {
      const tabla = db[recurso];
      const id = m[2] ? Number(m[2]) : null;

      if (method === "GET" && id === null) {
        const campo = FILTROS[recurso];
        const valor = campo ? url.searchParams.get(campo) : null;
        // evaluaciones se filtran por curso O por módulo
        const filtradas = tabla.filter((f) => {
          if (recurso === "evaluaciones") {
            const c = url.searchParams.get("curso");
            const mo = url.searchParams.get("modulo");
            return c ? String(f.curso) === c : mo ? String(f.modulo) === mo : true;
          }
          return valor === null || String(f[campo!]) === valor;
        });
        const datos = filtradas.map((f) => enriquecer(recurso, f, db));
        // competencias-cursos no usa pagination=false: responde paginado
        if (recurso === "competencias-cursos") return json(route, { count: datos.length, results: datos });
        // /capacitacion/cursos/ pagina como DynamicPageNumberPagination
        // (PAGE_SIZE o ?page_size=, tope 100; 404 si la página no existe) y
        // busca con ?search= como el SearchFilter del CursoViewSet.
        if (recurso === "cursos") {
          // SearchFilter sobre titulo/descripcion (icontains), orden por título
          const q = (url.searchParams.get("search") ?? "").trim().toLowerCase();
          const lista = datos
            .filter((c) => !q || `${c.titulo} ${c.descripcion ?? ""}`.toLowerCase().includes(q))
            .sort((a, b) => String(a.titulo).localeCompare(String(b.titulo)) || a.id - b.id);
          if (url.searchParams.get("pagination") === "false") return json(route, lista);
          const tam = Math.min(Number(url.searchParams.get("page_size") ?? PAGE_SIZE) || PAGE_SIZE, 100);
          const pagina = Number(url.searchParams.get("page") ?? "1");
          const paginas = Math.max(1, Math.ceil(lista.length / tam));
          if (!(pagina >= 1 && pagina <= paginas)) return json(route, { detail: "Página inválida." }, 404);
          const desde = (pagina - 1) * tam;
          const sig = pagina < paginas ? `${API_HOST}/api${path}?page=${pagina + 1}` : null;
          const ant = pagina > 1 ? `${API_HOST}/api${path}?page=${pagina - 1}` : null;
          return json(route, { count: lista.length, next: sig, previous: ant, results: lista.slice(desde, desde + tam) });
        }
        return json(route, datos);
      }
      if (method === "GET" && id !== null) {
        const f = tabla.find((x) => x.id === id);
        return f ? json(route, enriquecer(recurso, f, db)) : json(route, { detail: "No encontrado." }, 404);
      }
      const conPie = recurso === "bloques" || recurso === "bloque-items";
      if (method === "POST") {
        const datos = esMultipart && !conPie ? {} : datosCuerpo;
        const errorPost = conPie ? errorDePie(datos as Fila) : null;
        if (errorPost) return json(route, errorPost, 400);
        const nuevo: Fila = { ...datos, id: ++nextId };
        tabla.push(nuevo);
        return json(route, enriquecer(recurso, nuevo, db), 201);
      }
      if (method === "PATCH" && id !== null) {
        const f = tabla.find((x) => x.id === id);
        if (!f) return json(route, { detail: "No encontrado." }, 404);
        if (conPie) {
          const errorPatch = errorDePie({ ...f, ...datosCuerpo });
          if (errorPatch) return json(route, errorPatch, 400);
          // Una URL nueva reemplaza al archivo subido (y al revés).
          if (datosCuerpo.imagen_url) f.imagen_archivo = null;
          if (datosCuerpo.imagen_archivo) f.imagen_url = "";
          if (datosCuerpo.imagen_reverso_url) f.imagen_reverso_archivo = null;
          if (datosCuerpo.imagen_reverso_archivo) f.imagen_reverso_url = "";
          Object.assign(f, datosCuerpo);
        } else if (body && !esMultipart) Object.assign(f, body);
        return json(route, enriquecer(recurso, f, db));
      }
      if (method === "DELETE" && id !== null) {
        const i = tabla.findIndex((x) => x.id === id);
        if (i >= 0) tabla.splice(i, 1);
        return route.fulfill({ status: 204, headers: CORS });
      }
    }

    noContemplados.push(`${method} ${path}${url.search}`);
    return json(route, []);
  });

  return { db, llamadas, noContemplados };
}
