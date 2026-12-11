/**
 * Lo que Migue sabe de cómo se usa el tablero (estándar DIA 05 §9, como CementerIA
 * src/lib/migue/ayuda-interna.ts). Sirve dos veces y por eso vive en un solo lugar:
 *
 * 1. **Las preguntas de cada pantalla** del chat: se contestan en el navegador con este texto, sin
 *    modelo. No cuestan nada y no pueden inventar.
 * 2. **La guía que lee el modelo** cuando alguien escribe una pregunta libre, y la herramienta
 *    `como_se_usa`. Es todo lo que sabe del tablero.
 *
 * Si cambia una pantalla, se cambia acá. Sin `server-only`: el chat necesita las preguntas.
 */

export interface PreguntaDePantalla {
  pregunta: string;
  respuesta: string;
}

export interface Pantalla {
  id: string;
  nombre: string;
  /** La ruta de la página (sin filtros). */
  ruta: string;
  /** Qué muestra, en una oración. */
  resumen: string;
  preguntas: readonly PreguntaDePantalla[];
}

const FILTROS =
  "Arriba de las páginas de Nómina están los filtros: **Corte** (la fecha de la foto de la nómina), **Secretaría**, **Repartición** y **Convenio**. Se conservan al pasar de una sección a otra de Nómina, y van en la dirección de la página, así que podés compartir el enlace con los filtros puestos.";

