import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { bloqueEditor } from "./fixtures";

// R09/R10 (reporte dic 2026): "Al subir un MP4 y guardar, el video desaparece
// sin aviso y el bloque queda vacío."

const api = vi.hoisted(() => ({
  update: vi.fn(),
  swal: vi.fn(),
}));

vi.mock("@/redux/features/capacitacion/capacitacionApiSlice", async (importOriginal) => ({
  ...(await importOriginal<object>()),
  useUpdateBloqueMutation: () => [api.update, { isLoading: false }],
  useDeleteBloqueMutation: () => [vi.fn(), { isLoading: false }],
  useCreateBloqueMutation: () => [vi.fn(), { isLoading: false }],
}));
vi.mock("sweetalert2", () => ({ default: { fire: api.swal } }));

const { LienzoBloqueCard } = await import("@/app/components/dash/capacitacion/bloques/lienzo-bloque-card");

function renderCard(over: Parameters<typeof bloqueEditor>[0] = {}, selected = true) {
  const props = {
    bloque: bloqueEditor(over),
    selected,
    onSelect: vi.fn(),
    onSaved: vi.fn(),
    onDeleted: vi.fn(),
    onDuplicate: vi.fn(),
    registerSave: vi.fn(),
  };
  const utils = render(<LienzoBloqueCard {...props} />);
  return { ...utils, props, user: userEvent.setup() };
}

async function elegirMp4(user: ReturnType<typeof userEvent.setup>, nombre = "bienvenida.mp4") {
  await user.click(screen.getByRole("button", { name: /(Agregar|Cambiar) video/ }));
  await user.click(screen.getByRole("button", { name: "Subir archivo" }));
  const mp4 = new File(["fake-mp4"], nombre, { type: "video/mp4" });
  await user.upload(document.querySelector('input[type="file"]') as HTMLInputElement, mp4);
  return mp4;
}

beforeEach(() => {
  api.update.mockReset().mockReturnValue({ unwrap: () => Promise.resolve({}) });
  api.swal.mockReset();
});

describe("Bloque de video en el lienzo", () => {
  it("muestra el MP4 elegido en la vista previa ANTES de guardar", async () => {
    const { container, user } = renderCard();
    expect(container.querySelector("video")).toBeNull();
    await elegirMp4(user);
    const video = container.querySelector("video");
    expect(video).not.toBeNull();
    expect(video!.getAttribute("src")).toMatch(/^blob:/);
  });

  it("'Guardar y cerrar' sube el archivo como video_archivo y colapsa el bloque", async () => {
    const { props, user } = renderCard();
    const mp4 = await elegirMp4(user);
    await user.click(screen.getByRole("button", { name: /Guardar y cerrar/ }));

    expect(api.update).toHaveBeenCalledOnce();
    const { id, body } = api.update.mock.calls[0][0];
    expect(id).toBe(10);
    expect(body).toBeInstanceOf(FormData);
    expect((body as FormData).get("video_archivo")).toBe(mp4);
    await waitFor(() => expect(props.onSelect).toHaveBeenCalled());
    expect(props.onSaved).toHaveBeenCalled();
  });

  it("si el servidor rechaza la subida, avisa y NO cierra el bloque", async () => {
    api.update.mockReturnValue({ unwrap: () => Promise.reject({ status: 413 }) });
    const { props, user } = renderCard();
    await elegirMp4(user);
    await user.click(screen.getByRole("button", { name: /Guardar y cerrar/ }));

    await waitFor(() =>
      expect(api.swal).toHaveBeenCalledWith(expect.objectContaining({ icon: "error", text: "No se pudo guardar." })),
    );
    expect(props.onSelect).not.toHaveBeenCalled();
  });

  it("después de guardar, el bloque colapsado sigue mostrando el video (no 'desaparece')", () => {
    const { container } = renderCard({ video_stream_url: "https://api.test/api/capacitacion/stream/10/" }, false);
    expect(container.querySelector("video")).toHaveAttribute("src", "https://api.test/api/capacitacion/stream/10/");
    expect(screen.queryByText("Este bloque no tiene video todavía.")).toBeNull();
  });

  it("al abrir un bloque con MP4 guardado, el video se ve mientras se edita", () => {
    const { container } = renderCard({ video_stream_url: "https://api.test/api/capacitacion/stream/10/" });
    expect(container.querySelector("video")).toHaveAttribute("src", "https://api.test/api/capacitacion/stream/10/");
  });

  it("cambiar a un enlace de YouTube guarda el enlace como JSON (sin archivo)", async () => {
    const { container, user } = renderCard({ video_stream_url: "https://api.test/api/capacitacion/stream/10/" });
    await user.click(screen.getByRole("button", { name: "Agregar video" }));
    await user.type(screen.getByPlaceholderText(/youtube/), "https://youtu.be/abc");
    await user.tab();
    expect(container.querySelector("iframe")).toHaveAttribute("src", "https://www.youtube.com/embed/abc");

    await user.click(screen.getByRole("button", { name: /Guardar y cerrar/ }));
    const { body } = api.update.mock.calls[0][0];
    expect(body).not.toBeInstanceOf(FormData);
    expect(body.video_url).toBe("https://youtu.be/abc");
  });

  it("un bloque colapsado se abre con teclado (Enter)", async () => {
    const { container, props, user } = renderCard({}, false);
    // div (no el asa de arrastre, que también es role=button)
    const area = container.querySelector<HTMLElement>('div[role="button"][tabindex="0"]')!;
    area.focus();
    await user.keyboard("{Enter}");
    expect(props.onSelect).toHaveBeenCalled();
  });
});

describe("Bloque de texto en el lienzo", () => {
  it("guarda los párrafos tal como están, sin aplanarlos", async () => {
    const { user } = renderCard({ tipo_codigo: "texto", tipo_nombre: "Texto", texto: "<p>Uno</p><p>Dos</p>" });
    await user.click(screen.getByRole("button", { name: /Guardar y cerrar/ }));
    const { body } = api.update.mock.calls[0][0];
    expect(body.texto).toBe("<p>Uno</p><p>Dos</p>");
  });
});
