import { describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import BloqueRenderer, { PieDeImagenEdicion, piePartes } from "@/app/components/plataforma/bloque-renderer";
import {
  appendPieDeImagen,
  faltaPieDeImagen,
  mensajeDeError,
  pieDe,
  MENSAJE_PIE_FALTANTE,
} from "@/app/components/dash/capacitacion/bloques/bloque-utils";
import { buildPreviewBloque, toBloqueContenido } from "@/app/components/dash/capacitacion/bloques/bloques-section";
import type { ContenidoBloqueItemPlataforma } from "@/redux/features/types/capacitacion/plataforma-types";
import { bloqueEditor, bloquePlataforma } from "./fixtures";

// Pie de imagen: descripción (obligatoria) · fuente · fecha, bajo cada imagen
// del contenido del curso; la descripción es también el texto alternativo.

const IMG = "https://img.example.test/planta.png";

function item(over: Partial<ContenidoBloqueItemPlataforma> = {}): ContenidoBloqueItemPlataforma {
  return {
    id: 1, bloque: 1, orden: 1, titulo: "Visión", texto: "", imagen_url: IMG, imagen_archivo: null, items: [],
    ...over,
  };
}

describe("Pie de imagen · lo que ve el colaborador", () => {
  it("la imagen de 'Texto con imagen' va en una figura con su pie y la descripción como alt", () => {
    render(
      <BloqueRenderer
        bloque={bloquePlataforma({
          tipo_codigo: "texto-imagen",
          imagen_url: IMG,
          texto: "<p>Texto del bloque</p>",
          imagen_descripcion: "Planta Tuxtla",
          imagen_fuente: "Archivo GF",
          imagen_fecha: "Marzo 2024",
        })}
      />,
    );
    const figura = screen.getByRole("figure");
    expect(figura.querySelector("figcaption")).toHaveTextContent("Planta Tuxtla · Fuente: Archivo GF · Marzo 2024");
    expect(screen.getByRole("img", { name: "Planta Tuxtla" })).toHaveAttribute("src", IMG);
  });

  it("omite las partes vacías del pie", () => {
    render(
      <BloqueRenderer
        bloque={bloquePlataforma({ tipo_codigo: "texto-imagen", imagen_url: IMG, imagen_descripcion: "Solo descripción" })}
      />,
    );
    expect(screen.getByRole("figure")).toHaveTextContent(/^Solo descripción$/);
  });

  it("un bloque antiguo sin pie sigue mostrando la imagen, con el texto del bloque como alt", () => {
    const { container } = render(
      <BloqueRenderer bloque={bloquePlataforma({ tipo_codigo: "texto-imagen", imagen_url: IMG, texto: "<p>Equipo</p>" })} />,
    );
    expect(screen.getByRole("img", { name: "Equipo" })).toBeInTheDocument();
    expect(container.querySelector("figcaption")).toBeNull();
  });

  it("cada tarjeta con imagen muestra su pie", () => {
    render(
      <BloqueRenderer
        bloque={bloquePlataforma({
          tipo_codigo: "texto-tarjetas",
          bloque_items: [
            item({ id: 1, titulo: "Misión", imagen_descripcion: "Oficinas", imagen_fecha: "2022" }),
            item({ id: 2, titulo: "Sin imagen", imagen_url: null }),
          ],
        })}
      />,
    );
    expect(screen.getByRole("img", { name: "Oficinas" })).toBeInTheDocument();
    expect(screen.getByText("Oficinas · 2022")).toBeInTheDocument();
    expect(screen.getAllByRole("figure")).toHaveLength(2);
    expect(document.querySelectorAll("figcaption")).toHaveLength(1);
  });

  it("la diapositiva muestra el pie de su imagen", () => {
    render(
      <BloqueRenderer
        bloque={bloquePlataforma({
          tipo_codigo: "texto-presentacion",
          bloque_items: [item({ imagen_descripcion: "Fundadores", imagen_fuente: "Museo GF" })],
        })}
      />,
    );
    expect(screen.getByRole("img", { name: "Fundadores" })).toBeInTheDocument();
    expect(screen.getByText("Fundadores · Fuente: Museo GF")).toBeInTheDocument();
  });

  it("piePartes recorta espacios y descarta lo vacío", () => {
    expect(piePartes({ imagen_descripcion: "  A ", imagen_fuente: " ", imagen_fecha: "2020" })).toEqual(["A", "2020"]);
    expect(piePartes(null)).toEqual([]);
  });
});

describe("Pie de imagen · campos del editor", () => {
  it("la descripción es obligatoria y se marca como inválida mientras esté vacía", async () => {
    const onChange = vi.fn();
    const { rerender } = render(<PieDeImagenEdicion pie={{}} onChange={onChange} />);
    const grupo = screen.getByRole("group", { name: "Pie de imagen" });
    const descripcion = screen.getByRole("textbox", { name: /Descripción/ });
    expect(grupo).toBeInTheDocument();
    expect(descripcion).toBeRequired();
    expect(descripcion).toHaveAttribute("aria-invalid", "true");
    expect(descripcion).toHaveAccessibleDescription("La descripción del pie de imagen es obligatoria.");

    await userEvent.type(screen.getByRole("textbox", { name: /Fecha/ }), "2");
    expect(onChange).toHaveBeenLastCalledWith({ imagen_descripcion: "", imagen_fuente: "", imagen_fecha: "2" });

    rerender(<PieDeImagenEdicion pie={{ imagen_descripcion: "Planta" }} onChange={onChange} />);
    expect(screen.getByRole("textbox", { name: /Descripción/ })).toHaveAttribute("aria-invalid", "false");
    expect(screen.queryByText(/es obligatoria/)).toBeNull();
  });

  it("en edición, el bloque con imagen muestra los campos del pie y avisa cada cambio completo", async () => {
    const onPieChange = vi.fn();
    render(
      <BloqueRenderer
        bloque={bloquePlataforma({ tipo_codigo: "texto-imagen", imagen_url: IMG, imagen_fuente: "GF" })}
        modoEdicion={{ onPieChange }}
      />,
    );
    await userEvent.type(screen.getByRole("textbox", { name: /Descripción/ }), "P");
    expect(onPieChange).toHaveBeenLastCalledWith({ imagen_descripcion: "P", imagen_fuente: "GF", imagen_fecha: "" });
  });

  it("en edición, sin imagen no se muestran los campos del pie", () => {
    render(<BloqueRenderer bloque={bloquePlataforma({ tipo_codigo: "texto-imagen" })} modoEdicion={{}} />);
    expect(screen.queryByRole("group", { name: /Pie de imagen/ })).toBeNull();
  });

  it("el área de texto enriquecido tiene nombre accesible", async () => {
    render(<BloqueRenderer bloque={bloquePlataforma({ tipo_codigo: "texto-imagen" })} modoEdicion={{}} />);
    expect(await screen.findByRole("textbox", { name: "Escribe un texto para acompañar la imagen" })).toBeInTheDocument();
  });
});

describe("Pie de imagen · utilidades", () => {
  it("faltaPieDeImagen solo exige descripción cuando hay imagen", () => {
    expect(faltaPieDeImagen(false, {})).toBe(false);
    expect(faltaPieDeImagen(true, { imagen_descripcion: "   " })).toBe(true);
    expect(faltaPieDeImagen(true, { imagen_descripcion: "Ok" })).toBe(false);
  });

  it("appendPieDeImagen agrega los tres campos recortados al FormData", () => {
    const fd = new FormData();
    appendPieDeImagen(fd, { imagen_descripcion: " Planta ", imagen_fecha: "2024" });
    expect(Object.fromEntries(fd)).toEqual({ imagen_descripcion: "Planta", imagen_fuente: "", imagen_fecha: "2024" });
  });

  it("mensajeDeError usa el mensaje del backend sobre el pie si lo hay", () => {
    expect(mensajeDeError({ data: { imagen_descripcion: [MENSAJE_PIE_FALTANTE] } }, "x")).toBe(MENSAJE_PIE_FALTANTE);
    expect(mensajeDeError({ status: 500 }, "No se pudo guardar.")).toBe("No se pudo guardar.");
  });

  it("pieDe completa con cadenas vacías", () => {
    expect(pieDe({ imagen_fuente: null })).toEqual({ imagen_descripcion: "", imagen_fuente: "", imagen_fecha: "" });
  });

  it("la vista previa del editor usa el pie en edición sobre el guardado", () => {
    const b = bloqueEditor({ imagen_descripcion: "Guardada", imagen_fuente: "GF" });
    expect(toBloqueContenido(b)).toMatchObject({ imagen_descripcion: "Guardada", imagen_fuente: "GF", imagen_fecha: "" });
    expect(buildPreviewBloque(b, { imagen_descripcion: "Nueva" }, null)).toMatchObject({
      imagen_descripcion: "Nueva", imagen_fuente: "GF",
    });
  });
});
