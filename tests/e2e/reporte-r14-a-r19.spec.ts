import { expect, test, type Page } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import { curso, mockApi, type Escenario } from "./mock-api";
import { baseEditor, mockEditor, type Llamada } from "./mock-editor";

// Reporte de áreas de mejora (dic 2026), en navegador real: R14 medidas de
// imagen, R15 "Solo imagen", R16 "Verdadero o falso", R17 notificaciones,
// R18 perfil, R19 ayuda.

const PNG_1X1 = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=",
  "base64",
);

const BLOQUE = {
  variante: "", items: null, filas: null, video_url: null, video_stream_url: null, imagen_url: null,
  imagen_archivo: null, embed_url: "", bloque_items: [], archivos: [], opciones: [],
};

function escenario(over: Partial<Escenario> = {}): Escenario {
  return {
    superuser: true,
    roles: [],
    cursos: [curso(2, "Curso de Inducción GF")],
    modulos: [
      { id: 7, curso: 2, titulo: "Bienvenida", descripcion: "", orden: 1, horas_teoricas: 1, horas_practicas: 0,
        tiene_evaluacion: false, progreso: { completados: 0, total: 2, porcentaje: 0 } },
    ],
    temas: [
      { id: 71, modulo: 7, titulo: "Repaso", tipo_nombre: "Teórico", duracion_estimada: "5 min", orden: 1 },
      { id: 72, modulo: 7, titulo: "Instalaciones", tipo_nombre: "Teórico", duracion_estimada: "5 min", orden: 2 },
    ],
    bloques: [
      { ...BLOQUE, id: 711, tema: 71, tipo_nombre: "Verdadero o falso", tipo_codigo: "verdadero-falso", orden: 1,
        texto: "<p>El agua hierve a 100 °C al nivel del mar.</p>",
        opciones: [{ id: 801, texto: "Verdadero", orden: 1 }, { id: 802, texto: "Falso", orden: 2 }] },
      { ...BLOQUE, id: 721, tema: 72, tipo_nombre: "Solo imagen", tipo_codigo: "solo-imagen", orden: 1, texto: "",
        imagen_url: "https://img.example.test/planta.png", imagen_descripcion: "Planta Tuxtla",
        imagen_fuente: "Archivo GF", imagen_fecha: "2025" },
    ],
    quiz: { 711: { correcta: 801, explicacion: "A una atmósfera de presión, el agua hierve a 100 °C." } },
    avisos: [
      { id: "curso_disponible-2", tipo: "curso_disponible", titulo: "Nuevo curso disponible",
        mensaje: "Ya puedes inscribirte a «Curso de Inducción GF».", fecha: "2026-12-10T10:00:00Z",
        enlace: "/plataforma/curso/2", leido: false },
      { id: "convocatoria_por_cerrar-2", tipo: "convocatoria_por_cerrar", titulo: "La convocatoria está por cerrar",
        mensaje: "«Curso de Inducción GF» cierra el 18 dic.", fecha: "2026-12-09T10:00:00Z",
        enlace: "/plataforma/curso/2", leido: true },
    ],
    perfil: {
      num_colab: "GF-0042", nombre_completo: "Iván Llaven Pérez", email: "ivan@example.test", telefono: null,
      empresa: "Grupo Farrera", dependencia: "Corporativo", departamento: "Sistemas", puesto: "Analista",
      roles: ["Colaborador"], fecha_alta: "2024-03-15",
    },
    ...over,
  };
}

async function sinViolacionesGraves(page: Page) {
  const { violations } = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21aa"]).analyze();
  const graves = violations
    .filter((v) => v.impact === "serious" || v.impact === "critical")
    .map((v) => `${v.id} (${v.impact}): ${v.nodes.map((n) => n.html.slice(0, 120)).join(" | ")}`);
  expect(graves, graves.join("\n")).toEqual([]);
}

async function imagenes(page: Page) {
  await page.route("https://img.example.test/**", (r) =>
    r.fulfill({ status: 200, contentType: "image/png", body: PNG_1X1 }),
  );
}

test.describe("R16 · Verdadero o falso en la plataforma", () => {
  test("responde, ve si acertó con la explicación y puede intentar de nuevo", async ({ page }) => {
    const api = await mockApi(page, escenario());
    await page.goto("/plataforma/curso/2/tema/71");
    const grupo = page.getByRole("group", { name: "El agua hierve a 100 °C al nivel del mar." });
    await grupo.getByRole("button", { name: "Falso" }).click();

    const estado = page.getByRole("status").filter({ hasText: "Incorrecto" });
    await expect(estado).toContainText("Respondiste: Falso. La respuesta correcta es: Verdadero.");
    await expect(estado).toContainText("A una atmósfera de presión, el agua hierve a 100 °C.");
    const envio = api.llamadas.find((l) => l.method === "POST" && l.path === "/capacitacion/mis-respuestas-bloque/");
    expect(JSON.parse(envio!.body!)).toEqual({ bloque: 711, opcion_seleccionada: 802 });
    await sinViolacionesGraves(page);

    await page.getByRole("button", { name: "Intentar de nuevo" }).click();
    await page.getByRole("button", { name: "Verdadero" }).click();
    await expect(page.getByRole("status").filter({ hasText: "¡Correcto!" })).toBeVisible();
  });

  test("sin inscripción, se muestra el motivo", async ({ page }) => {
    await mockApi(page, escenario({ sinInscripcion: true }));
    await page.goto("/plataforma/curso/2/tema/71");
    await page.getByRole("button", { name: "Verdadero" }).click();
    await expect(page.getByRole("alert").filter({ hasText: "Necesitas estar inscrito" })).toBeVisible();
  });
});

