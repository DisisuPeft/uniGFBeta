import { describe, expect, it, vi } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import BloqueRenderer, { RichTextEditable } from "@/app/components/plataforma/bloque-renderer";
import { alineacionDesdeEstilo, sanitizeRichText } from "@/app/components/dash/capacitacion/bloques/bloque-utils";
import type { ContenidoBloqueItemPlataforma } from "@/redux/features/types/capacitacion/plataforma-types";
import { bloquePlataforma } from "./fixtures";

// Reporte de áreas de mejora (dic 2026): R07, R08 y R11.

function tarjeta(over: Partial<ContenidoBloqueItemPlataforma> = {}): ContenidoBloqueItemPlataforma {
  return {
    id: 1, bloque: 1, orden: 1, titulo: "Misión", texto: "Servir con calidad",
    imagen_url: "https://img.test/frente.png", imagen_archivo: null, imagen_descripcion: "Oficinas",
    imagen_reverso_url: "https://img.test/reverso.png", imagen_reverso_descripcion: "Equipo",
    imagen_reverso_fuente: "Archivo GF", items: [], ...over,
  };
}

describe("R07 · tarjeta con segunda imagen", () => {
  it("se voltea con clic: el reverso muestra la segunda imagen, el texto y su pie", async () => {
    render(<BloqueRenderer bloque={bloquePlataforma({ tipo_codigo: "texto-tarjetas", bloque_items: [tarjeta()] })} />);
    const boton = screen.getByRole("button", { name: /Misión/ });
    expect(boton).toHaveAttribute("aria-pressed", "false");
    expect(screen.getByRole("img", { name: "Oficinas" })).toBeInTheDocument();
    // la cara oculta no está en el árbol accesible
    expect(screen.queryByRole("img", { name: "Equipo" })).toBeNull();
    expect(screen.getByText("Oficinas")).toBeInTheDocument();

    await userEvent.click(boton);
    expect(boton).toHaveAttribute("aria-pressed", "true");
    expect(screen.getByRole("img", { name: "Equipo" })).toBeInTheDocument();
    expect(screen.queryByRole("img", { name: "Oficinas" })).toBeNull();
    expect(screen.getByRole("button", { name: /Servir con calidad/ })).toBe(boton);
    expect(screen.getByText("Equipo · Fuente: Archivo GF")).toBeInTheDocument();
  });

  it("se voltea también con el teclado", async () => {
    render(<BloqueRenderer bloque={bloquePlataforma({ tipo_codigo: "texto-tarjetas", bloque_items: [tarjeta()] })} />);
    await userEvent.tab();
    await userEvent.keyboard("{Enter}");
    expect(screen.getByRole("button", { name: /Servir/ })).toHaveAttribute("aria-pressed", "true");
    await userEvent.keyboard(" ");
    expect(screen.getByRole("button", { name: /Misión/ })).toHaveAttribute("aria-pressed", "false");
  });

  it("una tarjeta sin segunda imagen no se voltea", () => {
    render(
      <BloqueRenderer
        bloque={bloquePlataforma({
          tipo_codigo: "texto-tarjetas",
          bloque_items: [tarjeta({ imagen_reverso_url: "", imagen_reverso_descripcion: "" })],
        })}
      />,
    );
    expect(screen.queryByRole("button")).toBeNull();
    expect(screen.getByText("Servir con calidad")).toBeInTheDocument();
  });
});

