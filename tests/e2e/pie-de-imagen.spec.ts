import { expect, test, type Page } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import { baseEditor, CORS, mockEditor, type BaseEditor, type Llamada } from "./mock-editor";
import { API_HOST } from "./mock-api";

// Pie de imagen en el contenido de los cursos: toda imagen (bloques
// "Texto con imagen" y las imágenes de tarjetas/paneles/diapositivas) lleva
// descripción obligatoria y, opcionalmente, fuente y fecha. El pie se ve bajo
// la imagen y la descripción es su texto alternativo.

test.skip(({ isMobile }) => !!isMobile, "diseño de escritorio (barra lateral fija)");

const IMG = "https://img.example.test/planta.png";
// PNG de 1×1 para que las imágenes de prueba carguen sin red.
const PNG_1X1 = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=",
  "base64",
);

async function abrir(page: Page, db?: BaseEditor, opts?: { fallar?: (l: Llamada) => boolean }) {
  await page.route("https://img.example.test/**", (r) =>
    r.fulfill({ status: 200, contentType: "image/png", body: PNG_1X1 }),
  );
  const api = await mockEditor(page, db ?? baseEditor(), opts);
  await page.goto("/dashboard/capacitacion/cursos/5");
  await expect(page.getByRole("heading", { name: "Inducción GF" })).toBeVisible();
  const sidebar = page.locator("div.lg\\:w-\\[300px\\]");
  await sidebar.locator("div.group", { hasText: "Bienvenida" }).first().click();
  await sidebar.getByRole("button", { name: "Organigrama" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Organigrama" })).toBeVisible();
  return api;
}

const swal = (page: Page) => page.locator(".swal2-popup");
const posts = (api: { llamadas: Llamada[] }, path: string) =>
  api.llamadas.filter((l) => l.method === "POST" && l.path === path);
const patches = (api: { llamadas: Llamada[] }, path: string) =>
  api.llamadas.filter((l) => l.method === "PATCH" && l.path === path);

async function nuevoBloqueConImagen(page: Page) {
  await page.locator("div.lg\\:w-48").getByRole("button", { name: "Texto con imagen", exact: true }).click();
  const borrador = page.locator("#bloque-draft");
  await borrador.getByRole("button", { name: "Agregar imagen" }).click();
  await borrador.getByPlaceholder("https://…").fill(IMG);
  await borrador.getByPlaceholder("https://…").blur();
  return borrador;
}

test("sin imagen no se piden datos del pie", async ({ page }) => {
  await abrir(page);
  await page.locator("div.lg\\:w-48").getByRole("button", { name: "Texto con imagen", exact: true }).click();
  await expect(page.locator("#bloque-draft").getByRole("group", { name: /Pie de imagen/ })).toHaveCount(0);
});

test("al poner una imagen aparece el pie; sin descripción no se guarda", async ({ page }) => {
  const api = await abrir(page);
  const borrador = await nuevoBloqueConImagen(page);

  const pie = borrador.getByRole("group", { name: "Pie de imagen" });
  await expect(pie).toBeVisible();
  const descripcion = pie.getByRole("textbox", { name: /Descripción/ });
  await expect(descripcion).toHaveAttribute("aria-invalid", "true");
  await expect(pie).toContainText("La descripción del pie de imagen es obligatoria.");

  await borrador.getByRole("button", { name: /Guardar y cerrar/ }).click();
  await expect(swal(page)).toContainText("Falta el pie de imagen");
  await expect(swal(page)).toContainText("escribe al menos la descripción");
  await swal(page).getByRole("button", { name: "OK" }).click();
  expect(posts(api, "/capacitacion/bloques/")).toHaveLength(0);
  await expect(borrador).toBeVisible();
});

test("con descripción, fuente y fecha se guarda y se muestra bajo la imagen", async ({ page }) => {
  const api = await abrir(page);
  const borrador = await nuevoBloqueConImagen(page);
  const pie = borrador.getByRole("group", { name: "Pie de imagen" });
  await pie.getByRole("textbox", { name: /Descripción/ }).fill("Planta Tuxtla, línea de envasado");
  await pie.getByRole("textbox", { name: /Fuente/ }).fill("Archivo GF");
  await pie.getByRole("textbox", { name: /Fecha/ }).fill("Marzo 2024");
  await expect(pie.getByRole("textbox", { name: /Descripción/ })).toHaveAttribute("aria-invalid", "false");
  await borrador.getByRole("button", { name: /Guardar y cerrar/ }).click();

  await expect.poll(() => posts(api, "/capacitacion/bloques/").length).toBe(1);
  expect(posts(api, "/capacitacion/bloques/")[0].body).toMatchObject({
    tipo: 6,
    imagen_url: IMG,
    imagen_descripcion: "Planta Tuxtla, línea de envasado",
    imagen_fuente: "Archivo GF",
    imagen_fecha: "Marzo 2024",
  });

  const figura = page.locator("[id^='bloque-'] figure").first();
  await expect(figura.locator("figcaption")).toHaveText(
    "Planta Tuxtla, línea de envasado · Fuente: Archivo GF · Marzo 2024",
  );
  await expect(figura.getByRole("img", { name: "Planta Tuxtla, línea de envasado" })).toBeVisible();
});

test("solo la descripción es obligatoria: fuente y fecha pueden quedar vacías", async ({ page }) => {
  const api = await abrir(page);
  const borrador = await nuevoBloqueConImagen(page);
  await borrador.getByRole("textbox", { name: /Descripción/ }).fill("Organigrama 2025");
  await borrador.getByRole("button", { name: /Guardar y cerrar/ }).click();
  await expect.poll(() => posts(api, "/capacitacion/bloques/").length).toBe(1);
  expect(posts(api, "/capacitacion/bloques/")[0].body).toMatchObject({
    imagen_descripcion: "Organigrama 2025", imagen_fuente: "", imagen_fecha: "",
  });
  await expect(page.locator("[id^='bloque-'] figcaption").first()).toHaveText("Organigrama 2025");
});

test("al subir un archivo, el pie viaja en el mismo envío", async ({ page }) => {
  const api = await abrir(page);
  await page.locator("div.lg\\:w-48").getByRole("button", { name: "Texto con imagen", exact: true }).click();
  const borrador = page.locator("#bloque-draft");
  await borrador.getByRole("button", { name: "Agregar imagen" }).click();
  await borrador.getByRole("button", { name: "Subir archivo" }).click();
  await borrador.locator("input[type=file]").setInputFiles({ name: "planta.png", mimeType: "image/png", buffer: PNG_1X1 });
  await borrador.getByRole("textbox", { name: /Descripción/ }).fill("Planta Tuxtla");
  await borrador.getByRole("textbox", { name: /Fecha/ }).fill("2023");
  await borrador.getByRole("button", { name: /Guardar y cerrar/ }).click();

  await expect.poll(() => posts(api, "/capacitacion/bloques/").length).toBe(1);
  const raw = (posts(api, "/capacitacion/bloques/")[0].body as { raw: string }).raw;
  expect(raw).toMatch(/name="imagen_archivo"; filename="planta.png"/);
  expect(raw).toMatch(/name="imagen_descripcion"\r?\n\r?\nPlanta Tuxtla/);
  expect(raw).toMatch(/name="imagen_fecha"\r?\n\r?\n2023/);
  await expect(page.locator("[id^='bloque-'] figcaption").first()).toHaveText("Planta Tuxtla · 2023");
});

test("un bloque antiguo con imagen y sin pie pide completarlo antes de guardar", async ({ page }) => {
  const db = baseEditor({
    bloques: [{ id: 970, tema: 501, tipo: 6, orden: 1, texto: "<p>Equipo</p>", imagen_url: IMG }],
  });
  const api = await abrir(page, db);
  const bloque = page.locator("#bloque-970");
  // Sin descripción, el texto alternativo cae al texto del bloque.
  await expect(bloque.getByRole("img", { name: "Equipo" })).toBeVisible();
  await bloque.getByTitle("Editar").click();
  await bloque.getByRole("button", { name: /Guardar y cerrar/ }).click();
  await expect(swal(page)).toContainText("Falta el pie de imagen");
  await swal(page).getByRole("button", { name: "OK" }).click();
  expect(patches(api, "/capacitacion/bloques/970/")).toHaveLength(0);

  await bloque.getByRole("textbox", { name: /Descripción/ }).fill("Equipo de RH");
  await bloque.getByRole("button", { name: /Guardar y cerrar/ }).click();
  await expect.poll(() => patches(api, "/capacitacion/bloques/970/").length).toBe(1);
  expect(patches(api, "/capacitacion/bloques/970/")[0].body).toMatchObject({ imagen_descripcion: "Equipo de RH" });
  await expect(bloque.locator("figcaption")).toHaveText("Equipo de RH");
});

test("si el servidor rechaza el pie, se muestra su mensaje", async ({ page }) => {
  const db = baseEditor({
    bloques: [{ id: 971, tema: 501, tipo: 6, orden: 1, texto: "", imagen_url: IMG, imagen_descripcion: "Vieja" }],
  });
  await abrir(page, db);
  const bloque = page.locator("#bloque-971");
  await bloque.getByTitle("Editar").click();
  // El cliente ya exige la descripción; aquí se simula que el backend rechaza
  // el pie por su cuenta (400 con su mensaje) para comprobar que se muestra.
  await page.route(`${API_HOST}/api/capacitacion/bloques/971/`, (r) =>
    r.request().method() === "PATCH"
      ? r.fulfill({
          status: 400,
          contentType: "application/json",
          headers: CORS,
          body: JSON.stringify({ imagen_descripcion: ["Mensaje del servidor sobre el pie."] }),
        })
      : r.fallback(),
  );
  await bloque.getByRole("textbox", { name: /Descripción/ }).fill("Nueva");
  await bloque.getByRole("button", { name: /Guardar y cerrar/ }).click();
  await expect(swal(page)).toContainText("Mensaje del servidor sobre el pie.");
});

test("tarjetas: la imagen de cada tarjeta lleva su propio pie", async ({ page }) => {
  const db = baseEditor({
    bloques: [{ id: 960, tema: 501, tipo: 7, orden: 1, texto: "" }],
    "bloque-items": [{ id: 3, bloque: 960, orden: 1, titulo: "Visión", texto: "", imagen_url: "", items: [] }],
  });
  const api = await abrir(page, db);
  await page.locator("#bloque-960").getByTitle("Editar").click();
  const hoja = page.getByRole("dialog");
  await expect(hoja.getByRole("group", { name: /Pie de imagen/ })).toHaveCount(0);

  await hoja.getByRole("button", { name: "Agregar imagen" }).click();
  await hoja.getByPlaceholder("https://…").fill(IMG);
  await hoja.getByPlaceholder("https://…").blur();
  const pie = hoja.getByRole("group", { name: "Pie de imagen de tarjeta 1" });
  await expect(pie).toBeVisible();

  // Cerrar sin descripción: avisa y no guarda la tarjeta.
  await hoja.getByRole("button", { name: "Cerrar", exact: true }).last().click();
  await expect(swal(page)).toContainText("Falta el pie de imagen");
  await swal(page).getByRole("button", { name: "OK" }).click();
  expect(patches(api, "/capacitacion/bloque-items/3/")).toHaveLength(0);

  await pie.getByRole("textbox", { name: /Descripción/ }).fill("Oficinas centrales");
  await pie.getByRole("textbox", { name: /Fuente/ }).fill("Comunicación GF");
  // vista previa en vivo con el pie
  await expect(hoja.locator("div.bg-gray-50\\/40 figcaption")).toHaveText(
    "Oficinas centrales · Fuente: Comunicación GF",
  );
  await hoja.getByRole("button", { name: "Cerrar", exact: true }).last().click();
  await expect(hoja).toBeHidden();
  expect(patches(api, "/capacitacion/bloque-items/3/")[0].body).toMatchObject({
    imagen_url: IMG, imagen_descripcion: "Oficinas centrales", imagen_fuente: "Comunicación GF", imagen_fecha: "",
  });
});

test("duplicar un bloque copia también su pie de imagen", async ({ page }) => {
  const db = baseEditor({
    bloques: [{
      id: 972, tema: 501, tipo: 6, orden: 1, texto: "", imagen_url: IMG,
      imagen_descripcion: "Planta", imagen_fuente: "GF", imagen_fecha: "2024",
    }],
  });
  const api = await abrir(page, db);
  await page.locator("#bloque-972").getByTitle("Duplicar").click();
  await expect.poll(() => posts(api, "/capacitacion/bloques/").length).toBe(1);
  expect(posts(api, "/capacitacion/bloques/")[0].body).toMatchObject({
    imagen_url: IMG, imagen_descripcion: "Planta", imagen_fuente: "GF", imagen_fecha: "2024",
  });
});

test("accesibilidad (axe): bloque con imagen en edición y su pie", async ({ page }) => {
  const db = baseEditor({
    bloques: [{ id: 973, tema: 501, tipo: 6, orden: 1, texto: "", imagen_url: IMG, imagen_descripcion: "" }],
  });
  await abrir(page, db);
  await page.locator("#bloque-973").getByTitle("Editar").click();
  await expect(page.locator("#bloque-973").getByRole("group", { name: "Pie de imagen" })).toBeVisible();
  const r = await new AxeBuilder({ page })
    .include("#bloque-973")
    .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"])
    .analyze();
  expect(r.violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.html.slice(0, 160)).join(" , ")}`)).toEqual([]);
});
