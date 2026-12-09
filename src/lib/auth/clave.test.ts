import { describe, expect, it } from "vitest";
import { generarClaveTemporal, hashearClave, leerHash, problemasDeClave, verificarClave } from "./clave";

// Parámetros bajos: el test prueba la lógica, no el costo.
const RAPIDO = { N: 2 ** 10, r: 8, p: 1 };

describe("contraseñas", () => {
  it("verifica la correcta y rechaza las demás", async () => {
    const hash = await hashearClave("una clave larga", RAPIDO);
    expect(hash).toMatch(/^scrypt\$1024\$8\$1\$/);
    expect(hash).not.toContain("una clave larga");
    expect(await verificarClave("una clave larga", hash)).toBe(true);
    expect(await verificarClave("otra clave", hash)).toBe(false);
    expect(await verificarClave("", hash)).toBe(false);
  });

  it("sin hash (usuario inexistente) o con uno roto, nunca valida", async () => {
    expect(await verificarClave("lo que sea", null)).toBe(false);
    expect(await verificarClave("lo que sea", "scrypt$roto")).toBe(false);
    expect(leerHash("scrypt$3$8$1$aaaaaaaaaaaaaaaaaaaaaa$aaaaaaaaaaaaaaaaaaaaaa")).toBeNull();
  });

  it("pide al menos 8 caracteres y no más de 128", () => {
    expect(problemasDeClave("")).toHaveLength(1);
    expect(problemasDeClave("1234567")).toEqual(["Tiene que tener al menos 8 caracteres."]);
    expect(problemasDeClave("12345678")).toEqual([]);
    expect(problemasDeClave("x".repeat(129))).toHaveLength(1);
  });

  it("la temporal tiene cuatro grupos sin caracteres que se confunden", () => {
    const t = generarClaveTemporal();
    expect(t).toMatch(/^[a-z2-9]{4}(-[a-z2-9]{4}){3}$/);
    expect(t).not.toMatch(/[ilo01]/);
    expect(problemasDeClave(t)).toEqual([]);
  });
});