test.describe("R14/R15 · Solo imagen en la plataforma", () => {
  test("la imagen se ve en 16:9, completa y con su pie", async ({ page }) => {
    await imagenes(page);
    await mockApi(page, escenario());
    await page.goto("/plataforma/curso/2/tema/72");
    const figura = page.getByRole("figure").filter({ hasText: "Planta Tuxtla" });
    await expect(figura).toContainText("Planta Tuxtla · Fuente: Archivo GF · 2025");
    const marco = figura.locator(".aspect-video");
    await expect
      .poll(async () => {
        const b = await marco.boundingBox();
        return b ? Math.round((b.width / b.height) * 100) / 100 : 0;
      })
      .toBeCloseTo(16 / 9, 1);
    await expect(figura.getByRole("img", { name: "Planta Tuxtla" })).toHaveCSS("object-fit", "contain");
  });
});

test.describe("R17 · notificaciones", () => {
  test("la campana muestra los avisos y se marcan como leídos", async ({ page }) => {
    const api = await mockApi(page, escenario({ roles: ["Colaborador"], superuser: false }));
    await page.goto("/plataforma");
    const campana = page.getByRole("button", { name: "Notificaciones (1 sin leer)" });
    await campana.click();
    await expect(campana).toHaveAttribute("aria-expanded", "true");
    const panel = page.getByRole("dialog", { name: "Notificaciones" });
    await expect(panel.getByRole("link")).toHaveCount(2);
    await expect(panel.getByRole("link").first()).toContainText("Sin leer: Nuevo curso disponible");
    await sinViolacionesGraves(page);

    await panel.getByRole("button", { name: "Marcar todo como leído" }).click();
    await expect(page.getByRole("button", { name: "Notificaciones", exact: true })).toBeVisible();
    expect(api.llamadas.some((l) => l.method === "POST" && l.path === "/capacitacion/mis-avisos/marcar-leidos/")).toBe(true);

    await page.keyboard.press("Escape");
    await expect(panel).toBeHidden();
    await expect(page.getByRole("button", { name: "Notificaciones", exact: true })).toBeFocused();
  });

  test("un aviso lleva al curso", async ({ page }) => {
    await mockApi(page, escenario({ roles: ["Colaborador"], superuser: false }));
    await page.goto("/plataforma");
    await page.getByRole("button", { name: /^Notificaciones/ }).click();
    await page.getByRole("link", { name: /Nuevo curso disponible/ }).click();
    await expect(page).toHaveURL(/\/plataforma\/curso\/2$/);
    await expect(page.getByRole("dialog", { name: "Notificaciones" })).toBeHidden();
  });
});

test.describe("R18/R19 · perfil y ayuda", () => {
  test("Ver perfil abre los datos del usuario, de solo lectura", async ({ page }) => {
    await mockApi(page, escenario({ roles: ["Colaborador"], superuser: false }));
    await page.goto("/plataforma");
    const avatar = page.getByRole("button", { name: "Menú de usuario" });
    await avatar.click();
    await expect(avatar).toHaveAttribute("aria-expanded", "true");
    // El menú ya no queda recortado por la barra superior (overflow-hidden).
    const verPerfil = page.getByRole("navigation", { name: "Opciones de la cuenta" }).getByRole("link", { name: "Ver perfil" });
    await expect(verPerfil).toBeInViewport();
    await verPerfil.click();
    await expect(page).toHaveURL(/\/plataforma\/perfil$/);
    await expect(page.getByRole("heading", { level: 1, name: "Iván Llaven Pérez" })).toBeVisible();
    await expect(page.getByText("GF-0042")).toBeVisible();
    await expect(page.getByText("Grupo Farrera")).toBeVisible();
    await expect(page.locator("dd", { hasText: "Sin registrar" })).toHaveCount(1); // teléfono
    await expect(page.locator("main input, main textarea")).toHaveCount(0);
    await sinViolacionesGraves(page);
  });

  test("Ayuda: preguntas frecuentes y contacto sin datos inventados", async ({ page }) => {
    await mockApi(page, escenario({ roles: ["Colaborador"], superuser: false }));
    await page.goto("/plataforma");
    await page.getByRole("button", { name: "Menú de usuario" }).click();
    await page.getByRole("navigation", { name: "Opciones de la cuenta" }).getByRole("link", { name: "Ayuda" }).click();
    await expect(page).toHaveURL(/\/plataforma\/ayuda$/);
    const pregunta = page.getByText("¿Qué pasa si fallo una evaluación?");
    await pregunta.click();
    await expect(page.getByText(/Mientras te queden intentos/)).toBeVisible();
    await expect(page.getByText("Comunícate con el área de Capacitación de tu empresa.")).toBeVisible();
    await sinViolacionesGraves(page);
  });

  test("desde el panel de administración, la ayuda está en /dashboard", async ({ page }) => {
    await mockApi(page, escenario({ roles: ["Administrador"], superuser: false }));
    await page.goto("/dashboard");
    await page.getByRole("button", { name: "Menú de usuario" }).click();
    await page.getByRole("navigation", { name: "Opciones de la cuenta" }).getByRole("link", { name: "Ayuda" }).click();
    await expect(page).toHaveURL(/\/dashboard\/ayuda$/);
    await expect(page.getByRole("heading", { level: 1, name: "Ayuda" })).toBeVisible();
  });
});

