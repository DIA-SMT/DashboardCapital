import "server-only";
import { GRUPOS, RANGOS_ANTIGUEDAD, RANGOS_EDAD } from "@/domain/dotacion";
import { controles, movimientos, rangoAuditorias, rangoMovimientos } from "@/features/indicadores/consultas";
import { resolverPeriodo } from "@/features/indicadores/periodo";
import { compararConAnterior, contarPor, evolucion, opcionesDeFiltro, resumen, type Conteo } from "@/features/tablero/consultas";
import { listarCortes, type Filtro } from "@/features/tablero/filtros";
import type { Consulta } from "@/lib/db";
import { conBase } from "@/lib/db";
import { porcentaje } from "@/lib/formato";
import { resolverSecretaria, type ArgsEvolucion, type ArgsNomina, type ArgsPeriodo, type ServiciosHerramientas } from "./herramientas";

/**
 * Las cifras que lee Migue (herramientas del chat e informes): las mismas consultas que las
 * páginas, armadas en objetos planos con los nombres de CAMPOS_PERMITIDOS. Solo agregados: totales
 * y conteos. Los porcentajes van calculados acá, para que el modelo no tenga que hacer cuentas.
 */

/** Con un decimal: 48,1 y no 48,0991… */
const pct = (parte: number, total: number) => Math.round(porcentaje(parte, total) * 10) / 10;

const conPorcentaje = (lista: readonly { etiqueta: string; cantidad: number }[], total: number) =>
  lista.map((d) => ({ etiqueta: d.etiqueta, cantidad: d.cantidad, porcentaje: pct(d.cantidad, total) }));

/** Las primeras `n` categorías y el resto sumado en «Otras», para que la lista no sea eterna. */
export function primeras(lista: readonly Conteo[], n: number, total: number) {
  if (lista.length <= n) return conPorcentaje(lista, total);
  const resto = lista.slice(n).reduce((s, d) => s + d.cantidad, 0);
  return conPorcentaje([...lista.slice(0, n), { etiqueta: `Otras (${lista.length - n})`, cantidad: resto }], total);
}

/** En el orden de los rangos (edad, antigüedad), con cero en los que no tienen a nadie. */
const enOrden = (lista: readonly Conteo[], orden: readonly string[]) => [
  ...orden.map((etiqueta) => ({ etiqueta, cantidad: lista.find((d) => d.etiqueta === etiqueta)?.cantidad ?? 0 })),
  ...lista.filter((d) => !orden.includes(d.etiqueta)),
];

const noEncontrada = (pedida: string, existentes: readonly string[]) => ({
  error: `No encontré la secretaría «${pedida}». Las que hay: ${existentes.join("; ")}.`,
});

async function distintas(q: Consulta, tabla: "movimientos" | "controles"): Promise<string[]> {
  const filas = await q<{ s: string }>(`select distinct secretaria as s from ${tabla} where secretaria is not null order by 1`);
  return filas.map((f) => f.s);
}

export async function catalogo(q: Consulta) {
  const cortes = await listarCortes(q);
  const [secretarias, rangoMov, rangoAud] = await Promise.all([
    cortes.length ? opcionesDeFiltro(q, cortes[0].id).then((o) => o.secretarias) : Promise.resolve([]),
    rangoMovimientos(q),
    rangoAuditorias(q),
  ]);
  return {
    cortes: cortes.slice(0, 36).map((c) => c.fecha),
    ultimoCorte: cortes[0]?.fecha ?? null,
    secretarias,
    convenios: [...GRUPOS],
    aniosAltasYBajas: rangoMov?.anios ?? [],
    ultimaAltaOBaja: rangoMov?.ultimo ?? null,
    aniosAuditorias: rangoAud?.anios ?? [],
    ultimaAuditoria: rangoAud?.ultimo ?? null,
  };
}

