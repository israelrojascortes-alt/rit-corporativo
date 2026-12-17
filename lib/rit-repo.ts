import "server-only";
import { normalizaGerencia } from "./gerencias";
import { db } from "./db";
import { normalizaPrep } from "./validacion";
import { CONDICIONES, ITEMS_PREPARACION } from "./validacion";
import type { RitInput, ItemKey, RespuestaPrep, Turno, CondicionKey, Verificacion } from "./validacion";

export type Analisis = { id: number; orden: number; rf: string; riesgo: string; consecuencia: string; controles: string[]; verificado: Verificacion };
export type Actividad = { id: number; orden: number; descripcion: string; codigoDocumento: string; analisis: Analisis[] } & Record<ItemKey, RespuestaPrep>;
export type Rit = {
  id: number;
  creadoEn: string;
  fecha: string;
  turno: Turno;
  centroTrabajo: string;
  gerencia: string;
  superintendencia: string;
  area: string;
  supervisor: string;
  liderRit: string;
  diaTurno: number | null;
  diasTurno: number | null;
  condiciones: Record<CondicionKey, RespuestaPrep>;
  codigoAsistencia: string;
  firmaSupervisor: string;
  verificadoPor: string;
  verificadoEn: string | null;
  verificacionObs: string;
  nAsistentes: number;
  eecc: string;
  nContrato: string;
  nombreContrato: string;
  rfs: string[];
  actividades: Actividad[];
  aportes: { propuesta: string; responsable: string; fecha: string | null }[];
  reconocimientos: { quien: string; motivo: string }[];
  /** RIT ficticia del panel de demostración. */
  demo: boolean;
  /** Eliminada (baja lógica): no aparece en el panel ni en el Excel, pero se puede restaurar. */
  eliminada: boolean;
  eliminadaEn: string | null;
  eliminadaMotivo: string;
};
export type RitResumen = Pick<Rit, "id" | "creadoEn" | "fecha" | "turno" | "gerencia" | "area" | "supervisor" | "nAsistentes" | "eecc" | "nContrato" | "rfs"> & {
  actividades: number;
  noPreparadas: number;
  verificada: boolean;
  nVerificaciones: number;
  /** Controles marcados NO en la última verificación. */
  verNo: number;
};

/** vista "demo": panel de demostración (RIT ficticias); sin vista: datos reales. */
export type Filtros = { desde?: string; hasta?: string; turno?: string; gerencia?: string; eecc?: string; q?: string; vista?: "demo" };

const iso = (d: unknown) => (d instanceof Date ? d.toISOString().slice(0, 10) : d ? String(d).slice(0, 10) : null);

type Q = (sql: string, params?: unknown[]) => Promise<Record<string, unknown>[]>;

export async function crearRit(r: RitInput): Promise<number> {
  return (await db()).tx((q) => insertarRit(q, r, false));
}

/** Inserta una RIT dentro de una transacción ya abierta (también la usa el generador de demostración). */
export async function insertarRit(q: Q, r: RitInput, demo: boolean): Promise<number> {
  {
    const [{ id: idRaw }] = await q(
      `INSERT INTO rit (fecha, turno, centro_trabajo, gerencia, superintendencia, area, supervisor, n_asistentes, eecc, n_contrato, nombre_contrato, rfs, demo,
                        lider_rit, dia_turno, dias_turno, condiciones, codigo_asistencia, firma_supervisor)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19) RETURNING id`,
      [r.fecha, r.turno, r.centroTrabajo, normalizaGerencia(r.gerencia), r.superintendencia, r.area, r.supervisor, r.nAsistentes, r.eecc, r.nContrato, r.nombreContrato, r.rfs, demo,
       r.liderRit, r.diaTurno, r.diasTurno, JSON.stringify(r.condiciones), r.codigoAsistencia, r.firmaSupervisor],
    );
    const id = Number(idRaw);
    let orden = 0;
    for (const a of r.actividades) {
      const [{ id: actId }] = await q(
        `INSERT INTO actividad (rit_id, turno, orden, descripcion, arp, instructivos, codigo_documento, materiales, herramientas, epp, vehiculos)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11) RETURNING id`,
        [id, r.turno, ++orden, a.descripcion, a.arp, a.instructivos, a.codigoDocumento, a.materiales, a.herramientas, a.epp, a.vehiculos],
      );
      let k = 0;
      for (const an of a.analisis) {
        if (!an.rf && !an.riesgo && !an.consecuencia) continue;
        await q(`INSERT INTO analisis (actividad_id, orden, rf, riesgo, consecuencia, controles) VALUES ($1,$2,$3,$4,$5,$6)`, [
          actId, ++k, an.rf, an.riesgo, an.consecuencia, an.controles,
        ]);
      }
    }
    for (const ap of r.aportes)
      await q(`INSERT INTO aporte (rit_id, propuesta, responsable, fecha) VALUES ($1,$2,$3,$4)`, [id, ap.propuesta, ap.responsable, ap.fecha || null]);
    for (const rc of r.reconocimientos) await q(`INSERT INTO reconocimiento (rit_id, quien, motivo) VALUES ($1,$2,$3)`, [id, rc.quien, rc.motivo]);
    return id;
  }
}

