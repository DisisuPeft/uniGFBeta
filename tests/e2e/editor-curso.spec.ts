import { expect, test, type Locator, type Page } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import { baseEditor, mockEditor, type BaseEditor, type Llamada } from "./mock-editor";

// Editor de cursos del dashboard (/dashboard/capacitacion/cursos/[id]),
// componente por componente, en navegador real contra un backend simulado
// con estado (mock-editor.ts).
//
// Incluye regresiones de los defectos encontrados y corregidos en dic 2026
// (selección huérfana, reordenamiento con error, título vacío, evaluación del
// módulo, aviso de guardado, diálogos en español y accesibilidad).

const URL_EDITOR = "/dashboard/capacitacion/cursos/5";

async function abrirEditor(page: Page, db?: BaseEditor, opts?: { fallar?: (l: Llamada) => boolean }) {
  const api = await mockEditor(page, db ?? baseEditor(), opts);
  await page.goto(URL_EDITOR);
  await expect(page.getByRole("heading", { name: "Inducción GF" })).toBeVisible();
  return api;
}

function sidebar(page: Page): Locator {
  return page.locator("div.lg\\:w-\\[300px\\]");
}

function filaModulo(page: Page, titulo: string): Locator {
  return sidebar(page).locator("div.group", { hasText: titulo }).first();
}

async function accionModulo(page: Page, titulo: string, accion: "Renombrar" | "Eliminar" | "Subir" | "Bajar") {
  const fila = filaModulo(page, titulo);
  await fila.hover();
  await fila.getByTitle(accion).click();
}

async function abrirLeccion(page: Page, modulo: string, leccion: string) {
  await filaModulo(page, modulo).click();
  await sidebar(page).getByRole("button", { name: leccion }).click();
  await expect(page.getByRole("heading", { level: 1, name: leccion })).toBeVisible();
}

const panelPropiedades = (page: Page) => page.locator("div.xl\\:w-\\[280px\\]");
const lienzo = (page: Page) => page.locator("div.flex-1.min-w-0.w-full");
const swal = (page: Page) => page.locator(".swal2-popup");

function patches(api: { llamadas: Llamada[] }, path: string) {
  return api.llamadas.filter((l) => l.method === "PATCH" && l.path === path);
}
function posts(api: { llamadas: Llamada[] }, path: string) {
  return api.llamadas.filter((l) => l.method === "POST" && l.path === path);
}

test.describe("Barra superior y configuración del curso", () => {
  test.skip(({ isMobile }) => !!isMobile, "diseño de escritorio (barra lateral fija)");

  test("muestra título y estado; la flecha vuelve a la lista de cursos", async ({ page }) => {
    await abrirEditor(page);
    const barra = page.locator("div.bg-\\[\\#1A1D23\\]");
    await expect(barra.getByText("Inducción GF")).toBeVisible();
    await expect(barra.getByText("Borrador")).toBeVisible();
    await barra.getByTitle("Volver a cursos").click();
    await expect(page).toHaveURL(/\/dashboard\/capacitacion\/cursos$/);
  });

  test("'Configurar' edita título y estado, y la barra refleja lo guardado", async ({ page }) => {
    const api = await abrirEditor(page);
    await page.getByRole("button", { name: "Configurar" }).click();
    const hoja = page.getByRole("dialog", { name: "Configuración del curso" });
    await expect(hoja).toBeVisible();

    await hoja.locator("input").first().fill("Inducción Grupo Farrera");
    await hoja.locator("select").selectOption({ label: "Publicado" });
    await hoja.getByRole("button", { name: "Guardar" }).click();

    await expect(hoja).toBeHidden();
    expect(patches(api, "/capacitacion/cursos/5/")[0].body).toMatchObject({ titulo: "Inducción Grupo Farrera", status: 2 });
    const barra = page.locator("div.bg-\\[\\#1A1D23\\]");
    await expect(barra.getByText("Inducción Grupo Farrera")).toBeVisible();
    await expect(barra.getByText("Publicado")).toBeVisible();
  });

  test("'Cancelar' cierra sin guardar", async ({ page }) => {
    const api = await abrirEditor(page);
    await page.getByRole("button", { name: "Configurar" }).click();
    const hoja = page.getByRole("dialog", { name: "Configuración del curso" });
    await hoja.locator("input").first().fill("Otro nombre");
    await hoja.getByRole("button", { name: "Cancelar" }).click();
    await expect(hoja).toBeHidden();
    expect(patches(api, "/capacitacion/cursos/5/")).toHaveLength(0);
  });

  test("si el servidor falla al guardar, avisa y la hoja sigue abierta", async ({ page }) => {
    await abrirEditor(page, undefined, { fallar: (l) => l.method === "PATCH" && l.path === "/capacitacion/cursos/5/" });
    await page.getByRole("button", { name: "Configurar" }).click();
    const hoja = page.getByRole("dialog", { name: "Configuración del curso" });
    await hoja.getByRole("button", { name: "Guardar" }).click();
    await expect(swal(page)).toContainText("No se pudo guardar.");
  });

  test("no permite guardar un curso con el título vacío (campo obligatorio *)", async ({ page }) => {
    const api = await abrirEditor(page);
    await page.getByRole("button", { name: "Configurar" }).click();
    const hoja = page.getByRole("dialog", { name: "Configuración del curso" });
    const titulo = hoja.locator("input").first();
    await titulo.fill("   ");
    await expect(hoja.getByText("El título es obligatorio.")).toBeVisible();
    await expect(titulo).toHaveAttribute("aria-invalid", "true");
    await expect(hoja.getByRole("button", { name: "Guardar" })).toBeDisabled();

    await titulo.fill("  Inducción 2027  ");
    await hoja.getByRole("button", { name: "Guardar" }).click();
    await expect(hoja).toBeHidden();
    expect(patches(api, "/capacitacion/cursos/5/")[0].body).toMatchObject({ titulo: "Inducción 2027" });
  });
});

