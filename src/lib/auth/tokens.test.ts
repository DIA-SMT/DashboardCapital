import { describe, expect, it, vi } from "vitest";
import { SignJWT } from "jose";
import { DURACION, firmarSesion, verificarSesion } from "./tokens";

describe("token de sesión", () => {
  it("vuelve con los mismos datos", async () => {
    const inicio = Math.floor(Date.now() / 1000);
    const datos = await verificarSesion(await firmarSesion({ sub: "u1", sv: 3, inicio }));
    expect(datos).toMatchObject({ sub: "u1", sv: 3, inicio });
  });

  it("no vale vacío, alterado, firmado con otra clave ni pasadas las 10 horas del ingreso", async () => {
    expect(await verificarSesion(undefined)).toBeNull();
    const token = await firmarSesion({ sub: "u1", sv: 1, inicio: Math.floor(Date.now() / 1000) });
    expect(await verificarSesion(`${token.slice(0, -2)}xx`)).toBeNull();
    const ajeno = await new SignJWT({ sub: "u1", sv: 1, inicio: 1 })
      .setProtectedHeader({ alg: "HS256" })
      .setIssuer("tablero-capital")
      .setAudience("tablero-capital:sesion")
      .setExpirationTime("1h")
      .sign(new TextEncoder().encode("otra-clave-de-al-menos-treinta-y-dos-caracteres"));
    expect(await verificarSesion(ajeno)).toBeNull();
    const viejo = Math.floor(Date.now() / 1000) - DURACION.maximo - 1;
    expect(await verificarSesion(await firmarSesion({ sub: "u1", sv: 1, inicio: viejo }))).toBeNull();
  });

  it("vence a los 60 minutos sin renovar", async () => {
    const token = await firmarSesion({ sub: "u1", sv: 1, inicio: Math.floor(Date.now() / 1000) });
    vi.useFakeTimers();
    vi.setSystemTime(Date.now() + (DURACION.inactividad + 5) * 1000);
    try {
      expect(await verificarSesion(token)).toBeNull();
    } finally {
      vi.useRealTimers();
    }
  });
});
