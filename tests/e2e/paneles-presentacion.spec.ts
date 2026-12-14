import { expect, test, type Page } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import { curso, mockApi, type Escenario } from "./mock-api";

// Reporte dic 2026, apartado 4 (opción B), en navegador real: presentación
// (flechas, desplazamiento lateral, 16:9, barra) y paneles (pestañas,
// aparición gradual, formato compacto 4:3 con el texto al lado).

const PNG_1X1 = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=",
  "base64",
);
const BLOQUE = {
  variante: "", texto: "", items: null, filas: null, video_url: null, video_stream_url: null, imagen_url: null,
  imagen_archivo: null, embed_url: "", archivos: [], opciones: [],
};
const item = (id: number, titulo: string) => ({
  id, orden: id, titulo, texto: `Texto de ${titulo}`, items: null,
  imagen_url: "https://img.example.test/" + id + ".png", imagen_archivo: null,
  imagen_descripcion: `Foto de ${titulo}`, imagen_fuente: "", imagen_fecha: "",
});
const ITEMS = [item(1, "Misión"), item(2, "Visión"), item(3, "Valores")];

function escenario(): Escenario {
  return {
    superuser: true,
    roles: [],
    cursos: [curso(2, "Curso de Inducción GF")],
    modulos: [{ id: 7, curso: 2, titulo: "Bienvenida", descripcion: "", orden: 1, horas_teoricas: 1, horas_practicas: 0,
      tiene_evaluacion: false, progreso: { completados: 0, total: 2, porcentaje: 0 } }],
    temas: [
      { id: 71, modulo: 7, titulo: "Presentación", tipo_nombre: "Teórico", duracion_estimada: "", orden: 1 },
      { id: 72, modulo: 7, titulo: "Paneles", tipo_nombre: "Teórico", duracion_estimada: "", orden: 2 },
    ],
    bloques: [
      { ...BLOQUE, id: 711, tema: 71, tipo_nombre: "Texto con presentación", tipo_codigo: "texto-presentacion", orden: 1, bloque_items: ITEMS },
      { ...BLOQUE, id: 721, tema: 72, tipo_nombre: "Texto con paneles", tipo_codigo: "texto-paneles", orden: 1, bloque_items: ITEMS },
    ],
  };
}

async function abrir(page: Page, tema: number) {
  await page.route("https://img.example.test/**", (r) => r.fulfill({ status: 200, contentType: "image/png", body: PNG_1X1 }));
  await mockApi(page, escenario());
  await page.goto(`/plataforma/curso/2/tema/${tema}`);
}

async function sinViolacionesGraves(page: Page) {
  const { violations } = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21aa"]).analyze();
  const graves = violations
    .filter((v) => v.impact === "serious" || v.impact === "critical")
    .map((v) => `${v.id} (${v.impact}): ${v.nodes.map((n) => n.html.slice(0, 120)).join(" | ")}`);
  expect(graves, graves.join("\n")).toEqual([]);
}

const sinDesbordeHorizontal = (page: Page) =>
  page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth);

test("Presentación: se desplaza de lado, avanza en orden y la barra crece", async ({ page }) => {
  await abrir(page, 71);
  const presentacion = page.getByRole("region", { name: "Presentación" });
  await expect(presentacion.getByRole("heading", { name: "Misión" })).toBeVisible();
  const marco = presentacion.locator(".aspect-video");
  await expect.poll(async () => {
    const b = await marco.boundingBox();
    return b ? Math.round((b.width / b.height) * 100) / 100 : 0;
  }).toBeCloseTo(16 / 9, 1);
  await expect(presentacion.getByRole("button", { name: "Diapositiva anterior" })).toBeDisabled();

  const pista = marco.locator("> div").first();
  await presentacion.getByRole("button", { name: "Siguiente diapositiva" }).click();
  await expect(presentacion.getByText("Diapositiva 2 de 3")).toBeVisible();
  // desplazamiento lateral: la pista se movió una diapositiva a la izquierda
  await expect(pista).toHaveAttribute("style", /translateX\(-100%\)/);
  expect(await pista.evaluate((el) => getComputedStyle(el).transitionProperty)).toContain("transform");
  await expect(presentacion.getByRole("heading", { name: "Visión" })).toBeVisible();
  await expect(presentacion.getByText("Foto de Visión")).toBeVisible(); // pie de la diapositiva visible

  await presentacion.getByRole("button", { name: "Siguiente diapositiva" }).click();
  await expect(presentacion.getByRole("button", { name: "Siguiente diapositiva" })).toBeDisabled();
  expect(await sinDesbordeHorizontal(page)).toBe(true);
  await sinViolacionesGraves(page);
});

test("Paneles: pestañas en cualquier orden, aparición gradual, imagen 4:3 junto al texto", async ({ page, isMobile }) => {
  await abrir(page, 72);
  const tabs = page.getByRole("tablist", { name: "Paneles" }).getByRole("tab");
  await expect(tabs).toHaveText(["Misión", "Visión", "Valores"]);
  await tabs.nth(2).click();
  await expect(tabs.nth(2)).toHaveAttribute("aria-selected", "true");
  const panel = page.getByRole("tabpanel", { name: "Valores" });
  await expect(panel).toContainText("Texto de Valores");
  // aparición gradual (tw-animate-css: animación "enter" con opacidad)
  expect(await panel.evaluate((el) => getComputedStyle(el).animationName)).not.toBe("none");

  const img = panel.getByRole("img", { name: "Foto de Valores" });
  const marco = panel.locator(".aspect-\\[4\\/3\\]");
  await expect.poll(async () => {
    const b = await marco.boundingBox();
    return b ? Math.round((b.width / b.height) * 100) / 100 : 0;
  }).toBeCloseTo(4 / 3, 1);
  await expect(img).toHaveCSS("object-fit", "contain");
  // escritorio: texto al lado de la imagen; móvil: debajo
  const [bi, bt] = [await marco.boundingBox(), await panel.getByRole("heading", { name: "Valores" }).boundingBox()];
  if (isMobile) expect(bt!.y).toBeGreaterThan(bi!.y + bi!.height - 1);
  else expect(bt!.x).toBeGreaterThan(bi!.x + bi!.width - 1);

  await tabs.nth(2).focus();
  await page.keyboard.press("ArrowRight");
  await expect(tabs.nth(0)).toBeFocused();
  await expect(page.getByRole("tabpanel", { name: "Misión" })).toBeVisible();
  expect(await sinDesbordeHorizontal(page)).toBe(true);
  await sinViolacionesGraves(page);
});
