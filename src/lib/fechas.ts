// Las fechas de corte y de nacimiento son días calendario (columnas `date`). Se manejan como
// AAAA-MM-DD o como medianoche UTC y se formatean en UTC, así no se corren un día según la
// zona de la máquina.
const FECHA = new Intl.DateTimeFormat("es-AR", { timeZone: "UTC", day: "2-digit", month: "2-digit", year: "numeric" });
const MES_ANIO = new Intl.DateTimeFormat("es-AR", { timeZone: "UTC", month: "short", year: "2-digit" });
const ISO_TUCUMAN = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Argentina/Tucuman", year: "numeric", month: "2-digit", day: "2-digit" });

type Dia = Date | string;
const aDia = (f: Dia) => (f instanceof Date ? f : new Date(`${f.slice(0, 10)}T00:00:00Z`));

/** 02/12/2026 */
export const fecha = (f: Dia) => FECHA.format(aDia(f));
/** «dic 26» */
export const mesAnio = (f: Dia) => MES_ANIO.format(aDia(f)).replace(".", "").replace(" de ", " ");
const MES_LARGO = new Intl.DateTimeFormat("es-AR", { timeZone: "UTC", month: "long", year: "numeric" });
/** «mayo 2026» */
export const mesLargo = (f: Dia) => MES_LARGO.format(aDia(f)).replace(" de ", " ");
/** 2026-12-02 */
export const diaIso = (f: Dia) => aDia(f).toISOString().slice(0, 10);
const FECHA_HORA = new Intl.DateTimeFormat("es-AR", {
  timeZone: "America/Argentina/Tucuman",
  day: "2-digit",
  month: "2-digit",
  year: "numeric",
  hour: "2-digit",
  minute: "2-digit",
  hourCycle: "h23",
});
/** 03/12/2026 14:05 (un instante, en hora de Tucumán). */
export const fechaHora = (f: Date | string) => FECHA_HORA.format(f instanceof Date ? f : new Date(f)).replace(",", "");

/** Hoy en Tucumán, AAAA-MM-DD. */
export const hoyIso = () => ISO_TUCUMAN.format(new Date());
