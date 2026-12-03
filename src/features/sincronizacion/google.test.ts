import { describe, expect, it } from "vitest";
import { correoDeIdToken, credencialGoogle, cuentaLectora, errorDeSheets, parPkce, urlDeAutorizacion } from "./google";

const OAUTH = {
  GOOGLE_OAUTH_CLIENTE_ID: "123-abc.apps.googleusercontent.com",
  GOOGLE_OAUTH_CLIENTE_SECRETO: "secreto-de-prueba",
  GOOGLE_OAUTH_TOKEN: "1//token-de-prueba-largo",
  GOOGLE_OAUTH_CUENTA: "lectora@ejemplo.test",
};
const SERVICIO = { GOOGLE_CUENTA_SERVICIO_EMAIL: "tablero@proyecto.iam.gserviceaccount.com", GOOGLE_CUENTA_SERVICIO_CLAVE: "-----BEGIN PRIVATE KEY-----\\nx\\n-----END PRIVATE KEY-----" };

describe("credencial de Google", () => {
  it("sin variables no hay credencial", () => {
    expect(credencialGoogle({})).toBeNull();
    expect(cuentaLectora({})).toBeNull();
  });

  it("la cuenta de usuario gana sobre la cuenta de servicio", () => {
    expect(credencialGoogle({ ...SERVICIO, ...OAUTH })).toMatchObject({ tipo: "usuario", cuenta: "lectora@ejemplo.test" });
    expect(cuentaLectora({ ...SERVICIO, ...OAUTH })).toBe("lectora@ejemplo.test");
  });

  it("la cuenta de usuario necesita las cuatro variables", () => {
    expect(credencialGoogle({ ...OAUTH, GOOGLE_OAUTH_CUENTA: undefined })).toBeNull();
    expect(credencialGoogle({ ...OAUTH, GOOGLE_OAUTH_TOKEN: "" })).toBeNull();
  });

  it("la clave de la cuenta de servicio recupera los saltos de línea", () => {
    const c = credencialGoogle(SERVICIO);
    expect(c?.tipo).toBe("servicio");
    if (c?.tipo === "servicio") expect(c.clave).toContain("\nx\n");
  });
});

describe("errores de Google Sheets", () => {
  const cuenta = "lectora@ejemplo.test";
  it("distingue la API apagada de la planilla sin compartir", () => {
    const apagada = { error: { code: 403, status: "PERMISSION_DENIED", details: [{ reason: "SERVICE_DISABLED" }] } };
    expect(errorDeSheets(403, apagada, cuenta).clave).toBe("sheets-api-apagada");
    const sinCompartir = { error: { code: 403, status: "PERMISSION_DENIED", message: "The caller does not have permission" } };
    const e = errorDeSheets(403, sinCompartir, cuenta);
    expect(e.clave).toBe("planilla-sin-acceso");
    expect(e.message).toContain(cuenta);
    expect(errorDeSheets(404, null, cuenta).clave).toBe("planilla-sin-acceso");
  });

  it("avisa si la autorización no incluye leer planillas", () => {
    expect(errorDeSheets(403, { error: { details: [{ reason: "ACCESS_TOKEN_SCOPE_INSUFFICIENT" }] } }, cuenta).clave).toBe("google-sin-permiso");
  });
});

describe("autorización de la cuenta", () => {
  it("pide solo lectura de planillas, un permiso permanente y PKCE", () => {
    const { verificador, desafio } = parPkce();
    expect(verificador).not.toBe(desafio);
    const u = new URL(urlDeAutorizacion({ clienteId: "id", redireccion: "http://127.0.0.1:5000/", desafio, estado: "e", cuenta: "lectora@ejemplo.test" }));
    expect(u.searchParams.get("scope")).toBe("openid email https://www.googleapis.com/auth/spreadsheets.readonly");
    expect(u.searchParams.get("access_type")).toBe("offline");
    expect(u.searchParams.get("code_challenge_method")).toBe("S256");
    expect(u.searchParams.get("login_hint")).toBe("lectora@ejemplo.test");
  });

  it("lee el correo del id_token", () => {
    const token = (cuerpo: object) => `x.${Buffer.from(JSON.stringify(cuerpo)).toString("base64url")}.y`;
    expect(correoDeIdToken(token({ email: "lectora@ejemplo.test", email_verified: true }))).toBe("lectora@ejemplo.test");
    expect(correoDeIdToken(token({ email: "lectora@ejemplo.test", email_verified: false }))).toBeNull();
    expect(correoDeIdToken("basura")).toBeNull();
    expect(correoDeIdToken(undefined)).toBeNull();
  });
});
