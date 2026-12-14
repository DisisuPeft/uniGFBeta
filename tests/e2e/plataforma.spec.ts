import { expect, test, type Page } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import { curso, mockApi, type Escenario } from "./mock-api";

// Escenario base: el programa con competencia ligada (el único que se veía,
// reporte R12) y un programa nuevo con un tema de texto y uno de video.
function escenario(over: Partial<Escenario> = {}): Escenario {
  return {
    roles: ["Colaborador"],
    cursos: [
      curso(1, "Análisis de Datos", { inscrito: true, progreso: { completados: 1, total: 3, porcentaje: 33 } }),
      curso(2, "Curso de Inducción GF"),
    ],
    inscripciones: [
      { id: 1, curso: 1, curso_titulo: "Análisis de Datos", inscrito_at: "2026-12-01T00:00:00Z", completado_at: null, activo: true },
    ],
    modulos: [
      { id: 7, curso: 2, titulo: "Bienvenida", descripcion: "", orden: 1, horas_teoricas: 1, horas_practicas: 0,
        tiene_evaluacion: false, progreso: { completados: 0, total: 2, porcentaje: 0 } },
    ],
    temas: [
      { id: 71, modulo: 7, titulo: "Quiénes somos", tipo_nombre: "Teórico", duracion_estimada: "10 min", orden: 1 },
      { id: 72, modulo: 7, titulo: "Mensaje del director", tipo_nombre: "Práctico", duracion_estimada: "5 min", orden: 2 },
    ],
    bloques: [
      { id: 701, tema: 71, tipo_nombre: "Texto", tipo_codigo: "texto", orden: 1, variante: "",
        texto: "<p>Somos Grupo Farrera.</p><p>Nuestra misión es formar talento.</p><ol><li>Servicio</li><li>Integridad</li></ol>",
        items: null, filas: null, video_url: null, video_stream_url: null, imagen_url: null, imagen_archivo: null, embed_url: "", bloque_items: [], archivos: [], opciones: [] },
      { id: 702, tema: 72, tipo_nombre: "Video", tipo_codigo: "video", orden: 1, variante: "", texto: "",
        items: null, filas: null, video_url: "", video_stream_url: "http://api.e2e.test/api/capacitacion/stream/702/",
        imagen_url: null, imagen_archivo: null, embed_url: "", bloque_items: [], archivos: [], opciones: [] },
    ],
    ...over,
  };
}

// `networkidle` nunca llega con el servidor de desarrollo (HMR); se espera a
// que el contenido real del escenario esté en pantalla.
async function esperarContenido(page: Page) {
  await expect(page.getByText(/Curso de Inducción GF|Somos Grupo Farrera/).first()).toBeVisible();
}

async function abrirPlataforma(page: Page, e: Escenario) {
  const api = await mockApi(page, e);
  await page.goto("/plataforma");
  return api;
}

test.describe("Acceso a la Vista de plataforma por rol", () => {
  test("un Administrador (sin otro rol) puede abrir la Vista de plataforma", async ({ page }) => {
    await abrirPlataforma(page, escenario({ roles: ["Administrador"] }));
    await expect(page.getByText("Curso de Inducción GF")).toBeVisible();
    expect(page.url()).not.toContain("/unauthorized");
  });

  test("el superusuario abre la Vista de plataforma", async ({ page }) => {
    await abrirPlataforma(page, escenario({ superuser: true, roles: [] }));
    await expect(page.getByText("Curso de Inducción GF")).toBeVisible();
  });
});

test.describe("R12 · revisar la maquetación de un programa nuevo", () => {
  test("Administrador+Colaborador: de la lista al tema sin inscribirse", async ({ page }) => {
    const api = await abrirPlataforma(page, escenario({ roles: ["Administrador", "Colaborador"] }));

    await expect(page.getByText("Análisis de Datos")).toBeVisible();
    await expect(page.getByText("Curso de Inducción GF")).toBeVisible();

    await page.getByRole("link", { name: "Revisar" }).click();
    await expect(page).toHaveURL(/\/plataforma\/curso\/2$/);
    await page.getByRole("button", { name: "Revisar curso" }).click();
    await expect(page).toHaveURL(/\/plataforma\/curso\/2\/tema\/71$/);
    await expect(page.getByText("Somos Grupo Farrera.")).toBeVisible();

    expect(api.llamadas.filter((l) => l.method === "POST" && l.path === "/capacitacion/mis-inscripciones/")).toHaveLength(0);
  });

  test("los temas del programa se abren desde el temario", async ({ page }) => {
    await mockApi(page, escenario({ superuser: true, roles: [] }));
    await page.goto("/plataforma/curso/2");
    await page.getByRole("link", { name: /Mensaje del director/ }).click();
    await expect(page).toHaveURL(/\/tema\/72$/);
  });
});

