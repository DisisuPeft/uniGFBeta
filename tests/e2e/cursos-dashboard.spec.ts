import { expect, test, type Locator, type Page } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import { baseEditor, mockEditor, type BaseEditor, type Llamada } from "./mock-editor";

// Sección "Cursos" del dashboard (/dashboard/capacitacion/cursos): lista,
// alta, edición, borrado, búsqueda y paginación, contra el backend simulado
// con estado de mock-editor.ts.
//
// Los tests marcados con bug() documentan DEFECTOS REALES: describen el
// comportamiento correcto y hoy fallan. Con VER_BUGS=1 se ejecutan sin la
// marca para ver el motivo real del fallo.

const URL_CURSOS = "/dashboard/capacitacion/cursos";

function bug(descripcion: string) {
  if (!process.env.VER_BUGS) test.fail(true, descripcion);
  else test.info().annotations.push({ type: "bug", description: descripcion });
}

function curso(id: number, titulo: string, extra: Record<string, unknown> = {}) {
  return { id, titulo, descripcion: `Descripción de ${titulo}`, duracion_horas: "2.00", status: 1, activo: true, ...extra };
}

function catalogo(over: Partial<BaseEditor> = {}): BaseEditor {
  return baseEditor({
    cursos: [
      curso(5, "Inducción GF", { descripcion: "Bienvenida a Grupo Farrera", duracion_horas: "4.00" }),
      curso(6, "Ventas consultivas", { status: 2, duracion_horas: "6.50" }),
      curso(7, "Seguridad industrial", { status: 3, activo: false, descripcion: null }),
    ],
    ...over,
  });
}

async function abrirCursos(page: Page, db?: BaseEditor, opts?: { fallar?: (l: Llamada) => boolean }) {
  const api = await mockEditor(page, db ?? catalogo(), opts);
  await page.goto(URL_CURSOS);
  await expect(page.getByRole("heading", { name: "Cursos de Capacitación" })).toBeVisible();
  return api;
}

const fila = (page: Page, titulo: string): Locator => page.locator("tbody tr", { hasText: titulo });
const swal = (page: Page) => page.locator(".swal2-popup");
// Panel lateral: siempre montado; "abierto" = sin translate-x-full.
const panel = (page: Page) => page.locator("div.max-w-lg.translate-x-0");
const campo = (page: Page, placeholder: string | RegExp) => panel(page).getByPlaceholder(placeholder);
// Interruptor "Activo": único botón type=button dentro del formulario.
const interruptor = (page: Page) => panel(page).locator("#curso-form button[type='button']");
const estadoActivo = (page: Page) => interruptor(page).locator("xpath=following-sibling::span");

/** Botones de ícono de la fila, en orden: [editar, eliminar]. */
function accionesFila(page: Page, titulo: string) {
  const botones = fila(page, titulo).locator("td").last().getByRole("button");
  return { editor: botones.nth(0), editar: botones.nth(1), eliminar: botones.nth(2) };
}

function llamadas(api: { llamadas: Llamada[] }, method: string, path: string) {
  return api.llamadas.filter((l) => l.method === method && l.path === path);
}

test.describe("Lista de cursos", () => {
  test("muestra encabezado, total y una fila por curso con estado, duración y activo", async ({ page }) => {
    await abrirCursos(page);
    await expect(page.getByText("Total cursos").locator("..")).toContainText("3");

    await expect(page.locator("thead")).toContainText("Curso");
    await expect(page.locator("thead")).toContainText("Estado");
    await expect(page.locator("thead")).toContainText("Duración");
    await expect(page.locator("tbody tr")).toHaveCount(3);

    const induccion = fila(page, "Inducción GF");
    await expect(induccion).toContainText("Bienvenida a Grupo Farrera");
    await expect(induccion).toContainText("Borrador");
    await expect(induccion).toContainText("4.00 hrs");
    await expect(induccion).toContainText("Activo");

    await expect(fila(page, "Ventas consultivas")).toContainText("Publicado");
    const seguridad = fila(page, "Seguridad industrial");
    await expect(seguridad).toContainText("Archivado");
    await expect(seguridad).toContainText("Inactivo");
    await expect(seguridad).toContainText("Sin descripción");
  });

  test("estado vacío: mensaje claro cuando no hay cursos", async ({ page }) => {
    await abrirCursos(page, catalogo({ cursos: [] }));
    await expect(page.getByText("No hay cursos registrados")).toBeVisible();
    await expect(page.getByText("Total cursos").locator("..")).toContainText("0");
  });

  test("'Editor' abre el editor del curso", async ({ page }) => {
    await abrirCursos(page);
    await accionesFila(page, "Ventas consultivas").editor.click();
    await expect(page).toHaveURL(/\/dashboard\/capacitacion\/cursos\/6$/);
  });

});

