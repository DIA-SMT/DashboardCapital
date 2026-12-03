// Los nombres llegan en mayúsculas y sin tildes («DIRECCION DE ASISTENCIA PUBLICA»). Para leer
// listas largas se muestran con mayúscula inicial y las tildes de las palabras más comunes.

const MINUSCULAS = new Set(["DE", "DEL", "LA", "LAS", "LOS", "EL", "Y", "E", "EN", "A", "AL", "PARA", "CON", "POR", "O"]);
const SIGLAS = new Set(["II", "III", "IV", "PC", "CUD", "CIC", "CAPS", "SMT", "DIA", "COMM", "TIC"]);

const TILDES: Record<string, string> = {
  // De las planillas sincronizadas (D-007).
  AUTONOMIA: "Autonomía", BASICO: "Básico", CESANTIA: "Cesantía", DESEMPENO: "Desempeño", JUBILACION: "Jubilación", MANANA: "Mañana",
  TRAMITE: "Trámite", CONSTITUCION: "Constitución",
  ADMINISTRACION: "Administración", ADMINISTRATIVO: "Administrativo", ATENCION: "Atención", AREA: "Área", ARQUITECTURA: "Arquitectura",
  CAPACITACION: "Capacitación", CATASTRO: "Catastro", CIUDADANA: "Ciudadana", COMUNICACION: "Comunicación", CONTADURIA: "Contaduría",
  COORDINACION: "Coordinación", DIRECCION: "Dirección", ECONOMIA: "Economía", EDUCACION: "Educación", ESTRATEGICA: "Estratégica",
  FISCALIA: "Fiscalía", GESTION: "Gestión", INFORMACION: "Información", INNOVACION: "Innovación", INSPECCION: "Inspección",
  INTELIGENCIA: "Inteligencia", JEFE: "Jefe", MEDICO: "Médico", NINEZ: "Niñez", NIÑEZ: "Niñez", OBRAS: "Obras",
  PLANIFICACION: "Planificación", POBLACION: "Población", POLITICAS: "Políticas", PROTECCION: "Protección", PUBLICA: "Pública",
  PUBLICAS: "Públicas", PUBLICO: "Público", PUBLICOS: "Públicos", RECAUDACION: "Recaudación", RECREACION: "Recreación",
  SECCION: "Sección", SECRETARIA: "Secretaría", TECNICO: "Técnico", TECNICA: "Técnica", TECNOLOGICA: "Tecnológica",
  TITULO: "Título", TRANSITO: "Tránsito", TUCUMAN: "Tucumán", UNIVERSITARIO: "Universitario", VIA: "Vía", VIAL: "Vial",
  LIMPIEZA: "Limpieza", MOVILIDAD: "Movilidad", MUSEOS: "Museos", RIO: "Río", SALI: "Salí", TAFI: "Tafí", FAMAILLA: "Famaillá",
  LIC: "Lic.", DECLARADA: "declarada", NO: "No", SUST: "Sust.", ORGANIZACION: "Organización", INFORMATICA: "Informática",
  // Abreviaturas y errores de tipeo que vienen así de Civitas.
  ORD: "Ord.", CONV: "Conv.", DESARROLO: "Desarrollo", GENERO: "Género",
  // Palabras de los títulos, funciones y localidades de la nómina real.
  MECANICO: "Mecánico", ELECTROMECANICO: "Electromecánico", GEOGRAFIA: "Geografía", PSICOLOGO: "Psicólogo", PSICOLOGIA: "Psicología",
  ENFERMERIA: "Enfermería", TECNICAS: "Técnicas", CLINICO: "Clínico", PEDAGOGICO: "Pedagógico", PEDAGOGIA: "Pedagogía",
  BIOQUIMICO: "Bioquímico", BASICA: "Básica", AGRONOMO: "Agrónomo", ELECTRONICO: "Electrónico", QUIMICO: "Químico", QUIMICA: "Química",
  BIOLOGICAS: "Biológicas", BIOLOGICO: "Biológico", BIOLOGIA: "Biología", PLASTICAS: "Plásticas", GRAFICO: "Gráfico",
  FONOAUDIOLOGIA: "Fonoaudiología", FONOAUDIOLOGO: "Fonoaudiólogo", OFTALMOLOGO: "Oftalmólogo", MUSICA: "Música", MUSICO: "Músico",
  RADIOLOGIA: "Radiología", MATEMATICAS: "Matemáticas", MATEMATICA: "Matemática", MATEMATICO: "Matemático", FISICO: "Físico",
  FISICA: "Física", CIENTIFICO: "Científico", BROMATOLOGIA: "Bromatología", URBANISTICA: "Urbanística", CARTELERIA: "Cartelería",
  TRIBUTARIA: "Tributaria", FARMACEUTICO: "Farmacéutico", BIOMEDICO: "Biomédico", DRAMATICO: "Dramático", GEOLOGIA: "Geología",
  GINECOLOGICO: "Ginecológico", ODONTOLOGO: "Odontólogo", PEON: "Peón", PRACTICA: "Práctica", TECNOLOGIA: "Tecnología",
  ECONOMICAS: "Económicas", COSMOGRAFIA: "Cosmografía", SUBSECRETARIA: "Subsecretaría", TURISTICAS: "Turísticas",
  JURIDICA: "Jurídica", TESORERIA: "Tesorería", MEDICA: "Médica", ESTETICA: "Estética", LOGISTICA: "Logística",
  ODONTOLOGIA: "Odontología", ABOGACIA: "Abogacía", INGENIERIA: "Ingeniería", PERITO: "Perito", ARCHIVISTICA: "Archivística",
};

// Toda palabra terminada en -CION o -SION lleva tilde en la «o».
const conTildeFinal = (p: string) => p.charAt(0) + p.slice(1, -3).toLowerCase() + "ión";

/** «DIRECCION DE ASISTENCIA PUBLICA» → «Dirección de Asistencia Pública». */
export function nombrePropio(valor: string): string {
  const palabras = valor.trim().split(/\s+/);
  return palabras
    .map((p, i) => {
      const limpia = p.replace(/[.,]/g, "").toUpperCase();
      if (SIGLAS.has(limpia)) return p.toUpperCase();
      if (i > 0 && MINUSCULAS.has(limpia)) return p.toLowerCase();
      const conTilde = TILDES[limpia] ?? (/[CS]ION$/.test(limpia) ? conTildeFinal(limpia) : undefined);
      if (conTilde) return i === 0 ? conTilde[0].toUpperCase() + conTilde.slice(1) : conTilde;
      return p.charAt(0).toUpperCase() + p.slice(1).toLowerCase();
    })
    .join(" ");
}
