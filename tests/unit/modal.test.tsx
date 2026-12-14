import { describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { Modal } from "@/app/components/common/modal";

function setup(show: boolean, closeable = true) {
  const onClose = vi.fn();
  const utils = render(
    <Modal show={show} onClose={onClose} closeable={closeable}>
      <button type="button">Dentro del modal</button>
    </Modal>,
  );
  return { onClose, ...utils };
}

describe("Modal", () => {
  it("se monta en document.body (portal) desde el primer render en el navegador", () => {
    setup(true);
    expect(document.body.querySelector('[role="dialog"]')).not.toBeNull();
  });

  it("abierto: es un diálogo modal y bloquea el scroll de la página", () => {
    setup(true);
    expect(screen.getByRole("dialog")).toHaveAttribute("aria-modal", "true");
    expect(document.body.style.overflow).toBe("hidden");
  });

  it("cerrado: no se anuncia como diálogo ni se puede enfocar su contenido", () => {
    setup(false);
    expect(screen.queryByRole("dialog")).toBeNull();
    const contenedor = screen.getByText("Dentro del modal", { selector: "button" }).closest("[aria-hidden]")!;
    expect(contenedor).toHaveAttribute("aria-hidden", "true");
    expect(contenedor).toHaveAttribute("inert");
  });

  it("Escape lo cierra solo si está abierto y es cerrable", async () => {
    const abierto = setup(true);
    await userEvent.keyboard("{Escape}");
    expect(abierto.onClose).toHaveBeenCalledOnce();
    abierto.unmount();

    const fijo = setup(true, false);
    await userEvent.keyboard("{Escape}");
    expect(fijo.onClose).not.toHaveBeenCalled();
  });

  it("un clic fuera cierra; un clic dentro no", async () => {
    const { onClose } = setup(true);
    await userEvent.click(screen.getByRole("button", { name: "Dentro del modal" }));
    expect(onClose).not.toHaveBeenCalled();
    await userEvent.click(screen.getByRole("dialog"));
    expect(onClose).toHaveBeenCalledOnce();
  });

  it("al desmontarse libera el scroll de la página", () => {
    const { unmount } = setup(true);
    unmount();
    expect(document.body.style.overflow).toBe("");
  });
});