/** Cantidad de RIT reales (vigentes), de demostración y eliminadas. */
export async function contarRits(): Promise<{ reales: number; demo: number; eliminadas: number }> {
  const [r] = await (await db()).query(
    `SELECT COUNT(*) FILTER (WHERE NOT demo AND NOT eliminada)::int AS reales,
            COUNT(*) FILTER (WHERE demo AND NOT eliminada)::int AS demo,
            COUNT(*) FILTER (WHERE eliminada)::int AS eliminadas
       FROM rit`,
  );
  return { reales: Number(r.reales), demo: Number(r.demo), eliminadas: Number(r.eliminadas) };
}

/** Elimina una RIT (baja lógica): deja de contar en el panel y en el Excel, y se puede restaurar. */
export async function eliminarRit(id: number, motivo: string): Promise<boolean> {
  const rows = await (await db()).query(
    `UPDATE rit SET eliminada = true, eliminada_en = now(), eliminada_motivo = $2 WHERE id = $1 AND NOT eliminada RETURNING id`,
    [id, motivo.trim().slice(0, 500)],
  );
  return rows.length > 0;
}

/** Devuelve al panel una RIT eliminada. */
export async function restaurarRit(id: number): Promise<boolean> {
  const rows = await (await db()).query(
    `UPDATE rit SET eliminada = false, eliminada_en = NULL, eliminada_motivo = '' WHERE id = $1 AND eliminada RETURNING id`,
    [id],
  );
  return rows.length > 0;
}

/** Últimas RIT eliminadas, para que el administrador pueda restaurarlas. */
export async function listarEliminadas(limit = 20) {
  const rows = await (await db()).query(
    `SELECT id, fecha, area, supervisor, eecc, demo, eliminada_en, eliminada_motivo
       FROM rit WHERE eliminada ORDER BY eliminada_en DESC NULLS LAST LIMIT ${Number(limit)}`,
  );
  return rows.map((r) => ({
    id: Number(r.id),
    fecha: iso(r.fecha)!,
    area: String(r.area),
    supervisor: String(r.supervisor),
    eecc: String(r.eecc),
    demo: r.demo === true,
    eliminadaEn: r.eliminada_en ? new Date(r.eliminada_en as string).toISOString() : null,
    motivo: String(r.eliminada_motivo ?? ""),
  }));
}

/** Borra todas las RIT reales (para partir el piloto sin las pruebas). No toca las de demostración. */
export async function borrarRitsReales(): Promise<number> {
  const rows = await (await db()).query(`DELETE FROM rit WHERE NOT demo RETURNING id`);
  return rows.length;
}

export async function obtenerRit(id: number): Promise<Rit | null> {
  const d = await db();
  const [r] = await d.query(`SELECT * FROM rit WHERE id = $1`, [id]);
  if (!r) return null;
  const acts = await d.query(`SELECT * FROM actividad WHERE rit_id = $1 ORDER BY orden`, [id]);
  const ans = acts.length
    ? await d.query(`SELECT * FROM analisis WHERE actividad_id = ANY($1::int[]) ORDER BY orden`, [acts.map((a) => a.id)])
    : [];
  const aps = await d.query(`SELECT * FROM aporte WHERE rit_id = $1 ORDER BY id`, [id]);
  const rcs = await d.query(`SELECT * FROM reconocimiento WHERE rit_id = $1 ORDER BY id`, [id]);
  return {
    id: Number(r.id),
    creadoEn: new Date(r.creado_en as string).toISOString(),
    fecha: iso(r.fecha)!,
    turno: (r.turno as Turno) ?? "A",
    centroTrabajo: String(r.centro_trabajo),
    gerencia: String(r.gerencia),
    superintendencia: String(r.superintendencia),
    area: String(r.area),
    supervisor: String(r.supervisor),
    liderRit: String(r.lider_rit ?? ""),
    diaTurno: r.dia_turno == null ? null : Number(r.dia_turno),
    diasTurno: r.dias_turno == null ? null : Number(r.dias_turno),
    condiciones: Object.fromEntries(CONDICIONES.map((c) => [c.key, normalizaPrep((r.condiciones as Record<string, unknown> | null)?.[c.key])])) as Record<CondicionKey, RespuestaPrep>,
    codigoAsistencia: String(r.codigo_asistencia ?? ""),
    firmaSupervisor: String(r.firma_supervisor ?? ""),
    verificadoPor: String(r.verificado_por ?? ""),
    verificadoEn: r.verificado_en ? new Date(r.verificado_en as string).toISOString() : null,
    verificacionObs: String(r.verificacion_obs ?? ""),
    nAsistentes: Number(r.n_asistentes),
    eecc: String(r.eecc),
    nContrato: String(r.n_contrato),
    nombreContrato: String(r.nombre_contrato),
    rfs: (r.rfs as string[]) ?? [],
    actividades: acts.map((a) => ({
      id: Number(a.id),
      orden: Number(a.orden),
      descripcion: String(a.descripcion),
      codigoDocumento: String(a.codigo_documento ?? ""),
      arp: normalizaPrep(a.arp),
      instructivos: normalizaPrep(a.instructivos),
      materiales: normalizaPrep(a.materiales),
      herramientas: normalizaPrep(a.herramientas),
      epp: normalizaPrep(a.epp),
      vehiculos: normalizaPrep(a.vehiculos),
      analisis: ans
        .filter((x) => x.actividad_id === a.id)
        .map((x) => ({ id: Number(x.id), orden: Number(x.orden), rf: String(x.rf), riesgo: String(x.riesgo), consecuencia: String(x.consecuencia), controles: (x.controles as string[]) ?? [],
          verificado: x.verificado === "si" || x.verificado === "no" ? (x.verificado as Verificacion) : null })),
    })),
    aportes: aps.map((x) => ({ propuesta: String(x.propuesta), responsable: String(x.responsable), fecha: iso(x.fecha) })),
    reconocimientos: rcs.map((x) => ({ quien: String(x.quien), motivo: String(x.motivo) })),
    demo: r.demo === true,
    eliminada: r.eliminada === true,
    eliminadaEn: r.eliminada_en ? new Date(r.eliminada_en as string).toISOString() : null,
    eliminadaMotivo: String(r.eliminada_motivo ?? ""),
  };
}