test.describe("R01 · el texto se ve con sus párrafos (navegador real)", () => {
  test("cada párrafo ocupa su propia línea y la lista numerada se numera", async ({ page }) => {
    await mockApi(page, escenario({ superuser: true, roles: [] }));
    await page.goto("/plataforma/curso/2/tema/71");
    const p1 = page.getByText("Somos Grupo Farrera.");
    const p2 = page.getByText("Nuestra misión es formar talento.");
    await expect(p1).toBeVisible();
    await expect(p2).toBeVisible();
    // La página puede volver a renderizar justo después de mostrarse
    // (boundingBox() devolvería null): se mide con reintento.
    await expect
      .poll(async () => {
        const [b1, b2] = [await p1.boundingBox(), await p2.boundingBox()];
        return !!b1 && !!b2 && b2.y > b1.y + b1.height - 1;
      })
      .toBe(true);

    const lista = page.locator("ol").filter({ hasText: "Servicio" });
    await expect(lista).toBeVisible();
    expect(await lista.evaluate((el) => getComputedStyle(el).listStyleType)).toBe("decimal");
  });
});

test.describe("R09 · video subido en la plataforma", () => {
  test("el MP4 aparece con controles de reproducción", async ({ page }) => {
    await mockApi(page, escenario({ superuser: true, roles: [] }));
    await page.goto("/plataforma/curso/2/tema/72");
    const video = page.locator("video");
    await expect(video).toBeVisible();
    await expect(video).toHaveAttribute("controls", "");
    await expect(video).toHaveAttribute("src", "http://api.e2e.test/api/capacitacion/stream/702/");
  });
});

test.describe("Experiencia del colaborador", () => {
  test("si la inscripción falla, el usuario recibe un aviso", async ({ page }) => {
    await abrirPlataforma(page, escenario());
    await page.getByRole("button", { name: "Inscribirme en Curso de Inducción GF" }).click();
    const aviso = page.getByRole("dialog");
    await expect(aviso).toContainText("No se pudo inscribir");
    await expect(aviso).toContainText("No hay un periodo abierto para este curso.");
    await page.getByRole("button", { name: "OK" }).click();
    await expect(aviso).toBeHidden();
    await expect(page).toHaveURL(/\/plataforma$/);
  });

  test("el filtro 'En progreso' muestra el curso iniciado", async ({ page }) => {
    await abrirPlataforma(page, escenario());
    await page.getByRole("combobox").selectOption("in_progress");
    await expect(page.getByText("Análisis de Datos")).toBeVisible();
    await expect(page.getByText("Curso de Inducción GF")).toBeHidden();
  });
});

test.describe("Accesibilidad (axe, WCAG 2.1 AA)", () => {
  for (const [nombre, ruta] of [
    ["lista de cursos", "/plataforma"],
    ["página del curso", "/plataforma/curso/2"],
    ["tema con texto", "/plataforma/curso/2/tema/71"],
  ] as const) {
    test(`${nombre}: sin violaciones graves`, async ({ page }) => {
      await mockApi(page, escenario({ superuser: true, roles: [] }));
      await page.goto(ruta);
      await esperarContenido(page);
      const { violations } = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21aa"]).analyze();
      const graves = violations
        .filter((v) => v.impact === "serious" || v.impact === "critical")
        .map((v) => `${v.id} (${v.impact}): ${v.nodes.map((n) => n.html.slice(0, 120)).join(" | ")}`);
      expect(graves, graves.join("\n")).toEqual([]);
    });
  }
});

test.describe("Accesibilidad · vista del colaborador (temas bloqueados, inscripción)", () => {
  for (const [nombre, ruta] of [
    ["lista de cursos", "/plataforma"],
    ["página del curso sin inscripción", "/plataforma/curso/2"],
  ] as const) {
    test(`${nombre}: sin violaciones graves`, async ({ page }) => {
      await mockApi(page, escenario());
      await page.goto(ruta);
      await esperarContenido(page);
      const { violations } = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21aa"]).analyze();
      const graves = violations
        .filter((v) => v.impact === "serious" || v.impact === "critical")
        .map((v) => `${v.id} (${v.impact}): ${v.nodes.map((n) => n.html.slice(0, 120)).join(" | ")}`);
      expect(graves, graves.join("\n")).toEqual([]);
    });
  }

  test("el selector de vista y el filtro se operan con teclado", async ({ page, isMobile }) => {
    test.skip(isMobile, "el selector de vista solo existe en escritorio");
    await mockApi(page, escenario());
    await page.goto("/plataforma");
    await esperarContenido(page);
    await page.getByRole("button", { name: "Vista en lista" }).focus();
    await page.keyboard.press("Enter");
    await expect(page.getByRole("button", { name: "Vista en lista" })).toHaveAttribute("aria-pressed", "true");
    await page.getByRole("combobox", { name: "Filtrar por estado" }).selectOption("not_started");
    await expect(page.getByText("Curso de Inducción GF")).toBeVisible();
    await expect(page.getByText("Análisis de Datos")).toBeHidden();
  });
});

test.describe("Diseño responsivo", () => {
  for (const ruta of ["/plataforma", "/plataforma/curso/2", "/plataforma/curso/2/tema/71"]) {
    test(`${ruta}: sin desplazamiento horizontal`, async ({ page }) => {
      await mockApi(page, escenario({ superuser: true, roles: [] }));
      await page.goto(ruta);
      await esperarContenido(page);
      const desborde = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
      expect(desborde).toBeLessThanOrEqual(0);
    });
  }
});
