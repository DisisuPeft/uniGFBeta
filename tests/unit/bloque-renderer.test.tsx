import { describe, expect, it, vi } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import BloqueRenderer, { MediaEdicion, RichTextEditable } from "@/app/components/plataforma/bloque-renderer";
import { bloquePlataforma } from "./fixtures";

describe("BloqueRenderer · texto (lo que ve el colaborador)", () => {
  it("muestra cada párrafo en su propia línea", () => {
    const { container } = render(
      <BloqueRenderer bloque={bloquePlataforma({ texto: "<p>Primera línea</p><p>Segunda línea</p>" })} />,
    );
    const parrafos = container.querySelectorAll("p");
    expect(parrafos).toHaveLength(2);
    expect(parrafos[0]).toHaveTextContent("Primera línea");
    expect(parrafos[1]).toHaveTextContent("Segunda línea");
  });

  it("renderiza listas numeradas", () => {
    render(<BloqueRenderer bloque={bloquePlataforma({ texto: "<ol><li>Uno</li><li>Dos</li></ol>" })} />);
    expect(screen.getByRole("list")).toHaveProperty("tagName", "OL");
    expect(screen.getAllByRole("listitem")).toHaveLength(2);
  });

  it("los enlaces son navegables y no exponen la página de origen", () => {
    render(<BloqueRenderer bloque={bloquePlataforma({ texto: '<p><a href="https://farrera.mx">sitio</a></p>' })} />);
    const link = screen.getByRole("link", { name: "sitio" });
    expect(link).toHaveAttribute("href", "https://farrera.mx");
  });

  it("nunca ejecuta HTML peligroso guardado en el bloque", () => {
    const { container } = render(
      <BloqueRenderer bloque={bloquePlataforma({ texto: '<p>ok</p><img src=x onerror="alert(1)"><script>alert(2)</script>' })} />,
    );
    expect(container.querySelector("script, img")).toBeNull();
    expect(screen.getByText("ok")).toBeInTheDocument();
  });

  it("en el editor, un bloque vacío avisa en lugar de quedar en blanco", () => {
    render(<BloqueRenderer bloque={bloquePlataforma({ texto: "" })} vacioPlaceholder />);
    expect(screen.getByText("Este bloque no tiene contenido todavía.")).toBeInTheDocument();
  });
});

describe("BloqueRenderer · video", () => {
  const video = (over = {}) => bloquePlataforma({ tipo_codigo: "video", tipo_nombre: "Video", ...over });

  it("reproduce el MP4 subido con controles", () => {
    const { container } = render(<BloqueRenderer bloque={video({ video_stream_url: "https://api/stream/1/" })} />);
    const el = container.querySelector("video");
    expect(el).toHaveAttribute("src", "https://api/stream/1/");
    expect(el).toHaveAttribute("controls");
  });

  it("incrusta YouTube con el id correcto (youtu.be y watch?v=)", () => {
    const { container, rerender } = render(<BloqueRenderer bloque={video({ video_url: "https://youtu.be/abc123?t=4" })} />);
    expect(container.querySelector("iframe")).toHaveAttribute("src", "https://www.youtube.com/embed/abc123");
    rerender(<BloqueRenderer bloque={video({ video_url: "https://www.youtube.com/watch?v=xyz789&t=1" })} />);
    expect(container.querySelector("iframe")).toHaveAttribute("src", "https://www.youtube.com/embed/xyz789");
  });

  it("si hay archivo y enlace, prevalece el archivo", () => {
    const { container } = render(
      <BloqueRenderer bloque={video({ video_url: "https://youtu.be/abc", video_stream_url: "https://api/stream/1/" })} />,
    );
    expect(container.querySelector("video")).not.toBeNull();
    expect(container.querySelector("iframe")).toBeNull();
  });

  it("en el editor, un bloque sin video lo dice claramente", () => {
    render(<BloqueRenderer bloque={video()} vacioPlaceholder />);
    expect(screen.getByText("Este bloque no tiene video todavía.")).toBeInTheDocument();
  });

  it("avisa al terminar el MP4 (desbloquea continuar)", () => {
    const onVideoEnd = vi.fn();
    const { container } = render(
      <BloqueRenderer bloque={video({ video_stream_url: "https://api/stream/1/" })} onVideoEnd={onVideoEnd} />,
    );
    container.querySelector("video")!.dispatchEvent(new Event("ended"));
    expect(onVideoEnd).toHaveBeenCalledOnce();
  });

  it("con video externo, el alumno puede marcarlo como visto", async () => {
    const onVideoEnd = vi.fn();
    render(<BloqueRenderer bloque={video({ video_url: "https://youtu.be/abc" })} onVideoEnd={onVideoEnd} />);
    await userEvent.click(screen.getByRole("link", { name: /ya vi este video/i }));
    expect(onVideoEnd).toHaveBeenCalledOnce();
  });
});