function where(f: Filtros) {
  const conds: string[] = [];
  const params: unknown[] = [];
  const add = (sql: string, v: unknown) => {
    params.push(v);
    conds.push(sql.replace("?", `$${params.length}`));
  };
  add("r.demo = ?", f.vista === "demo");
  conds.push("NOT r.eliminada");
  if (f.desde) add("r.fecha >= ?", f.desde);
  if (f.hasta) add("r.fecha <= ?", f.hasta);
  if (f.turno) add("r.turno = ?", f.turno);
  if (f.gerencia) add("r.gerencia = ?", f.gerencia);
  if (f.eecc) add("(CASE WHEN r.eecc = '' OR UPPER(r.eecc) LIKE 'CODELCO%' THEN 'CODELCO' ELSE r.eecc END) = ?", f.eecc);
  if (f.q) {
    params.push(`%${f.q}%`);
    const p = `$${params.length}`;
    conds.push(`(r.supervisor ILIKE ${p} OR r.area ILIKE ${p} OR r.n_contrato ILIKE ${p} OR r.eecc ILIKE ${p})`);
  }
  return { sql: conds.length ? "WHERE " + conds.join(" AND ") : "", params };
}

export const POR_PAGINA = 300;

export async function listarRits(f: Filtros, limit = POR_PAGINA, offset = 0): Promise<RitResumen[]> {
  const d = await db();
  const w = where(f);
  const rows = await d.query(
    `SELECT r.id, r.creado_en, r.fecha, r.turno, r.gerencia, r.area, r.supervisor, r.n_asistentes, r.eecc, r.n_contrato, r.rfs, r.verificado_en,
            (SELECT COUNT(*) FROM verificacion v WHERE v.rit_id = r.id)::int AS n_ver,
            (SELECT COUNT(*) FROM actividad a2 JOIN analisis an2 ON an2.actividad_id = a2.id WHERE a2.rit_id = r.id AND an2.verificado = 'no')::int AS ver_no,
            COUNT(a.id)::int AS act,
            COUNT(a.id) FILTER (WHERE a.arp = 'no' OR a.instructivos = 'no' OR a.materiales = 'no' OR a.herramientas = 'no' OR a.epp = 'no' OR a.vehiculos = 'no')::int AS no_prep
       FROM rit r LEFT JOIN actividad a ON a.rit_id = r.id
       ${w.sql}
      GROUP BY r.id
      ORDER BY r.fecha DESC, r.creado_en DESC
      LIMIT ${Number(limit)} OFFSET ${Number(offset)}`,
    w.params,
  );
  return rows.map((r) => ({
    id: Number(r.id),
    creadoEn: new Date(r.creado_en as string).toISOString(),
    fecha: iso(r.fecha)!,
    turno: (r.turno as Turno) ?? "A",
    gerencia: String(r.gerencia),
    area: String(r.area),
    supervisor: String(r.supervisor),
    nAsistentes: Number(r.n_asistentes),
    eecc: String(r.eecc),
    nContrato: String(r.n_contrato),
    rfs: (r.rfs as string[]) ?? [],
    actividades: Number(r.act),
    noPreparadas: Number(r.no_prep),
    verificada: !!r.verificado_en,
    nVerificaciones: Number(r.n_ver ?? 0),
    verNo: Number(r.ver_no ?? 0),
  }));
}

