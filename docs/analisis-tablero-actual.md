# Análisis del tablero actual (Data Studio) y su planilla

Relevado el 2026-12-03 sobre:
- Tablero: "TABLERO - DIRECCION DE CAPITAL HUMANO - HORIZONTAL" (Data Studio, 19 páginas).
- Planilla: "BASE DE DATOS-TABLERO-DIRECCION DE CAPITAL HUMANO" (Google Sheets, 25 hojas).

> Este documento describe estructura y columnas. No contiene datos personales de agentes.

## 1. Páginas del tablero

| # | Página | Qué muestra | Fuente probable | Estado |
|---|--------|-------------|-----------------|--------|
| 1 | NOMINA | KPIs (total agentes 4.532, edad prom. 48, fecha de actualización, género). Variación total de nómina (serie desde dic-2022), variación por secretaría (desde feb-2025), al día por secretaría, variación y al día por convenio, por localidad de domicilio. Filtros: repartición, convenio | Planilla (cortes + hojas P/HISTORIAL) | OK |
| 2 | DATOS POR REPARTICIONES | Por convenio, por categoría, género, por repartición (84), nivel educativo/título (262), función (108), con/sin función declarada | Último corte de la planilla | OK. Varias tortas ilegibles (categoría: una porción = 99 %) |
| 3 | REPORTES NOMINALES | Dos tablas nominales filtrables: sistema de legajos y Censo 2024 | Último corte + Censo 2024 | OK |
| 4 | BUSCADOR DE AGENTES | Ficha individual: datos de legajo + datos del censo (domicilio, contacto, títulos, discapacidad, horario) | Último corte + Censo 2024 | OK |
| 5 | ALTAS Y BAJAS | Egresos desde 01/2025 (475, 17 en proceso, antigüedad prom. 21,4 años, edad prom. 55,9) por día/secretaría/repartición/motivo/categoría. Ingresos desde 01/2025 (403, edad prom. 37) por día/secretaría/repartición/categoría/convenio | Fuente de altas/bajas (Civitas) | **Gráficos de egresos sin datos** |
| 6 | REPORTE NOMINAL - ALTAS Y BAJAS | Nómina de egresos (16.216 filas, con motivo de baja) e ingresos (403) | Ídem | OK |
| 7 | CONTROLES DE PERSONAL | Auditoría laboral desde 03/06/2024: 2.072 controles, 29.388 agentes auditados, ausentes/presentes, por día, mes, turno, tipo, secretaría, repartición, fin de semana | Planilla del Depto. Auditoría Laboral | OK (muchos "null" en secretaría/lugar) |
| 8 | AUSENTISMO EN CONTROLES | Ausencias y notas médicas por secretaría/repartición; abandono de trabajo | Ídem | **"Abandono de trabajo": error de conexión** |
| 9 | REPORTE CONTROLES | Tabla filtrable de controles | Ídem | **Error de conexión: tabla vacía** |
| 10 | CENSO 2024 | 4.570 censados, edad prom. 51,55; domicilio, nivel educativo, discapacidad, horario, trabajo fuera del municipio, puesto | Formulario/planilla del Censo 2024 | Parcial ("domicilio real" vacío) |
| 11–14 | EVALUACIONES DE DESEMPEÑO (+copia, resumen, nominal) | Contratados evaluados por período (dic-24, jun-25, dic-25, jun-26), continuidad/recontratación, niveles (experto…básico), por secretaría/repartición | Planilla de evaluaciones | OK. Hay una página "Copia de…" duplicada |
| 15 | ENTREVISTAS PARA AGENTES VIALES | Embudo de selección: 6.564 mails → 3.338 válidos → 340 entrevistados → 113 a etapa 3 | Planilla de postulaciones | OK. Proceso puntual (dic-2025) |
| 16–17 | ENTREVISTAS EN D.C.H. (+nominal) | Resultados de entrevistas: trabajo en equipo, comunicación, presentación, títulos, sexo | Ídem | OK |
| 18 | ENTREVISTAS EN COMM | Entrevistas en el Centro de Monitoreo, preseleccionados/suplentes, link al CV | Ídem | OK |
| 19 | PRESELECCIONADOS Y SUPLENTES | Listado | Ídem | No relevado en detalle |