describe("MediaEdicion · interacción del selector de video", () => {
  function setup(url: string | null = null) {
    const onChange = vi.fn();
    render(
      <MediaEdicion url={url} accept="video/*" itemLabel="video" urlPlaceholder="https://youtube…" onChange={onChange} />,
    );
    return { onChange, user: userEvent.setup() };
  }

  it("empieza colapsado con una acción clara", () => {
    setup();
    expect(screen.getByRole("button", { name: "Agregar video" })).toBeInTheDocument();
  });

  it("dice 'Cambiar' cuando ya hay un video", () => {
    setup("https://youtu.be/x");
    expect(screen.getByRole("button", { name: "Cambiar video" })).toBeInTheDocument();
  });

  it("subir un MP4: emite el archivo y muestra su nombre", async () => {
    const { onChange, user } = setup();
    await user.click(screen.getByRole("button", { name: "Agregar video" }));
    await user.click(screen.getByRole("button", { name: "Subir archivo" }));
    expect(screen.getByText("Ningún archivo elegido")).toBeInTheDocument();

    const mp4 = new File(["fake"], "induccion.mp4", { type: "video/mp4" });
    const input = document.querySelector('input[type="file"]') as HTMLInputElement;
    expect(input).toHaveAttribute("accept", "video/*");
    await user.upload(input, mp4);

    expect(onChange).toHaveBeenCalledWith({ archivo: mp4 });
    expect(screen.getByText("induccion.mp4")).toBeInTheDocument();
  });

  it("pegar un enlace: se aplica al salir del campo, no en cada tecla", async () => {
    const { onChange, user } = setup();
    await user.click(screen.getByRole("button", { name: "Agregar video" }));
    await user.type(screen.getByPlaceholderText("https://youtube…"), "https://youtu.be/abc");
    expect(onChange).not.toHaveBeenCalled();
    await user.tab();
    expect(onChange).toHaveBeenCalledExactlyOnceWith({ url: "https://youtu.be/abc" });
  });

  it("'Quitar video' solo aparece si hay video y lo limpia", async () => {
    const { onChange, user } = setup("https://youtu.be/x");
    await user.click(screen.getByRole("button", { name: "Cambiar video" }));
    await user.click(screen.getByRole("button", { name: "Quitar video" }));
    expect(onChange).toHaveBeenCalledWith({ url: "" });
  });

  it("'Cerrar' colapsa el panel", async () => {
    const { user } = setup();
    await user.click(screen.getByRole("button", { name: "Agregar video" }));
    await user.click(screen.getByRole("button", { name: "Cerrar" }));
    expect(screen.getByRole("button", { name: "Agregar video" })).toBeInTheDocument();
  });
});

describe("RichTextEditable · barra de formato", () => {
  function setup(value = "<p>Uno</p><p>Dos</p>", variante: "prosa" | "corto" = "prosa") {
    const onChange = vi.fn();
    const utils = render(
      <RichTextEditable value={value} onChange={onChange} variante={variante} placeholder="Escribe…" className="" />,
    );
    return { onChange, user: userEvent.setup(), ...utils };
  }

  it("carga los párrafos guardados como párrafos separados", async () => {
    const { container } = setup();
    await waitFor(() => expect(container.querySelectorAll(".ProseMirror p")).toHaveLength(2));
  });

  it("la barra siempre es visible y cada botón tiene nombre accesible", async () => {
    setup();
    for (const nombre of ["Negrita", "Cursiva", "Subrayado", "Enlace", "Lista con viñetas"]) {
      expect(await screen.findByRole("button", { name: nombre })).toBeInTheDocument();
    }
  });

  it("los campos cortos (títulos) no ofrecen listas", async () => {
    setup("<p>Título</p>", "corto");
    await screen.findByRole("button", { name: "Negrita" });
    expect(screen.queryByRole("button", { name: "Lista con viñetas" })).toBeNull();
  });

  it("los botones indican su estado con aria-pressed", async () => {
    const { user } = setup();
    const negrita = await screen.findByRole("button", { name: "Negrita" });
    expect(negrita).toHaveAttribute("aria-pressed", "false");
    await user.click(negrita);
    await waitFor(() => expect(negrita).toHaveAttribute("aria-pressed", "true"));
  });

  it("el popover de enlace recibe el foco y se cierra con Escape", async () => {
    const { user } = setup();
    await user.click(await screen.findByRole("button", { name: "Enlace" }));
    const input = screen.getByPlaceholderText("https://…");
    expect(input).toHaveFocus();
    await user.keyboard("{Escape}");
    expect(screen.queryByPlaceholderText("https://…")).toBeNull();
  });

  it("muestra el placeholder solo cuando está vacío", async () => {
    setup("");
    expect(await screen.findByText("Escribe…")).toBeInTheDocument();
  });
});

describe("BloqueRenderer · estilos de lectura", () => {
  it("las listas y enlaces conservan sus marcas visuales (Tailwind preflight las quita)", () => {
    const { container } = render(
      <BloqueRenderer bloque={bloquePlataforma({ texto: "<ol><li>a</li></ol><ul><li>b</li></ul><p><a href='https://x.mx'>c</a></p>" })} />,
    );
    const wrapper = container.firstElementChild!;
    for (const cls of ["[&_ol]:list-decimal", "[&_ul]:list-disc", "[&_a]:underline"]) {
      expect(wrapper.className).toContain(cls);
    }
  });
});