export async function nomina(q: Consulta, a: ArgsNomina) {
  const cortes = await listarCortes(q);
  if (!cortes.length) return { error: "Todavía no hay ningún corte de la nómina cargado." };
  const corte = a.corte ? cortes.find((c) => c.fecha === a.corte) : cortes[0];
  if (!corte) return { error: `No hay un corte del ${a.corte}. Los cortes: ${cortes.slice(0, 12).map((c) => c.fecha).join(", ")}.` };
  let secretaria: string | null = null;
  if (a.secretaria) {
    const existentes = (await opcionesDeFiltro(q, corte.id)).secretarias;
    secretaria = resolverSecretaria(a.secretaria, existentes);
    if (!secretaria) return noEncontrada(a.secretaria, existentes);
  }
  const f: Filtro = { corteId: corte.id, fecha: corte.fecha, secretaria, reparticion: null, grupo: a.convenio };
  const [r, comp, porConvenio, porSecretaria, porEdad, porAntiguedad, porNivel] = await Promise.all([
    resumen(q, f),
    compararConAnterior(q, f),
    contarPor(q, f, "grupo"),
    contarPor(q, f, "secretaria"),
    contarPor(q, f, "rango_edad"),
    contarPor(q, f, "rango_antiguedad"),
    contarPor(q, f, "nivel_titulo"),
  ]);
  return {
    corte: corte.fecha,
    secretaria: secretaria ?? "todas",
    convenio: a.convenio ?? "todos",
    total: r.total,
    edadPromedio: r.edad_promedio,
    mujeres: { cantidad: r.mujeres, porcentaje: pct(r.mujeres, r.total) },
    varones: { cantidad: r.varones, porcentaje: pct(r.varones, r.total) },
    conFuncion: { cantidad: r.con_funcion, porcentaje: pct(r.con_funcion, r.total) },
    fueraDeDotacion: secretaria || a.convenio ? null : r.fuera_de_dotacion,
    comparacion: comp
      ? { corteAnterior: comp.fecha, totalAnterior: comp.total_anterior, altas: comp.altas, bajas: comp.bajas, saldo: r.total - comp.total_anterior }
      : { mensaje: "No hay un corte anterior para comparar." },
    porConvenio: conPorcentaje(porConvenio, r.total),
    porSecretaria: secretaria ? [] : primeras(porSecretaria, 15, r.total),
    porEdad: conPorcentaje(enOrden(porEdad, RANGOS_EDAD), r.total),
    porAntiguedad: conPorcentaje(enOrden(porAntiguedad, RANGOS_ANTIGUEDAD), r.total),
    porNivelEducativo: primeras(porNivel, 8, r.total),
  };
}

export async function evolucionNomina(q: Consulta, a: ArgsEvolucion) {
  let secretaria: string | null = null;
  if (a.secretaria) {
    const cortes = await listarCortes(q);
    const existentes = cortes.length ? (await opcionesDeFiltro(q, cortes[0].id)).secretarias : [];
    secretaria = resolverSecretaria(a.secretaria, existentes);
    if (!secretaria) return noEncontrada(a.secretaria, existentes);
  }
  const { total, conHistorico } = await evolucion(q, { secretaria, reparticion: null, grupo: a.convenio }, "grupo");
  return {
    secretaria: secretaria ?? "todas",
    convenio: a.convenio ?? "todos",
    nota: conHistorico ? "Incluye los totales de la planilla anterior para las fechas sin corte." : "Solo los cortes cargados (con filtro no hay registros anteriores).",
    puntos: total.slice(-24).map((p) => ({ fecha: p.fecha, total: p.cantidad })),
  };
}

