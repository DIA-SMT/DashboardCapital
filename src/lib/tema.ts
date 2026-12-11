import { cookies } from "next/headers";

/** El tema que eligió la persona (D-018). Se guarda en una cookie para que la página ya llegue con él. */
export type Tema = "claro" | "oscuro";
export const COOKIE_TEMA = "tema";

export const esTema = (x: unknown): x is Tema => x === "claro" || x === "oscuro";

/** Por defecto, el claro: es el de la identidad municipal (D-002). */
export async function temaElegido(): Promise<Tema> {
  const valor = (await cookies()).get(COOKIE_TEMA)?.value;
  return esTema(valor) ? valor : "claro";
}