export async function estadisticas(f: Filtros) {
  const d = await db();
  const w = where(f);
  const [tot] = await d.query(
    `SELECT COUNT(DISTINCT r.id)::int AS rits,
            COALESCE(SUM(r.n_asistentes), 0)::int AS asistentes_raw,
            COUNT(DISTINCT NULLIF((CASE WHEN r.eecc = '' OR UPPER(r.eecc) LIKE 'CODELCO%' THEN 'CODELCO' ELSE r.eecc END), 'CODELCO'))::int AS eecc
       FROM rit r ${w.sql}`,
    w.params,
  );
  // Preparación: los cuatro ítems de la cartilla, desglosados. Solo los NO cuentan como falta;
  // 'na' es lo que no corresponde a esa actividad y NULL es lo que quedó sin responder.
  const ITEMS_PREP = [
    ["arp", "ARP"],
    ["instructivos", "Procedimiento / Instructivo"],
    ["materiales", "Materiales"],
    ["herramientas", "Herramientas"],
    ["epp", "EPP"],
    ["vehiculos", "Vehículos / Equipos"],
  ] as const;
  const [act] = await d.query(
    `SELECT COUNT(a.id)::int AS actividades,
            COUNT(a.id) FILTER (WHERE a.arp = 'no' OR a.instructivos = 'no' OR a.materiales = 'no' OR a.herramientas = 'no' OR a.epp = 'no' OR a.vehiculos = 'no')::int AS no_prep,
            ${ITEMS_PREP.map(([c]) =>
              `COUNT(a.id) FILTER (WHERE a.${c} = 'no')::int AS ${c}_no,
               COUNT(a.id) FILTER (WHERE a.${c} = 'na')::int AS ${c}_na,
               COUNT(a.id) FILTER (WHERE a.${c} = 'si')::int AS ${c}_si,
               COUNT(a.id) FILTER (WHERE a.${c} IS NULL)::int AS ${c}_nr`,
            ).join(",\n            ")}
       FROM rit r JOIN actividad a ON a.rit_id = r.id ${w.sql}`,
    w.params,
  );
  // Reparto entre los dos turnos; los días se cuentan aparte para poder mostrar el promedio diario.
  const porTurno = await d.query<{ turno: string; n: number; dias: number }>(
    `SELECT r.turno, COUNT(*)::int AS n, COUNT(DISTINCT r.fecha)::int AS dias
       FROM rit r ${w.sql} GROUP BY 1 ORDER BY 1`,
    w.params,
  );
  const rf = await d.query<{ rf: string; n: number }>(
    `SELECT u.rf, COUNT(*)::int AS n FROM rit r, unnest(r.rfs) AS u(rf) ${w.sql} GROUP BY u.rf ORDER BY n DESC, u.rf`,
    w.params,
  );
  const porGerencia = await d.query<{ gerencia: string; n: number }>(
    `SELECT r.gerencia, COUNT(*)::int AS n FROM rit r ${w.sql} GROUP BY r.gerencia ORDER BY n DESC`,
    w.params,
  );
  // Serie diaria para el gráfico de control: un punto por día con RIT, en orden cronológico.
  const porDia = await d.query<{ fecha: string; n: number }>(
    `SELECT to_char(r.fecha, 'YYYY-MM-DD') AS fecha, COUNT(*)::int AS n FROM rit r ${w.sql} GROUP BY r.fecha ORDER BY r.fecha`,
    w.params,
  );
  // ISODOW: 1 = lunes … 7 = domingo, para mantener el orden de la semana.
  // Se cuentan también los días con datos de cada tipo: sin eso, un período con dos lunes y un martes
  // hace parecer que el lunes se reporta más, cuando solo ocurrió más veces.
  const porDiaSemana = await d.query<{ dow: number; n: number; dias: number }>(
    `SELECT EXTRACT(ISODOW FROM r.fecha)::int AS dow, COUNT(*)::int AS n, COUNT(DISTINCT r.fecha)::int AS dias
       FROM rit r ${w.sql} GROUP BY 1 ORDER BY 1`,
    w.params,
  );
  // Codelco y las EECC se separan con la misma regla en todo el panel.
  const EMPRESA = `(CASE WHEN r.eecc = '' OR UPPER(r.eecc) LIKE 'CODELCO%' THEN 'CODELCO' ELSE r.eecc END)`;
  const porEecc = await d.query<{ eecc: string; n: number; personas: number; gerencia: string; nGer: number }>(
    `SELECT ${EMPRESA} AS eecc, COUNT(*)::int AS n,
            COALESCE(SUM(r.n_asistentes), 0)::int AS personas,
            mode() WITHIN GROUP (ORDER BY r.gerencia) AS gerencia,
            COUNT(DISTINCT r.gerencia)::int AS "nGer"
       FROM rit r ${w.sql} GROUP BY 1 ORDER BY n DESC, 1`,
    w.params,
  );
  // Un contrato puede tener varias RIT de la misma empresa; el número lo identifica dentro de su gerencia.
  const porContrato = await d.query<{ contrato: string; servicio: string; empresa: string; propia: string; n: number; personas: number; gerencia: string; nGer: number }>(
    // Las RIT de personal propio no llevan contrato: se separan por gerencia (CODELCO - GMP, CODELCO - GM…).
    `SELECT (CASE WHEN ${EMPRESA} = 'CODELCO' THEN 'CODELCO' ELSE COALESCE(NULLIF(TRIM(r.n_contrato), ''), 'Sin N.º de contrato') END) AS contrato,
            ${EMPRESA} AS empresa,
            (CASE WHEN ${EMPRESA} = 'CODELCO' THEN r.gerencia ELSE '' END) AS propia,
            mode() WITHIN GROUP (ORDER BY r.nombre_contrato) AS servicio,
            mode() WITHIN GROUP (ORDER BY r.gerencia) AS gerencia,
            COUNT(DISTINCT r.gerencia)::int AS "nGer",
            COUNT(*)::int AS n, COALESCE(SUM(r.n_asistentes), 0)::int AS personas
       FROM rit r ${w.sql} GROUP BY 1, 2, 3 ORDER BY n DESC, 1`,
    w.params,
  );
  // Hora de envío, en hora de Chile: la base guarda UTC.
  const porHora = await d.query<{ hora: number; n: number }>(
    `SELECT EXTRACT(HOUR FROM r.creado_en AT TIME ZONE 'America/Santiago')::int AS hora, COUNT(*)::int AS n
       FROM rit r ${w.sql} GROUP BY 1 ORDER BY 1`,
    w.params,
  );
  // Personas (asistentes) y RIT separadas entre Codelco y las empresas colaboradoras.
  const porOrigen = await d.query<{ origen: string; rits: number; personas: number }>(
    `SELECT (CASE WHEN r.eecc = '' OR UPPER(r.eecc) LIKE 'CODELCO%' THEN 'CODELCO' ELSE 'EECC' END) AS origen,
            COUNT(*)::int AS rits, COALESCE(SUM(r.n_asistentes), 0)::int AS personas
       FROM rit r ${w.sql} GROUP BY 1`,
    w.params,
  );
  // Verificación en terreno de los controles (se registra después de la RIT).
  const [ver] = await d.query(
    `SELECT COUNT(an.id)::int AS filas,
            COUNT(an.id) FILTER (WHERE an.verificado = 'si')::int AS si,
            COUNT(an.id) FILTER (WHERE an.verificado = 'no')::int AS no,
            COUNT(DISTINCT r.id) FILTER (WHERE r.verificado_en IS NOT NULL)::int AS rits_verificadas
       FROM rit r JOIN actividad a ON a.rit_id = r.id JOIN analisis an ON an.actividad_id = a.id ${w.sql}`,
    w.params,
  );
  // Condiciones de los trabajadores y el entorno: cuántas RIT respondieron NO en cada pregunta.
  const [cond] = await d.query(
    `SELECT ${CONDICIONES.map((c) => `COUNT(*) FILTER (WHERE r.condiciones->>'${c.key}' = 'no')::int AS ${c.key}_no,
            COUNT(*) FILTER (WHERE r.condiciones->>'${c.key}' IS NOT NULL)::int AS ${c.key}_resp`).join(",\n            ")}
       FROM rit r ${w.sql}`,
    w.params,
  );
  return {
    verificacion: { filas: Number(ver?.filas ?? 0), si: Number(ver?.si ?? 0), no: Number(ver?.no ?? 0), ritsVerificadas: Number(ver?.rits_verificadas ?? 0) },
    condiciones: CONDICIONES.map((c) => ({ key: c.key, texto: c.texto, no: Number(cond?.[`${c.key}_no`] ?? 0), respondidas: Number(cond?.[`${c.key}_resp`] ?? 0) })),
    rits: Number(tot.rits),
    asistentes: Number(tot.asistentes_raw),
    eecc: Number(tot.eecc),
    actividades: Number(act.actividades),
    noPreparadas: Number(act.no_prep),
    preparacion: ITEMS_PREP.map(([c, rotulo]) => ({
      item: rotulo,
      no: Number(act[`${c}_no`] ?? 0),
      na: Number(act[`${c}_na`] ?? 0),
      si: Number(act[`${c}_si`] ?? 0),
      sinResp: Number(act[`${c}_nr`] ?? 0),
    })),
    porTurno: porTurno.map((x) => ({ turno: String(x.turno ?? "").trim(), n: Number(x.n), dias: Number(x.dias) })),
    rf: rf.map((x) => ({ rf: x.rf, n: Number(x.n) })),
    porGerencia: porGerencia.map((x) => ({ gerencia: x.gerencia, n: Number(x.n) })),
    porEecc: porEecc.map((x) => ({ eecc: x.eecc, n: Number(x.n), personas: Number(x.personas), gerencia: x.gerencia ?? "", nGer: Number(x.nGer) })),
    porContrato: porContrato.map((x) => ({
      contrato: x.contrato, servicio: x.servicio ?? "", empresa: x.empresa, propia: x.propia ?? "",
      n: Number(x.n), personas: Number(x.personas), gerencia: x.gerencia ?? "", nGer: Number(x.nGer),
    })),
    porHora: porHora.map((x) => ({ hora: Number(x.hora), n: Number(x.n) })),
    porOrigen: ["CODELCO", "EECC"].map((o) => {
      const x = porOrigen.find((y) => y.origen === o);
      return { origen: o, rits: Number(x?.rits ?? 0), personas: Number(x?.personas ?? 0) };
    }),
    porDia: porDia.map((x) => ({ fecha: x.fecha, n: Number(x.n) })),
    porDiaSemana: porDiaSemana.map((x) => ({ dow: Number(x.dow), n: Number(x.n), dias: Number(x.dias) })),
  };
}

