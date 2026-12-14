import { expect, test, type Page } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import { baseEditor, mockEditor, type BaseEditor, type Llamada } from "./mock-editor";

// Reporte de áreas de mejora (dic 2026), en navegador real:
// R07 segunda imagen en la tarjeta (se voltea), R08 alineación centrada y
// justificada, R11 texto en el bloque "Texto con video".

test.skip(({ isMobile }) => !!isMobile, "diseño de escritorio (barra lateral fija)");

const PNG_1X1 = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=",
  "base64",
);

async function abrir(page: Page, db?: BaseEditor) {
  await page.route("https://img.example.test/**", (r) =>
    r.fulfill({ status: 200, contentType: "image/png", body: PNG_1X1 }),
  );
  const api = await mockEditor(page, db ?? baseEditor());
  await page.goto("/dashboard/capacitacion/cursos/5");
  await expect(page.getByRole("heading", { name: "Inducción GF" })).toBeVisible();
  const sidebar = page.locator("div.lg\\:w-\\[300px\\]");
  await sidebar.locator("div.group", { hasText: "Bienvenida" }).first().click();
  await sidebar.getByRole("button", { name: "Organigrama" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Organigrama" })).toBeVisible();
  return api;
}

const biblioteca = (page: Page) => page.locator("div.lg\\:w-48");
const posts = (api: { llamadas: Llamada[] }, path: string) =>
  api.llamadas.filter((l) => l.method === "POST" && l.path === path);
const patches = (api: { llamadas: Llamada[] }, path: string) =>
  api.llamadas.filter((l) => l.method === "PATCH" && l.path === path);
const alineacion = (page: Page, selector: string) =>
  page.locator(selector).first().evaluate((el) => getComputedStyle(el).textAlign);

test.describe("R08 · alineación", () => {
  test("centrar y justificar se guardan y se ven alineados", async ({ page }) => {
    const api = await abrir(page);
    await biblioteca(page).getByRole("button", { name: "Texto", exact: true }).click();
    const borrador = page.locator("#bloque-draft");
    await borrador.locator(".ProseMirror").click();
    await page.keyboard.type("Bienvenida");
    await borrador.getByRole("button", { name: "Centrar" }).click();
    await expect(borrador.getByRole("button", { name: "Centrar" })).toHaveAttribute("aria-pressed", "true");
    await page.keyboard.press("Enter");
    await page.keyboard.type("Cuerpo del texto");
    await borrador.getByRole("button", { name: "Justificar" }).click();
    // en el editor ya se ve alineado
    expect(await alineacion(page, "#bloque-draft .ProseMirror p.text-center")).toBe("center");
    await borrador.getByRole("button", { name: /Guardar y cerrar/ }).click();

    await expect.poll(() => posts(api, "/capacitacion/bloques/").length).toBe(1);
    expect((posts(api, "/capacitacion/bloques/")[0].body as { texto: string }).texto).toBe(
      '<p class="text-center">Bienvenida</p><p class="text-justify">Cuerpo del texto</p>',
    );
    // vista del bloque guardado (la misma que ve el colaborador)
    await expect(page.locator("[id^='bloque-'] p.text-center")).toHaveText("Bienvenida");
    expect(await alineacion(page, "[id^='bloque-'] p.text-center")).toBe("center");
    expect(await alineacion(page, "[id^='bloque-'] p.text-justify")).toBe("justify");
  });
});

test.describe("R11 · Texto con video", () => {
  test("el bloque tiene campo de texto con formato y se guarda junto al video", async ({ page }) => {
    const api = await abrir(page);
    await biblioteca(page).getByRole("button", { name: "Texto con video", exact: true }).click();
    const borrador = page.locator("#bloque-draft");
    const texto = borrador.getByRole("textbox", { name: "Escribe un texto para acompañar el video" });
    await expect(texto).toBeVisible();
    await texto.click();
    await page.keyboard.type("Mira el video");
    await borrador.getByRole("button", { name: "Centrar" }).click();
    await borrador.getByRole("button", { name: /Guardar y cerrar/ }).click();

    await expect.poll(() => posts(api, "/capacitacion/bloques/").length).toBe(1);
    expect(posts(api, "/capacitacion/bloques/")[0].body).toMatchObject({
      tipo: 10, texto: '<p class="text-center">Mira el video</p>',
    });
    await expect(page.locator("[id^='bloque-'] p.text-center")).toHaveText("Mira el video");
  });
});

test.describe("R07 · segunda imagen de la tarjeta", () => {
  const conTarjeta = () =>
    baseEditor({
      bloques: [{ id: 960, tema: 501, tipo: 7, orden: 1, texto: "" }],
      "bloque-items": [{
        id: 3, bloque: 960, orden: 1, titulo: "Misión", texto: "Servir con calidad",
        imagen_url: "https://img.example.test/frente.png", imagen_descripcion: "Oficinas", items: [],
      }],
    });

  test("agregar la segunda imagen con su pie; la vista previa se voltea", async ({ page }) => {
    const api = await abrir(page, conTarjeta());
    await page.locator("#bloque-960").getByTitle("Editar").click();
    const hoja = page.getByRole("dialog");

    await hoja.getByRole("button", { name: "Agregar segunda imagen" }).click();
    await hoja.getByPlaceholder("https://…").last().fill("https://img.example.test/reverso.png");
    await hoja.getByPlaceholder("https://…").last().blur();
    const pie = hoja.getByRole("group", { name: "Pie de segunda imagen de tarjeta 1" });
    await pie.getByRole("textbox", { name: /Descripción/ }).fill("Equipo en planta");
    await pie.getByRole("textbox", { name: /Fecha/ }).fill("2024");

    // vista previa en vivo: la tarjeta ya se puede voltear
    const vista = hoja.locator("div.bg-gray-50\\/40");
    // el nombre del botón es el de la cara visible: cambia al voltear
    const tarjeta = vista.locator("button[aria-pressed]");
    await expect(tarjeta).toHaveAccessibleName(/Misión/);
    await expect(tarjeta).toHaveAttribute("aria-pressed", "false");
    await expect(vista.getByText("Oficinas", { exact: true })).toBeVisible();
    await tarjeta.click();
    await expect(tarjeta).toHaveAttribute("aria-pressed", "true");
    await expect(tarjeta).toHaveAccessibleName(/Servir con calidad/);
    await expect(vista.getByRole("img", { name: "Equipo en planta" })).toBeVisible();
    await expect(vista.getByText("Equipo en planta · 2024")).toBeVisible();

    await hoja.getByRole("button", { name: "Cerrar", exact: true }).last().click();
    await expect(hoja).toBeHidden();
    expect(patches(api, "/capacitacion/bloque-items/3/")[0].body).toMatchObject({
      imagen_url: "https://img.example.test/frente.png",
      imagen_reverso_url: "https://img.example.test/reverso.png",
      imagen_reverso_descripcion: "Equipo en planta",
      imagen_reverso_fecha: "2024",
    });
  });

  test("sin pie de la segunda imagen no se guarda la tarjeta", async ({ page }) => {
    const api = await abrir(page, conTarjeta());
    await page.locator("#bloque-960").getByTitle("Editar").click();
    const hoja = page.getByRole("dialog");
    await hoja.getByRole("button", { name: "Agregar segunda imagen" }).click();
    await hoja.getByPlaceholder("https://…").last().fill("https://img.example.test/reverso.png");
    await hoja.getByPlaceholder("https://…").last().blur();
    await hoja.getByRole("button", { name: "Cerrar", exact: true }).last().click();
    await expect(page.locator(".swal2-popup")).toContainText("Falta el pie de la segunda imagen");
    expect(patches(api, "/capacitacion/bloque-items/3/")).toHaveLength(0);
  });

  test("accesibilidad (axe) de la tarjeta que se voltea, por ambas caras", async ({ page }) => {
    const db = conTarjeta();
    Object.assign(db["bloque-items"][0], {
      imagen_reverso_url: "https://img.example.test/reverso.png", imagen_reverso_descripcion: "Equipo",
    });
    await abrir(page, db);
    await page.locator("#bloque-960").getByTitle("Editar").click();
    const vista = page.getByRole("dialog").locator("div.bg-gray-50\\/40");
    const auditar = async () =>
      (await new AxeBuilder({ page }).include("[role=dialog] div.bg-gray-50\\/40")
        .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"]).analyze())
        .violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.html.slice(0, 120)).join(" , ")}`);
    await expect(vista.getByRole("button", { name: /Misión/ })).toBeVisible();
    expect(await auditar()).toEqual([]);
    await vista.getByRole("button", { name: /Misión/ }).click();
    expect(await auditar()).toEqual([]);
  });
});
