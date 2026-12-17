import ExcelJS from "exceljs";
import { filasExport, aportesExport, listarRits } from "@/lib/rit-repo";
import { filtrosDe } from "@/lib/filtros";
import { RF_BY_CODE, RF_NA, textoControl } from "@/lib/rf";
import { CONDICIONES } from "@/lib/validacion";
import { fechaHoraCL } from "@/lib/fechas";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

const NARANJO = "FFE4450D", GRAFITO = "FF333333";
const sn = (v: unknown) => (v === "si" || v === true ? "SÍ" : v === "no" || v === false ? "NO" : v === "na" ? "No aplica" : "");
const f10 = (v: unknown) => (v instanceof Date ? v.toISOString().slice(0, 10) : v ? String(v).slice(0, 10) : "");

function hoja(wb: ExcelJS.Workbook, nombre: string, cols: { header: string; key: string; width: number }[], rows: Record<string, unknown>[], color = GRAFITO) {
  const ws = wb.addWorksheet(nombre, { views: [{ state: "frozen", ySplit: 1 }] });
  ws.columns = cols;
  ws.addRows(rows);
  const h = ws.getRow(1);
  h.font = { bold: true, color: { argb: "FFFFFFFF" } };
  h.fill = { type: "pattern", pattern: "solid", fgColor: { argb: color } };
  h.alignment = { vertical: "middle", wrapText: true };
  h.height = 30;
  ws.autoFilter = { from: { row: 1, column: 1 }, to: { row: 1, column: cols.length } };
  return ws;
}

export async function GET(req: Request) {
  const f = filtrosDe(new URL(req.url).searchParams);
  const [det, { aportes, recon }, res] = await Promise.all([filasExport(f), aportesExport(f), listarRits(f, 100000)]);

  const wb = new ExcelJS.Workbook();
  wb.creator = "RIT Codelco · SIGO-F-076";
  wb.created = new Date();

  hoja(wb, "RIT", [
    { header: "ID RIT", key: "id", width: 8 }, { header: "Fecha", key: "fecha", width: 12 }, { header: "Enviada (hora Chile)", key: "enviada", width: 18 }, { header: "Turno", key: "turno", width: 7 }, { header: "Gerencia", key: "gerencia", width: 16 },
    { header: "Área / Frente", key: "area", width: 26 }, { header: "Supervisor", key: "supervisor", width: 24 }, { header: "N.º asistentes", key: "nAsistentes", width: 11 },
    { header: "EECC", key: "eecc", width: 26 }, { header: "N.º contrato", key: "nContrato", width: 14 }, { header: "RF del turno", key: "rfs", width: 34 },
    { header: "Actividades", key: "actividades", width: 11 }, { header: "Act. con requisito NO", key: "noPreparadas", width: 13 },
    { header: "Verificada en terreno", key: "verificada", width: 12 },
  ], res.map((r) => ({ ...r, enviada: fechaHoraCL(r.creadoEn), rfs: r.rfs.map((c) => (c === RF_NA ? "Otros" : c)).join(", "), verificada: r.verificada ? "SÍ" : "Pendiente" })), NARANJO);

  hoja(wb, "Actividades y análisis", [
    { header: "ID RIT", key: "rit_id", width: 8 }, { header: "Fecha", key: "fecha", width: 12 }, { header: "Gerencia", key: "gerencia", width: 14 },
    { header: "Superintendencia", key: "superintendencia", width: 18 }, { header: "Área / Frente", key: "area", width: 24 }, { header: "Supervisor", key: "supervisor", width: 22 },
    { header: "EECC", key: "eecc", width: 24 }, { header: "N.º contrato", key: "n_contrato", width: 13 }, { header: "Turno", key: "turno_rit", width: 7 },
    { header: "Dirige la RIT", key: "lider_rit", width: 22 }, { header: "Día de turno", key: "dia", width: 10 },
    ...CONDICIONES.map((c, k) => ({ header: `Condición ${k + 1}`, key: `cond_${c.key}`, width: 11 })),
    { header: "Act. N.º", key: "act_n", width: 8 }, { header: "Actividad", key: "descripcion", width: 40 },
    { header: "ARP", key: "arp", width: 7 }, { header: "Procedimiento / Instructivo", key: "instructivos", width: 13 }, { header: "Código documento", key: "codigo_documento", width: 16 },
    { header: "Materiales", key: "materiales", width: 11 }, { header: "Herramientas", key: "herramientas", width: 12 }, { header: "EPP", key: "epp", width: 8 }, { header: "Vehículos / Equipos", key: "vehiculos", width: 12 },
    { header: "RF", key: "rf", width: 8 }, { header: "Nombre RF / riesgo", key: "rf_nombre", width: 32 },
    { header: "Controles", key: "controles", width: 60 }, { header: "Verificado en terreno", key: "verificado", width: 12 },
    { header: "Verificado por", key: "verificado_por", width: 22 }, { header: "Fecha verificación", key: "verificado_en", width: 18 },
  ], det.map((r) => ({
    ...r, fecha: f10(r.fecha), arp: sn(r.arp), instructivos: sn(r.instructivos), materiales: sn(r.materiales), herramientas: sn(r.herramientas), epp: sn(r.epp), vehiculos: sn(r.vehiculos),
    ...Object.fromEntries(CONDICIONES.map((c) => [`cond_${c.key}`, sn(r[`cond_${c.key}`])])),
    dia: r.dia_turno ? `${r.dia_turno} de ${r.dias_turno}` : "",
    rf: r.rf === RF_NA ? "Otros" : r.rf,
    rf_nombre: r.rf === RF_NA ? String(r.riesgo ?? "") : r.rf ? RF_BY_CODE[String(r.rf)]?.name ?? "" : "",
    controles: String(r.controles ?? "").split(", ").filter(Boolean).map((c) => textoControl(c).texto).join(" · "),
    verificado: sn(r.verificado),
    verificado_en: r.verificado_en ? fechaHoraCL(new Date(r.verificado_en as string).toISOString()) : "",
  })));

  hoja(wb, "Mejoras", [
    { header: "ID RIT", key: "rit_id", width: 8 }, { header: "Fecha RIT", key: "fecha", width: 12 }, { header: "Gerencia", key: "gerencia", width: 14 }, { header: "EECC", key: "eecc", width: 24 },
    { header: "Supervisor", key: "supervisor", width: 22 }, { header: "Propuesta", key: "propuesta", width: 60 }, { header: "Responsable", key: "responsable", width: 22 }, { header: "Fecha compromiso", key: "fecha_compromiso", width: 14 },
  ], aportes.map((r) => ({ ...r, fecha: f10(r.fecha), fecha_compromiso: f10(r.fecha_compromiso) })));

  hoja(wb, "Reconocimientos", [
    { header: "ID RIT", key: "rit_id", width: 8 }, { header: "Fecha RIT", key: "fecha", width: 12 }, { header: "Gerencia", key: "gerencia", width: 14 }, { header: "EECC", key: "eecc", width: 24 },
    { header: "Supervisor", key: "supervisor", width: 22 }, { header: "Quién", key: "quien", width: 26 }, { header: "Motivo", key: "motivo", width: 60 },
  ], recon.map((r) => ({ ...r, fecha: f10(r.fecha) })));

  const buf = await wb.xlsx.writeBuffer();
  const nombre = `RIT_SIGO-F-076_${f.desde ?? "inicio"}_${f.hasta ?? "hoy"}.xlsx`;
  return new Response(buf, {
    headers: {
      "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Disposition": `attachment; filename="${nombre}"`,
    },
  });
}