/**
 * RIT que llegaron hoy, contadas por la hora de envío en Chile.
 * Es distinto del total con fecha de hoy: la cartilla puede traer otra fecha de turno.
 */
export async function enviadasHoy(f: Filtros): Promise<number> {
  const d = await db();
  const w = where({ ...f, desde: undefined, hasta: undefined });
  const [r] = await d.query<{ n: number }>(
    `SELECT COUNT(*)::int AS n FROM rit r ${w.sql}
       AND (r.creado_en AT TIME ZONE 'America/Santiago')::date = (now() AT TIME ZONE 'America/Santiago')::date`,
    w.params,
  );
  return Number(r?.n ?? 0);
}

export async function opcionesFiltro(demo = false) {
  const d = await db();
  const ger = await d.query<{ v: string }>(`SELECT DISTINCT gerencia AS v FROM rit WHERE demo = $1 AND NOT eliminada ORDER BY 1`, [demo]);
  const ee = await d.query<{ v: string }>(`SELECT DISTINCT (CASE WHEN r.eecc = '' OR UPPER(r.eecc) LIKE 'CODELCO%' THEN 'CODELCO' ELSE r.eecc END) AS v FROM rit r WHERE r.demo = $1 AND NOT r.eliminada ORDER BY 1`, [demo]);
  return { gerencias: ger.map((x) => x.v), eecc: ee.map((x) => x.v) };
}