test.describe("Búsqueda", () => {
  test("filtra por título y descripción, sin distinguir mayúsculas", async ({ page }) => {
    const api = await abrirCursos(page, catalogo({
      cursos: [
        curso(5, "Inducción GF"),
        curso(6, "Ventas consultivas"),
        curso(8, "Atención en piso", { descripcion: "Protocolo de VENTAS" }),
      ],
    }));
    await page.getByPlaceholder("Buscar curso…").fill("ventas");
    await expect(page).toHaveURL(/search=ventas/);
    await expect(page.locator("tbody tr")).toHaveCount(2);
    await expect(fila(page, "Ventas consultivas")).toBeVisible();
    await expect(fila(page, "Atención en piso")).toBeVisible();
    await expect(page.getByText("Cursos encontrados").locator("..")).toContainText("2");
    expect(api.llamadas.some((l) => l.method === "GET" && l.path === "/capacitacion/cursos/")).toBe(true);
  });

  test("sin coincidencias muestra un mensaje con lo buscado; borrar la búsqueda restaura la lista", async ({ page }) => {
    await abrirCursos(page);
    const buscador = page.getByPlaceholder("Buscar curso…");
    await buscador.fill("química");
    await expect(page.getByText("Ningún curso coincide con «química»")).toBeVisible();
    await buscador.fill("");
    await expect(page.locator("tbody tr")).toHaveCount(3);
    await expect(page.getByText("Total cursos").locator("..")).toContainText("3");
  });

  test("la búsqueda sobrevive a recargar la página (vive en la URL)", async ({ page }) => {
    await mockEditor(page, catalogo());
    await page.goto(`${URL_CURSOS}?search=Seguridad`);
    await expect(page.locator("tbody tr")).toHaveCount(1);
    await expect(page.getByPlaceholder("Buscar curso…")).toHaveValue("Seguridad");
  });
});

