import { beforeEach, describe, expect, it, vi } from "vitest";

const swal = vi.hoisted(() => vi.fn());
vi.mock("sweetalert2", () => ({ default: { fire: swal } }));
vi.mock("@/redux/features/auth/authApiSlice", () => ({ useVerifyUserQuery: () => ({ data: undefined }) }));

const { inscribirConAviso, mensajeErrorInscripcion } = await import("@/app/components/plataforma/curso-helpers");

const falla = (error: unknown) => vi.fn(() => ({ unwrap: () => Promise.reject(error) }));

beforeEach(() => swal.mockReset());

describe("inscribirConAviso", () => {
  it("inscripción correcta: sin avisos", async () => {
    const fn = vi.fn(() => ({ unwrap: () => Promise.resolve({}) }));
    expect(await inscribirConAviso(fn, 5)).toBe("inscrito");
    expect(fn).toHaveBeenCalledWith({ curso: 5 });
    expect(swal).not.toHaveBeenCalled();
  });

  it.each([
    "No hay un periodo abierto para este curso.",
    "El periodo ya no está abierto.",
  ])("avisa con el mensaje del servidor: %s", async (detail) => {
    expect(await inscribirConAviso(falla({ status: 400, data: { detail } }), 5)).toBe("error");
    expect(swal).toHaveBeenCalledWith(expect.objectContaining({ icon: "error", title: "No se pudo inscribir", text: detail }));
  });

  it("'ya inscrito' no es un error para el usuario", async () => {
    expect(await inscribirConAviso(falla({ status: 400, data: { detail: "Ya estás inscrito en este periodo." } }), 5)).toBe("ya-inscrito");
    expect(swal).not.toHaveBeenCalled();
  });

  it("sin respuesta del servidor, da un mensaje genérico entendible", async () => {
    expect(await inscribirConAviso(falla({ status: "FETCH_ERROR", error: "TypeError" }), 5)).toBe("error");
    expect(swal.mock.calls[0][0].text).toMatch(/intenta de nuevo/i);
  });
});

describe("mensajeErrorInscripcion", () => {
  it("nunca muestra objetos ni texto técnico", () => {
    expect(mensajeErrorInscripcion({ data: { detail: ["x"] } })).toMatch(/intenta de nuevo/i);
    expect(mensajeErrorInscripcion(null)).toMatch(/intenta de nuevo/i);
  });
});
