import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { sanitizeRichText, stripRichTextTags } from "@/app/components/dash/capacitacion/bloques/bloque-utils";

// R01–R07 (reporte dic 2026): el editor guarda un <p> por párrafo. Si alguna
// de las dos capas lo elimina, los párrafos se ven pegados en una sola línea.

describe("sanitizeRichText", () => {
  it("conserva los párrafos que genera el editor", () => {
    expect(sanitizeRichText("<p>Uno</p><p>Dos</p>")).toBe("<p>Uno</p><p>Dos</p>");
  });

  it("conserva listas con viñetas y numeradas", () => {
    expect(sanitizeRichText("<ul><li>a</li></ul>")).toBe("<ul><li>a</li></ul>");
    expect(sanitizeRichText("<ol><li>a</li><li>b</li></ol>")).toBe("<ol><li>a</li><li>b</li></ol>");
  });

  it("limpia el HTML de Google Docs sin perder la separación de párrafos", () => {
    const pegado =
      '<meta charset="utf-8"><b style="font-weight:normal;" id="docs-internal-guid-x">' +
      '<p dir="ltr" style="line-height:1.38"><span style="font-size:11pt">Primera</span></p>' +
      '<p dir="ltr"><span>Segunda</span></p></b>';
    const limpio = sanitizeRichText(pegado);
    expect(limpio).toContain("<p>Primera</p>");
    expect(limpio).toContain("<p>Segunda</p>");
    expect(limpio).not.toMatch(/style=|<span|<meta|dir=/);
  });

  it("elimina scripts, manejadores de eventos y href javascript:", () => {
    const limpio = sanitizeRichText(
      '<p onclick="x()">a</p><script>alert(1)</script><a href="javascript:alert(1)">b</a><img src=x onerror=alert(1)>',
    );
    expect(limpio).not.toMatch(/script|onclick|onerror|javascript:|<img/);
  });

  it("mantiene enlaces http y los vuelve seguros", () => {
    const limpio = sanitizeRichText('<a href="https://farrera.mx">sitio</a>');
    expect(limpio).toContain('href="https://farrera.mx"');
  });

  it("devuelve cadena vacía para null/undefined", () => {
    expect(sanitizeRichText(null)).toBe("");
    expect(sanitizeRichText(undefined)).toBe("");
  });
});

describe("stripRichTextTags (texto alternativo de imágenes)", () => {
  it("deja solo el texto, sin etiquetas", () => {
    expect(stripRichTextTags("<p><strong>Hola</strong> mundo</p>")).toBe("Hola mundo");
  });
});

// Contrato frontend ↔ backend: ambas listas deben ser idénticas. Si el editor
// deja pasar algo que el backend borra, el usuario lo ve y lo pierde al guardar.
const SANITIZER_BACKEND = path.resolve(__dirname, "../../../farrera-academy/common/sanitizar_html.py");
const SANITIZER_FRONTEND = path.resolve(__dirname, "../../app/components/dash/capacitacion/bloques/bloque-utils.ts");

function extraerLista(texto: string, regex: RegExp): string[] {
  const m = texto.match(regex);
  if (!m) throw new Error(`No se encontró la lista con ${regex}`);
  return [...m[1].matchAll(/['"]([a-z0-9]+)['"]/g)].map((x) => x[1]).sort();
}

describe.skipIf(!existsSync(SANITIZER_BACKEND))("contrato de etiquetas permitidas", () => {
  it("frontend y backend permiten exactamente las mismas etiquetas", () => {
    const backend = extraerLista(readFileSync(SANITIZER_BACKEND, "utf8"), /_TAGS_PERMITIDOS\s*=\s*\[([^\]]*)\]/);
    const frontend = extraerLista(readFileSync(SANITIZER_FRONTEND, "utf8"), /RICH_TEXT_ALLOWED_TAGS\s*=\s*\[([^\]]*)\]/);
    expect(frontend).toEqual(backend);
    expect(frontend).toContain("p");
  });
});
