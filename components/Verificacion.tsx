"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { RF_BY_CODE, RF_NA, etiquetaRf, textoControl } from "@/lib/rf";
import type { Rit, VerificacionHist } from "@/lib/rit-repo";
import { fechaHoraCL } from "@/lib/fechas";
import { ETIQUETA_PREP, ITEMS_PREPARACION, type Verificacion as V } from "@/lib/validacion";

/**
 * Verificación posterior a la RIT: en terreno, quien verifica recorre cada riesgo de la cartilla
 * y marca si sus controles quedaron implementados (SÍ / NO). Se guarda en la misma RIT.
 */
export function Verificacion({ rit, historial = [] }: { rit: Rit; historial?: VerificacionHist[] }) {
  const router = useRouter();
  const filas = rit.actividades.flatMap((a) => a.analisis.filter((x) => x.rf).map((x) => ({ a, x })));
  // Cada verificación es una ronda nueva: parte en blanco y muestra al lado lo que se marcó la última vez.
  const [marcas, setMarcas] = useState<Record<number, V>>(Object.fromEntries(filas.map(({ x }) => [x.id, null])));
  const [por, setPor] = useState("");
  const [obs, setObs] = useState("");
  const ultima = historial[0];
  // Requisitos a revisar en terreno: los de cada actividad que no se marcaron «No aplica» en la RIT.
  const reqs = rit.actividades.flatMap((a) => ITEMS_PREPARACION.filter((it) => a[it.key] !== "na").map((it) => ({ a, it, clave: `${a.id}:${it.key}` })));
  const [reqMarcas, setReqMarcas] = useState<Record<string, V>>(Object.fromEntries(reqs.map((r) => [r.clave, null])));
  const faltanReq = reqs.filter((r) => !reqMarcas[r.clave]).length;
  const nosReq = reqs.filter((r) => reqMarcas[r.clave] === "no").length;
  const [error, setError] = useState("");
  const [guardando, setGuardando] = useState(false);
  const faltan = filas.filter(({ x }) => !marcas[x.id]).length;
  const nos = filas.filter(({ x }) => marcas[x.id] === "no").length;

  async function guardar() {
    setError("");
    if (por.trim().length < 3) return setError("Indique quién realiza la verificación.");
    if (faltanReq) return setError(`Faltan ${faltanReq} requisito${faltanReq === 1 ? "" : "s"} de las actividades por marcar.`);
    if (faltan) return setError(`Faltan ${faltan} control${faltan === 1 ? "" : "es"} por marcar.`);
    setGuardando(true);
    try {
      const r = await fetch(`/api/rit/${rit.id}/verificacion`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          por,
          obs,
          filas: filas.map(({ x }) => ({ id: x.id, verificado: marcas[x.id] })),
          requisitos: reqs.map((r) => ({ actividadId: r.a.id, item: r.it.key, verificado: reqMarcas[r.clave] })),
        }),
      });
      const d = await r.json();
      if (!r.ok) return setError(d.error ?? "No se pudo guardar.");
      router.push(`/rit/${rit.id}`);
      router.refresh();
    } catch {
      setError("Sin conexión. Intente nuevamente.");
    } finally {
      setGuardando(false);
    }
  }

  return (
    <div className="space-y-5 pb-24">
      <div className="card space-y-2 text-sm">
        <p><b>{rit.area}</b> · {rit.supervisor} · {rit.eecc || "—"}</p>
        <p className="font-semibold text-naranjo-oscuro">
          {historial.length === 0 ? "Primera verificación de esta RIT." : `Verificación N.º ${historial.length + 1} · esta RIT ya se verificó ${historial.length} ${historial.length === 1 ? "vez" : "veces"}.`}
        </p>
        <p className="text-grafito-medio">Recorra el área y confirme, para cada actividad, si sus <b>requisitos</b> están efectivamente en terreno (ARP, procedimiento, materiales, herramientas, EPP, vehículos/equipos) y si los controles de cada riesgo están <b>implementados y verificados</b>. Un NO indica que hay que detener o corregir antes de continuar.</p>
      </div>

      {rit.actividades.map((a) => {
        const propias = filas.filter((f) => f.a.id === a.id);
        const propiosReq = reqs.filter((r) => r.a.id === a.id);
        if (!propias.length && !propiosReq.length) return null;
        return (
          <section key={a.id} className="card space-y-3">
            <h2 className="section-title"><span className="text-naranjo-oscuro">{rit.turno}{a.orden}</span> {a.descripcion}</h2>
            {propiosReq.length > 0 && (
              <div className="rounded-lg border border-grafito-linea p-3">
                <p className="mb-2 text-xs font-bold uppercase tracking-[0.12em] text-grafito-medio">Requisitos de la actividad · ¿están en terreno?</p>
                <div className="grid gap-2 sm:grid-cols-2">
                  {propiosReq.map((r) => {
                    const m = reqMarcas[r.clave];
                    const ant = ultima?.requisitos[r.clave];
                    const decl = a[r.it.key];
                    return (
                      <div key={r.clave} className={`flex items-center justify-between gap-2 rounded-md px-2 py-1.5 ${m === "no" ? "bg-naranjo-claro" : m === "si" ? "bg-ok-claro" : "bg-grafito-claro"}`}>
                        <span className="text-sm">
                          <b>{r.it.label}</b>
                          {r.it.key === "instructivos" && a.codigoDocumento ? <span className="text-xs text-grafito-medio"> · {a.codigoDocumento}</span> : null}
                          <span className="block text-[11px] text-grafito-medio">
                            En la RIT: {decl ? ETIQUETA_PREP[decl] : "—"}
                            {ant && <> · Última: <b className={ant === "no" ? "text-naranjo-oscuro" : "text-ok"}>{ant === "si" ? "SÍ" : "NO"}</b></>}
                          </span>
                        </span>
                        <span className="flex shrink-0 gap-1">
                          {(["si", "no"] as const).map((v) => (
                            <button
                              key={v}
                              type="button"
                              aria-pressed={m === v}
                              onClick={() => setReqMarcas((s) => ({ ...s, [r.clave]: s[r.clave] === v ? null : v }))}
                              className={`w-12 rounded-md border py-1.5 text-xs font-bold ${m === v ? (v === "si" ? "border-ok bg-ok text-white" : "border-naranjo bg-naranjo text-white") : "border-grafito-linea bg-white text-grafito-medio"}`}
                            >
                              {v === "si" ? "SÍ" : "NO"}
                            </button>
                          ))}
                        </span>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
            {propias.map(({ x }) => (
              <div key={x.id} className={`space-y-2 rounded-lg p-3 ${marcas[x.id] === "no" ? "bg-naranjo-claro" : marcas[x.id] === "si" ? "bg-ok-claro" : "bg-grafito-claro"}`}>
                <p className="text-sm font-bold">
                  {x.rf === RF_NA ? <>Otros tipos de riesgos · <span className="font-normal">{x.riesgo}</span></> : <><span className="text-naranjo-oscuro">{etiquetaRf(x.rf)}</span> {RF_BY_CODE[x.rf]?.name}</>}
                </p>
                <ul className="list-disc space-y-0.5 pl-5 text-sm">
                  {x.controles.map((c, i) => {
                    const t = textoControl(c);
                    return <li key={i}>{t.mitigador && <b className="text-naranjo-oscuro">CCM </b>}{t.texto}</li>;
                  })}
                </ul>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-grafito-medio">
                    ¿Control implementado y verificado en terreno?
                    {ultima?.resultados[x.id] && (
                      <span className={`ml-2 rounded px-1.5 py-0.5 ${ultima.resultados[x.id] === "no" ? "bg-naranjo text-white" : "bg-white text-ok"}`}>
                        Última: {ultima.resultados[x.id] === "si" ? "SÍ" : "NO"}
                      </span>
                    )}
                  </span>
                  <span className="flex gap-1.5">
                    {(["si", "no"] as const).map((v) => (
                      <button
                        key={v}
                        type="button"
                        aria-pressed={marcas[x.id] === v}
                        onClick={() => setMarcas((m) => ({ ...m, [x.id]: m[x.id] === v ? null : v }))}
                        className={`w-14 rounded-md border py-2 text-sm font-bold ${marcas[x.id] === v ? (v === "si" ? "border-ok bg-ok text-white" : "border-naranjo bg-naranjo text-white") : "border-grafito-linea bg-white text-grafito-medio"}`}
                      >
                        {v === "si" ? "SÍ" : "NO"}
                      </button>
                    ))}
                  </span>
                </div>
              </div>
            ))}
          </section>
        );
      })}

      {historial.length > 0 && (
        <section className="card space-y-2">
          <h2 className="section-title">Verificaciones anteriores · {historial.length}</h2>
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

      <section className="card grid gap-3 sm:grid-cols-2">
        <label className="block"><span className="label">Verificado por (nombre y cargo) *</span><input className="input" value={por} maxLength={120} onChange={(e) => setPor(e.target.value)} /></label>
        <label className="block"><span className="label">Observaciones</span><input className="input" value={obs} maxLength={1000} onChange={(e) => setObs(e.target.value)} placeholder="Acciones tomadas si hubo un NO" /></label>
      </section>
      {error && <p className="rounded-lg bg-naranjo-claro px-3 py-2 text-sm font-semibold text-naranjo-oscuro" role="alert">{error}</p>}

      <div className="fixed inset-x-0 bottom-[49px] z-10 border-t border-grafito-linea bg-white/95 backdrop-blur md:bottom-0">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-3 px-4 py-3 sm:px-6">
          <p className="text-xs text-grafito-medio">
            Requisitos {reqs.length - faltanReq}/{reqs.length}{nosReq ? <b className="ml-1 text-naranjo-oscuro">({nosReq} NO)</b> : null} · Controles {filas.length - faltan}/{filas.length}{nos ? <b className="ml-1 text-naranjo-oscuro">({nos} NO)</b> : null}
          </p>
          <button type="button" className="btn-primary" disabled={guardando} onClick={guardar}>{guardando ? "Guardando…" : "Guardar verificación"}</button>
        </div>
      </div>
    </div>
  );
}
