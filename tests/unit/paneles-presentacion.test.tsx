import { describe, expect, it } from "vitest";
import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import BloqueRenderer from "@/app/components/plataforma/bloque-renderer";
import type { ContenidoBloqueItemPlataforma } from "@/redux/features/types/capacitacion/plataforma-types";
import { bloquePlataforma } from "./fixtures";

// Reporte dic 2026, apartado 4 (opción B): presentación y paneles conservan
// cada uno un uso propio.

function item(id: number, titulo: string, over: Partial<ContenidoBloqueItemPlataforma> = {}) {
  return {
    id, orden: id, titulo, texto: `Texto de ${titulo}`, imagen_url: null, imagen_archivo: null,
    imagen_descripcion: "", items: null, ...over,
  } as ContenidoBloqueItemPlataforma;
}
const tres = [item(1, "Misión"), item(2, "Visión"), item(3, "Valores")];

describe("Presentación: avance en orden con flechas y barra de progreso", () => {
  it("avanza en orden, sin dar la vuelta, e indica el progreso", async () => {
    render(<BloqueRenderer bloque={bloquePlataforma({ tipo_codigo: "texto-presentacion", bloque_items: tres })} />);
    const anterior = screen.getByRole("button", { name: "Diapositiva anterior" });
    const siguiente = screen.getByRole("button", { name: "Siguiente diapositiva" });
    expect(screen.getByText("Diapositiva 1 de 3")).toBeInTheDocument();
    expect(anterior).toBeDisabled();
    // solo la diapositiva visible está en el árbol accesible
    expect(screen.getByRole("heading", { name: "Misión" })).toBeInTheDocument();
    expect(screen.queryByRole("heading", { name: "Visión" })).toBeNull();

    await userEvent.click(siguiente);
    await userEvent.click(siguiente);
    expect(screen.getByText("Diapositiva 3 de 3")).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Valores" })).toBeInTheDocument();
    expect(siguiente).toBeDisabled();
    expect(screen.queryAllByRole("tab")).toHaveLength(0);
  });

  it("el bloque combinado se muestra como presentación", () => {
    render(<BloqueRenderer bloque={bloquePlataforma({ tipo_codigo: "texto-presentacion-paneles", bloque_items: tres })} />);
    expect(screen.getByText("Diapositiva 1 de 3")).toBeInTheDocument();
  });
});

describe("Paneles: pestañas en cualquier orden", () => {
  it("abre cualquier panel con su pestaña y marca la activa", async () => {
    render(<BloqueRenderer bloque={bloquePlataforma({ tipo_codigo: "texto-paneles", bloque_items: tres })} />);
    const lista = screen.getByRole("tablist", { name: "Paneles" });
    const tabs = within(lista).getAllByRole("tab");
    expect(tabs.map((t) => t.textContent)).toEqual(["Misión", "Visión", "Valores"]);
    expect(tabs[0]).toHaveAttribute("aria-selected", "true");

    await userEvent.click(tabs[2]);
    expect(tabs[2]).toHaveAttribute("aria-selected", "true");
    expect(tabs[0]).toHaveAttribute("aria-selected", "false");
    const panel = screen.getByRole("tabpanel", { name: "Valores" });
    expect(panel).toHaveTextContent("Texto de Valores");
    expect(screen.queryByRole("button", { name: "Siguiente diapositiva" })).toBeNull();
  });

  it("se recorre con el teclado (flechas, Inicio y Fin) y solo la activa es tabulable", async () => {
    render(<BloqueRenderer bloque={bloquePlataforma({ tipo_codigo: "texto-paneles", bloque_items: tres })} />);
    const tabs = screen.getAllByRole("tab");
    expect(tabs.map((t) => t.tabIndex)).toEqual([0, -1, -1]);
    await userEvent.tab();
    expect(tabs[0]).toHaveFocus();
    await userEvent.keyboard("{ArrowLeft}");
    expect(tabs[2]).toHaveFocus();
    expect(tabs[2]).toHaveAttribute("aria-selected", "true");
    await userEvent.keyboard("{Home}");
    expect(tabs[0]).toHaveFocus();
    await userEvent.keyboard("{End}{ArrowRight}");
    expect(tabs[0]).toHaveFocus();
  });

  it("muestra la imagen completa en 4:3 junto al texto, con su pie", () => {
    const { container } = render(
      <BloqueRenderer
        bloque={bloquePlataforma({
          tipo_codigo: "texto-paneles",
          bloque_items: [item(1, "Planta", { imagen_url: "https://img/p.png", imagen_descripcion: "Planta Tuxtla" })],
        })}
      />,
    );
    const img = screen.getByRole("img", { name: "Planta Tuxtla" });
    expect(img).toHaveClass("object-contain");
    expect(container.querySelector(".aspect-\\[4\\/3\\]")).toContainElement(img);
    expect(screen.getByText("Planta Tuxtla")).toBeInTheDocument();
  });

  it("un panel sin título se nombra por su número", () => {
    render(<BloqueRenderer bloque={bloquePlataforma({ tipo_codigo: "texto-paneles", bloque_items: [item(1, "")] })} />);
    expect(screen.getByRole("tab", { name: "Panel 1" })).toBeInTheDocument();
  });
});
