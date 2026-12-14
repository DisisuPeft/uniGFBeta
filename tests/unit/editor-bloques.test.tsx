import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { ContenidoBloqueItem } from "@/redux/features/types/capacitacion/types";
import type { TipoBloque } from "@/redux/features/types/catalagos/cat";
import { bloqueEditor } from "./fixtures";

// Editor de cursos · piezas del lienzo de bloques, aisladas de la red.

const api = vi.hoisted(() => ({
  createBloque: vi.fn(),
  updateItem: vi.fn(),
  deleteItem: vi.fn(),
  createItem: vi.fn(),
  reordenarItems: vi.fn(),
  swal: vi.fn(),
}));

const ok = (data: unknown = {}) => ({ unwrap: () => Promise.resolve(data) });
const falla = () => ({ unwrap: () => Promise.reject({ status: 500 }) });

vi.mock("@/redux/features/capacitacion/capacitacionApiSlice", async (importOriginal) => ({
  ...(await importOriginal<object>()),
  useCreateBloqueMutation: () => [api.createBloque, { isLoading: false }],
  useUpdateBloqueMutation: () => [vi.fn(), { isLoading: false }],
  useDeleteBloqueMutation: () => [vi.fn(), { isLoading: false }],
  useUpdateBloqueItemMutation: () => [api.updateItem, { isLoading: false }],
  useDeleteBloqueItemMutation: () => [api.deleteItem, { isLoading: false }],
  useCreateBloqueItemMutation: () => [api.createItem, { isLoading: false }],
  useReordenarBloqueItemsMutation: () => [api.reordenarItems, { isLoading: false }],
}));
vi.mock("sweetalert2", () => ({ default: { fire: api.swal } }));

const { DraftBloqueCard } = await import("@/app/components/dash/capacitacion/bloques/lienzo-bloque-card");
const { LiveItemsEditor } = await import("@/app/components/dash/capacitacion/bloques/bloque-item-editors");
const { buildPreviewBloque } = await import("@/app/components/dash/capacitacion/bloques/bloques-section");
const { swapOrden } = await import("@/app/components/dash/capacitacion/shared-ui");
const utils = await import("@/app/components/dash/capacitacion/bloques/bloque-utils");

beforeEach(() => {
  for (const fn of Object.values(api)) fn.mockReset();
  api.createBloque.mockReturnValue(ok({ id: 77 }));
  api.updateItem.mockReturnValue(ok());
  api.deleteItem.mockReturnValue(ok());
  api.createItem.mockReturnValue(ok());
  api.reordenarItems.mockReturnValue(ok());
  api.swal.mockResolvedValue({ isConfirmed: true });
});

const tipo = (codigo: string, id = 1, nombre = codigo): TipoBloque => ({ id, codigo, nombre }) as TipoBloque;

function item(over: Partial<ContenidoBloqueItem> = {}): ContenidoBloqueItem {
  return { id: 1, bloque: 9, orden: 1, titulo: "", texto: "", imagen_url: "", imagen_archivo: null, items: [], ...over } as ContenidoBloqueItem;
}