test.describe("Paginación", () => {
  const quince = () =>
    catalogo({ cursos: Array.from({ length: 15 }, (_, i) => curso(100 + i, `Curso ${String(i + 1).padStart(2, "0")}`)) });

  test("con más de 10 cursos, todos son alcanzables página por página", async ({ page }) => {
    const api = await abrirCursos(page, quince());
    await expect(page.getByText("Total cursos").locator("..")).toContainText("15");
    await expect(page.locator("tbody tr")).toHaveCount(10);
    await expect(page.getByText("Página 1 de 2 · 15 registros")).toBeVisible();
    await expect(page.getByRole("button", { name: "Página anterior" })).toBeDisabled();
    await expect(page.getByRole("button", { name: "Página 1" })).toHaveAttribute("aria-current", "page");

    await page.getByRole("button", { name: "Página siguiente" }).click();
    await expect(page).toHaveURL(/page=2/);
    await expect(page.locator("tbody tr")).toHaveCount(5);
    await expect(fila(page, "Curso 15")).toBeVisible();
    await expect(fila(page, "Curso 01")).toHaveCount(0);
    await expect(page.getByRole("button", { name: "Página siguiente" })).toBeDisabled();

    const pedidas = api.llamadas.filter((l) => l.method === "GET" && l.path === "/capacitacion/cursos/");
    expect(pedidas.length).toBeGreaterThanOrEqual(2);
  });

  test("el tamaño de página se pide al servidor (page_size=10)", async ({ page }) => {
    const urls: string[] = [];
    page.on("request", (r) => { if (r.url().includes("/capacitacion/cursos/")) urls.push(r.url()); });
    await abrirCursos(page, quince());
    await page.getByRole("button", { name: "Página 2" }).click();
    await expect(page.locator("tbody tr")).toHaveCount(5);
    expect(urls.some((u) => /page_size=10/.test(u) && /page=2/.test(u))).toBe(true);
  });

  test("buscar vuelve a la página 1", async ({ page }) => {
    await abrirCursos(page, quince());
    await page.getByRole("button", { name: "Página 2" }).click();
    await expect(page).toHaveURL(/page=2/);
    await page.getByPlaceholder("Buscar curso…").fill("Curso 0");
    await expect(page).not.toHaveURL(/page=/);
    await expect(page.locator("tbody tr")).toHaveCount(9);
    await expect(page.getByText(/Página \d de/)).toHaveCount(0);
  });

  test("al borrar el único curso de la última página, vuelve a la página 1", async ({ page }) => {
    const once = catalogo({ cursos: Array.from({ length: 11 }, (_, i) => curso(100 + i, `Curso ${String(i + 1).padStart(2, "0")}`)) });
    await abrirCursos(page, once);
    await page.getByRole("button", { name: "Página 2" }).click();
    await expect(page.locator("tbody tr")).toHaveCount(1);
    await accionesFila(page, "Curso 11").eliminar.click();
    await swal(page).getByRole("button", { name: "Sí, eliminar" }).click();
    await expect(page).not.toHaveURL(/page=/);
    await expect(page.locator("tbody tr")).toHaveCount(10);
    await expect(page.getByText(/Página \d de/)).toHaveCount(0);
  });

  test("un enlace a una página que no existe lleva a la página 1", async ({ page }) => {
    await mockEditor(page, catalogo());
    await page.goto(`${URL_CURSOS}?page=9`);
    await expect(page).not.toHaveURL(/page=/);
    await expect(page.locator("tbody tr")).toHaveCount(3);
  });
});