/** Filas planas (una por fila de análisis) para la exportación a Excel. */
export async function filasExport(f: Filtros) {
  const d = await db();
  const w = where(f);
  return d.query(
    `SELECT r.id AS rit_id, r.fecha, r.turno AS turno_rit, r.gerencia, r.superintendencia, r.area, r.supervisor, r.n_asistentes, r.eecc, r.n_contrato, r.nombre_contrato,
            array_to_string(r.rfs, ', ') AS rfs_turno,
            r.lider_rit, r.dia_turno, r.dias_turno,
            ${CONDICIONES.map((c) => `r.condiciones->>'${c.key}' AS cond_${c.key}`).join(", ")},
            a.orden AS act_n, a.descripcion, a.arp, a.instructivos, a.codigo_documento, a.materiales, a.herramientas, a.epp, a.vehiculos,
            an.orden AS an_n, an.rf, an.riesgo, an.consecuencia, array_to_string(an.controles, ', ') AS controles, an.verificado,
            r.verificado_por, r.verificado_en
       FROM rit r
       LEFT JOIN actividad a ON a.rit_id = r.id
       LEFT JOIN analisis an ON an.actividad_id = a.id
       ${w.sql}
      ORDER BY r.fecha, r.id, a.orden, an.orden`,
    w.params,
  );
}

export async function aportesExport(f: Filtros) {
  const d = await db();
  const w = where(f);
  const aportes = await d.query(
    `SELECT r.id AS rit_id, r.fecha, r.turno AS turno_rit, r.gerencia, r.eecc, r.supervisor, p.propuesta, p.responsable, p.fecha AS fecha_compromiso
       FROM rit r JOIN aporte p ON p.rit_id = r.id ${w.sql} ORDER BY r.fecha, r.id`,
    w.params,
  );
  const recon = await d.query(
    `SELECT r.id AS rit_id, r.fecha, r.turno AS turno_rit, r.gerencia, r.eecc, r.supervisor, c.quien, c.motivo
       FROM rit r JOIN reconocimiento c ON c.rit_id = r.id ${w.sql} ORDER BY r.fecha, r.id`,
    w.params,
  );
  return { aportes, recon };
}

/** Registra la verificación en terreno de los controles de una RIT ya enviada. */
export async function guardarVerificacion(
  id: number,
  v: { por: string; obs: string; filas: { id: number; verificado: Verificacion }[]; requisitos?: { actividadId: number; item: string; verificado: "si" | "no" }[] },
): Promise<boolean> {
  return (await db()).tx(async (q) => {
    const [r] = await q(`UPDATE rit SET verificado_por = $2, verificado_en = now(), verificacion_obs = $3 WHERE id = $1 AND NOT eliminada RETURNING id`, [id, v.por, v.obs]);
    if (!r) return false;
    // Cada verificación queda en el historial; la RIT guarda además la última para la cartilla.
    const [ver] = await q(`INSERT INTO verificacion (rit_id, por, obs) VALUES ($1, $2, $3) RETURNING id`, [id, v.por, v.obs]);
    for (const f of v.filas) {
      const [an] = await q(
        `UPDATE analisis SET verificado = $2 WHERE id = $1 AND actividad_id IN (SELECT id FROM actividad WHERE rit_id = $3) RETURNING id`,
        [f.id, f.verificado, id],
      );
      if (an && f.verificado) await q(`INSERT INTO verificacion_item (verificacion_id, analisis_id, resultado) VALUES ($1, $2, $3)`, [ver.id, f.id, f.verificado]);
    }
    for (const r of v.requisitos ?? [])
      await q(
        `INSERT INTO verificacion_req (verificacion_id, actividad_id, item, resultado)
         SELECT $1, a.id, $3, $4 FROM actividad a WHERE a.id = $2 AND a.rit_id = $5 ON CONFLICT DO NOTHING`,
        [ver.id, r.actividadId, r.item, r.verificado, id],
      );
    return true;
  });
}