// ── Borrador de bloque ─────────────────────────────────────────────
describe("DraftBloqueCard", () => {
  function renderDraft(codigo: string) {
    const props = { tipo: tipo(codigo, 5, codigo), temaId: 3, orden: 4, onCreated: vi.fn(), onDiscard: vi.fn(), registerSave: vi.fn() };
    render(<DraftBloqueCard {...props} />);
    return { props, user: userEvent.setup() };
  }
  const resolver = (props: { registerSave: ReturnType<typeof vi.fn> }) =>
    props.registerSave.mock.calls.at(-1)![0] as () => Promise<boolean>;

  it("se marca 'Sin guardar'", () => {
    renderDraft("texto");
    expect(screen.getByText("Sin guardar")).toBeInTheDocument();
  });

  it("al cambiar de selección, un borrador vacío se descarta sin tocar el servidor", async () => {
    const { props } = renderDraft("texto");
    await expect(resolver(props)()).resolves.toBe(true);
    expect(props.onDiscard).toHaveBeenCalled();
    expect(api.createBloque).not.toHaveBeenCalled();
  });

  it("un video subido como archivo se crea con multipart (video_archivo)", async () => {
    const { props, user } = renderDraft("video");
    await user.click(screen.getByRole("button", { name: "Agregar video" }));
    await user.click(screen.getByRole("button", { name: "Subir archivo" }));
    const mp4 = new File(["x"], "v.mp4", { type: "video/mp4" });
    await user.upload(document.querySelector('input[type="file"]') as HTMLInputElement, mp4);
    await user.click(screen.getByRole("button", { name: /Guardar y cerrar/ }));

    const body = api.createBloque.mock.calls[0][0] as FormData;
    expect(body).toBeInstanceOf(FormData);
    expect(body.get("video_archivo")).toBe(mp4);
    expect(body.get("tema")).toBe("3");
    expect(body.get("orden")).toBe("4");
    await waitFor(() => expect(props.onCreated).toHaveBeenCalledWith({ id: 77 }));
  });

  it("una imagen subida como archivo va en imagen_archivo", async () => {
    const { user } = renderDraft("texto-imagen");
    await user.click(screen.getByRole("button", { name: /Agregar imagen/ }));
    await user.click(screen.getByRole("button", { name: "Subir archivo" }));
    const png = new File(["x"], "i.png", { type: "image/png" });
    await user.upload(document.querySelector('input[type="file"]') as HTMLInputElement, png);

    // sin pie de imagen no se envía
    await user.click(screen.getByRole("button", { name: /Guardar y cerrar/ }));
    expect(api.createBloque).not.toHaveBeenCalled();
    expect(api.swal).toHaveBeenCalledWith(expect.objectContaining({ title: "Falta el pie de imagen" }));

    await user.type(screen.getByRole("textbox", { name: /Descripción/ }), "Planta");
    await user.type(screen.getByRole("textbox", { name: /Fuente/ }), "GF");
    await user.click(screen.getByRole("button", { name: /Guardar y cerrar/ }));
    const fd = api.createBloque.mock.calls[0][0] as FormData;
    expect(fd.get("imagen_archivo")).toBe(png);
    expect(fd.get("imagen_descripcion")).toBe("Planta");
    expect(fd.get("imagen_fuente")).toBe("GF");
    expect(fd.get("imagen_fecha")).toBe("");
  });

  it("si el servidor falla, avisa y el borrador se conserva", async () => {
    api.createBloque.mockReturnValue(falla());
    const { props, user } = renderDraft("lista");
    await user.click(screen.getByRole("button", { name: "+ Agregar elemento" }));
    await user.click(screen.getByRole("button", { name: /Guardar y cerrar/ }));
    await waitFor(() => expect(api.swal).toHaveBeenCalledWith(expect.objectContaining({ text: "No se pudo crear el bloque." })));
    expect(props.onCreated).not.toHaveBeenCalled();
    expect(screen.getByText("Sin guardar")).toBeInTheDocument();
  });

  it("texto-elemento-dinamico ofrece el modo de imagen y lo guarda", async () => {
    const { user } = renderDraft("texto-elemento-dinamico");
    await user.selectOptions(screen.getByLabelText(/Modo de imagen/), "dinamico");
    await user.click(screen.getByRole("button", { name: /Guardar y cerrar/ }));
    expect(api.createBloque.mock.calls[0][0]).toMatchObject({ variante: "dinamico" });
  });
});