## 2. Cómo funciona hoy la planilla

Flujo manual en cada actualización (≈ cada 2–4 semanas):

1. Se exporta la nómina de Civitas y se pega en una hoja nueva con el nombre de la fecha (`02-12-2026`, `27-11-2026`, …), copiada de la hoja **MODELO**.
2. **MODELO** tiene columnas con fórmulas de búsqueda que traducen códigos a nombres usando **GUIAS**: código de convenio → CONVENIO, código de repartición → REPARTICIÓN, lugar de trabajo → SECRETARÍA. Si el código no está en GUIAS aparece `#N/A`.
3. En **CANTIDAD AGENTES** (convenio × fecha) y **POR SECRETARIA** (secretaría × fecha) se agrega una columna nueva a mano con `=CONTAR.SI('02-12-2026'!$B:$B; A2)`.
4. **P/HISTORIAL CANT. AGENTES** y **P/ HISTORIAL P SEC** pasan esas tablas a formato largo (FECHA, CONVENIO/SECRETARIA, VALOR) con `ARRAYFORMULA`, para que Data Studio pueda graficar las series.
5. Data Studio lee el corte más reciente para todo lo "al día" y las hojas P/HISTORIAL para las variaciones.

Hay 18 cortes guardados (25-11-2025 a 02-12-2026), cada uno con la nómina completa (≈ 4.550 filas).

### Columnas de cada corte (A–AK, 37 columnas)

| Grupo | Columnas |
|-------|----------|
| Situación laboral | Conv (código), CONVENIO, Sit Laboral, Repart (código), REPARTICIÓN DE DEPENDENCIA, SECRETARÍA DEPENDENCIA, LugarTrab (código), REPARTICIÓN DE TRABAJO, SECRETARÍA DE TRABAJO, Categ, Descripción, Subr, Funcion (código), Agrupamiento, Area, FUNCION |
| Identificación | Legajo, Apellido y Nombre, CUIL |
| Personales | Fecha Nac, EDAD, Sexo |
| Antigüedad / fechas | Antig_a, Antig_m, Fecha Inicio, Fecha Ult Alta, Fecha Ingreso, Fecha Fin Contrato, Fecha Egreso |
| Formación | Asig Titulo, TIPO DE TITULO, NIVEL TITULO, TITULO |
| Contacto | Calle, Número, Localidad, Teléfono |

**GUIAS** contiene las tablas de códigos: convenios (1–19 y 50+ para funcionarios), reparticiones (código + nombre, ~85), secretarías (código + nombre, 14), niveles de estudio.

## 3. Problemas detectados

1. **Conexiones rotas**: egresos (Altas y bajas), "Abandono de trabajo" y "Reporte controles" no cargan. El día anterior también fallaba "Variación por secretaría".
2. **Proceso manual frágil**: pegar el export, copiar MODELO, agregar columnas con CONTAR.SI y extender rangos. Si un código nuevo no está en GUIAS queda `#N/A` y el dato se pierde sin aviso.
3. **Duplicación de datos personales**: 18 copias completas de la nómina (CUIL, domicilio, teléfono) en una planilla de Google, más el censo con datos sensibles (discapacidad). Conviene centralizar y controlar el acceso.
4. **Inconsistencias**: el corte tiene ≈ 4.549 filas y el total publicado es 4.532 (no está documentado qué se excluye). Hay "null" en secretaría/lugar en controles y una página "Copia de…" duplicada.
5. **Legibilidad**: tortas con 10 a 85 porciones (categoría, repartición, función, localidad). Fondo oscuro con colores saturados. No se puede usar desde el celular.
6. **Granularidad del histórico**: por convenio desde dic-2022 (con puntos dispersos), por secretaría recién desde feb-2025.

## 4. Cómo se mapea al sistema nuevo

**Entidades**
- `corte` (fecha, origen, archivo, usuario que lo cargó)
- `agente_corte`: una fila por agente y corte, con las columnas de arriba normalizadas
- Catálogos: `convenio`, `reparticion`, `secretaria`, `funcion`, `nivel_estudio`, mantenidos desde la app (reemplazan GUIAS). Si aparece un código desconocido, se avisa al cargar.
- `movimiento` (altas y bajas, con motivo)
- `control_personal` (auditoría laboral)
- `censo_2024`
- `evaluacion_desempeno`
- `proceso_seleccion` + `postulante` + `entrevista`

