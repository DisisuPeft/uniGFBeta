import { describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import BloqueRenderer, { MediaEdicion } from "@/app/components/plataforma/bloque-renderer";
import {
  errorDeArchivo,
  FORMATOS_IMAGEN,
  medidaPara,
  textoRecomendacion,
} from "@/app/components/dash/capacitacion/bloques/medidas-imagen";
import {
  camposVerdaderoFalso,
  faltaRespuestaCorrecta,
  mensajeDeError,
} from "@/app/components/dash/capacitacion/bloques/bloque-utils";
import { buildPreviewBloque, fileFieldFor } from "@/app/components/dash/capacitacion/bloques/bloques-section";
import AyudaView from "@/app/components/plataforma/ayuda-view";
import type { ContenidoBloque } from "@/redux/features/types/capacitacion/types";
import { bloquePlataforma } from "./fixtures";

// Reporte de áreas de mejora (dic 2026): R14 medidas de imagen, R15 bloque
// "Solo imagen", R16 "Verdadero o falso", R19 ayuda.

const MB = 1024 * 1024;
function archivo(nombre: string, tipo: string, bytes: number): File {
  const f = new File(["x"], nombre, { type: tipo });
  Object.defineProperty(f, "size", { value: bytes });
  return f;
}

describe("R14 · medidas de imagen por tipo de bloque", () => {
  it("cada tipo tiene la medida aprobada", () => {
    expect(medidaPara("texto-imagen")).toMatchObject({ proporcion: "16:9", ancho: 1600, alto: 900, pesoMax: 2 * MB });
    expect(medidaPara("solo-imagen")).toMatchObject({ ancho: 1920, alto: 1080, pesoMax: 3 * MB });
    expect(medidaPara("texto-presentacion")).toMatchObject({ ancho: 1600, alto: 900, pesoMax: 2 * MB });
    expect(medidaPara("texto-paneles")).toMatchObject({ proporcion: "4:3", ancho: 1280, alto: 960, pesoMax: 1.5 * MB });
    expect(medidaPara(" Texto-Tarjetas ")).toMatchObject({ proporcion: "4:3", ancho: 800, alto: 600, pesoMax: 1 * MB });
  });

  it("la recomendación dice medida, proporción, formatos y peso", () => {
    expect(textoRecomendacion(medidaPara("texto-tarjetas"))).toBe(
      "Recomendado: 800 × 600 px (4:3), JPG, PNG o WebP, máximo 1 MB.",
    );
    expect(textoRecomendacion(medidaPara("texto-paneles"))).toContain("máximo 1.5 MB");
  });

  it("rechaza otro formato o un archivo más pesado; acepta JPG, PNG y WebP", () => {
    const m = medidaPara("texto-tarjetas");
    expect(errorDeArchivo(archivo("a.gif", "image/gif", 1000), m)).toMatch(/^Formato no permitido/);
    expect(errorDeArchivo(archivo("a.jpg", "image/jpeg", 1.5 * MB), m)).toBe(
      "La imagen pesa 1.5 MB y el máximo para «Tarjeta» es 1 MB. " + textoRecomendacion(m),
    );
    for (const tipo of ["image/jpeg", "image/png", "image/webp"])
      expect(errorDeArchivo(archivo("a", tipo, MB), m)).toBeNull();
  });

  it("el editor muestra la recomendación y no acepta un archivo que no cumple", async () => {
    const onChange = vi.fn();
    const { container } = render(
      <MediaEdicion
        url={null}
        accept="image/*"
        itemLabel="imagen"
        urlPlaceholder="https://…"
        medida={medidaPara("texto-tarjetas")}
        onChange={onChange}
      />,
    );
    await userEvent.click(screen.getByRole("button", { name: "Agregar imagen" }));
    expect(screen.getByText(/Recomendado: 800 × 600 px \(4:3\)/)).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Subir archivo" }));
    const input = container.querySelector<HTMLInputElement>("input[type=file]")!;
    expect(input.accept).toBe(FORMATOS_IMAGEN);

    fireEvent.change(input, { target: { files: [archivo("grande.jpg", "image/jpeg", 2 * MB)] } });
    expect(screen.getByRole("alert")).toHaveTextContent("La imagen pesa 2 MB y el máximo para «Tarjeta» es 1 MB.");
    expect(onChange).not.toHaveBeenCalled();

    const buena = archivo("buena.webp", "image/webp", 500 * 1024);
    fireEvent.change(input, { target: { files: [buena] } });
    expect(screen.queryByRole("alert")).toBeNull();
    expect(onChange).toHaveBeenCalledWith({ archivo: buena });
  });

  it("el error de peso del servidor se muestra tal cual", () => {
    const err = { data: { imagen_archivo: ["La imagen pesa 4 MB y el máximo para «Solo imagen» es 3 MB."] } };
    expect(mensajeDeError(err, "x")).toBe("La imagen pesa 4 MB y el máximo para «Solo imagen» es 3 MB.");
  });

  it("las imágenes se muestran en su proporción (16:9 en imagen, 4:3 en tarjeta)", () => {
    const { container, unmount } = render(
      <BloqueRenderer
        bloque={bloquePlataforma({ tipo_codigo: "texto-imagen", imagen_url: "https://img/a.png", imagen_descripcion: "A" })}
      />,
    );
    expect(container.querySelector(".aspect-video")).not.toBeNull();
    unmount();
    const r = render(
      <BloqueRenderer
        bloque={bloquePlataforma({
          tipo_codigo: "texto-tarjetas",
          bloque_items: [{ id: 1, orden: 1, titulo: "T", texto: "", imagen_url: "https://img/t.png", imagen_archivo: null,
            imagen_descripcion: "T", items: null } as never],
        })}
      />,
    );
    expect(r.container.querySelector(".aspect-\\[4\\/3\\]")).not.toBeNull();
  });
});

describe("R15 · bloque «Solo imagen»", () => {
  it("se sube como imagen_archivo", () => {
    expect(fileFieldFor("solo-imagen")).toBe("imagen_archivo");
  });

  it("muestra la imagen con su pie, sin texto", () => {
    render(
      <BloqueRenderer
        bloque={bloquePlataforma({
          tipo_codigo: "solo-imagen", texto: "<p>no se muestra</p>", imagen_url: "https://img/s.png",
          imagen_descripcion: "Planta Tuxtla", imagen_fuente: "Archivo GF", imagen_fecha: "2025",
        })}
      />,
    );
    const figura = screen.getByRole("figure");
    expect(within(figura).getByRole("img", { name: "Planta Tuxtla" })).toBeInTheDocument();
    expect(within(figura).getByText("Planta Tuxtla · Fuente: Archivo GF · 2025")).toBeInTheDocument();
    expect(screen.queryByText("no se muestra")).toBeNull();
  });

  it("sin imagen muestra el estado vacío en el editor", () => {
    render(<BloqueRenderer bloque={bloquePlataforma({ tipo_codigo: "solo-imagen" })} vacioPlaceholder />);
    expect(screen.getByText("Este bloque no tiene imagen todavía.")).toBeInTheDocument();
  });

  it("en edición ofrece la imagen con la medida de «Solo imagen»", async () => {
    render(
      <BloqueRenderer bloque={bloquePlataforma({ tipo_codigo: "solo-imagen" })} modoEdicion={{ onImagenChange: vi.fn() }} />,
    );
    await userEvent.click(screen.getByRole("button", { name: "Agregar imagen" }));
    expect(screen.getByText(/1920 × 1080 px \(16:9\).*máximo 3 MB/)).toBeInTheDocument();
  });
});

describe("R16 · «Verdadero o falso»", () => {
  const vf = (over = {}) =>
    bloquePlataforma({
      id: 30,
      tipo_codigo: "verdadero-falso",
      texto: "<p>El agua hierve a 100 °C al nivel del mar.</p>",
      opciones: [
        { id: 301, texto: "Verdadero", orden: 1 },
        { id: 302, texto: "Falso", orden: 2 },
      ],
      ...over,
    });

  it("la plataforma envía la opción elegida y muestra el resultado del servidor", async () => {
    const onResponder = vi.fn().mockResolvedValue({
      correcta: false, respuestaCorrecta: "Verdadero", explicacion: "A 1 atm, el punto de ebullición es 100 °C.",
    });
    render(<BloqueRenderer bloque={vf()} onResponderQuiz={onResponder} />);
    const grupo = screen.getByRole("group", { name: "El agua hierve a 100 °C al nivel del mar." });
    await userEvent.click(within(grupo).getByRole("button", { name: "Falso" }));
    expect(onResponder).toHaveBeenCalledWith(30, 302);
    const estado = screen.getByRole("status");
    expect(estado).toHaveTextContent("Incorrecto");
    expect(estado).toHaveTextContent("Respondiste: Falso. La respuesta correcta es: Verdadero.");
    expect(estado).toHaveTextContent("A 1 atm, el punto de ebullición es 100 °C.");

    await userEvent.click(screen.getByRole("button", { name: "Intentar de nuevo" }));
    expect(screen.getByRole("button", { name: "Verdadero" })).toBeInTheDocument();
    expect(screen.getByRole("status")).toBeEmptyDOMElement();
  });

  it("si el servidor rechaza la respuesta, muestra su mensaje", async () => {
    const onResponder = vi.fn().mockRejectedValue({ data: { non_field_errors: ["Necesitas estar inscrito."] } });
    render(<BloqueRenderer bloque={vf()} onResponderQuiz={onResponder} />);
    await userEvent.click(screen.getByRole("button", { name: "Verdadero" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("Necesitas estar inscrito.");
  });

  it("en la vista previa del editor simula el resultado con la respuesta correcta", async () => {
    render(<BloqueRenderer bloque={vf({ respuesta_verdadero: true, explicacion: "Así es." })} />);
    await userEvent.click(screen.getByRole("button", { name: "Verdadero" }));
    expect(screen.getByRole("status")).toHaveTextContent("¡Correcto!");
    expect(screen.getByRole("status")).toHaveTextContent("Así es.");
  });

  it("el editor elige la respuesta correcta y escribe la explicación", async () => {
    const onRespuestaVerdaderoChange = vi.fn();
    const onExplicacionChange = vi.fn();
    render(
      <BloqueRenderer
        bloque={vf({ respuesta_verdadero: null })}
        modoEdicion={{ onRespuestaVerdaderoChange, onExplicacionChange }}
      />,
    );
    expect(screen.getByText("Elige cuál es la respuesta correcta.")).toBeInTheDocument();
    const grupo = screen.getByRole("group", { name: "Respuesta correcta" });
    await userEvent.click(within(grupo).getByRole("radio", { name: "Falso" }));
    expect(onRespuestaVerdaderoChange).toHaveBeenCalledWith(false);
    await userEvent.type(screen.getByLabelText("Explicación (se muestra después de responder)"), "P");
    expect(onExplicacionChange).toHaveBeenCalledWith("P");
  });

  it("solo el tipo V/F lleva sus campos y exige la respuesta", () => {
    expect(camposVerdaderoFalso({ tipo_codigo: "texto", respuesta_verdadero: true })).toEqual({});
    expect(camposVerdaderoFalso({ tipo_codigo: "verdadero-falso" })).toEqual({ respuesta_verdadero: null, explicacion: "" });
    expect(faltaRespuestaCorrecta("verdadero-falso", { respuesta_verdadero: null })).toBe(true);
    expect(faltaRespuestaCorrecta("verdadero-falso", { respuesta_verdadero: false })).toBe(false);
    expect(faltaRespuestaCorrecta("texto", {})).toBe(false);
  });

  it("la vista previa usa la respuesta y la explicación en edición", () => {
    const guardado = {
      id: 1, tema: 1, tipo: 11, tipo_nombre: "Verdadero o falso", tipo_codigo: "verdadero-falso", orden: 1,
      texto: "", variante: "", items: null, filas: null, video_url: null, imagen_url: null, imagen_archivo: null,
      embed_url: "", bloque_items: null, respuesta_verdadero: true, explicacion: "Vieja",
    } as ContenidoBloque;
    const p = buildPreviewBloque(guardado, { respuesta_verdadero: false, explicacion: "Nueva" }, null);
    expect(p.respuesta_verdadero).toBe(false);
    expect(p.explicacion).toBe("Nueva");
  });
});

describe("R19 · ayuda", () => {
  it("muestra las preguntas frecuentes y, sin contacto configurado, no inventa datos", () => {
    render(<AyudaView />);
    expect(screen.getByRole("heading", { level: 1, name: "Ayuda" })).toBeInTheDocument();
    expect(screen.getByText("¿Cómo me inscribo a un curso?")).toBeInTheDocument();
    expect(screen.getByText("Comunícate con el área de Capacitación de tu empresa.")).toBeInTheDocument();
    expect(document.querySelector("a[href^='mailto:'], a[href^='tel:']")).toBeNull();
  });
});
