/* eslint-disable @next/next/no-img-element */
import { RF_BY_CODE, RF_NA, RF_NA_NOMBRE, etiquetaRf, textoControl } from "@/lib/rf";
import { CONDICIONES, ETIQUETA_PREP, ITEMS_PREPARACION, noPreparada } from "@/lib/validacion";
import type { Rit, VerificacionHist } from "@/lib/rit-repo";
import type { Asistente } from "@/lib/asistencia";
import { formatoRut } from "@/lib/rut";
import { fechaHoraCL } from "@/lib/fechas";

const fmt = (d: string) => new Date(d + "T12:00:00").toLocaleDateString("es-CL", { weekday: "long", day: "numeric", month: "long", year: "numeric" });
const chip = (v: string | null) => (v === "si" ? "bg-ok-claro text-ok" : v === "no" ? "bg-naranjo-claro text-naranjo-oscuro" : "bg-grafito-claro text-grafito-medio");
const hora = (iso: string) => new Date(iso).toLocaleTimeString("es-CL", { hour: "2-digit", minute: "2-digit", hourCycle: "h23", timeZone: "America/Santiago" });

export function RitDetalle({ rit, asistentes = [], historial = [] }: { rit: Rit; asistentes?: Asistente[]; historial?: VerificacionHist[] }) {
  const datos: [string, string | number][] = [
    ["Fecha", fmt(rit.fecha)], ["Turno", rit.turno], ["Día de turno", rit.diaTurno ? `Día ${rit.diaTurno} de ${rit.diasTurno}` : ""], ["Centro de trabajo", rit.centroTrabajo],
    ["Gerencia", rit.gerencia], ["Superintendencia / Dirección", rit.superintendencia], ["Área / Lugar de trabajo", rit.area],
    ["Supervisor o líder de cuadrilla", rit.supervisor], ["Trabajador que dirige la RIT", rit.liderRit], ["N.º de asistentes", rit.nAsistentes], ["Empresa", rit.eecc],
    ["N.º de contrato", rit.nContrato], ["Servicio del contrato", rit.nombreContrato],
  ];
  const filasRf = rit.actividades.flatMap((a) => a.analisis).filter((x) => x.rf);
  const verificadas = filasRf.filter((x) => x.verificado === "si").length;
  return (
    <div className="space-y-5">
      <section className="card">
        <h2 className="section-title mb-3">Identificación</h2>
        <dl className="grid gap-x-6 gap-y-2 sm:grid-cols-2 lg:grid-cols-3">
          {datos.filter(([, v]) => v !== "").map(([k, v]) => (
            <div key={k}><dt className="text-xs font-semibold text-grafito-medio">{k}</dt><dd className="text-sm first-letter:uppercase">{v}</dd></div>
          ))}
        </dl>
      </section>

      <section className="card">
        <h2 className="section-title mb-3">Condiciones de los trabajadores y el entorno</h2>
        <ol className="space-y-1.5 text-sm">
          {CONDICIONES.map((c, k) => (
            <li key={c.key} className="flex items-start justify-between gap-3">
              <span><b className="text-naranjo-oscuro">{k + 1}.</b> {c.texto}</span>
              <span className={`shrink-0 rounded px-2 py-0.5 text-xs font-bold ${chip(rit.condiciones[c.key])}`}>{rit.condiciones[c.key] ? ETIQUETA_PREP[rit.condiciones[c.key] as string] : "—"}</span>
            </li>
          ))}
        </ol>
      </section>

      <section className="card">
        <h2 className="section-title mb-3">Riesgos presentes en el turno</h2>
        <div className="flex flex-wrap gap-2">
          {rit.rfs.length === 0 && <span className="text-sm text-grafito-medio">Sin riesgos declarados.</span>}
          {rit.rfs.map((c) => (
            <span key={c} className={`rounded-full px-3 py-1 text-sm ${c === RF_NA ? "bg-grafito-claro" : "bg-naranjo-claro"}`}>
              {c === RF_NA ? <b>{RF_NA_NOMBRE}</b> : <><b className="text-naranjo-oscuro">{c}</b> {RF_BY_CODE[c]?.name}</>}
            </span>
          ))}
        </div>
      </section>

      <section className="card space-y-3">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h2 className="section-title">Turno {rit.turno} · {rit.actividades.length} actividad{rit.actividades.length === 1 ? "" : "es"}</h2>
          <span className={`rounded-full px-3 py-1 text-xs font-bold ${rit.verificadoEn ? "bg-ok-claro text-ok" : "bg-amber-100 text-amber-900"}`}>
            {rit.verificadoEn ? `${historial.length > 1 ? `${historial.length} verificaciones · ` : "Verificada en terreno · "}última: ${verificadas} de ${filasRf.length} controles implementados` : "Verificación en terreno pendiente"}
          </span>
        </div>
        {rit.verificadoEn && (
          <p className="text-xs text-grafito-medio">Verificó {rit.verificadoPor} · {fechaHoraCL(rit.verificadoEn)}{rit.verificacionObs ? ` · ${rit.verificacionObs}` : ""}</p>
        )}
        {rit.actividades.map((a) => (
          <div key={a.id} className="rounded-lg border border-grafito-linea p-3">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <p className="text-sm"><b className="text-naranjo-oscuro">{rit.turno}{a.orden}</b> {a.descripcion}</p>
              {noPreparada(a) && <span className="rounded bg-naranjo px-2 py-0.5 text-xs font-bold text-white">Requisito pendiente</span>}
            </div>
            <div className="mt-2 flex flex-wrap gap-2">
              {ITEMS_PREPARACION.map((it) => (
                <span key={it.key} className={`rounded px-2 py-0.5 text-xs font-semibold ${chip(a[it.key])}`}>
                  {it.label}: {a[it.key] ? ETIQUETA_PREP[a[it.key] as string] : "—"}
                  {historial[0]?.requisitos[`${a.id}:${it.key}`] && (
                    <span className={`ml-1 rounded px-1 ${historial[0].requisitos[`${a.id}:${it.key}`] === "no" ? "bg-naranjo text-white" : "bg-white text-ok"}`} title="Última verificación en terreno">
                      terreno {historial[0].requisitos[`${a.id}:${it.key}`] === "si" ? "SÍ" : "NO"}
                    </span>
                  )}
                </span>
              ))}
              {a.codigoDocumento && <span className="rounded bg-grafito-claro px-2 py-0.5 text-xs font-semibold">Código documento: {a.codigoDocumento}</span>}
            </div>
            {a.analisis.length > 0 && (
              <div className="mt-3 overflow-x-auto">
                <table className="w-full min-w-[560px] text-left text-sm">
                  <thead className="text-xs text-grafito-medio"><tr><th className="py-1 pr-2">Nombre del RF</th><th className="pr-2">Controles</th><th className="w-28">Verificado en terreno</th></tr></thead>
                  <tbody>
                    {a.analisis.map((x) => (
                      <tr key={x.id} className="border-t border-grafito-linea align-top">
                        <td className="py-1.5 pr-2">
                          {x.rf === RF_NA ? <><b>Otros:</b> {x.riesgo}</> : <><b className="text-naranjo-oscuro">{etiquetaRf(x.rf)}</b> {RF_BY_CODE[x.rf]?.name}</>}
                        </td>
                        <td className="pr-2">
                          <ul className="list-disc pl-4">
                            {x.controles.map((c, i) => {
                              const t = textoControl(c);
                              return <li key={i}>{t.mitigador && <b className="text-naranjo-oscuro">CCM </b>}{t.texto}</li>;
                            })}
                          </ul>
                        </td>
                        <td>
                          <span className={`rounded px-2 py-0.5 text-xs font-bold ${chip(x.verificado)}`}>{x.verificado ? ETIQUETA_PREP[x.verificado] : "Pendiente"}</span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        ))}
      </section>

      {(rit.aportes.length > 0 || rit.reconocimientos.length > 0) && (
        <section className="card grid gap-5 sm:grid-cols-2">
          <div>
            <h2 className="section-title mb-2">Mejoras a la gestión de riesgos</h2>
            {rit.aportes.length === 0 ? <p className="text-sm text-grafito-medio">Sin mejoras.</p> : (
              <ul className="space-y-1 text-sm">{rit.aportes.map((a, i) => <li key={i}>{a.propuesta} <span className="text-grafito-medio">· {a.responsable}{a.fecha ? ` · ${a.fecha}` : ""}</span></li>)}</ul>
            )}
          </div>
          <div>
            <h2 className="section-title mb-2">Reconocimientos</h2>
            {rit.reconocimientos.length === 0 ? <p className="text-sm text-grafito-medio">Sin reconocimientos.</p> : (
              <ul className="space-y-1 text-sm">{rit.reconocimientos.map((r, i) => <li key={i}><b>{r.quien}</b> · {r.motivo}</li>)}</ul>
            )}
          </div>
        </section>
      )}

      {historial.length > 0 && (
        <section className="card space-y-2">
          <h2 className="section-title">Verificaciones en terreno · {historial.length}</h2>
          <ul className="divide-y divide-grafito-linea text-sm">
            {historial.map((h, k) => (
              <li key={h.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
                <span><b>N.º {historial.length - k}</b> · {fechaHoraCL(h.creadoEn)} · {h.por}{h.obs ? <span className="text-grafito-medio"> · {h.obs}</span> : null}</span>
                <span className={`rounded px-2 py-0.5 text-xs font-bold ${h.no || h.reqNo ? "bg-naranjo-claro text-naranjo-oscuro" : "bg-ok-claro text-ok"}`}>Requisitos {h.reqSi} SÍ · {h.reqNo} NO · Controles {h.si} SÍ · {h.no} NO</span>
              </li>
            ))}
          </ul>
        </section>
      )}

      <section className="card space-y-3">
        <h2 className="section-title">Listado de asistentes al RIT</h2>
        <div className="flex flex-wrap items-center gap-4 rounded-lg bg-grafito-claro p-3 text-sm">
          <span><span className="text-xs font-semibold text-grafito-medio">Supervisor o líder de cuadrilla</span><b className="block">{rit.supervisor}</b></span>
          {rit.firmaSupervisor ? <img src={rit.firmaSupervisor} alt="Firma del supervisor" className="h-12 rounded bg-white" /> : <span className="text-xs text-grafito-medio">Sin firma</span>}
        </div>
        {!rit.codigoAsistencia ? (
          <p className="text-sm text-grafito-medio">Esta RIT no usó asistencia por QR: el listado se firma en la cartilla impresa.</p>
        ) : asistentes.length === 0 ? (
          <p className="text-sm text-grafito-medio">Aún no hay firmas en la hoja {rit.codigoAsistencia}.</p>
        ) : (
          <div className="grid gap-2 sm:grid-cols-2">
            {asistentes.map((a, i) => (
              <div key={a.id} className="flex items-center gap-3 rounded-lg border border-grafito-linea p-2">
                <span className="w-5 text-right text-xs text-grafito-medio">{i + 1}</span>
                <span className="min-w-0 flex-1 text-sm">
                  <b className="block truncate">{a.nombre}</b>
                  <span className="text-xs text-grafito-medio">
                    {formatoRut(a.rut)} · {hora(a.creadoEn)} ·{" "}
                    {a.lat != null ? (
                      <a className="underline" href={`https://maps.google.com/?q=${a.lat},${a.lng}`} target="_blank" rel="noreferrer">📍 ver ubicación (±{Math.round(a.precision ?? 0)} m)</a>
                    ) : "sin GPS"}
                  </span>
                </span>
                {a.firma && <img src={a.firma} alt={`Firma de ${a.nombre}`} className="h-10 w-28 object-contain" />}
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