test.describe("Estructura del curso · módulos", () => {
  test.skip(({ isMobile }) => !!isMobile, "diseño de escritorio (barra lateral fija)");

  test("lista los módulos en orden y el número de cada uno", async ({ page }) => {
    await abrirEditor(page);
    const filas = sidebar(page).locator("div.group");
    await expect(filas.nth(0)).toContainText("1Bienvenida");
    await expect(filas.nth(1)).toContainText("2Políticas");
  });

  test("agregar módulo: botón deshabilitado sin título, Enter crea y el módulo queda expandido", async ({ page }) => {
    const api = await abrirEditor(page);
    await sidebar(page).getByRole("button", { name: "+ Agregar módulo" }).click();
    const input = sidebar(page).getByPlaceholder("Título del módulo");
    await expect(input).toBeFocused();
    await expect(sidebar(page).getByRole("button", { name: "Agregar", exact: true })).toBeDisabled();

    await input.fill("  Seguridad  ");
    await input.press("Enter");

    await expect(filaModulo(page, "Seguridad")).toContainText("3Seguridad");
    expect(posts(api, "/capacitacion/modulos/")[0].body).toMatchObject({ titulo: "Seguridad", curso: 5, orden: 3 });
    // recién creado → expandido, listo para agregarle lecciones
    await expect(sidebar(page).getByRole("button", { name: "Agregar lección" })).toBeVisible();
  });

  test("Escape cancela el alta de módulo sin llamar al servidor", async ({ page }) => {
    const api = await abrirEditor(page);
    await sidebar(page).getByRole("button", { name: "+ Agregar módulo" }).click();
    await sidebar(page).getByPlaceholder("Título del módulo").fill("Borrador");
    await page.keyboard.press("Escape");
    await expect(sidebar(page).getByRole("button", { name: "+ Agregar módulo" })).toBeVisible();
    expect(posts(api, "/capacitacion/modulos/")).toHaveLength(0);
  });

  test("si falla el alta, avisa con un mensaje claro", async ({ page }) => {
    await abrirEditor(page, undefined, { fallar: (l) => l.method === "POST" && l.path === "/capacitacion/modulos/" });
    await sidebar(page).getByRole("button", { name: "+ Agregar módulo" }).click();
    await sidebar(page).getByPlaceholder("Título del módulo").fill("X");
    await sidebar(page).getByRole("button", { name: "Agregar", exact: true }).click();
    await expect(swal(page)).toContainText("No se pudo crear el módulo.");
  });

  test("renombrar con Enter guarda una sola vez", async ({ page }) => {
    const api = await abrirEditor(page);
    await accionModulo(page, "Políticas", "Renombrar");
    const input = sidebar(page).locator("div.group input");
    await input.fill("Políticas internas");
    await input.press("Enter");
    await expect(filaModulo(page, "Políticas internas")).toBeVisible();
    expect(patches(api, "/capacitacion/modulos/51/")).toHaveLength(1);
  });

  test("Escape descarta el cambio de nombre", async ({ page }) => {
    const api = await abrirEditor(page);
    await accionModulo(page, "Políticas", "Renombrar");
    await sidebar(page).locator("div.group input").fill("Nombre descartado");
    await page.keyboard.press("Escape");
    await expect(filaModulo(page, "Políticas")).toBeVisible();
    await page.waitForTimeout(300);
    expect(patches(api, "/capacitacion/modulos/51/")).toHaveLength(0);
  });

  test("eliminar pide confirmación; 'Cancelar' no borra y 'Sí, eliminar' sí", async ({ page }) => {
    const api = await abrirEditor(page);
    await accionModulo(page, "Políticas", "Eliminar");
    await expect(swal(page)).toContainText("¿Eliminar módulo?");
    await expect(swal(page)).toContainText('"Políticas" y todo su contenido se eliminarán.');
    await swal(page).getByRole("button", { name: "Cancelar" }).click();
    expect(api.llamadas.filter((l) => l.method === "DELETE")).toHaveLength(0);

    await accionModulo(page, "Políticas", "Eliminar");
    await swal(page).getByRole("button", { name: "Sí, eliminar" }).click();
    await expect(filaModulo(page, "Políticas")).toHaveCount(0);
    expect(api.llamadas.filter((l) => l.method === "DELETE" && l.path === "/capacitacion/modulos/51/")).toHaveLength(1);
  });

  test("reordenar: el primero solo puede bajar, el último solo subir; 'Bajar' intercambia el orden", async ({ page }) => {
    await abrirEditor(page);
    const primero = filaModulo(page, "Bienvenida");
    await primero.hover();
    await expect(primero.getByTitle("Subir")).toHaveCount(0);
    const ultimo = filaModulo(page, "Políticas");
    await ultimo.hover();
    await expect(ultimo.getByTitle("Bajar")).toHaveCount(0);

    await accionModulo(page, "Bienvenida", "Bajar");
    const filas = sidebar(page).locator("div.group");
    await expect(filas.nth(0)).toContainText("1Políticas");
    await expect(filas.nth(1)).toContainText("2Bienvenida");
  });

  test("si falla el reordenamiento, avisa y deshace el cambio parcial", async ({ page }) => {
    // falla el 2.º paso (mover Políticas), cuando Bienvenida ya tiene el orden temporal
    const api = await abrirEditor(page, undefined, {
      fallar: (l) => l.method === "PATCH" && l.path === "/capacitacion/modulos/51/",
    });
    await accionModulo(page, "Bienvenida", "Bajar");
    await expect(swal(page)).toContainText("No se pudo cambiar el orden.");
    await swal(page).getByRole("button", { name: "OK" }).click();
    expect(api.db.modulos.find((m) => m.id === 50)!.orden).toBe(1);
    const filas = sidebar(page).locator("div.group");
    await expect(filas.nth(0)).toContainText("1Bienvenida");
    await expect(filas.nth(1)).toContainText("2Políticas");
  });

  test("los botones de acción del módulo son visibles al navegar con teclado", async ({ page }) => {
    await abrirEditor(page);
    const renombrar = filaModulo(page, "Bienvenida").getByTitle("Renombrar");
    await renombrar.focus();
    await expect(renombrar.locator("..")).toHaveCSS("opacity", "1", { timeout: 2000 });
  });

  test("un módulo se puede expandir con el teclado", async ({ page }) => {
    await abrirEditor(page);
    await sidebar(page).getByRole("button", { name: "+ Agregar módulo" }).focus();
    await page.keyboard.press("Tab");
    await page.keyboard.press("Enter");
    await expect(sidebar(page).getByRole("button", { name: "Quiénes somos" })).toBeVisible({ timeout: 2000 });
  });

  test("activar y quitar la evaluación de un módulo mantiene tiene_evaluacion en sincronía", async ({ page }) => {
    const api = await abrirEditor(page);
    await filaModulo(page, "Políticas").click();
    await sidebar(page).getByRole("button", { name: "Agregar evaluación" }).click();
    // solo navegar no cambia nada: el módulo sigue sin evaluación
    expect(patches(api, "/capacitacion/modulos/51/")).toHaveLength(0);

    await page.getByRole("button", { name: "Crear evaluación" }).click();
    await expect.poll(() => patches(api, "/capacitacion/modulos/51/").length).toBe(1);
    expect(patches(api, "/capacitacion/modulos/51/")[0].body).toEqual({ tiene_evaluacion: true });
    const modulo = sidebar(page).locator("div.group", { hasText: "Políticas" }).locator("..");
    await expect(modulo.getByRole("button", { name: "Evaluación del módulo" })).toBeVisible();
    await expect(modulo.getByRole("button", { name: "Agregar evaluación" })).toHaveCount(0);

    // panel central; el botón de borrar es un ícono sin nombre (defecto a11y ya documentado)
    await page.locator("div.max-w-3xl").getByRole("button").filter({ has: page.locator("svg.lucide-trash2, svg.lucide-trash-2") }).click();
    await swal(page).getByRole("button", { name: "Sí" }).click();
    await expect.poll(() => patches(api, "/capacitacion/modulos/51/").length).toBe(2);
    expect(patches(api, "/capacitacion/modulos/51/")[1].body).toEqual({ tiene_evaluacion: false });
    await expect(modulo.getByRole("button", { name: "Agregar evaluación" })).toBeVisible();
  });
});

