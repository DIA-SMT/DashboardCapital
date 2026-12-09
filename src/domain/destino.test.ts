import { describe, expect, it } from "vitest";
import { destinoSeguro } from "./destino";

describe("destinoSeguro", () => {
  it("acepta rutas internas con sus filtros", () => {
    expect(destinoSeguro("/dotacion?corte=3&secretaria=GOBIERNO")).toBe("/dotacion?corte=3&secretaria=GOBIERNO");
    expect(destinoSeguro("/")).toBe("/");
  });

  it("todo lo que pueda salir del tablero vuelve al inicio", () => {
    for (const malo of ["https://otro.sitio", "//otro.sitio", String.raw`/\otro.sitio`, "otro", "/ingresar", "/ingresar?destino=/x", "/api/cron/sincronizar", "/a\nb", null, 3]) {
      expect(destinoSeguro(malo)).toBe("/");
    }
  });
});