// ── Ítems de bloque (tarjetas / paneles / diapositivas) ─────────────
describe("LiveItemsEditor", () => {
  function renderItems(items: ContenidoBloqueItem[], codigo = "texto-tarjetas") {
    const props = { tipoCodigo: codigo, bloqueId: 9, items, onLiveChange: vi.fn(), onRegisterSaveAll: vi.fn() };
    render(<LiveItemsEditor {...props} />);
    return { props, user: userEvent.setup() };
  }

  it("etiqueta cada ítem según el tipo de bloque", () => {
    renderItems([item(), item({ id: 2, orden: 2 })], "texto-presentacion");
    expect(screen.getByText("Diapositiva 1")).toBeInTheDocument();
    expect(screen.getByText("Diapositiva 2")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Agregar diapositiva" })).toBeInTheDocument();
  });

  it("'Guardar cambios' solo aparece tras editar, y guarda como JSON", async () => {
    const { props, user } = renderItems([item({ titulo: "Misión" })]);
    expect(screen.queryByRole("button", { name: "Guardar cambios" })).toBeNull();
    await user.type(screen.getByPlaceholderText("Nuevo ítem de la lista…"), "Calidad{Enter}");
    await user.click(screen.getByRole("button", { name: "Guardar cambios" }));
    expect(api.updateItem).toHaveBeenCalledWith({
      id: 1,
      body: {
        titulo: "Misión", texto: "", imagen_url: "", items: ["Calidad"],
        imagen_descripcion: "", imagen_fuente: "", imagen_fecha: "",
        // tarjetas: segunda imagen (R07), vacía si no se agregó
        imagen_reverso_url: "",
        imagen_reverso_descripcion: "", imagen_reverso_fuente: "", imagen_reverso_fecha: "",
      },
    });
    expect(props.onLiveChange).toHaveBeenLastCalledWith([expect.objectContaining({ items: ["Calidad"] })]);
    await waitFor(() => expect(screen.queryByRole("button", { name: "Guardar cambios" })).toBeNull());
  });

  it("una imagen elegida como archivo se sube con multipart", async () => {
    const { user } = renderItems([item()]);
    await user.click(screen.getByRole("button", { name: /Agregar imagen/ }));
    await user.click(screen.getByRole("button", { name: "Subir archivo" }));
    const png = new File(["x"], "t.png", { type: "image/png" });
    await user.upload(document.querySelector('input[type="file"]') as HTMLInputElement, png);
    expect(document.querySelector("img")).toHaveAttribute("src", expect.stringMatching(/^blob:/));

    // la imagen de la tarjeta también exige su pie
    await user.click(screen.getByRole("button", { name: "Guardar cambios" }));
    expect(api.updateItem).not.toHaveBeenCalled();
    expect(api.swal).toHaveBeenCalledWith(expect.objectContaining({ title: "Falta el pie de imagen" }));

    await user.type(screen.getByRole("textbox", { name: /Descripción/ }), "Oficinas");
    await user.type(screen.getByRole("textbox", { name: /Fecha/ }), "2024");
    await user.click(screen.getByRole("button", { name: "Guardar cambios" }));
    const fd = api.updateItem.mock.calls[0][0].body as FormData;
    expect(fd.get("imagen_archivo")).toBe(png);
    expect(fd.get("imagen_descripcion")).toBe("Oficinas");
    expect(fd.get("imagen_fecha")).toBe("2024");
  });

  it("'guardar todo' (al cerrar la hoja) guarda solo las filas con cambios y reporta fallos", async () => {
    const { props, user } = renderItems([item({ id: 1 }), item({ id: 2, orden: 2 })]);
    const guardarTodo = props.onRegisterSaveAll.mock.calls[0][0] as () => Promise<boolean>;
    await expect(guardarTodo()).resolves.toBe(true);
    expect(api.updateItem).not.toHaveBeenCalled();

    await user.type(screen.getAllByPlaceholderText("Título")[1], "B");
    api.updateItem.mockReturnValue(falla());
    await expect(guardarTodo()).resolves.toBe(false);
    expect(api.updateItem).toHaveBeenCalledWith(expect.objectContaining({ id: 2 }));
    expect(api.swal).toHaveBeenCalledWith(expect.objectContaining({ text: "No se pudo guardar el ítem." }));
  });

  it("eliminar pide confirmación con el nombre del ítem", async () => {
    const { user } = renderItems([item({ id: 4 })]);
    // fila: [eliminar] es el único IconBtn cuando hay un solo ítem
    await user.click(screen.getByText("Tarjeta 1").parentElement!.querySelector("button")!);
    expect(api.swal).toHaveBeenCalledWith(expect.objectContaining({ title: "¿Eliminar tarjeta 1?" }));
    expect(api.deleteItem).toHaveBeenCalledWith(4);
  });

  it("agregar crea el ítem al final con orden consecutivo", async () => {
    const { user } = renderItems([item(), item({ id: 2, orden: 2 })]);
    await user.click(screen.getByRole("button", { name: "Agregar tarjeta" }));
    expect(api.createItem).toHaveBeenCalledWith(expect.objectContaining({ bloque: 9, orden: 3 }));
  });

  it("los botones de ícono de cada ítem tienen nombre accesible", () => {
    renderItems([item(), item({ id: 2, orden: 2 })]);
    const sinNombre = screen.getAllByRole("button").filter((b) => !b.textContent?.trim() && !b.getAttribute("aria-label") && !b.title);
    expect(sinNombre).toHaveLength(0);
    expect(screen.getByRole("button", { name: "Bajar tarjeta 1" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Subir tarjeta 2" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Eliminar tarjeta 2" })).toBeInTheDocument();
  });
});

// ── Vista previa en vivo ─────────────────────────────────────────────
describe("buildPreviewBloque", () => {
  it("quitar la imagen (imagen_url vacía) anula también el archivo guardado", () => {
    const b = bloqueEditor({ tipo_codigo: "texto-imagen", imagen_archivo: "https://api.test/media/a.png" });
    expect(buildPreviewBloque(b, { imagen_url: "" }, null).imagen_archivo).toBeNull();
    expect(buildPreviewBloque(b, {}, null).imagen_archivo).toBe("https://api.test/media/a.png");
  });

  it("los ítems en edición reemplazan a los guardados", () => {
    const b = bloqueEditor({ bloque_items: [item({ titulo: "Viejo" })] });
    expect(buildPreviewBloque(b, {}, [item({ titulo: "Nuevo" })]).bloque_items![0].titulo).toBe("Nuevo");
    expect(buildPreviewBloque(b, {}, null).bloque_items![0].titulo).toBe("Viejo");
  });

  it("una lista vaciada en el formulario se respeta (no vuelve a la guardada)", () => {
    const b = bloqueEditor({ items: ["a", "b"] });
    expect(buildPreviewBloque(b, { items: [] }, null).items).toEqual([]);
  });
});

// ── Reordenamiento par a par (módulos, lecciones, preguntas) ─────────
describe("swapOrden", () => {
  it("intercambia usando un orden temporal para no chocar con la restricción única", async () => {
    const calls: unknown[] = [];
    const fn = (arg: unknown) => { calls.push(arg); return ok(); };
    await swapOrden({ id: 1, orden: 1 }, { id: 2, orden: 2 }, fn);
    expect(calls).toEqual([
      { id: 1, body: { orden: 1002 } },
      { id: 2, body: { orden: 1 } },
      { id: 1, body: { orden: 2 } },
    ]);
  });

  it("devuelve true cuando los tres pasos salen bien", async () => {
    await expect(swapOrden({ id: 1, orden: 1 }, { id: 2, orden: 2 }, () => ok())).resolves.toBe(true);
    expect(api.swal).not.toHaveBeenCalled();
  });

  it("si falla el 2.º paso, devuelve a su orden original al que ya se movió y avisa", async () => {
    const calls: { id: number; body: { orden: number } }[] = [];
    const fn = (arg: { id: number; body: { orden: number } }) => {
      calls.push(arg);
      return calls.length === 2 ? falla() : ok();
    };
    await expect(swapOrden({ id: 1, orden: 1 }, { id: 2, orden: 2 }, fn)).resolves.toBe(false);
    expect(calls).toEqual([
      { id: 1, body: { orden: 1002 } },
      { id: 2, body: { orden: 1 } },
      { id: 1, body: { orden: 1 } }, // reversión
    ]);
    expect(api.swal).toHaveBeenCalledWith(expect.objectContaining({ icon: "error" }));
  });

  it("si falla el 3.er paso, revierte ambos elementos", async () => {
    const calls: { id: number; body: { orden: number } }[] = [];
    const fn = (arg: { id: number; body: { orden: number } }) => {
      calls.push(arg);
      return calls.length === 3 ? falla() : ok();
    };
    await expect(swapOrden({ id: 1, orden: 1 }, { id: 2, orden: 2 }, fn)).resolves.toBe(false);
    expect(calls.slice(3)).toEqual([
      { id: 2, body: { orden: 2 } },
      { id: 1, body: { orden: 1 } },
    ]);
  });
});

// ── Catálogo de tipos ─────────────────────────────────────────────────
describe("bloque-utils", () => {
  it("normaliza mayúsculas y espacios del código", () => {
    expect(utils.normalizeTipo("  Texto-Imagen ")).toBe("texto-imagen");
    expect(utils.normalizeTipo(null)).toBe("");
  });

  it("oculta de la biblioteca los tipos sin implementar", () => {
    for (const c of ["texto-audio", "acordeon", "opcion-multiple"]) expect(utils.tipoImplementado(c)).toBe(false);
    // "Verdadero o falso" (R16) y "Solo imagen" (R15) ya se implementaron.
    for (const c of ["texto", "video", "tabla", "texto-tarjetas", "verdadero-falso", "solo-imagen"])
      expect(utils.tipoImplementado(c)).toBe(true);
  });

  it("los tipos con ítems se editan en hoja; el resto en el lienzo", () => {
    for (const c of utils.ITEM_TIPOS) expect(utils.esEdicionEnLienzo(c)).toBe(false);
    expect(utils.esEdicionEnLienzo("texto")).toBe(true);
    expect(utils.esEdicionEnLienzo("TEXTO-TARJETAS")).toBe(false);
  });

  it("nombra los ítems según el tipo", () => {
    expect(utils.itemLabelFor("texto-paneles")).toBe("Panel");
    expect(utils.itemLabelFor("texto-presentacion-paneles")).toBe("Diapositiva");
    expect(utils.itemLabelFor("texto-tarjetas")).toBe("Tarjeta");
  });
});

describe("LiveItemsEditor · segunda imagen de la tarjeta (R07)", () => {
  function renderItems(items: ContenidoBloqueItem[], codigo = "texto-tarjetas") {
    const props = { tipoCodigo: codigo, bloqueId: 9, items, onLiveChange: vi.fn(), onRegisterSaveAll: vi.fn() };
    render(<LiveItemsEditor {...props} />);
    return { props, user: userEvent.setup() };
  }
  const tarjeta = (over: Partial<ContenidoBloqueItem> = {}): ContenidoBloqueItem => ({
    id: 1, bloque: 9, orden: 1, titulo: "Misión", texto: "Servir", imagen_url: "https://img.test/f.png",
    imagen_archivo: null, imagen_descripcion: "Frente", items: [], ...over,
  });

  it("solo las tarjetas ofrecen la segunda imagen", () => {
    renderItems([tarjeta()], "texto-presentacion");
    expect(screen.queryByRole("button", { name: "Agregar segunda imagen" })).toBeNull();
  });

  it("la segunda imagen exige su propio pie antes de guardar", async () => {
    const { user } = renderItems([tarjeta()]);
    await user.click(screen.getByRole("button", { name: "Agregar segunda imagen" }));
    const url = screen.getAllByPlaceholderText("https://…").at(-1)!;
    await user.type(url, "https://img.test/r.png");
    await user.tab();
    expect(screen.getByRole("group", { name: "Pie de segunda imagen de tarjeta 1" })).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Guardar cambios" }));
    expect(api.updateItem).not.toHaveBeenCalled();
    expect(api.swal).toHaveBeenCalledWith(expect.objectContaining({ title: "Falta el pie de la segunda imagen" }));

    const grupo = screen.getByRole("group", { name: "Pie de segunda imagen de tarjeta 1" });
    await user.type(within(grupo).getByRole("textbox", { name: /Descripción/ }), "Equipo");
    await user.click(screen.getByRole("button", { name: "Guardar cambios" }));
    expect(api.updateItem).toHaveBeenCalledWith({
      id: 1,
      body: expect.objectContaining({
        imagen_url: "https://img.test/f.png",
        imagen_reverso_url: "https://img.test/r.png",
        imagen_reverso_descripcion: "Equipo",
      }),
    });
  });

  it("las dos imágenes como archivo viajan en el mismo envío", async () => {
    const { user } = renderItems([tarjeta({ imagen_url: "", imagen_descripcion: "" })]);
    await user.click(screen.getByRole("button", { name: "Agregar imagen" }));
    await user.click(screen.getAllByRole("button", { name: "Subir archivo" })[0]);
    const frente = new File(["a"], "frente.png", { type: "image/png" });
    await user.upload(document.querySelectorAll('input[type="file"]')[0] as HTMLInputElement, frente);
    await user.click(screen.getByRole("button", { name: "Agregar segunda imagen" }));
    const pestañas = screen.getAllByRole("button", { name: "Subir archivo" });
    await user.click(pestañas[pestañas.length - 1]);
    const reverso = new File(["b"], "reverso.png", { type: "image/png" });
    const inputs = document.querySelectorAll('input[type="file"]');
    await user.upload(inputs[inputs.length - 1] as HTMLInputElement, reverso);
    await user.type(within(screen.getByRole("group", { name: "Pie de imagen de tarjeta 1" })).getByRole("textbox", { name: /Descripción/ }), "Frente");
    await user.type(within(screen.getByRole("group", { name: "Pie de segunda imagen de tarjeta 1" })).getByRole("textbox", { name: /Descripción/ }), "Reverso");
    await user.click(screen.getByRole("button", { name: "Guardar cambios" }));

    const fd = api.updateItem.mock.calls[0][0].body as FormData;
    expect(fd.get("imagen_archivo")).toBe(frente);
    expect(fd.get("imagen_reverso_archivo")).toBe(reverso);
    expect(fd.get("imagen_descripcion")).toBe("Frente");
    expect(fd.get("imagen_reverso_descripcion")).toBe("Reverso");
  });
});