export async function altasYBajas(q: Consulta, a: ArgsPeriodo) {
  const rango = await rangoMovimientos(q);
  if (!rango) return { error: "Todavía no hay altas ni bajas cargadas." };
  if (a.anio !== null && !rango.anios.includes(a.anio)) return { error: `No hay altas ni bajas de ${a.anio}. Los años con datos: ${rango.anios.join(", ")}.` };
  let secretaria: string | null = null;
  if (a.secretaria) {
    const existentes = await distintas(q, "movimientos");
    secretaria = resolverSecretaria(a.secretaria, existentes);
    if (!secretaria) return noEncontrada(a.secretaria, existentes);
  }
  const periodo = resolverPeriodo(a.anio === null ? undefined : String(a.anio), rango.anios, rango.ultimo);
  const m = await movimientos(q, periodo, secretaria);
  const { altas, bajas } = m.totales;
  const meses = [...new Set(m.porMes.map((p) => p.mes))].sort();
  return {
    periodo: periodo.etiqueta,
    desde: periodo.desde,
    hasta: periodo.hasta,
    secretaria: secretaria ?? "todas",
    altas,
    bajas,
    saldo: altas - bajas,
    porMes: meses.map((mes) => ({
      mes: mes.slice(0, 7),
      altas: m.porMes.find((p) => p.mes === mes && p.serie === "alta")?.valor ?? 0,
      bajas: m.porMes.find((p) => p.mes === mes && p.serie === "baja")?.valor ?? 0,
    })),
    motivosBaja: primeras(m.motivos, 10, bajas),
    bajasPorSecretaria: secretaria ? [] : primeras(m.bajasSecretaria, 10, bajas),
    altasPorSecretaria: secretaria ? [] : primeras(m.altasSecretaria, 10, altas),
    altasPorConvenio: conPorcentaje(m.altasConvenio, altas),
    bajasPorConvenio: conPorcentaje(m.bajasConvenio, bajas),
    aniosTrabajadosAlIrse: conPorcentaje(enOrden(m.antiguedad, RANGOS_ANTIGUEDAD), bajas),
    edadAlIrse: conPorcentaje(enOrden(m.edadBaja, RANGOS_EDAD), bajas),
  };
}

export async function auditorias(q: Consulta, a: ArgsPeriodo) {
  const rango = await rangoAuditorias(q);
  if (!rango) return { error: "Todavía no hay controles de auditoría cargados." };
  if (a.anio !== null && !rango.anios.includes(a.anio)) return { error: `No hay controles de ${a.anio}. Los años con datos: ${rango.anios.join(", ")}.` };
  let secretaria: string | null = null;
  if (a.secretaria) {
    const existentes = await distintas(q, "controles");
    secretaria = resolverSecretaria(a.secretaria, existentes);
    if (!secretaria) return noEncontrada(a.secretaria, existentes);
  }
  const periodo = resolverPeriodo(a.anio === null ? undefined : String(a.anio), rango.anios, rango.ultimo);
  const c = await controles(q, periodo, secretaria);
  const t = c.totales;
  const totalNovedades = c.novedades.reduce((s, d) => s + d.cantidad, 0);
  return {
    periodo: periodo.etiqueta,
    desde: periodo.desde,
    hasta: periodo.hasta,
    secretaria: secretaria ?? "todas",
    controles: t.controles,
    auditados: t.auditados,
    ausentes: t.ausentes,
    ausentismo: pct(t.ausentes, t.auditados),
    finDeSemana: t.fin_de_semana,
    porMes: c.porMes.map((p) => ({ mes: p.mes.slice(0, 7), auditados: p.auditados, ausentes: p.ausentes, ausentismo: pct(p.ausentes, p.auditados) })),
    porSecretaria: secretaria
      ? []
      : c.porSecretaria.slice(0, 15).map((s) => ({ etiqueta: s.secretaria, controles: s.controles, auditados: s.auditados, ausentes: s.ausentes, ausentismo: pct(s.ausentes, s.auditados) })),
    novedades: primeras(c.novedades, 10, totalNovedades),
    turnos: conPorcentaje(c.turnos, t.controles),
    tipos: conPorcentaje(c.tipos, t.controles),
  };
}

/** Los servicios con la base de la app (una transacción por consulta). */
export const serviciosDeLaApp: ServiciosHerramientas = {
  catalogo: () => conBase(catalogo),
  nomina: (a) => conBase((q) => nomina(q, a)),
  evolucionNomina: (a) => conBase((q) => evolucionNomina(q, a)),
  altasYBajas: (a) => conBase((q) => altasYBajas(q, a)),
  auditorias: (a) => conBase((q) => auditorias(q, a)),
};
