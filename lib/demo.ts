import "server-only";
import { db } from "./db";
import { RF_BY_CODE, RF_NA } from "./rf";
import { CONDICIONES } from "./validacion";
import { obtenerCatalogo } from "./catalogo";
import { leerAjuste, guardarAjuste } from "./ajustes";
import type { RitInput, ActividadInput, RespuestaPrep } from "./validacion";

/** Aviso de versión piloto en la parte superior (DEMO_MODE=1 en Vercel). */
export const esDemo = () => process.env.DEMO_MODE === "1";

// Generador pseudoaleatorio con semilla: la demostración se ve igual cada vez que se genera.
function rng(seed: number) {
  return () => ((seed = (seed * 1664525 + 1013904223) % 4294967296) / 4294967296);
}

const AREAS = [
  "Taller camiones – bahía 3", "Chancado primario – CV-120", "Planta SX-EW – nave 2", "Rajo – fase 7", "Bodega central",
  "Lixiviación – pilas dinámicas", "Patio de chatarra", "Subestación eléctrica principal", "Correa overland", "Taller eléctrico",
  "Campamento – casino", "Planta de ácido – estanques", "Acceso principal – garita", "Rajo – botadero norte", "Chancado secundario",
];
const ACTIVIDADES: [string, string][] = [
  ["Cambio de neumático de camión de extracción", "RF04"],
  ["Cambio de polines en correa transportadora con bloqueo", "RF09"],
  ["Izaje de componente con grúa horquilla", "RF03"],
  ["Trabajo en altura sobre plataforma de chancador", "RF02"],
  ["Traslado de personal en camioneta a fase 7", "RF10"],
  ["Inspección de tablero eléctrico de media tensión", "RF01"],
  ["Trasvasije de ácido sulfúrico en nave SX", "RF07"],
  ["Ingreso a estanque para limpieza", "RF11"],
  ["Tránsito peatonal en área de carguío", "RF27"],
  ["Arrastre de equipo con tractor", "RF30"],
  ["Mantención de bomba de impulsión con bloqueo de energías", "RF04"],
  ["Soldadura en altura sobre estructura de nave", "RF02"],
  ["Montaje de cañería con camión pluma", "RF03"],
  ["Despeje de material derramado bajo correa", "RF09"],
  ["Conducción de camión aljibe en rajo", "RF10"],
  ["Cambio de luminarias en subestación", "RF01"],
  ["Retiro de residuos peligrosos en bodega", "RF07"],
  ["Operación de cargador frontal en botadero", "RF26"],
];
const PROPUESTAS = [
  "Mejorar señalética en acceso peatonal",
  "Agregar punto de bloqueo visible en tablero",
  "Revisar iluminación nocturna del sector",
  "Delimitar zona de exclusión de izaje con barrera física",
  "Actualizar PTS de cambio de neumáticos",
];
const MOTIVOS = [
  "Detuvo la tarea al detectar una condición insegura",
  "Reportó un peligro en ZYGHT",
  "Apoyó a un compañero nuevo en el análisis de riesgo",
  "Verificó todos los bloqueos antes de intervenir",
];

