import { describe, expect, it } from "vitest";
import { buildPreviewBloque, fileFieldFor, toBloqueContenido } from "@/app/components/dash/capacitacion/bloques/bloques-section";
import { bloqueEditor } from "./fixtures";

// R09/R10 (reporte dic 2026): tras subir un MP4 el bloque se veía vacío en el
// editor porque la vista previa descartaba la URL de stream.

const STREAM = "https://api.test/api/capacitacion/stream/10/";

describe("toBloqueContenido", () => {
  it("pasa la URL de stream del MP4 guardado a la vista previa", () => {
    expect(toBloqueContenido(bloqueEditor({ video_stream_url: STREAM })).video_stream_url).toBe(STREAM);
  });

  it("usa null cuando el bloque no tiene archivo", () => {
    expect(toBloqueContenido(bloqueEditor({ video_stream_url: undefined })).video_stream_url).toBeNull();
  });
});

describe("buildPreviewBloque", () => {
  it("muestra el MP4 recién elegido antes de guardarlo", () => {
    const prev = buildPreviewBloque(bloqueEditor(), {}, null, "blob:local/1");
    expect(prev.video_stream_url).toBe("blob:local/1");
  });

  it("el archivo recién elegido reemplaza al ya guardado", () => {
    const prev = buildPreviewBloque(bloqueEditor({ video_stream_url: STREAM }), {}, null, "blob:local/2");
    expect(prev.video_stream_url).toBe("blob:local/2");
  });

  it("conserva el MP4 guardado al editar otros campos", () => {
    const prev = buildPreviewBloque(bloqueEditor({ video_stream_url: STREAM }), { texto: "<p>x</p>", video_url: "" }, null);
    expect(prev.video_stream_url).toBe(STREAM);
  });

  it("al cambiar a un enlace de YouTube, el enlace no queda tapado por el MP4 anterior", () => {
    const prev = buildPreviewBloque(
      bloqueEditor({ video_stream_url: STREAM }),
      { video_url: "https://youtu.be/abc" },
      null,
    );
    expect(prev.video_stream_url).toBeNull();
    expect(prev.video_url).toBe("https://youtu.be/abc");
  });
});

describe("fileFieldFor", () => {
  it.each([
    ["video", "video_archivo"],
    ["texto-video", "video_archivo"],
    ["texto-imagen", "imagen_archivo"],
    ["texto-elemento-dinamico", "imagen_archivo"],
  ])("%s sube el archivo en %s", (tipo, campo) => {
    expect(fileFieldFor(tipo)).toBe(campo);
  });
});