test.describe("Editor · R14 medidas, R15 Solo imagen, R16 Verdadero o falso", () => {
  test.skip(({ isMobile }) => !!isMobile, "diseño de escritorio (barra lateral fija)");

  async function abrir(page: Page) {
    await imagenes(page);
    const api = await mockEditor(page, baseEditor());
    await page.goto("/dashboard/capacitacion/cursos/5");
    await expect(page.getByRole("heading", { name: "Inducción GF" })).toBeVisible();
    const sidebar = page.locator("div.lg\\:w-\\[300px\\]");
    await sidebar.locator("div.group", { hasText: "Bienvenida" }).first().click();
    await sidebar.getByRole("button", { name: "Organigrama" }).click();
    await expect(page.getByRole("heading", { level: 1, name: "Organigrama" })).toBeVisible();
    return api;
  }
  const biblioteca = (page: Page) => page.locator("div.lg\\:w-48");
  const posts = (api: { llamadas: Llamada[] }) =>
    api.llamadas.filter((l) => l.method === "POST" && l.path === "/capacitacion/bloques/");

  test("Verdadero o falso: exige la respuesta correcta y la guarda con la explicación", async ({ page }) => {
    const api = await abrir(page);
    await biblioteca(page).getByRole("button", { name: "Verdadero o falso" }).click();
    const borrador = page.locator("#bloque-draft");
    await borrador.locator(".ProseMirror").click();
    await page.keyboard.type("La sede está en Tuxtla.");
    await borrador.getByRole("button", { name: /Guardar y cerrar/ }).click();
    await expect(page.locator(".swal2-popup")).toContainText("Falta la respuesta correcta");
    await page.getByRole("button", { name: "OK" }).click();
    expect(posts(api)).toHaveLength(0);

    await borrador.getByRole("radio", { name: "Verdadero" }).check();
    await borrador.getByLabel("Explicación (se muestra después de responder)").fill("El corporativo está en Tuxtla.");
    await borrador.getByRole("button", { name: /Guardar y cerrar/ }).click();
    await expect.poll(() => posts(api).length).toBe(1);
    expect(posts(api)[0].body).toMatchObject({
      tipo: 11, texto: "<p>La sede está en Tuxtla.</p>", respuesta_verdadero: true,
      explicacion: "El corporativo está en Tuxtla.",
    });
    // la vista del bloque guardado permite probar la pregunta
    const guardado = page.locator("[id^='bloque-']").filter({ hasText: "La sede está en Tuxtla." }).last();
    await expect(guardado).toContainText("Verdadero o falso");
  });

  test("Solo imagen: muestra la medida recomendada y rechaza un archivo pesado", async ({ page }) => {
    const api = await abrir(page);
    await biblioteca(page).getByRole("button", { name: "Solo imagen" }).click();
    const borrador = page.locator("#bloque-draft");
    await borrador.getByRole("button", { name: "Agregar imagen" }).click();
    await expect(borrador.getByText("Recomendado: 1920 × 1080 px (16:9), JPG, PNG o WebP, máximo 3 MB.")).toBeVisible();
    await borrador.getByRole("button", { name: "Subir archivo" }).click();
    const input = borrador.locator("input[type=file]");
    await expect(input).toHaveAttribute("accept", "image/jpeg,image/png,image/webp");
    await input.setInputFiles({ name: "enorme.png", mimeType: "image/png", buffer: Buffer.alloc(3.5 * 1024 * 1024) });
    await expect(borrador.getByRole("alert")).toContainText("La imagen pesa 3.5 MB y el máximo para «Solo imagen» es 3 MB.");

    await input.setInputFiles({ name: "planta.png", mimeType: "image/png", buffer: PNG_1X1 });
    await expect(borrador.getByRole("alert")).toHaveCount(0);
    await borrador.getByLabel(/Descripción/).first().fill("Planta Tuxtla");
    await borrador.getByRole("button", { name: /Guardar y cerrar/ }).click();
    await expect.poll(() => posts(api).length).toBe(1);
    await sinViolacionesGraves(page);
  });
});
