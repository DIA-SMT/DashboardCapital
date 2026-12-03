// Lectura y escritura de .xlsx con exceljs. Sin `server-only`: lo usan la app y los scripts.
import ExcelJS from "exceljs";
import type { Celda } from "../../domain/celdas.ts";
import type { Hoja } from "../../domain/datos-ejemplo.ts";

/** Valor plano de una celda de exceljs (fórmulas, texto enriquecido, hipervínculos y errores). */
function valorPlano(v: ExcelJS.CellValue): Celda {
  if (v === null || v === undefined) return null;
  if (v instanceof Date || typeof v === "string" || typeof v === "number" || typeof v === "boolean") return v;
  if (typeof v === "object") {
    if ("result" in v) return valorPlano((v.result ?? null) as ExcelJS.CellValue);
    if ("richText" in v) return v.richText.map((t) => t.text).join("");
    if ("text" in v) return String(v.text);
    if ("error" in v) return null;
  }
  return null;
}

/** Todas las hojas del libro como matrices de valores planos. */
export async function leerLibro(contenido: ArrayBuffer | Buffer): Promise<Hoja[]> {
  const libro = new ExcelJS.Workbook();
  // exceljs tipa el Buffer de Node viejo: el contenido es el mismo.
  await libro.xlsx.load(contenido as unknown as ArrayBuffer);
  return libro.worksheets.map((hoja) => {
    const filas: Celda[][] = [];
    hoja.eachRow({ includeEmpty: true }, (fila, n) => {
      const valores = (fila.values as ExcelJS.CellValue[]).slice(1).map(valorPlano);
      filas[n - 1] = valores;
    });
    for (let i = 0; i < filas.length; i++) filas[i] ??= [];
    return { nombre: hoja.name, filas };
  });
}

/** Escribe un libro (datos de ejemplo). */
export async function escribirLibro(hojas: Hoja[], ruta: string) {
  const libro = new ExcelJS.Workbook();
  for (const h of hojas) {
    const hoja = libro.addWorksheet(h.nombre);
    for (const fila of h.filas) hoja.addRow(fila);
    hoja.getRow(1).font = { bold: true };
  }
  await libro.xlsx.writeFile(ruta);
}