test.describe("Nuevo curso", () => {
  test("abre el panel vacío y, al guardar, crea el curso y lleva al editor", async ({ page }) => {
    const api = await abrirCursos(page);
    await page.getByRole("button", { name: "Nuevo curso" }).click();
    await expect(panel(page).getByRole("heading", { name: "Nuevo curso" })).toBeVisible();
    await expect(campo(page, /Gestión de Equipos/)).toHaveValue("");
    await expect(estadoActivo(page)).toHaveText("Activo");

    await campo(page, /Gestión de Equipos/).fill("Atención al cliente");
    await campo(page, /Breve descripción/).fill("Protocolos de servicio");
    await panel(page).locator('input[type="number"]').fill("3.5");
    await panel(page).locator("select").selectOption({ label: "Publicado" });
    await panel(page).getByRole("button", { name: "Guardar" }).click();

    await expect(page).toHaveURL(/\/dashboard\/capacitacion\/cursos\/\d+$/);
    expect(llamadas(api, "POST", "/capacitacion/cursos/")[0].body).toEqual({
      titulo: "Atención al cliente", descripcion: "Protocolos de servicio", duracion_horas: "3.5", status: 2, activo: true,
    });
    await expect(page.getByRole("heading", { name: "Atención al cliente" })).toBeVisible();
  });

  test("el título es obligatorio: sin él no se envía nada", async ({ page }) => {
    const api = await abrirCursos(page);
    await page.getByRole("button", { name: "Nuevo curso" }).click();
    await panel(page).getByRole("button", { name: "Guardar" }).click();
    const valido = await campo(page, /Gestión de Equipos/).evaluate((el: HTMLInputElement) => el.checkValidity());
    expect(valido).toBe(false);
    expect(llamadas(api, "POST", "/capacitacion/cursos/")).toHaveLength(0);
  });

  test("un título de solo espacios no se acepta", async ({ page }) => {
    bug("required de HTML acepta '   ': se crea un curso con título en blanco.");
    const api = await abrirCursos(page);
    await page.getByRole("button", { name: "Nuevo curso" }).click();
    await campo(page, /Gestión de Equipos/).fill("   ");
    await panel(page).getByRole("button", { name: "Guardar" }).click();
    await page.waitForTimeout(500);
    expect(llamadas(api, "POST", "/capacitacion/cursos/")).toHaveLength(0);
  });

  test("'Cancelar' cierra y la siguiente apertura empieza vacía", async ({ page }) => {
    await abrirCursos(page);
    await page.getByRole("button", { name: "Nuevo curso" }).click();
    await campo(page, /Gestión de Equipos/).fill("Borrador sin guardar");
    await panel(page).getByRole("button", { name: "Cancelar" }).click();
    await expect(panel(page)).toHaveCount(0);
    await page.getByRole("button", { name: "Nuevo curso" }).click();
    await expect(campo(page, /Gestión de Equipos/)).toHaveValue("");
  });

  test("si el servidor falla, avisa y el panel conserva lo escrito", async ({ page }) => {
    await abrirCursos(page, undefined, { fallar: (l) => l.method === "POST" && l.path === "/capacitacion/cursos/" });
    await page.getByRole("button", { name: "Nuevo curso" }).click();
    await campo(page, /Gestión de Equipos/).fill("Curso con error");
    await panel(page).getByRole("button", { name: "Guardar" }).click();
    await expect(swal(page)).toContainText("No se pudo guardar.");
    await swal(page).getByRole("button", { name: "OK" }).click();
    await expect(campo(page, /Gestión de Equipos/)).toHaveValue("Curso con error");
    await expect(page).toHaveURL(/\/cursos$/);
  });
});

test.describe("Editar curso", () => {
  test("el panel se abre con los datos del curso y guarda los cambios", async ({ page }) => {
    const api = await abrirCursos(page);
    await accionesFila(page, "Ventas consultivas").editar.click();
    await expect(panel(page).getByRole("heading", { name: "Editar curso" })).toBeVisible();
    await expect(campo(page, /Gestión de Equipos/)).toHaveValue("Ventas consultivas");
    await expect(panel(page).locator('input[type="number"]')).toHaveValue("6.50");
    await expect(panel(page).locator("select")).toHaveValue("2");

    await campo(page, /Gestión de Equipos/).fill("Ventas consultivas B2B");
    await interruptor(page).click();
    await expect(estadoActivo(page)).toHaveText("Inactivo");
    await panel(page).getByRole("button", { name: "Guardar" }).click();

    await expect(swal(page)).toContainText("Curso actualizado");
    await expect(panel(page)).toHaveCount(0);
    expect(llamadas(api, "PATCH", "/capacitacion/cursos/6/")[0].body).toMatchObject({
      titulo: "Ventas consultivas B2B", activo: false, status: 2,
    });
    await expect(fila(page, "Ventas consultivas B2B")).toContainText("Inactivo");
  });

  test("el interruptor 'Activo' anuncia su estado a lectores de pantalla", async ({ page }) => {
    bug("El interruptor es un <button> solo con un círculo: sin nombre, sin role=switch ni aria-checked.");
    await abrirCursos(page);
    await accionesFila(page, "Inducción GF").editar.click();
    await expect(panel(page).getByRole("switch", { name: /activo/i })).toHaveAttribute("aria-checked", "true", { timeout: 2000 });
  });
});