/** RIT recientes para la verificación en terreno: primero las pendientes. */
export async function listarParaVerificar(dias = 7, demo = false) {
  const rows = await (await db()).query(
    `SELECT r.id, r.fecha, r.turno, r.area, r.supervisor, r.eecc, r.centro_trabajo, r.verificado_en, r.verificado_por,
            COUNT(an.id) FILTER (WHERE an.rf <> '')::int AS filas,
            COUNT(an.id) FILTER (WHERE an.verificado = 'no')::int AS nos
       FROM rit r LEFT JOIN actividad a ON a.rit_id = r.id LEFT JOIN analisis an ON an.actividad_id = a.id
      WHERE r.demo = ${demo ? 'true' : 'false'} AND NOT r.eliminada AND r.fecha >= (now() AT TIME ZONE 'America/Santiago')::date - ${Number(dias)}
      GROUP BY r.id
      ORDER BY (r.verificado_en IS NOT NULL), r.fecha DESC, r.creado_en DESC
      LIMIT 200`,
  );
  return rows.map((r) => ({
    id: Number(r.id),
    fecha: iso(r.fecha)!,
    turno: String(r.turno ?? "").trim(),
    area: String(r.area),
    supervisor: String(r.supervisor),
    eecc: String(r.eecc),
    centro: String(r.centro_trabajo),
    verificadoEn: r.verificado_en ? new Date(r.verificado_en as string).toISOString() : null,
    verificadoPor: String(r.verificado_por ?? ""),
    filas: Number(r.filas),
    nos: Number(r.nos),
  }));
}

export type VerificacionHist = {
  id: number; por: string; obs: string; creadoEn: string; si: number; no: number; resultados: Record<number, "si" | "no">;
  /** Requisitos de las actividades: clave «idActividad:item». */
  reqSi: number; reqNo: number; requisitos: Record<string, "si" | "no">;
};

/** Historial de verificaciones de una RIT, de la más reciente a la más antigua. */
export async function historialVerificaciones(ritId: number): Promise<VerificacionHist[]> {
  const d = await db();
  const vs = await d.query(`SELECT id, por, obs, creado_en FROM verificacion WHERE rit_id = $1 ORDER BY creado_en DESC, id DESC`, [ritId]);
  if (!vs.length) return [];
  const it = await d.query(`SELECT verificacion_id, analisis_id, resultado FROM verificacion_item WHERE verificacion_id = ANY($1::int[])`, [vs.map((v) => v.id)]);
  const rq = await d.query(`SELECT verificacion_id, actividad_id, item, resultado FROM verificacion_req WHERE verificacion_id = ANY($1::int[])`, [vs.map((v) => v.id)]);
  return vs.map((v) => {
    const propios = it.filter((x) => x.verificacion_id === v.id);
    const reqs = rq.filter((x) => x.verificacion_id === v.id);
    return {
      id: Number(v.id),
      por: String(v.por),
      obs: String(v.obs ?? ""),
      creadoEn: new Date(v.creado_en as string).toISOString(),
      si: propios.filter((x) => x.resultado === "si").length,
      no: propios.filter((x) => x.resultado === "no").length,
      resultados: Object.fromEntries(propios.map((x) => [Number(x.analisis_id), x.resultado as "si" | "no"])),
      reqSi: reqs.filter((x) => x.resultado === "si").length,
      reqNo: reqs.filter((x) => x.resultado === "no").length,
      requisitos: Object.fromEntries(reqs.map((x) => [`${x.actividad_id}:${x.item}`, x.resultado as "si" | "no"])),
    };
  });
}