describe("R08 · alineación centrada y justificada", () => {
  it("el saneamiento conserva solo las clases de alineación en <p>", () => {
    expect(sanitizeRichText('<p class="text-center">a</p><p class="text-justify">b</p>')).toBe(
      '<p class="text-center">a</p><p class="text-justify">b</p>',
    );
    expect(sanitizeRichText('<p class="fixed inset-0">x</p>')).toBe("<p>x</p>");
    expect(sanitizeRichText('<li class="text-center">x</li>')).toBe("<li>x</li>");
    expect(sanitizeRichText('<p class="text-center fixed">x</p>')).toBe("<p>x</p>");
  });

  it("al pegar desde Google Docs, el estilo text-align se traduce a la clase", () => {
    const pegado =
      '<p dir="ltr" style="line-height:1.38;text-align: center;"><span>Título</span></p>' +
      '<p style="text-align: justify;">Cuerpo</p><p style="text-align: right">Otro</p>';
    expect(sanitizeRichText(alineacionDesdeEstilo(pegado))).toBe(
      '<p class="text-center">Título</p><p class="text-justify">Cuerpo</p><p>Otro</p>',
    );
  });

  it("la barra ofrece izquierda, centrar y justificar; centrar guarda la clase", async () => {
    const onChange = vi.fn();
    render(<RichTextEditable value="<p>Hola</p>" onChange={onChange} variante="prosa" placeholder="Texto…" className="" />);
    const centrar = await screen.findByRole("button", { name: "Centrar" });
    expect(screen.getByRole("button", { name: "Justificar" })).toHaveAttribute("aria-pressed", "false");
    expect(screen.getByRole("button", { name: "Alinear a la izquierda" })).toHaveAttribute("aria-pressed", "true");
    await userEvent.click(centrar);
    await waitFor(() => expect(onChange).toHaveBeenLastCalledWith('<p class="text-center">Hola</p>'));
    expect(centrar).toHaveAttribute("aria-pressed", "true");

    await userEvent.click(screen.getByRole("button", { name: "Justificar" }));
    await waitFor(() => expect(onChange).toHaveBeenLastCalledWith('<p class="text-justify">Hola</p>'));
    await userEvent.click(screen.getByRole("button", { name: "Alinear a la izquierda" }));
    await waitFor(() => expect(onChange).toHaveBeenLastCalledWith("<p>Hola</p>"));
  });

  it("el colaborador ve el párrafo con su alineación", () => {
    const { container } = render(
      <BloqueRenderer bloque={bloquePlataforma({ texto: '<p class="text-center">Bienvenida</p>' })} />,
    );
    expect(container.querySelector("p.text-center")).toHaveTextContent("Bienvenida");
  });
});

describe("R11 · texto en el bloque con video", () => {
  it("en el editor, 'Texto con video' tiene su campo de texto con formato", async () => {
    const onTextoChange = vi.fn();
    render(
      <BloqueRenderer bloque={bloquePlataforma({ tipo_codigo: "texto-video", texto: "" })} modoEdicion={{ onTextoChange }} />,
    );
    expect(await screen.findByRole("textbox", { name: "Escribe un texto para acompañar el video" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Negrita" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Centrar" })).toBeInTheDocument();
  });

  it("el bloque 'Video' (sin texto) no muestra el campo", () => {
    render(<BloqueRenderer bloque={bloquePlataforma({ tipo_codigo: "video", texto: "" })} modoEdicion={{}} />);
    expect(screen.queryByRole("textbox", { name: /acompañar el video/ })).toBeNull();
  });

  it("el colaborador ve el texto bajo el video, con su formato", () => {
    const { container } = render(
      <BloqueRenderer
        bloque={bloquePlataforma({
          tipo_codigo: "texto-video",
          video_url: "https://www.youtube.com/watch?v=abc",
          texto: '<p class="text-justify"><strong>Mira</strong> el video</p>',
        })}
      />,
    );
    expect(container.querySelector("iframe, video")).not.toBeNull();
    expect(container.querySelector("p.text-justify strong")).toHaveTextContent("Mira");
  });

  it("un 'Texto con video' con solo texto muestra el texto", () => {
    render(<BloqueRenderer bloque={bloquePlataforma({ tipo_codigo: "texto-video", texto: "<p>Solo texto</p>" })} />);
    expect(screen.getByText("Solo texto")).toBeInTheDocument();
  });
});