test.describe("Eliminar curso", () => {
  test("pide confirmación con el nombre; 'Cancelar' no borra y 'Sí, eliminar' sí", async ({ page }) => {
    const api = await abrirCursos(page);
    await accionesFila(page, "Seguridad industrial").eliminar.click();
    await expect(swal(page)).toContainText('"Seguridad industrial" será eliminado.');
    await swal(page).getByRole("button", { name: "Cancelar" }).click();
    expect(llamadas(api, "DELETE", "/capacitacion/cursos/7/")).toHaveLength(0);

    await accionesFila(page, "Seguridad industrial").eliminar.click();
    await swal(page).getByRole("button", { name: "Sí, eliminar" }).click();
    await expect(swal(page)).toContainText("Eliminado");
    await expect(fila(page, "Seguridad industrial")).toHaveCount(0);
    await expect(page.getByText("Total cursos").locator("..")).toContainText("2");
  });

  test("si el servidor falla, avisa y el curso sigue en la lista", async ({ page }) => {
    await abrirCursos(page, undefined, { fallar: (l) => l.method === "DELETE" });
    await accionesFila(page, "Seguridad industrial").eliminar.click();
    await swal(page).getByRole("button", { name: "Sí, eliminar" }).click();
    await expect(swal(page)).toContainText("No se pudo eliminar.");
    await swal(page).getByRole("button", { name: "OK" }).click();
    await expect(fila(page, "Seguridad industrial")).toBeVisible();
  });
});

test.describe("Panel lateral (teclado y lectores de pantalla)", () => {
  test("cerrado, sus campos no reciben el foco con Tab ni se leen", async ({ page }) => {
    await abrirCursos(page);
    await page.getByPlaceholder("Buscar curso…").focus();
    for (let i = 0; i < 30; i++) {
      await page.keyboard.press("Tab");
      const enPanel = await page.evaluate(() => !!document.activeElement?.closest("div.max-w-lg.translate-x-full"));
      expect(enPanel, `Tab n.º ${i + 1} cayó en el panel cerrado`).toBe(false);
    }
    await expect(page.getByRole("dialog")).toHaveCount(0);
    // fuera del árbol de accesibilidad: el único cuadro de texto es el buscador
    await expect(page.getByRole("textbox")).toHaveCount(1);
  });

  test("abierto, se anuncia como diálogo con su título y se cierra con Escape", async ({ page }) => {
    await abrirCursos(page);
    await page.getByRole("button", { name: "Nuevo curso" }).click();
    const dialogo = page.getByRole("dialog", { name: "Nuevo curso" });
    await expect(dialogo).toBeVisible();
    await expect(dialogo).toHaveAttribute("aria-modal", "true");
    await page.keyboard.press("Escape");
    await expect(panel(page)).toHaveCount(0);
    await expect(page.getByRole("dialog")).toHaveCount(0);
  });

  test("al abrir, el foco va al primer campo; al cerrar, vuelve al botón que lo abrió", async ({ page }) => {
    await abrirCursos(page);
    const nuevo = page.getByRole("button", { name: "Nuevo curso" });
    await nuevo.click();
    await expect(campo(page, /Gestión de Equipos/)).toBeFocused();
    await page.keyboard.press("Escape");
    await expect(nuevo).toBeFocused();

    const editar = accionesFila(page, "Ventas consultivas").editar;
    await editar.click();
    await expect(campo(page, /Gestión de Equipos/)).toBeFocused();
    await panel(page).getByRole("button", { name: "Cancelar" }).click();
    await expect(editar).toBeFocused();
  });

  test("escribir no mueve el foco (el panel no se re-inicializa en cada tecla)", async ({ page }) => {
    await abrirCursos(page);
    await page.getByRole("button", { name: "Nuevo curso" }).click();
    const descripcion = campo(page, /Breve descripción/);
    await descripcion.click();
    await page.keyboard.type("Texto largo escrito tecla a tecla");
    await expect(descripcion).toBeFocused();
    await expect(descripcion).toHaveValue("Texto largo escrito tecla a tecla");
  });

  test("Tab y Shift+Tab no se salen del panel abierto", async ({ page }) => {
    await abrirCursos(page);
    await page.getByRole("button", { name: "Nuevo curso" }).click();
    await expect(campo(page, /Gestión de Equipos/)).toBeFocused();
    for (let i = 0; i < 12; i++) {
      await page.keyboard.press("Tab");
      expect(await page.evaluate(() => !!document.activeElement?.closest('[role="dialog"]'))).toBe(true);
    }
    for (let i = 0; i < 12; i++) {
      await page.keyboard.press("Shift+Tab");
      expect(await page.evaluate(() => !!document.activeElement?.closest('[role="dialog"]'))).toBe(true);
    }
  });

  test("la X de cerrar tiene nombre", async ({ page }) => {
    await abrirCursos(page);
    await page.getByRole("button", { name: "Nuevo curso" }).click();
    await panel(page).getByRole("button", { name: "Cerrar" }).click();
    await expect(panel(page)).toHaveCount(0);
  });

  test("Escape en un aviso de error no cierra el panel (no se pierde lo escrito)", async ({ page }) => {
    await abrirCursos(page, undefined, { fallar: (l) => l.method === "POST" && l.path === "/capacitacion/cursos/" });
    await page.getByRole("button", { name: "Nuevo curso" }).click();
    await campo(page, /Gestión de Equipos/).fill("Curso con error");
    await panel(page).getByRole("button", { name: "Guardar" }).click();
    await expect(swal(page)).toContainText("No se pudo guardar.");
    await page.keyboard.press("Escape");
    await expect(swal(page)).toHaveCount(0);
    await expect(campo(page, /Gestión de Equipos/)).toHaveValue("Curso con error");
  });
});

