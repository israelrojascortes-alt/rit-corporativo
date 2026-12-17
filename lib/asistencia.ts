import "server-only";
import { db } from "./db";

/** Una hoja de asistencia acepta firmas durante este plazo desde que se abre (cubre atrasos y turnos largos). */
export const HORAS_HOJA = 16;
export const CODIGO_ASISTENCIA = /^[A-HJ-KMNP-Z2-9]{6}$/;

export type Asistente = { id: number; nombre: string; rut: string; firma: string; lat: number | null; lng: number | null; precision: number | null; creadoEn: string };
export type Hoja = { codigo: string; creadoEn: string; cerrada: boolean; vigente: boolean; rotulo: string };

const aHoja = (r: Record<string, unknown>): Hoja => {
  const creado = new Date(r.creado_en as string);
  const cerrada = r.cerrada === true;
  return {
    codigo: String(r.codigo),
    creadoEn: creado.toISOString(),
    cerrada,
    vigente: !cerrada && Date.now() - creado.getTime() < HORAS_HOJA * 3600_000,
    rotulo: String(r.rotulo ?? ""),
  };
};

/** Abre la hoja si no existe (el código lo genera el celular del supervisor). Actualiza el rótulo visible para los trabajadores. */
export async function abrirHoja(codigo: string, rotulo: string): Promise<Hoja> {
  const [r] = await (await db()).query(
    `INSERT INTO asistencia_hoja (codigo, rotulo) VALUES ($1, $2)
     ON CONFLICT (codigo) DO UPDATE SET rotulo = CASE WHEN EXCLUDED.rotulo <> '' THEN EXCLUDED.rotulo ELSE asistencia_hoja.rotulo END
     RETURNING *`,
    [codigo, rotulo.slice(0, 200)],
  );
  return aHoja(r);
}

export async function obtenerHoja(codigo: string): Promise<Hoja | null> {
  const [r] = await (await db()).query(`SELECT * FROM asistencia_hoja WHERE codigo = $1`, [codigo]);
  return r ? aHoja(r) : null;
}

export async function cerrarHoja(codigo: string, cerrada: boolean) {
  await (await db()).query(`UPDATE asistencia_hoja SET cerrada = $2 WHERE codigo = $1`, [codigo, cerrada]);
}

export async function listarAsistentes(codigo: string, conFirma = true): Promise<Asistente[]> {
  const rows = await (await db()).query(
    `SELECT id, nombre, rut, ${conFirma ? "firma" : "'' AS firma"}, lat, lng, precision_m, creado_en FROM asistente WHERE codigo = $1 ORDER BY creado_en, id`,
    [codigo],
  );
  return rows.map((r) => ({
    id: Number(r.id),
    nombre: String(r.nombre),
    rut: String(r.rut),
    firma: String(r.firma ?? ""),
    lat: r.lat == null ? null : Number(r.lat),
    lng: r.lng == null ? null : Number(r.lng),
    precision: r.precision_m == null ? null : Number(r.precision_m),
    creadoEn: new Date(r.creado_en as string).toISOString(),
  }));
}

/** Registra la firma. Un RUT firma una sola vez por hoja: si vuelve a firmar, se actualiza su registro. */
export async function registrarAsistente(codigo: string, a: { nombre: string; rut: string; firma: string; lat: number | null; lng: number | null; precision: number | null }) {
  const [r] = await (await db()).query(
    `INSERT INTO asistente (codigo, nombre, rut, firma, lat, lng, precision_m) VALUES ($1,$2,$3,$4,$5,$6,$7)
     ON CONFLICT (codigo, rut) DO UPDATE SET nombre = EXCLUDED.nombre, firma = EXCLUDED.firma, lat = EXCLUDED.lat, lng = EXCLUDED.lng,
       precision_m = EXCLUDED.precision_m, creado_en = now()
     RETURNING id, (xmax <> 0) AS actualizado`,
    [codigo, a.nombre, a.rut, a.firma, a.lat, a.lng, a.precision],
  );
  return { id: Number(r.id), actualizado: r.actualizado === true };
}

export async function quitarAsistente(codigo: string, id: number) {
  await (await db()).query(`DELETE FROM asistente WHERE codigo = $1 AND id = $2`, [codigo, id]);
}