test.describe("Estructura del curso · lecciones", () => {
  test.skip(({ isMobile }) => !!isMobile, "diseño de escritorio (barra lateral fija)");

  test("expandir un módulo muestra sus lecciones; solo los módulos con evaluación la ofrecen", async ({ page }) => {
    await abrirEditor(page);
    await filaModulo(page, "Bienvenida").click();
    await expect(sidebar(page).getByRole("button", { name: /Quiénes somos/ })).toBeVisible();
    await expect(sidebar(page).getByRole("button", { name: /Organigrama/ })).toBeVisible();
    await expect(sidebar(page).getByRole("button", { name: "Evaluación del módulo" })).toBeVisible();

    await filaModulo(page, "Políticas").click();
    await expect(sidebar(page).getByRole("button", { name: "Evaluación del módulo" })).toHaveCount(1);
  });

  test("agregar lección la crea y la abre en el panel central", async ({ page }) => {
    const api = await abrirEditor(page);
    await filaModulo(page, "Políticas").click();
    await sidebar(page).getByRole("button", { name: "Agregar lección" }).click();
    const input = sidebar(page).getByPlaceholder("Título de la lección");
    await expect(input).toBeFocused();
    await input.fill("Código de ética");
    await input.press("Enter");

    await expect(page.getByRole("heading", { level: 1, name: "Código de ética" })).toBeVisible();
    expect(posts(api, "/capacitacion/temas/")[0].body).toMatchObject({ titulo: "Código de ética", modulo: 51, orden: 1, tipo: 1 });
    await expect(page.getByText("Agrega el primer bloque desde la biblioteca.")).toBeVisible();
  });

  test("la lección seleccionada se resalta y muestra la ruta Módulo / Lección", async ({ page }) => {
    await abrirEditor(page);
    await abrirLeccion(page, "Bienvenida", "Quiénes somos");
    await expect(sidebar(page).getByRole("button", { name: /Quiénes somos/ })).toHaveClass(/bg-\[#EEF0FF\]/);
    await expect(page.locator("main").getByText("Bienvenida").first()).toBeVisible();
  });

  test("una lección oculta se marca como 'Oculta'", async ({ page }) => {
    await abrirEditor(page);
    await abrirLeccion(page, "Bienvenida", "Organigrama");
    await expect(page.getByText("Oculta", { exact: true })).toBeVisible();
  });
});

test.describe("Panel de propiedades de la lección", () => {
  test.skip(({ isMobile }) => !!isMobile, "diseño de escritorio (barra lateral fija)");

  test("muestra estado (bloques y posición) y guarda título, tipo, duración y visibilidad", async ({ page }) => {
    const api = await abrirEditor(page);
    await abrirLeccion(page, "Bienvenida", "Quiénes somos");
    const panel = panelPropiedades(page);
    await expect(panel).toContainText("Bloques2");
    await expect(panel).toContainText("Posición1 de 2");

    await panel.locator("input").first().fill("¿Quiénes somos?");
    await panel.locator("select").selectOption({ label: "Práctico" });
    await panel.getByPlaceholder("20 min").fill("15 min");
    await panel.getByLabel("Visible para estudiantes").uncheck();
    await panel.getByRole("button", { name: "Guardar" }).click();

    await expect(page.getByRole("heading", { level: 1, name: "¿Quiénes somos?" })).toBeVisible();
    expect(patches(api, "/capacitacion/temas/500/")[0].body).toEqual({
      titulo: "¿Quiénes somos?", tipo: 2, duracion_estimada: "15 min", activo: false,
    });
    await expect(page.getByText("Oculta", { exact: true })).toBeVisible();
  });

  test("da una confirmación visible al guardar", async ({ page }) => {
    await abrirEditor(page);
    await abrirLeccion(page, "Bienvenida", "Quiénes somos");
    const panel = panelPropiedades(page);
    await panel.getByRole("button", { name: "Guardar" }).click();
    await expect(panel.getByRole("status")).toHaveText("Cambios guardados");
    await panel.getByPlaceholder("20 min").fill("12 min");
    await expect(panel.getByRole("status")).toHaveText("");
  });

  test("al eliminar la lección abierta, el editor vuelve a la información del curso", async ({ page }) => {
    await abrirEditor(page);
    await abrirLeccion(page, "Bienvenida", "Quiénes somos");
    await panelPropiedades(page).getByTitle("Eliminar lección").click();
    await swal(page).getByRole("button", { name: "Sí" }).click();
    await expect(sidebar(page).getByRole("button", { name: /Quiénes somos/ })).toHaveCount(0);
    await expect(page.getByRole("heading", { name: "Información del Curso" })).toBeVisible();
    await expect(page.locator("main .animate-spin")).toHaveCount(0);
    await expect(panelPropiedades(page)).toContainText("Selecciona una lección");
  });

  test("al eliminar el módulo de la lección abierta, el editor vuelve a la información del curso", async ({ page }) => {
    await abrirEditor(page);
    await abrirLeccion(page, "Bienvenida", "Quiénes somos");
    await accionModulo(page, "Bienvenida", "Eliminar");
    await swal(page).getByRole("button", { name: "Sí, eliminar" }).click();
    await expect(filaModulo(page, "Bienvenida")).toHaveCount(0);
    await expect(page.getByRole("heading", { name: "Información del Curso" })).toBeVisible();
    await expect(page.getByRole("heading", { level: 1, name: "Quiénes somos" })).toHaveCount(0);
  });

  test("si falla eliminar la lección, avisa y la lección sigue abierta", async ({ page }) => {
    await abrirEditor(page, undefined, { fallar: (l) => l.method === "DELETE" && l.path === "/capacitacion/temas/500/" });
    await abrirLeccion(page, "Bienvenida", "Quiénes somos");
    await panelPropiedades(page).getByTitle("Eliminar lección").click();
    await swal(page).getByRole("button", { name: "Sí" }).click();
    await expect(swal(page)).toContainText("No se pudo eliminar la lección.");
    await swal(page).getByRole("button", { name: "OK" }).click();
    await expect(page.getByRole("heading", { level: 1, name: "Quiénes somos" })).toBeVisible();
  });

  test("los diálogos de confirmación están en español", async ({ page }) => {
    await abrirEditor(page);
    await abrirLeccion(page, "Bienvenida", "Quiénes somos");
    await panelPropiedades(page).getByTitle("Eliminar lección").click();
    await expect(swal(page).getByRole("button", { name: "Cancelar" })).toBeVisible();
  });
});

test.describe("Bloques de contenido · biblioteca y borradores", () => {
  test.skip(({ isMobile }) => !!isMobile, "diseño de escritorio (barra lateral fija)");

  test("la biblioteca solo ofrece tipos implementados", async ({ page }) => {
    await abrirEditor(page);
    await abrirLeccion(page, "Bienvenida", "Organigrama");
    const biblioteca = page.locator("div.lg\\:w-48");
    for (const nombre of ["Texto", "Aviso", "Lista", "Tabla", "Video", "Texto con imagen", "Tarjetas", "Presentación"]) {
      await expect(biblioteca.getByRole("button", { name: nombre, exact: true })).toBeVisible();
    }
    await expect(biblioteca.getByRole("button", { name: "Audio" })).toHaveCount(0);
  });

  test("un bloque de texto nuevo es un borrador local: no se crea hasta 'Guardar y cerrar'", async ({ page }) => {
    const api = await abrirEditor(page);
    await abrirLeccion(page, "Bienvenida", "Organigrama");
    await page.locator("div.lg\\:w-48").getByRole("button", { name: "Texto", exact: true }).click();

    const borrador = page.locator("#bloque-draft");
    await expect(borrador.getByText("Sin guardar")).toBeVisible();
    expect(posts(api, "/capacitacion/bloques/")).toHaveLength(0);

    await borrador.locator(".ProseMirror").click();
    await page.keyboard.type("Nuestro organigrama");
    await borrador.getByRole("button", { name: "Negrita" }).click();
    await page.keyboard.type(" vigente");
    await borrador.getByRole("button", { name: /Guardar y cerrar/ }).click();

    await expect(borrador).toHaveCount(0);
    const [crear] = posts(api, "/capacitacion/bloques/");
    expect(crear.body).toMatchObject({ tema: 501, tipo: 1, orden: 1 });
    expect((crear.body as { texto: string }).texto).toBe("<p>Nuestro organigrama<strong> vigente</strong></p>");
    await expect(lienzo(page).getByText("Nuestro organigrama")).toBeVisible();
  });

  test("descartar un borrador vacío no pregunta ni llama al servidor", async ({ page }) => {
    const api = await abrirEditor(page);
    await abrirLeccion(page, "Bienvenida", "Organigrama");
    await page.locator("div.lg\\:w-48").getByRole("button", { name: "Lista", exact: true }).click();
    await page.locator("#bloque-draft").getByTitle("Descartar bloque").click();
    await expect(page.locator("#bloque-draft")).toHaveCount(0);
    await expect(swal(page)).toHaveCount(0);
    expect(posts(api, "/capacitacion/bloques/")).toHaveLength(0);
  });

  test("descartar un borrador con contenido pide confirmación", async ({ page }) => {
    await abrirEditor(page);
    await abrirLeccion(page, "Bienvenida", "Organigrama");
    await page.locator("div.lg\\:w-48").getByRole("button", { name: "Lista", exact: true }).click();
    const borrador = page.locator("#bloque-draft");
    await borrador.getByRole("button", { name: "+ Agregar elemento" }).click();
    await borrador.locator("[contenteditable]").first().fill("Primer paso");
    await borrador.getByTitle("Descartar bloque").click();
    await expect(swal(page)).toContainText("¿Descartar este bloque?");
    await swal(page).getByRole("button", { name: "Cancelar" }).click();
    await expect(borrador).toBeVisible();
  });

  test("elegir otro tipo con un borrador lleno lo guarda antes (no se pierde)", async ({ page }) => {
    const api = await abrirEditor(page);
    await abrirLeccion(page, "Bienvenida", "Organigrama");
    const biblioteca = page.locator("div.lg\\:w-48");
    await biblioteca.getByRole("button", { name: "Lista", exact: true }).click();
    await page.locator("#bloque-draft").getByRole("button", { name: "+ Agregar elemento" }).click();
    await page.locator("#bloque-draft [contenteditable]").first().fill("Paso 1");
    await biblioteca.getByRole("button", { name: "Aviso", exact: true }).click();

    await expect.poll(() => posts(api, "/capacitacion/bloques/").length).toBe(1);
    expect(posts(api, "/capacitacion/bloques/")[0].body).toMatchObject({ tipo: 3, items: ["Paso 1"] });
    await expect(page.locator("#bloque-draft")).toContainText("Aviso");
  });
});

test.describe("Bloques de contenido · edición en el lienzo", () => {
  test.skip(({ isMobile }) => !!isMobile, "diseño de escritorio (barra lateral fija)");

  test("cada bloque se identifica por su tipo y muestra su contenido", async ({ page }) => {
    await abrirEditor(page);
    await abrirLeccion(page, "Bienvenida", "Quiénes somos");
    await expect(page.locator("#bloque-900")).toContainText("Texto");
    await expect(page.locator("#bloque-900")).toContainText("Somos Grupo Farrera.");
    await expect(page.locator("#bloque-901")).toContainText("Lista");
    await expect(page.locator("#bloque-901")).toContainText("Integridad");
  });

  test("editar una lista: agregar elemento y guardar envía la lista completa", async ({ page }) => {
    const api = await abrirEditor(page);
    await abrirLeccion(page, "Bienvenida", "Quiénes somos");
    const bloque = page.locator("#bloque-901");
    await bloque.getByTitle("Editar").click();
    await bloque.getByRole("button", { name: "+ Agregar elemento" }).click();
    await bloque.locator("[contenteditable]").last().fill("Innovación");
    await bloque.getByRole("button", { name: /Guardar y cerrar/ }).click();

    await expect(bloque.getByRole("button", { name: /Guardar y cerrar/ })).toHaveCount(0);
    // un solo PATCH: cerrar no vuelve a guardar lo que ya se guardó
    await page.waitForTimeout(300);
    expect(patches(api, "/capacitacion/bloques/901/")).toHaveLength(1);
    expect(patches(api, "/capacitacion/bloques/901/")[0].body).toMatchObject({ items: ["Servicio", "Integridad", "Innovación"] });
    await expect(bloque).toContainText("Innovación");
  });

  test("seleccionar otro bloque guarda el que estaba abierto", async ({ page }) => {
    const api = await abrirEditor(page);
    await abrirLeccion(page, "Bienvenida", "Quiénes somos");
    const lista = page.locator("#bloque-901");
    await lista.getByTitle("Editar").click();
    await lista.getByTitle("Quitar elemento").first().click();
    await page.locator("#bloque-900").getByTitle("Editar").click();

    await expect.poll(() => patches(api, "/capacitacion/bloques/901/").length).toBe(1);
    expect(patches(api, "/capacitacion/bloques/901/")[0].body).toMatchObject({ items: ["Integridad"] });
  });

  test("duplicar crea una copia al final", async ({ page }) => {
    const api = await abrirEditor(page);
    await abrirLeccion(page, "Bienvenida", "Quiénes somos");
    await page.locator("#bloque-901").getByTitle("Duplicar").click();
    await expect.poll(() => posts(api, "/capacitacion/bloques/").length).toBe(1);
    expect(posts(api, "/capacitacion/bloques/")[0].body).toMatchObject({ tipo: 3, orden: 3, items: ["Servicio", "Integridad"] });
    await expect(lienzo(page).getByText("Integridad")).toHaveCount(2);
  });

  test("eliminar un bloque pide confirmación", async ({ page }) => {
    const api = await abrirEditor(page);
    await abrirLeccion(page, "Bienvenida", "Quiénes somos");
    await page.locator("#bloque-900").getByTitle("Eliminar").click();
    await swal(page).getByRole("button", { name: "Sí" }).click();
    await expect(page.locator("#bloque-900")).toHaveCount(0);
    expect(api.llamadas.some((l) => l.method === "DELETE" && l.path === "/capacitacion/bloques/900/")).toBe(true);
  });

  test("reordenar con el teclado (asa de arrastre: Espacio, ↓, Espacio)", async ({ page }) => {
    const api = await abrirEditor(page);
    await abrirLeccion(page, "Bienvenida", "Quiénes somos");
    // Cada paso espera el anuncio de dnd-kit para lectores de pantalla
    // (región aria-live): presionar la flecha antes de que el bloque esté
    // "tomado" lo soltaría en su lugar.
    const anuncio = page.locator("[id^='DndLiveRegion']");
    const asa = page.locator("#bloque-900").getByTitle("Arrastrar para reordenar");
    // instrucciones de uso en español, asociadas al asa
    const instrucciones = await asa.evaluate((el) =>
      document.getElementById(el.getAttribute("aria-describedby") ?? "")?.textContent,
    );
    expect(instrucciones).toContain("presiona Espacio o Enter para tomarlo");
    await asa.focus();
    await page.keyboard.press("Space");
    await expect(anuncio).toHaveText("Tomaste el bloque 1 (Texto). Está en la posición 1 de 2.");
    await page.keyboard.press("ArrowDown");
    await expect(anuncio).toHaveText("El bloque 1 (Texto) se movió a la posición 2 de 2.");
    await page.keyboard.press("Space");
    await expect(anuncio).toHaveText("Soltaste el bloque 1 (Texto) en la posición 2 de 2.");
    await expect.poll(() => patches(api, "/capacitacion/bloques/reordenar/").length).toBe(1);
    expect(patches(api, "/capacitacion/bloques/reordenar/")[0].body).toEqual({
      tema: 500, orden: [{ id: 901, orden: 1 }, { id: 900, orden: 2 }],
    });
  });

  test("Escape cancela el reordenamiento con teclado y lo anuncia", async ({ page }) => {
    const api = await abrirEditor(page);
    await abrirLeccion(page, "Bienvenida", "Quiénes somos");
    const anuncio = page.locator("[id^='DndLiveRegion']");
    await page.locator("#bloque-901").getByTitle("Arrastrar para reordenar").focus();
    await page.keyboard.press("Space");
    await expect(anuncio).toHaveText("Tomaste el bloque 2 (Lista). Está en la posición 2 de 2.");
    await page.keyboard.press("ArrowUp");
    await expect(anuncio).toHaveText("El bloque 2 (Lista) se movió a la posición 1 de 2.");
    await page.keyboard.press("ArrowDown");
    await expect(anuncio).toHaveText("El bloque 2 (Lista) volvió a su posición original, la posición 2 de 2.");
    await page.keyboard.press("ArrowUp");
    await expect(anuncio).toContainText("posición 1 de 2");
    await page.keyboard.press("Escape");
    await expect(anuncio).toHaveText("Movimiento cancelado. El bloque 2 (Lista) vuelve a la posición 2 de 2.");
    await page.waitForTimeout(300);
    expect(patches(api, "/capacitacion/bloques/reordenar/")).toHaveLength(0);
  });

  test("reordenar arrastrando con el mouse", async ({ page }) => {
    const api = await abrirEditor(page);
    await abrirLeccion(page, "Bienvenida", "Quiénes somos");
    const asa = page.locator("#bloque-901").getByTitle("Arrastrar para reordenar");
    const destino = await page.locator("#bloque-900").boundingBox();
    const origen = await asa.boundingBox();
    await page.mouse.move(origen!.x + 5, origen!.y + 5);
    await page.mouse.down();
    await page.mouse.move(origen!.x + 5, origen!.y - 10, { steps: 5 });
    await page.mouse.move(origen!.x + 5, destino!.y + 5, { steps: 10 });
    await page.mouse.up();
    await expect.poll(() => patches(api, "/capacitacion/bloques/reordenar/").length).toBe(1);
    expect(patches(api, "/capacitacion/bloques/reordenar/")[0].body).toMatchObject({
      orden: [{ id: 901, orden: 1 }, { id: 900, orden: 2 }],
    });
  });

  test("tabla: agregar fila y columna desde el lienzo", async ({ page }) => {
    const api = await abrirEditor(page);
    await abrirLeccion(page, "Bienvenida", "Organigrama");
    await page.locator("div.lg\\:w-48").getByRole("button", { name: "Tabla", exact: true }).click();
    const borrador = page.locator("#bloque-draft");
    await borrador.getByRole("button", { name: "+ Agregar fila" }).click();
    await borrador.locator("td [contenteditable]").first().fill("Dirección");
    await borrador.getByRole("button", { name: "Agregar columna" }).click();
    await expect(borrador.locator("thead input")).toHaveCount(3);
    await borrador.getByRole("button", { name: /Guardar y cerrar/ }).click();
    await expect.poll(() => posts(api, "/capacitacion/bloques/").length).toBe(1);
    expect(posts(api, "/capacitacion/bloques/")[0].body).toMatchObject({
      tipo: 4, filas: [{ columna1: "Dirección", columna2: "", columna3: "" }],
    });
  });

  test("aviso: cambiar la variante a 'Advertencia' se guarda", async ({ page }) => {
    const api = await abrirEditor(page);
    await abrirLeccion(page, "Bienvenida", "Organigrama");
    await page.locator("div.lg\\:w-48").getByRole("button", { name: "Aviso", exact: true }).click();
    const borrador = page.locator("#bloque-draft");
    await borrador.locator(".ProseMirror").click();
    await page.keyboard.type("Usa casco");
    await borrador.getByRole("button", { name: "Advertencia" }).click();
    await borrador.getByRole("button", { name: /Guardar y cerrar/ }).click();
    await expect.poll(() => posts(api, "/capacitacion/bloques/").length).toBe(1);
    expect(posts(api, "/capacitacion/bloques/")[0].body).toMatchObject({ tipo: 2, variante: "warning", texto: "<p>Usa casco</p>" });
  });
});

test.describe("Bloques con ítems (tarjetas / presentación) · hoja de propiedades", () => {
  test.skip(({ isMobile }) => !!isMobile, "diseño de escritorio (barra lateral fija)");

  test("crear tarjetas abre la hoja; agregar y escribir una tarjeta se guarda al cerrar", async ({ page }) => {
    const api = await abrirEditor(page);
    await abrirLeccion(page, "Bienvenida", "Organigrama");
    await page.locator("div.lg\\:w-48").getByRole("button", { name: "Tarjetas", exact: true }).click();

    const hoja = page.getByRole("dialog");
    await expect(hoja.getByText("Propiedades del bloque")).toBeVisible();
    expect(posts(api, "/capacitacion/bloques/")).toHaveLength(1);

    await hoja.getByRole("button", { name: "Agregar tarjeta" }).click();
    await expect(hoja.getByText("Tarjeta 1")).toBeVisible();
    await hoja.getByPlaceholder("Título").fill("Misión");
    await expect(hoja.getByRole("button", { name: "Guardar cambios" })).toBeVisible();
    // vista previa en vivo, antes de guardar
    await expect(hoja.locator("div.bg-gray-50\\/40")).toContainText("Misión");

    await hoja.getByRole("button", { name: "Cerrar" }).click();
    await expect(hoja).toBeHidden();
    const item = api.llamadas.find((l) => l.method === "PATCH" && l.path.startsWith("/capacitacion/bloque-items/"));
    expect(item?.body).toMatchObject({ titulo: "Misión" });
  });

  test("si falla guardar una tarjeta al cerrar, avisa y la hoja sigue abierta (no se pierde)", async ({ page }) => {
    const db = baseEditor({
      bloques: [{ id: 960, tema: 501, tipo: 7, orden: 1, texto: "" }],
      "bloque-items": [{ id: 3, bloque: 960, orden: 1, titulo: "Visión", texto: "", imagen_url: "", items: [] }],
    });
    await abrirEditor(page, db, { fallar: (l) => l.method === "PATCH" && l.path === "/capacitacion/bloque-items/3/" });
    await abrirLeccion(page, "Bienvenida", "Organigrama");
    await page.locator("#bloque-960").getByTitle("Editar").click();
    const hoja = page.getByRole("dialog");
    await hoja.getByPlaceholder("Título").fill("Visión 2030");
    await hoja.getByRole("button", { name: "Cerrar" }).click();
    await expect(swal(page)).toContainText("No se pudo guardar el ítem.");
    await swal(page).getByRole("button", { name: "OK" }).click();
    await expect(hoja.getByPlaceholder("Título")).toHaveValue("Visión 2030");
  });

  test("presentación: reordenar diapositivas", async ({ page }) => {
    const db = baseEditor({
      bloques: [{ id: 950, tema: 501, tipo: 8, orden: 1, texto: "" }],
      "bloque-items": [
        { id: 1, bloque: 950, orden: 1, titulo: "Uno", texto: "", imagen_url: "", items: [] },
        { id: 2, bloque: 950, orden: 2, titulo: "Dos", texto: "", imagen_url: "", items: [] },
      ],
    });
    const api = await abrirEditor(page, db);
    await abrirLeccion(page, "Bienvenida", "Organigrama");
    await page.locator("#bloque-950").getByTitle("Editar").click();
    const hoja = page.getByRole("dialog");
    await expect(hoja.getByText("Diapositiva 2")).toBeVisible();
    // la fila 1 solo puede bajar: su único botón de flecha es "bajar"
    await hoja.locator("div.border.rounded-lg.p-2\\.5").first().locator("button").first().click();
    await expect.poll(() => patches(api, "/capacitacion/bloque-items/reordenar/").length).toBe(1);
    expect(patches(api, "/capacitacion/bloque-items/reordenar/")[0].body).toEqual({
      bloque: 950, orden: [{ id: 2, orden: 1 }, { id: 1, orden: 2 }],
    });
  });
});

test.describe("Evaluaciones", () => {
  test.skip(({ isMobile }) => !!isMobile, "diseño de escritorio (barra lateral fija)");

  test("evaluación del módulo: crear, agregar pregunta y opciones, marcar la correcta", async ({ page }) => {
    const api = await abrirEditor(page);
    await filaModulo(page, "Bienvenida").click();
    await sidebar(page).getByRole("button", { name: "Evaluación del módulo" }).click();

    await page.getByRole("button", { name: "Crear evaluación" }).click();
    expect(posts(api, "/capacitacion/evaluaciones/")[0].body).toMatchObject({ modulo: 50, puntaje_minimo: "70.00" });

    await page.getByRole("button", { name: "Agregar pregunta" }).click();
    await page.getByPlaceholder(/diferencia entre un líder/).fill("¿Cuál es nuestro valor principal?");
    await page.getByRole("button", { name: "Agregar pregunta" }).click();
    await expect(page.getByText("¿Cuál es nuestro valor principal?")).toBeVisible();

    await page.getByRole("button", { name: "+ Agregar opción" }).click();
    await page.getByPlaceholder("Texto de la opción…").fill("Servicio");
    await page.getByPlaceholder("Texto de la opción…").press("Enter");
    await expect(page.getByText("Servicio", { exact: true })).toBeVisible();
    expect(posts(api, "/capacitacion/opciones/")[0].body).toMatchObject({ texto: "Servicio", es_correcta: false, orden: 1 });

    await page.getByTitle("Marcar como correcta").click();
    await expect.poll(() => api.llamadas.filter((l) => l.method === "PATCH" && l.path.startsWith("/capacitacion/opciones/")).length).toBe(1);
    await expect(page.locator("svg.text-emerald-500")).toHaveCount(1);
  });

  test("evaluación final: crear con puntaje mínimo 80", async ({ page }) => {
    const api = await abrirEditor(page);
    await sidebar(page).getByRole("button", { name: "Evaluación final" }).click();
    await page.getByRole("button", { name: "Crear evaluación final" }).click();
    await expect(page.getByText("puntaje mínimo 80.00")).toBeVisible();
    expect(posts(api, "/capacitacion/evaluaciones/")[0].body).toMatchObject({ curso: 5, tipo: 2 });
  });
});

test.describe("Competencias del curso", () => {
  test.skip(({ isMobile }) => !!isMobile, "diseño de escritorio (barra lateral fija)");

  test("vincular: requiere competencia y nivel; la vinculada ya no se ofrece; quitar pide confirmación", async ({ page }) => {
    const api = await abrirEditor(page);
    await sidebar(page).getByRole("button", { name: "Competencias del curso" }).click();
    await page.getByRole("button", { name: "Vincular competencia" }).click();

    const vincular = page.getByRole("button", { name: "Vincular", exact: true });
    await expect(vincular).toBeDisabled();
    const [comp, nivel] = [page.locator("select").nth(0), page.locator("select").nth(1)];
    await comp.selectOption({ label: "Liderazgo" });
    await expect(vincular).toBeDisabled();
    await nivel.selectOption({ label: "Avanzado" });
    await vincular.click();

    await expect(page.getByText("Liderazgo")).toBeVisible();
    await expect(page.getByText("Avanzado")).toBeVisible();
    expect(posts(api, "/competencias/competencias-cursos/")[0].body).toEqual({ competencia: 1, curso: 5, nivel: 2 });

    await page.getByRole("button", { name: "Vincular competencia" }).click();
    await expect(page.locator("select").first().locator("option")).toHaveText(["Seleccionar competencia…", "Comunicación"]);
    await page.getByRole("button", { name: "Cancelar" }).click();

    await page.locator("li", { hasText: "Liderazgo" }).getByRole("button").click();
    await swal(page).getByRole("button", { name: "Sí" }).click();
    await expect(page.locator("li", { hasText: "Liderazgo" })).toHaveCount(0);
  });
});

test.describe("Móvil", () => {
  test.skip(({ isMobile }) => !isMobile, "solo en el proyecto móvil");

  test("el menú abre la estructura; elegir una lección la cierra; 'Propiedades' y 'Agregar bloque' abren sus hojas", async ({ page }) => {
    await abrirEditor(page);
    await expect(sidebar(page)).toBeHidden();
    await page.locator("div.bg-\\[\\#1A1D23\\] button.lg\\:hidden").click();
    const hoja = page.getByRole("dialog");
    await hoja.locator("div.group", { hasText: "Bienvenida" }).click();
    await hoja.getByRole("button", { name: /Quiénes somos/ }).click();
    await expect(hoja).toBeHidden();
    await expect(page.getByRole("heading", { level: 1, name: "Quiénes somos" })).toBeVisible();

    await page.getByRole("button", { name: "Propiedades" }).click();
    await expect(page.getByRole("dialog").getByText("Propiedades de la lección")).toBeVisible();
    await page.keyboard.press("Escape");

    await page.getByRole("button", { name: "Agregar bloque" }).click();
    await expect(page.getByRole("dialog").getByRole("button", { name: "Texto", exact: true })).toBeVisible();
  });

  test("el botón de menú tiene nombre accesible", async ({ page }) => {
    await abrirEditor(page);
    // 2.º botón de la barra oscura del editor (el 1.º es "Volver a cursos")
    const menu = page.locator("div.bg-\\[\\#1A1D23\\] button.lg\\:hidden");
    await expect(menu).toBeVisible();
    await expect(menu).toHaveAccessibleName(/\S/, { timeout: 2000 });
  });
});

test.describe("Accesibilidad (axe · WCAG 2.1 AA)", () => {
  test.skip(({ isMobile }) => !!isMobile, "diseño de escritorio (barra lateral fija)");

  async function auditar(page: Page) {
    const r = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"]).analyze();
    return r.violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(" ")).join(" , ")}`);
  }

  test("información del curso", async ({ page }) => {
    await abrirEditor(page);
    expect(await auditar(page)).toEqual([]);
  });

  test("lección abierta y bloque en edición", async ({ page }) => {
    await abrirEditor(page);
    await abrirLeccion(page, "Bienvenida", "Quiénes somos");
    expect(await auditar(page)).toEqual([]);
    await page.locator("#bloque-901").getByTitle("Editar").click();
    expect(await auditar(page)).toEqual([]);
  });

  test("evaluación con pregunta y opciones", async ({ page }) => {
    await abrirEditor(page);
    await filaModulo(page, "Bienvenida").click();
    await sidebar(page).getByRole("button", { name: "Evaluación del módulo" }).click();
    await page.getByRole("button", { name: "Crear evaluación" }).click();
    await page.getByRole("button", { name: "Agregar pregunta" }).click();
    await page.getByLabel("Texto de la pregunta").fill("¿Valor principal?");
    await page.getByRole("button", { name: "Agregar pregunta" }).click();
    await page.getByRole("button", { name: "+ Agregar opción" }).click();
    await page.getByLabel("Texto de la opción").fill("Servicio");
    await page.getByLabel("Texto de la opción").press("Enter");
    await expect(page.getByText("Servicio", { exact: true })).toBeVisible();
    expect(await auditar(page)).toEqual([]);
  });

  test("competencias con formulario abierto", async ({ page }) => {
    await abrirEditor(page);
    await sidebar(page).getByRole("button", { name: "Competencias del curso" }).click();
    await page.getByRole("button", { name: "Vincular competencia" }).click();
    expect(await auditar(page)).toEqual([]);
  });
});
