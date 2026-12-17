import { z } from "zod";
import { RF_BY_CODE, RF_NA } from "./rf";

export const MAX_ACTIVIDADES_POR_TURNO = 16;
export type Turno = "A" | "B";
export const MAX_ANALISIS_POR_ACTIVIDAD = 10;
/**
 * Revisión de requisitos de la cartilla SIGO-F-076. ARP y Procedimiento/Instructivo solo admiten SÍ o NO;
 * el resto admite además N/A. El «Código documento» va aparte, como texto, bajo el procedimiento.
 */
export const ITEMS_PREPARACION = [
  { key: "arp", label: "ARP", na: false },
  { key: "instructivos", label: "Procedimiento/Instructivo", na: false },
  { key: "materiales", label: "Materiales", na: true },
  { key: "herramientas", label: "Herramientas", na: true },
  { key: "epp", label: "EPP", na: true },
  { key: "vehiculos", label: "Vehículos / Equipos", na: true },
] as const;
export type ItemKey = (typeof ITEMS_PREPARACION)[number]["key"];

/** Respuesta de cada ítem de preparación. null = todavía sin responder. */
export const RESPUESTAS_PREP = ["si", "no", "na"] as const;
export type RespuestaPrep = (typeof RESPUESTAS_PREP)[number] | null;
export const ETIQUETA_PREP: Record<string, string> = { si: "SÍ", no: "NO", na: "N/A" };

/** Acepta lo guardado por versiones anteriores, que usaban true/false. */
export const normalizaPrep = (v: unknown): RespuestaPrep =>
  v === true ? "si" : v === false ? "no" : v === "si" || v === "no" || v === "na" ? v : null;

const texto = (max = 1000) => z.string().trim().max(max, `No puede pasar de ${max} caracteres`);
const rfCode = z.string().refine((c) => c === "" || c === RF_NA || c in RF_BY_CODE, "RF no válido");

/** Control tomado del catálogo del RF (p. ej. RF01-CCP2); cualquier otro texto es un control propio de terreno. */
export const CONTROL_DE_CATALOGO = /^RF\d{2}-CC[PM]\d$/;
export const MAX_CONTROLES_POR_RIESGO = 20;
const siNo = z.preprocess((v) => (v === true ? "si" : v === false ? "no" : v), z.enum(RESPUESTAS_PREP).nullable());

/** Condiciones de los trabajadores y el entorno (SIGO-F-076). `na`: la pregunta admite «No aplica». */
export const CONDICIONES = [
  { key: "aptitud", na: false, texto: "¿Todos los integrantes de la cuadrilla se encuentran en condiciones (físicas, psicológicas, fatiga, uso de medicamentos, otras) aptas para realizar el trabajo?" },
  { key: "novedades", na: false, texto: "¿Se realiza revisión de novedades o aprendizajes del turno anterior?" },
  { key: "entorno", na: false, texto: "¿Se evaluaron los riesgos asociados a las condiciones del entorno (clima, orden y aseo, iluminación) y éstas permiten realizar el trabajo de forma segura?" },
  { key: "simultaneos", na: true, texto: "¿Se realiza el análisis de riesgos y coordinación con trabajos simultáneos?" },
  { key: "emergencia", na: false, texto: "¿Los trabajadores conocen cómo actuar ante una emergencia y los canales de comunicación para dar aviso?" },
  { key: "segregacion", na: true, texto: "¿Se encuentran identificadas, señalizadas y segregadas las áreas de influencia de riesgos (altura, izaje, tránsito de vehículos/equipos, otros)?" },
  { key: "comunicacion", na: true, texto: "¿Se dispone de los medios de comunicación radial o telefónico necesarios para coordinar y ejecutar la actividad?" },
] as const;
export type CondicionKey = (typeof CONDICIONES)[number]["key"];
export const condicionesVacias = () => Object.fromEntries(CONDICIONES.map((c) => [c.key, null])) as Record<CondicionKey, RespuestaPrep>;

/** Control implementado y verificado en terreno: se registra después de la RIT, en la verificación. */
export const VERIFICACION = ["si", "no"] as const;
export type Verificacion = (typeof VERIFICACION)[number] | null;

export const analisisSchema = z.object({
  rf: rfCode,
  riesgo: texto(),
  consecuencia: texto().default(""),
  controles: z.array(texto(200).min(1, "Escriba el control")).max(MAX_CONTROLES_POR_RIESGO, `Máximo ${MAX_CONTROLES_POR_RIESGO} controles por riesgo`),
});

export const actividadSchema = z.object({
  descripcion: texto(1000).min(3, "Describa la actividad"),
  arp: siNo,
  instructivos: siNo,
  codigoDocumento: texto(80).default(""),
  materiales: siNo,
  herramientas: siNo,
  epp: siNo,
  vehiculos: siNo,
  analisis: z.array(analisisSchema).max(MAX_ANALISIS_POR_ACTIVIDAD, `Máximo ${MAX_ANALISIS_POR_ACTIVIDAD} riesgos por actividad`),
});