export const PANTALLAS: readonly Pantalla[] = [
  {
    id: "resumen",
    nombre: "Resumen",
    ruta: "/",
    resumen: "El resumen de la dotación del corte elegido: agentes, altas y bajas desde el corte anterior, edad promedio, mujeres, agentes por convenio y por secretaría, y la evolución del total.",
    preguntas: [
      {
        pregunta: "¿Qué es un corte?",
        respuesta:
          "Un **corte** es la foto de la nómina en una fecha. Con Civitas en uso queda un corte por mes. Todo lo de Nómina (Resumen, Dotación, Estructura, Perfil y Evolución) se mira sobre el corte que elijas arriba.",
      },
      {
        pregunta: "¿Quiénes cuentan en la dotación?",
        respuesta:
          "La **dotación** son los agentes cuyo convenio se cuenta: planta permanente, contratados, docentes, funcionarios, gabinete y temporarios. Proceso de baja y adscriptos quedan afuera. Qué convenio va en qué grupo se cambia en **Datos**, en Convenios.",
      },
      {
        pregunta: "¿Cómo se calculan las altas y bajas del resumen?",
        respuesta:
          "Comparando los legajos del corte con los del corte anterior: un legajo que aparece es un alta y uno que ya no está es una baja. Un pase entre reparticiones no cuenta. Las altas y bajas con motivo y fecha están en **Movimientos**, que sale de Civitas.",
      },
      { pregunta: "¿Cómo filtro por secretaría o convenio?", respuesta: FILTROS },
      {
        pregunta: "¿Cómo armo un informe?",
        respuesta:
          "En **Informes** elegís el tema (general, nómina, altas y bajas o auditorías), el período y, si querés, una secretaría. Yo lo redacto con las cifras del tablero y lo podés descargar en PDF.",
      },
    ],
  },
  {
    id: "dotacion",
    nombre: "Dotación",
    ruta: "/dotacion",
    resumen: "Convenios, categorías, antigüedad y funciones declaradas de la dotación del corte elegido.",
    preguntas: [
      {
        pregunta: "¿Qué es «con función declarada»?",
        respuesta: "Son los agentes que tienen una función cargada en su legajo (distinta de «No declarada»). Abajo está la lista de las funciones más frecuentes.",
      },
      { pregunta: "¿Cómo se cuenta la antigüedad?", respuesta: "Son los años desde el ingreso al municipio, a la fecha del corte, agrupados en rangos (menos de 5, 5 a 9, 10 a 19, 20 a 29 y 30 o más)." },
      { pregunta: "¿Cómo filtro por secretaría o convenio?", respuesta: FILTROS },
    ],
  },
  {
    id: "estructura",
    nombre: "Estructura",
    ruta: "/estructura",
    resumen: "Agentes por secretaría y por repartición, y la tabla de secretaría por grupo de convenio.",
    preguntas: [
      {
        pregunta: "¿Cómo veo las reparticiones de una secretaría?",
        respuesta: "Elegí la secretaría en el filtro de arriba: el gráfico de reparticiones muestra solo las de esa secretaría.",
      },
      { pregunta: "¿Qué muestra la tabla de secretaría por convenio?", respuesta: "Cuántos agentes de cada grupo de convenio hay en cada secretaría, en el corte elegido." },
    ],
  },
  {
    id: "perfil",
    nombre: "Perfil",
    ruta: "/perfil",
    resumen: "Edad por sexo (pirámide), sexo, nivel educativo, títulos más frecuentes y localidad de domicilio de la dotación.",
    preguntas: [
      {
        pregunta: "¿De dónde salen el sexo, la edad y el título?",
        respuesta:
          "Del registro de legajos. En los cortes que salen de Civitas, el sexo, la edad, la localidad y el título se completan con los del último corte cargado a mano, porque Civitas no los trae.",
      },
      { pregunta: "¿Qué quiere decir «Sin dato»?", respuesta: "Que ese dato no está cargado en el legajo del agente." },
    ],
  },
  {
    id: "evolucion",
    nombre: "Evolución",
    ruta: "/evolucion",
    resumen: "Cómo cambió la dotación: total de agentes por fecha, por convenio, por secretaría, y altas y bajas entre cortes.",
    preguntas: [
      {
        pregunta: "¿Por qué con filtros se ven menos fechas?",
        respuesta:
          "Sin filtros, la evolución suma los totales históricos de la planilla anterior para las fechas sin corte. Con un filtro solo se pueden usar los cortes cargados, que tienen el detalle por agente.",
      },
      {
        pregunta: "¿Qué son las altas y bajas entre cortes?",
        respuesta: "Los legajos que entran o salen de la dotación respecto del corte anterior. Los pases entre reparticiones no cuentan.",
      },
    ],
  },
  {
    id: "movimientos",
    nombre: "Movimientos",
    ruta: "/movimientos",
    resumen: "Altas y bajas de personal de Civitas en el período: por mes, motivo de la baja, por secretaría, años trabajados y edad al irse, y altas por convenio.",
    preguntas: [
      {
        pregunta: "¿De dónde salen las altas y bajas?",
        respuesta: "De Civitas, según la fecha de ingreso o de egreso de cada legajo. Se actualizan solas con la sincronización.",
      },
      {
        pregunta: "¿Cómo cambio el período?",
        respuesta: "Con el selector **Período**: los últimos 12 meses con datos, o un año calendario.",
      },
      {
        pregunta: "¿Por qué no coinciden con las del Resumen?",
        respuesta:
          "Porque se cuentan distinto: Movimientos usa las fechas de alta y baja de Civitas, y el Resumen compara los legajos de dos cortes. Un alta y una baja en el mismo mes, por ejemplo, no se ven entre cortes.",
      },
    ],
  },
  {
    id: "auditorias",
    nombre: "Auditorías",
    ruta: "/auditorias",
    resumen: "Controles de personal de Auditoría Laboral: controles realizados, ausentismo, ausentismo por mes y por secretaría, novedades, turno y tipo de control.",
    preguntas: [
      {
        pregunta: "¿Cómo se calcula el ausentismo?",
        respuesta: "Es la cantidad de ausentes sobre la cantidad de agentes auditados en los controles del período.",
      },
      {
        pregunta: "¿De dónde salen los controles?",
        respuesta: "De la planilla de Auditoría Laboral de Google (INDICADORES AUDITORIAS), que se lee sola cada hora. Los renglones sin el control cargado no se cuentan.",
      },
      { pregunta: "¿Cómo cambio el período?", respuesta: "Con el selector **Período**: los últimos 12 meses con datos, o un año calendario." },
    ],
  },
  {
    id: "datos",
    nombre: "Datos",
    ruta: "/datos",
    resumen: "De dónde sale cada dato y cuándo se leyó: Civitas, altas, bajas, controles; los cortes cargados y los convenios.",
    preguntas: [
      {
        pregunta: "¿Cada cuánto se actualizan los datos?",
        respuesta:
          "La sincronización corre sola cada hora: lee Civitas (nómina, altas y bajas) y la planilla de auditorías. En **Datos** está cuándo se leyó cada fuente, y podés apretar **Sincronizar todo ahora** para no esperar.",
      },
      {
        pregunta: "¿Cómo subo un corte a mano?",
        respuesta: "En **Datos**, en «Subir un corte», elegí el export de la nómina de Civitas en Excel (.xlsx) y la fecha del corte.",
      },
      {
        pregunta: "¿Qué datos de los agentes se guardan?",
        respuesta: "Solo lo que usan los indicadores: legajo, convenio, categoría, repartición, fechas, edad, sexo, título y localidad. No se guardan nombres, CUIL, domicilios ni teléfonos.",
      },
    ],
  },
  {
    id: "informes",
    nombre: "Informes",
    ruta: "/informes",
    resumen: "Informes redactados por Migue con las cifras del tablero, con gráficos y tablas, para leer en pantalla o descargar en PDF.",
    preguntas: [
      {
        pregunta: "¿Qué tipos de informe hay?",
        respuesta:
          "**General** (nómina, altas y bajas y auditorías juntas), o uno específico de **Nómina**, **Altas y bajas** o **Auditorías**. Podés acotarlo a una secretaría y pedirme que destaque algo.",
      },
      {
        pregunta: "¿De dónde salen las cifras del informe?",
        respuesta:
          "Del tablero, en el momento de generarlo: los gráficos y las tablas del informe son las cifras tal cual. Yo solo redacto el texto a partir de ellas. Conviene revisarlo antes de enviarlo.",
      },
      {
        pregunta: "¿Qué gráficos trae?",
        respuesta:
          "Los que corresponden al tema: agentes por convenio, secretaría y edad, la evolución de la dotación, altas y bajas por mes, motivos de baja y ausentismo por mes y por secretaría. Van en la página y en el PDF, con los valores escritos.",
      },
      { pregunta: "¿Cómo lo descargo en PDF?", respuesta: "Abrí el informe y apretá **Descargar PDF**." },
    ],
  },
  {
    id: "usuarios",
    nombre: "Usuarios",
    ruta: "/usuarios",
    resumen: "Las cuentas del tablero, solo para quienes administran.",
    preguntas: [
      {
        pregunta: "¿Cómo creo una cuenta?",
        respuesta: "En «Nueva cuenta» cargá el correo y el nombre. Aparece una contraseña temporal una sola vez: pasásela a la persona, que la cambia en su primer ingreso.",
      },
      { pregunta: "¿Cómo restablezco una contraseña?", respuesta: "En la fila de la cuenta, apretá **Restablecer contraseña**: sale una contraseña temporal nueva y se cierran sus sesiones abiertas." },
    ],
  },
];