test.describe("Accesibilidad (axe · WCAG 2.1 AA)", () => {
  async function auditar(page: Page) {
    const r = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"]).analyze();
    return r.violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(" ")).join(" , ")}`);
  }

  test("lista de cursos", async ({ page }) => {
    bug("Buscador sin etiqueta, campos del panel sin label asociado y contraste.");
    await abrirCursos(page);
    const v = await auditar(page);
    test.info().annotations.push({ type: "axe", description: v.join(" | ") });
    expect(v).toEqual([]);
  });

  test("panel de nuevo curso abierto", async ({ page }) => {
    bug("Campos del formulario sin label asociado e interruptor sin nombre.");
    await abrirCursos(page);
    await page.getByRole("button", { name: "Nuevo curso" }).click();
    await expect(panel(page)).toBeVisible();
    const v = await auditar(page);
    test.info().annotations.push({ type: "axe", description: v.join(" | ") });
    expect(v).toEqual([]);
  });

  test("los botones de editar y eliminar de cada fila tienen nombre", async ({ page }) => {
    await abrirCursos(page);
    const { editar, eliminar } = accionesFila(page, "Inducción GF");
    await expect(editar).toHaveAccessibleName(/editar/i, { timeout: 2000 });
    await expect(eliminar).toHaveAccessibleName(/eliminar/i, { timeout: 2000 });
  });
});

test.describe("Móvil", () => {
  test.skip(({ isMobile }) => !isMobile, "solo en el proyecto móvil");

  test("la página no se desborda horizontalmente; la tabla se desplaza dentro de su caja", async ({ page }) => {
    await abrirCursos(page);
    const desborde = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    expect(desborde).toBeLessThanOrEqual(0);
    await expect(page.getByRole("button", { name: "Nuevo curso" })).toBeInViewport();
  });

  test("el panel ocupa la pantalla y permite crear un curso", async ({ page }) => {
    const api = await abrirCursos(page);
    await page.getByRole("button", { name: "Nuevo curso" }).click();
    const caja = await panel(page).boundingBox();
    const ancho = page.viewportSize()!.width;
    expect(Math.round(caja!.width)).toBe(ancho);
    await campo(page, /Gestión de Equipos/).fill("Curso móvil");
    await panel(page).getByRole("button", { name: "Guardar" }).click();
    await expect(page).toHaveURL(/\/cursos\/\d+$/);
    expect(llamadas(api, "POST", "/capacitacion/cursos/")).toHaveLength(1);
  });
});
