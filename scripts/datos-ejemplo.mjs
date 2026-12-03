// Genera datos-ejemplo/planilla-ejemplo.xlsx: una planilla con la forma de «BASE DE
// DATOS-TABLERO» (cortes con fecha, CANTIDAD AGENTES, POR SECRETARIA) y datos inventados.
// Sirve para probar la importación sin usar datos reales.
//   npm run datos:ejemplo
import fs from "node:fs";
import path from "node:path";
import { generarPlanillaEjemplo } from "../src/domain/datos-ejemplo.ts";
import { escribirLibro } from "../src/features/carga/excel.ts";
import { RAIZ } from "./lib.mjs";

const carpeta = path.join(RAIZ, "datos-ejemplo");
fs.mkdirSync(carpeta, { recursive: true });
const hojas = generarPlanillaEjemplo();
await escribirLibro(hojas, path.join(carpeta, "planilla-ejemplo.xlsx"));
// Un solo corte, como lo que se sube cada vez desde Civitas.
const ultimo = hojas.filter((h) => /^\d{2}-\d{2}-\d{4}$/.test(h.nombre)).at(-1);
await escribirLibro([{ ...ultimo, nombre: "Hoja1" }], path.join(carpeta, `corte-${ultimo.nombre}.xlsx`));
console.log(`Listo: ${path.relative(RAIZ, carpeta)}/planilla-ejemplo.xlsx y corte-${ultimo.nombre}.xlsx (datos inventados).`);