**Qué se calcula solo**
- Las tablas CANTIDAD AGENTES / POR SECRETARIA y las series históricas salen de consultas sobre `agente_corte`. Desaparecen las columnas manuales y las hojas P/HISTORIAL.
- Las altas y bajas se pueden derivar comparando dos cortes consecutivos, como control cruzado de la fuente de movimientos.

**Carga inicial**
- Importar los 18 cortes existentes.
- Importar las series agregadas anteriores a nov-2025 (solo totales) para no perder el histórico desde 2022.

**Secciones propuestas**
1. Resumen
2. Dotación (convenio, categoría, función)
3. Estructura (secretaría/repartición)
4. Perfil (edad, género, formación, domicilio)
5. Evolución
6. Altas y bajas
7. Controles y ausentismo
8. Evaluaciones de desempeño
9. Selección de personal (procesos y entrevistas, genérico para futuros llamados)
10. Buscador de agentes (acceso restringido)
11. Carga de datos

## 5. Lo que confirmaron los datos reales (2026-12-03)

Capital Humano indicó que la planilla es toda la información real disponible. Se importó completa: 18 cortes, del 25/11/2025 al 02/12/2026, y 2.127 puntos de las series viejas.

**Totales.** En los 18 cortes, la cuenta por grupo de convenio coincide exactamente con la hoja «CANTIDAD AGENTES», fecha por fecha. El último corte da 4.532 agentes, igual que el Data Studio.

**Qué se excluye para llegar a 4.532.** Los convenios en proceso de baja: código 5, 17 agentes en el último corte. 4.549 − 17 = 4.532. Hoy no hay adscriptos (código 9) ni temporarios (código 17) en la nómina.

**Serie 2022–2025.** Sale de la misma hoja «CANTIDAD AGENTES»:
- Antes de feb-2025 hay solo dos puntos sueltos, y son muy distintos de los actuales. En dic-2022 figuran 6.643 temporarios (11.382 en total) y en oct-2023 los contratados aparecen en 0.
- Desde feb-2025 la serie es continua.
- Se muestran tal cual están en la planilla.

**Por secretaría.** Coincide con «POR SECRETARIA», salvo en los cortes de nov-2025 a feb-2026. En esos, Civitas trae sin nombre de repartición ni secretaría a las reparticiones 1810 a 1814, que serían de la ex Secretaría de Cultura:
- 303 agentes en nov-2025, que la planilla contaba en Cultura.
- 163 agentes en ene/feb-2026, que la planilla ya no contaba en ninguna.

En el tablero aparecen como «Sin dato».

**Antigüedad.** La columna «Antig_a» vale 0 en 3.616 de 4.532 agentes: es la antigüedad reconocida por servicios anteriores. La antigüedad se calcula desde la fecha de ingreso hasta la fecha del corte (D-006).

**Categoría.** Hay 70 categorías distintas. Las 18, 20, 21 y 22 concentran el 87 %.

**Cortes repetidos.** Los cortes del 27/11/2026 y del 02/12/2026 son idénticos legajo por legajo. Por eso el último corte muestra 0 altas y 0 bajas.

**Calidad de las columnas.** En el último corte vienen completos sexo, categoría, función, nivel de título, localidad, secretaría y fecha de ingreso. Faltan:
- la repartición en 5 agentes;
- la fecha de nacimiento en 1;
- la situación en 8;
- el agrupamiento en casi todos: solo lo tienen 486.

**Lo que queda afuera.** Altas/bajas con motivo, controles de personal, censo 2024, evaluaciones y entrevistas solo existen como fuentes separadas del Data Studio. No hay otros archivos. Quedan para cuando haya acceso a esas fuentes. Los datos nominales no se guardan (D-004). **Actualización:** desde D-007 esas planillas se leen solas desde Google Sheets. El relevamiento de cada una está en [fuentes.md](fuentes.md).