export const ritSchema = z
  .object({
    fecha: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Fecha inválida"),
    turno: z.enum(["A", "B"], { error: "Seleccione el turno (A o B)" }),
    centroTrabajo: texto(120).min(2, "Indique el centro de trabajo"),
    gerencia: texto(120).min(2, "Indique la gerencia"),
    superintendencia: texto(120).default(""),
    area: texto(160).min(2, "Indique el área o frente de trabajo"),
    supervisor: texto(120).min(3, "Indique el supervisor o líder de cuadrilla"),
    liderRit: texto(120).min(3, "Indique el nombre del trabajador que dirige la RIT"),
    diaTurno: z.coerce.number().int().min(1, "Indique el día del turno").max(31, "Día de turno no válido"),
    diasTurno: z.coerce.number().int().min(1, "Indique cuántos días tiene el turno").max(31, "Días de turno no válidos"),
    condiciones: z.object(Object.fromEntries(CONDICIONES.map((c) => [c.key, siNo])) as Record<CondicionKey, typeof siNo>),
    codigoAsistencia: z.string().regex(/^[A-HJ-KMNP-Z2-9]{6}$/).or(z.literal("")).default(""),
    firmaSupervisor: z.string().max(150_000, "La firma es demasiado grande").refine((v) => v === "" || v.startsWith("data:image/png;base64,"), "Firma no válida").default(""),
    nAsistentes: z.coerce.number().int().min(1, "Indique el N.º de asistentes").max(500, "El N.º de asistentes no puede pasar de 500"),
    eecc: texto(160).default(""),
    nContrato: texto(40).default(""),
    nombreContrato: texto(200).default(""),
    rfs: z.array(rfCode).max(40, "Máximo 40 riesgos de fatalidad en el turno"),
    actividades: z.array(actividadSchema).min(1, "Registre al menos una actividad").max(MAX_ACTIVIDADES_POR_TURNO, `Máximo ${MAX_ACTIVIDADES_POR_TURNO} actividades por turno`),
    aportes: z.array(z.object({ propuesta: texto().min(1), responsable: texto(120), fecha: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).or(z.literal("")) })).max(10, "Máximo 10 aportes"),
    reconocimientos: z.array(z.object({ quien: texto(120).min(1), motivo: texto() })).max(10, "Máximo 10 reconocimientos"),
  })
  .superRefine((r, ctx) => {
    if (r.diaTurno > r.diasTurno)
      ctx.addIssue({ code: "custom", message: "El día del turno no puede ser mayor que los días de turno", path: ["diaTurno"] });
    CONDICIONES.forEach((c, k) => {
      const v = r.condiciones[c.key];
      if (v === null) ctx.addIssue({ code: "custom", message: `Condiciones: responda la pregunta ${k + 1}`, path: ["condiciones", c.key] });
      else if (v === "na" && !c.na) ctx.addIssue({ code: "custom", message: `Condiciones: la pregunta ${k + 1} no admite «No aplica»`, path: ["condiciones", c.key] });
    });
    r.actividades.forEach((a, i) => {
      if (ITEMS_PREPARACION.some((it) => a[it.key] === null))
        ctx.addIssue({ code: "custom", message: `Actividad ${r.turno}${i + 1}: responda todos los ítems de la revisión de requisitos`, path: ["actividades", i] });
      if (ITEMS_PREPARACION.some((it) => !it.na && a[it.key] === "na"))
        ctx.addIssue({ code: "custom", message: `Actividad ${r.turno}${i + 1}: ARP y Procedimiento/Instructivo se responden SÍ o NO`, path: ["actividades", i] });
      if (!a.analisis.some((an) => an.rf))
        ctx.addIssue({ code: "custom", message: `Actividad ${r.turno}${i + 1}: indique al menos un RF u «Otros tipos de riesgos»`, path: ["actividades", i, "analisis"] });
      a.analisis.forEach((an) => {
        if (an.rf === RF_NA && an.riesgo.trim().length < 3)
          ctx.addIssue({ code: "custom", message: `Actividad ${r.turno}${i + 1}: describa el riesgo en «Otros tipos de riesgos»`, path: ["actividades", i, "analisis"] });
        if (an.rf && an.controles.length === 0)
          ctx.addIssue({ code: "custom", message: `Actividad ${r.turno}${i + 1}: registre al menos un control para cada riesgo`, path: ["actividades", i, "analisis"] });
      });
    });
    r.actividades.forEach((a, i) =>
      a.analisis.forEach((an, j) => {
        if (an.rf && !r.rfs.includes(an.rf))
          ctx.addIssue({ code: "custom", message: `${an.rf} se analiza en una actividad pero no está marcado como RF del turno`, path: ["actividades", i, "analisis", j, "rf"] });
        // Los controles propios de terreno son texto libre; solo los del catálogo deben ser del RF de la fila.
        if (an.controles.some((c) => CONTROL_DE_CATALOGO.test(c) && !c.startsWith(an.rf + "-")))
          ctx.addIssue({ code: "custom", message: "Los controles del catálogo deben corresponder al RF de la fila", path: ["actividades", i, "analisis", j, "controles"] });
      }),
    );
  });

export type RitInput = z.infer<typeof ritSchema>;
export type ActividadInput = z.infer<typeof actividadSchema>;
export type AnalisisInput = z.infer<typeof analisisSchema>;

/** Una actividad no está preparada si algún requisito fue marcado NO (N/A no cuenta). */
export const noPreparada = (a: Pick<ActividadInput, ItemKey>) => ITEMS_PREPARACION.some((i) => a[i.key] === "no");

/** Alguna condición de los trabajadores o del entorno fue marcada NO. */
export const condicionesConNo = (c: Partial<Record<CondicionKey, RespuestaPrep>> | null | undefined) => CONDICIONES.filter((x) => c?.[x.key] === "no").length;