const POR_ID = new Map(PANTALLAS.map((p) => [p.id, p]));

/** La pantalla de una ruta (`/movimientos?anio=2025` → movimientos). Las desconocidas, el Resumen. */
export function pantallaDeRuta(ruta: string): Pantalla {
  const camino = ruta.split(/[?#]/)[0];
  if (camino === "/") return POR_ID.get("resumen")!;
  return PANTALLAS.find((p) => p.ruta !== "/" && (camino === p.ruta || camino.startsWith(`${p.ruta}/`))) ?? POR_ID.get("resumen")!;
}

/** Si es el id de una pantalla conocida (para validar lo que llega del navegador). */
export function esPantalla(valor: unknown): valor is string {
  return typeof valor === "string" && POR_ID.has(valor);
}

export const pantalla = (id: string | null) => (id ? POR_ID.get(id) : undefined) ?? POR_ID.get("resumen")!;

export interface EntradaDeGuia {
  pantalla: string;
  titulo: string;
  texto: string;
}

export function entradasDeLaGuia(): EntradaDeGuia[] {
  return PANTALLAS.flatMap((p) => [
    { pantalla: p.nombre, titulo: `Qué muestra ${p.nombre}`, texto: p.resumen },
    ...p.preguntas.map((q) => ({ pantalla: p.nombre, titulo: q.pregunta, texto: q.respuesta })),
  ]);
}

/** La guía en texto, para el prompt del modelo: una sección por pantalla, con su ruta. */
export function guiaDelTablero(): string {
  return PANTALLAS.map((p) => `## ${p.nombre} (${p.ruta})\n${p.resumen}\n${p.preguntas.map((q) => `- ${q.pregunta} ${q.respuesta}`).join("\n")}`).join("\n\n");
}

/** Minúsculas y sin tildes. */
export function simplificar(texto: string): string {
  return texto.toLowerCase().normalize("NFD").replace(/\p{Diacritic}/gu, "");
}

const VACIAS = new Set(
  "el la los las un una unos unas de del al a en y o que se su sus por para con sobre es son como mas hay este esta estos estas donde cuando quien cual cuales me te le nos lo mi tu hago hacer puedo cosa".split(" "),
);

export function palabras(texto: string): string[] {
  return simplificar(texto)
    .split(/[^a-z0-9ñ]+/)
    .filter((p) => p.length > 2 && !VACIAS.has(p));
}

/** Dos palabras «son la misma» si comparten la raíz (corte / cortes, filtro / filtrar). */
export function parecidas(a: string, b: string): boolean {
  if (a === b) return true;
  const raiz = (p: string) => p.slice(0, Math.max(4, p.length - 2));
  return a.length >= 4 && b.length >= 4 && (raiz(a) === raiz(b) || a.startsWith(raiz(b)) || b.startsWith(raiz(a)));
}

/** Las entradas de la guía que más palabras comparten con el tema (el título pesa el doble). */
export function buscarEnLaGuia(tema: string, maximo = 3): EntradaDeGuia[] {
  const buscadas = palabras(tema);
  if (buscadas.length === 0) return [];
  return entradasDeLaGuia()
    .map((e) => {
      const enTitulo = palabras(e.titulo);
      const enTexto = palabras(`${e.pantalla} ${e.texto}`);
      const puntaje = buscadas.reduce((t, b) => t + (enTitulo.some((p) => parecidas(p, b)) ? 2 : enTexto.some((p) => parecidas(p, b)) ? 1 : 0), 0);
      return { e, puntaje };
    })
    .filter((x) => x.puntaje >= Math.min(2, buscadas.length))
    .sort((a, b) => b.puntaje - a.puntaje)
    .slice(0, maximo)
    .map((x) => x.e);
}