/** Borra la demostración anterior y crea RIT ficticias con las gerencias, empresas y contratos de las listas. */
export async function generarDemo(cantidad = 150): Promise<number> {
  const cat = await obtenerCatalogo();
  const contratos = cat.contratos.filter((c) => c.empresa && c.gerencia);
  const subs = contratos.filter((c) => /^(SC|SE)/i.test(c.valor));
  const principales = contratos.filter((c) => !/^(SC|SE)/i.test(c.valor));
  const gerencias = cat.gerencias.map((g) => g.valor);
  const supsDe = (ger: string) => cat.superintendencias.filter((s) => s.gerencia === ger).map((s) => s.valor);
  if (!principales.length || !gerencias.length) throw new Error("Primero cargue las listas de gerencias y contratos en Configuración.");

  const r = rng(20261203);
  const pick = <T,>(a: T[]) => a[Math.floor(r() * a.length)];
  const hoy = new Date(Date.now() - new Date().getTimezoneOffset() * 60000);
  const supervisores = Array.from({ length: 24 }, (_, i) => `Supervisor Demo ${String(i + 1).padStart(2, "0")}`);

  // Se arman todas las RIT en memoria y se guardan en pocas consultas (rápido aunque la base esté lejos).
  const rits: RitInput[] = [];
  for (let k = 0; k < cantidad; k++) {
    const dias = Math.floor(Math.pow(r(), 1.3) * 45); // más RIT en los días recientes
    const fecha = new Date(hoy.getTime() - dias * 86400000).toISOString().slice(0, 10);
    const turno = r() < 0.5 ? "A" : "B";
    const codelco = r() < 0.2;
    const c = codelco ? null : r() < 0.15 && subs.length ? pick(subs) : pick(principales);
    const gerencia = c?.gerencia || pick(gerencias);
    const sup = c?.superintendencia || pick(supsDe(gerencia).concat(""));
    const actividades: ActividadInput[] = [];
    const cant = 1 + Math.floor(r() * 4);
    for (let i = 0; i < cant; i++) {
      const [desc, rf] = pick(ACTIVIDADES);
      const info = RF_BY_CODE[rf];
      const falta = r() < 0.1;
      const noAplica = r() < 0.12;
      const item = Math.floor(r() * 6);
      const resp = (k: number): RespuestaPrep => (falta && item === k ? "no" : noAplica && item === k && k > 1 ? "na" : "si");
      actividades.push({
        descripcion: desc,
        arp: resp(0),
        instructivos: resp(1),
        codigoDocumento: `PRO-${String(100 + Math.floor(r() * 800))}`,
        materiales: resp(2),
        herramientas: resp(3),
        epp: resp(4),
        vehiculos: resp(5),
        analisis: info
          ? [{ rf, riesgo: info.evento, consecuencia: "", controles: info.controles.slice(0, 2 + Math.floor(r() * 2)).map((x) => `${rf}-${x.code}`) }]
          : [{ rf: RF_NA, riesgo: "Golpes y caídas al mismo nivel", consecuencia: "", controles: ["Orden y aseo del área", "Uso de EPP básico"] }],
      });
    }
    rits.push({
      fecha,
      turno,
      centroTrabajo: "División Radomiro Tomic",
      gerencia,
      superintendencia: sup,
      area: pick(AREAS),
      supervisor: pick(supervisores),
      liderRit: pick(supervisores),
      diaTurno: 1 + Math.floor(r() * 7),
      diasTurno: 7,
      condiciones: Object.fromEntries(CONDICIONES.map((c) => [c.key, r() < 0.04 ? "no" : c.na && r() < 0.15 ? "na" : "si"])) as RitInput["condiciones"],
      codigoAsistencia: "",
      firmaSupervisor: "",
      nAsistentes: 4 + Math.floor(r() * 14),
      eecc: codelco ? "CODELCO" : c!.empresa,
      nContrato: codelco ? "" : c!.valor,
      nombreContrato: codelco ? "" : c!.servicio,
      rfs: Array.from(new Set(actividades.flatMap((a) => a.analisis.map((x) => x.rf)))).sort(),
      actividades,
      aportes: r() < 0.25 ? [{ propuesta: pick(PROPUESTAS), responsable: "Supervisor Demo", fecha: "" }] : [],
      reconocimientos: r() < 0.2 ? [{ quien: "Trabajador Demo", motivo: pick(MOTIVOS) }] : [],
    });
  }

  const d = await db();
  await d.tx(async (q) => {
    await q("DELETE FROM rit WHERE demo");
    const ids = async (tabla: string, n: number) =>
      (await q(`SELECT nextval(pg_get_serial_sequence('${tabla}', 'id'))::int AS id FROM generate_series(1, $1)`, [n])).map((x) => Number(x.id));
    const idRit = await ids("rit", rits.length);
    // Las RIT antiguas casi siempre quedan verificadas; las de hoy y ayer, en su mayoría pendientes (para mostrar la verificación).
    const ayer = new Date(hoy.getTime() - 86400000).toISOString().slice(0, 10);
    const verificadas = new Set(rits.map((x, i) => [x, i] as const).filter(([x]) => r() < (x.fecha >= ayer ? 0.3 : 0.85)).map(([, i]) => i));
    const filasRit = rits.map((x, i) => ({
      id: idRit[i], fecha: x.fecha, turno: x.turno, centro_trabajo: x.centroTrabajo, gerencia: x.gerencia, superintendencia: x.superintendencia,
      area: x.area, supervisor: x.supervisor, n_asistentes: x.nAsistentes, eecc: x.eecc, n_contrato: x.nContrato, nombre_contrato: x.nombreContrato, rfs: x.rfs,
      lider_rit: x.liderRit, dia_turno: x.diaTurno, dias_turno: x.diasTurno, condiciones: x.condiciones,
      verificado_por: verificadas.has(i) ? "Verificador Demo" : "", verificado_en: verificadas.has(i) ? new Date(x.fecha + "T16:00:00-03:00").toISOString() : null,
    }));
    await q(
      `INSERT INTO rit (id, fecha, turno, centro_trabajo, gerencia, superintendencia, area, supervisor, n_asistentes, eecc, n_contrato, nombre_contrato, rfs, demo,
                        lider_rit, dia_turno, dias_turno, condiciones, verificado_por, verificado_en)
       SELECT id, fecha, turno, centro_trabajo, gerencia, superintendencia, area, supervisor, n_asistentes, eecc, n_contrato, nombre_contrato, rfs, true,
              lider_rit, dia_turno, dias_turno, condiciones, verificado_por, verificado_en
         FROM json_to_recordset($1::json) AS x(id int, fecha date, turno char(1), centro_trabajo text, gerencia text, superintendencia text, area text,
              supervisor text, n_asistentes int, eecc text, n_contrato text, nombre_contrato text, rfs text[],
              lider_rit text, dia_turno int, dias_turno int, condiciones jsonb, verificado_por text, verificado_en timestamptz)`,
      [JSON.stringify(filasRit)],
    );
    const acts = rits.flatMap((x, i) => x.actividades.map((a, k) => ({ rit_id: idRit[i], turno: x.turno, orden: k + 1, a, ver: verificadas.has(i) })));
    const idAct = await ids("actividad", acts.length);
    await q(
      `INSERT INTO actividad (id, rit_id, turno, orden, descripcion, arp, instructivos, codigo_documento, materiales, herramientas, epp, vehiculos)
       SELECT id, rit_id, turno, orden, descripcion, arp, instructivos, codigo_documento, materiales, herramientas, epp, vehiculos
         FROM json_to_recordset($1::json) AS x(id int, rit_id int, turno char(1), orden int, descripcion text, arp text, instructivos text, codigo_documento text,
              materiales text, herramientas text, epp text, vehiculos text)`,
      [JSON.stringify(acts.map((x, j) => ({ id: idAct[j], rit_id: x.rit_id, turno: x.turno, orden: x.orden, descripcion: x.a.descripcion, arp: x.a.arp, instructivos: x.a.instructivos,
        codigo_documento: x.a.codigoDocumento, materiales: x.a.materiales, herramientas: x.a.herramientas, epp: x.a.epp, vehiculos: x.a.vehiculos })))],
    );
    const ans = acts.flatMap((x, j) => x.a.analisis.map((an, k) => ({ actividad_id: idAct[j], orden: k + 1, rf: an.rf, riesgo: an.riesgo, consecuencia: an.consecuencia, controles: an.controles,
      verificado: x.ver ? (r() < 0.93 ? "si" : "no") : null })));
    if (ans.length)
      await q(
        `INSERT INTO analisis (actividad_id, orden, rf, riesgo, consecuencia, controles, verificado)
         SELECT actividad_id, orden, rf, riesgo, consecuencia, controles, verificado FROM json_to_recordset($1::json) AS x(actividad_id int, orden int, rf text, riesgo text, consecuencia text, controles text[], verificado text)`,
        [JSON.stringify(ans)],
      );
    const aps = rits.flatMap((x, i) => x.aportes.map((a) => ({ rit_id: idRit[i], propuesta: a.propuesta, responsable: a.responsable })));
    if (aps.length)
      await q(`INSERT INTO aporte (rit_id, propuesta, responsable) SELECT rit_id, propuesta, responsable FROM json_to_recordset($1::json) AS x(rit_id int, propuesta text, responsable text)`, [JSON.stringify(aps)]);
    // Historial de verificaciones: la verificación de cada RIT verificada, y en una de cada tres una segunda
    // ronda unas horas después en que lo que estaba en NO quedó corregido.
    await q(`INSERT INTO verificacion (rit_id, por, obs, creado_en)
               SELECT r.id, r.verificado_por, '', r.verificado_en - interval '3 hours' FROM rit r WHERE r.demo AND r.verificado_en IS NOT NULL`);
    await q(`INSERT INTO verificacion_item (verificacion_id, analisis_id, resultado)
               SELECT v.id, an.id, an.verificado FROM verificacion v JOIN rit r ON r.id = v.rit_id AND r.demo
                 JOIN actividad a ON a.rit_id = r.id JOIN analisis an ON an.actividad_id = a.id WHERE an.verificado IN ('si', 'no')`);
    const segunda = await q(`INSERT INTO verificacion (rit_id, por, obs, creado_en)
               SELECT r.id, 'Jefe de turno Demo', 'Segunda ronda: se corrigieron los controles pendientes', r.verificado_en FROM rit r
                WHERE r.demo AND r.verificado_en IS NOT NULL AND (r.id % 3 = 0 OR EXISTS (SELECT 1 FROM actividad a JOIN analisis an ON an.actividad_id = a.id WHERE a.rit_id = r.id AND an.verificado = 'no'))
               RETURNING id, rit_id`);
    if (segunda.length) {
      await q(`INSERT INTO verificacion_item (verificacion_id, analisis_id, resultado)
                 SELECT x.id, an.id, 'si' FROM json_to_recordset($1::json) AS x(id int, rit_id int)
                   JOIN actividad a ON a.rit_id = x.rit_id JOIN analisis an ON an.actividad_id = a.id WHERE an.verificado IN ('si', 'no')`,
        [JSON.stringify(segunda.map((x) => ({ id: Number(x.id), rit_id: Number(x.rit_id) })))]);
      await q(`UPDATE analisis SET verificado = 'si' WHERE verificado = 'no' AND actividad_id IN (SELECT a.id FROM actividad a WHERE a.rit_id = ANY($1::int[]))`,
        [segunda.map((x) => Number(x.rit_id))]);
      await q(`UPDATE rit SET verificado_por = 'Jefe de turno Demo', verificacion_obs = 'Segunda ronda: se corrigieron los controles pendientes' WHERE id = ANY($1::int[])`,
        [segunda.map((x) => Number(x.rit_id))]);
    }
    // Requisitos verificados en terreno: en la primera ronda alguno queda en NO; en la segunda, todo corregido.
    await q(`INSERT INTO verificacion_req (verificacion_id, actividad_id, item, resultado)
               SELECT v.id, a.id, it.item, CASE WHEN v.por <> 'Jefe de turno Demo' AND random() < 0.06 THEN 'no' ELSE 'si' END
                 FROM verificacion v JOIN rit r ON r.id = v.rit_id AND r.demo JOIN actividad a ON a.rit_id = r.id
                CROSS JOIN LATERAL (VALUES ('arp', a.arp), ('instructivos', a.instructivos), ('materiales', a.materiales),
                                           ('herramientas', a.herramientas), ('epp', a.epp), ('vehiculos', a.vehiculos)) AS it(item, val)
                WHERE it.val IS DISTINCT FROM 'na'
               ON CONFLICT DO NOTHING`);
    const rcs = rits.flatMap((x, i) => x.reconocimientos.map((c) => ({ rit_id: idRit[i], quien: c.quien, motivo: c.motivo })));
    if (rcs.length)
      await q(`INSERT INTO reconocimiento (rit_id, quien, motivo) SELECT rit_id, quien, motivo FROM json_to_recordset($1::json) AS x(rit_id int, quien text, motivo text)`, [JSON.stringify(rcs)]);
  });
  const creadas = rits.length;
  return creadas;
}

const g = globalThis as unknown as { __ritLimpieza?: Promise<void> };

/**
 * Una sola vez: quita las RIT ficticias de la primera versión (con «Supervisor Demo»),
 * que se habían guardado junto a las reales antes de existir el panel de demostración.
 */
export function limpiarDemoAntigua(): Promise<void> {
  if (!g.__ritLimpieza)
    g.__ritLimpieza = (async () => {
      if ((await leerAjuste("limpieza_demo_v1")) === "1") return;
      await (await db()).query("DELETE FROM rit WHERE NOT demo AND supervisor LIKE 'Supervisor Demo %'");
      await guardarAjuste("limpieza_demo_v1", "1");
    })().catch((e) => {
      g.__ritLimpieza = undefined;
      throw e;
    });
  return g.__ritLimpieza;
}