/** Tablero de verificación en terreno, con los mismos filtros del panel. */
export async function estadisticasVerificacion(f: Filtros) {
  const d = await db();
  const w = where(f);
  const EMPRESA = `(CASE WHEN r.eecc = '' OR UPPER(r.eecc) LIKE 'CODELCO%' THEN 'CODELCO' ELSE r.eecc END)`;
  const VER = `EXISTS (SELECT 1 FROM verificacion v WHERE v.rit_id = r.id)`;
  const [tot] = await d.query(
    `WITH rr AS (SELECT r.id FROM rit r ${w.sql}),
          vv AS (SELECT v.* FROM verificacion v JOIN rr ON rr.id = v.rit_id),
          ii AS (SELECT i.* FROM verificacion_item i JOIN vv ON vv.id = i.verificacion_id),
          qq AS (SELECT q.* FROM verificacion_req q JOIN vv ON vv.id = q.verificacion_id)
     SELECT (SELECT COUNT(*) FROM rr)::int AS rits,
            (SELECT COUNT(DISTINCT rit_id) FROM vv)::int AS rits_ver,
            (SELECT COUNT(*) FROM vv)::int AS verifs,
            (SELECT COUNT(*) FROM (SELECT rit_id FROM vv GROUP BY rit_id HAVING COUNT(*) > 1) x)::int AS multi,
            (SELECT COUNT(*) FROM ii WHERE resultado = 'si')::int AS si,
            (SELECT COUNT(*) FROM ii WHERE resultado = 'no')::int AS no,
            (SELECT COUNT(DISTINCT por) FROM vv)::int AS verificadores,
            (SELECT COUNT(*) FROM qq WHERE resultado = 'si')::int AS req_si,
            (SELECT COUNT(*) FROM qq WHERE resultado = 'no')::int AS req_no`,
    w.params,
  );
  const porGerencia = await d.query(
    `SELECT r.gerencia AS clave, COUNT(*)::int AS rits, COUNT(*) FILTER (WHERE ${VER})::int AS ver
       FROM rit r ${w.sql} GROUP BY 1 ORDER BY rits DESC, 1`,
    w.params,
  );
  const porEecc = await d.query(
    `SELECT ${EMPRESA} AS clave, COUNT(*)::int AS rits, COUNT(*) FILTER (WHERE ${VER})::int AS ver
       FROM rit r ${w.sql} GROUP BY 1 ORDER BY rits DESC, 1`,
    w.params,
  );
  const porRf = await d.query(
    `SELECT an.rf AS clave, COUNT(*) FILTER (WHERE i.resultado = 'si')::int AS si, COUNT(*) FILTER (WHERE i.resultado = 'no')::int AS no
       FROM rit r JOIN actividad a ON a.rit_id = r.id JOIN analisis an ON an.actividad_id = a.id
       JOIN verificacion_item i ON i.analisis_id = an.id ${w.sql}
      GROUP BY 1 ORDER BY (COUNT(*) FILTER (WHERE i.resultado = 'no')) DESC, COUNT(*) DESC`,
    w.params,
  );
  const porRequisito = await d.query(
    `SELECT q.item AS clave, COUNT(*) FILTER (WHERE q.resultado = 'si')::int AS si, COUNT(*) FILTER (WHERE q.resultado = 'no')::int AS no
       FROM verificacion_req q JOIN verificacion v ON v.id = q.verificacion_id JOIN rit r ON r.id = v.rit_id ${w.sql} GROUP BY 1`,
    w.params,
  );
  const porDia = await d.query(
    `SELECT to_char((v.creado_en AT TIME ZONE 'America/Santiago')::date, 'YYYY-MM-DD') AS fecha, COUNT(*)::int AS n
       FROM verificacion v JOIN rit r ON r.id = v.rit_id ${w.sql} GROUP BY 1 ORDER BY 1`,
    w.params,
  );
  const ultimas = await d.query(
    `SELECT v.id, v.rit_id, v.por, v.obs, v.creado_en, r.area, r.gerencia, ${EMPRESA} AS empresa,
            (SELECT COUNT(*) FROM verificacion_item i WHERE i.verificacion_id = v.id AND i.resultado = 'si')::int AS si,
            (SELECT COUNT(*) FROM verificacion_item i WHERE i.verificacion_id = v.id AND i.resultado = 'no')::int AS no
       FROM verificacion v JOIN rit r ON r.id = v.rit_id ${w.sql} ORDER BY v.creado_en DESC LIMIT 30`,
    w.params,
  );
  const fila = (x: Record<string, unknown>) => ({ clave: String(x.clave ?? ""), rits: Number(x.rits), ver: Number(x.ver) });
  return {
    rits: Number(tot.rits), ritsVerificadas: Number(tot.rits_ver), verificaciones: Number(tot.verifs), multiples: Number(tot.multi),
    si: Number(tot.si), no: Number(tot.no), verificadores: Number(tot.verificadores),
    reqSi: Number(tot.req_si), reqNo: Number(tot.req_no),
    porRequisito: ITEMS_PREPARACION.map((it) => {
      const x = porRequisito.find((y) => y.clave === it.key);
      return { item: it.label, si: Number(x?.si ?? 0), no: Number(x?.no ?? 0) };
    }),
    porGerencia: porGerencia.map(fila),
    porEecc: porEecc.map(fila),
    porRf: porRf.map((x) => ({ rf: String(x.clave), si: Number(x.si), no: Number(x.no) })),
    porDia: porDia.map((x) => ({ fecha: String(x.fecha), n: Number(x.n) })),
    ultimas: ultimas.map((x) => ({
      id: Number(x.id), ritId: Number(x.rit_id), por: String(x.por), obs: String(x.obs ?? ""), creadoEn: new Date(x.creado_en as string).toISOString(),
      area: String(x.area), gerencia: String(x.gerencia), empresa: String(x.empresa), si: Number(x.si), no: Number(x.no),
    })),
  };
}
