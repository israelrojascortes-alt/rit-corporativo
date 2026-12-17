"use client";

import { useCallback, useEffect, useState } from "react";
import { Qr } from "./Qr";
import { formatoRut } from "@/lib/rut";

type Asistente = { id: number; nombre: string; rut: string; lat: number | null; lng: number | null; precision: number | null; creadoEn: string };
type Hoja = { codigo: string; vigente: boolean; cerrada: boolean };

const hora = (iso: string) => new Date(iso).toLocaleTimeString("es-CL", { hour: "2-digit", minute: "2-digit", hourCycle: "h23" });
export const urlFirma = (codigo: string) => `${typeof window !== "undefined" ? window.location.origin : ""}/firmar/${codigo}`;

/**
 * Hoja de asistencia por QR para el supervisor: muestra el código, abre la hoja en el servidor
 * y lista en vivo a quienes van firmando desde su celular.
 */
export function HojaAsistencia({ codigo, rotulo, onCantidad, compacta = false }: { codigo: string; rotulo: string; onCantidad?: (n: number) => void; compacta?: boolean }) {
  const [lista, setLista] = useState<Asistente[]>([]);
  const [hoja, setHoja] = useState<Hoja | null>(null);
  const [grande, setGrande] = useState(false);
  const [sinRed, setSinRed] = useState(false);

  // Abre la hoja (o actualiza el rótulo que ven los trabajadores) cuando cambia la identificación.
  useEffect(() => {
    const t = setTimeout(() => {
      fetch(`/api/asistencia/${codigo}`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ accion: "abrir", rotulo }) })
        .then((r) => r.json())
        .then((d) => d.hoja && setHoja(d.hoja))
        .catch(() => setSinRed(true));
    }, 600);
    return () => clearTimeout(t);
  }, [codigo, rotulo]);

  const refrescar = useCallback(async () => {
    try {
      const d = await (await fetch(`/api/asistencia/${codigo}?firmas=0`, { cache: "no-store" })).json();
      if (d.hoja) setHoja(d.hoja);
      setLista(d.asistentes ?? []);
      setSinRed(false);
    } catch {
      setSinRed(true);
    }
  }, [codigo]);
  useEffect(() => {
    refrescar();
    const id = setInterval(refrescar, 4000);
    return () => clearInterval(id);
  }, [refrescar]);
  useEffect(() => onCantidad?.(lista.length), [lista.length, onCantidad]);

  const quitar = async (a: Asistente) => {
    if (!confirm(`¿Quitar a ${a.nombre} del listado?`)) return;
    await fetch(`/api/asistencia/${codigo}?id=${a.id}`, { method: "DELETE" }).catch(() => {});
    refrescar();
  };
  const cerrar = async (cerrada: boolean) => {
    await fetch(`/api/asistencia/${codigo}`, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ cerrada }) }).catch(() => {});
    refrescar();
  };

  const url = urlFirma(codigo);
  return (
    <div className="space-y-3">
      <div className={`grid gap-4 ${compacta ? "" : "sm:grid-cols-[180px_1fr]"} items-start`}>
        <button type="button" onClick={() => setGrande(true)} className="mx-auto block w-[180px] rounded-xl bg-white p-2 ring-1 ring-grafito-linea" title="Mostrar QR en grande">
          <Qr texto={url} className="h-auto w-full" titulo="QR para firmar asistencia" />
          <span className="mt-1 block text-center font-mono text-lg font-bold tracking-[0.25em] text-naranjo">{codigo}</span>
        </button>
        <div className="space-y-2 text-sm">
          <p>Cada trabajador escanea el QR con la cámara del celular, escribe su <b>nombre y RUT</b> y <b>firma con el dedo</b>. Se registra la hora y la ubicación GPS.</p>
          <p className="text-xs text-grafito-medio">También pueden entrar a <b className="break-all">{url.replace(/^https?:\/\//, "")}</b></p>
          <div className="flex flex-wrap gap-2">
            <button type="button" className="btn-dark" onClick={() => setGrande(true)}>Mostrar QR en grande</button>
            <button
              type="button"
              className="btn-ghost"
              onClick={() => (navigator.share ? navigator.share({ title: "Firmar asistencia RIT", url }).catch(() => {}) : navigator.clipboard?.writeText(url))}
            >
              Compartir enlace
            </button>
            {hoja && (hoja.cerrada ? (
              <button type="button" className="btn-ghost" onClick={() => cerrar(false)}>Reabrir hoja</button>
            ) : (
              <button type="button" className="btn-ghost" onClick={() => cerrar(true)}>Cerrar hoja</button>
            ))}
          </div>
          {hoja && !hoja.vigente && <p className="rounded-lg bg-grafito-claro px-3 py-2 text-xs font-semibold">Hoja cerrada: ya no recibe firmas.</p>}
          {sinRed && <p className="text-xs font-semibold text-naranjo-oscuro">Sin conexión: el listado se actualizará cuando vuelva la señal.</p>}
        </div>
      </div>

      <div className="rounded-lg border border-grafito-linea">
        <p className="flex items-center justify-between border-b border-grafito-linea bg-grafito-claro px-3 py-2 text-sm font-bold">
          <span>Firmaron · {lista.length}</span>
          <span className="flex items-center gap-1.5 text-xs font-normal text-grafito-medio"><span className="h-2 w-2 animate-pulse rounded-full bg-ok" /> se actualiza solo</span>
        </p>
        {lista.length === 0 ? (
          <p className="px-3 py-3 text-sm text-grafito-medio">Aún no firma nadie.</p>
        ) : (
          <ol className="divide-y divide-grafito-linea text-sm">
            {lista.map((a, i) => (
              <li key={a.id} className="flex items-center gap-3 px-3 py-2">
                <span className="w-5 text-right text-xs text-grafito-medio">{i + 1}</span>
                <span className="min-w-0 flex-1">
                  <b className="block truncate">{a.nombre}</b>
                  <span className="text-xs text-grafito-medio">{formatoRut(a.rut)} · {hora(a.creadoEn)} · {a.lat != null ? `📍 ±${Math.round(a.precision ?? 0)} m` : "sin GPS"}</span>
                </span>
                <button type="button" className="text-xs font-semibold text-grafito-medio underline" onClick={() => quitar(a)}>Quitar</button>
              </li>
            ))}
          </ol>
        )}
      </div>

      {grande && (
        <div className="fixed inset-0 z-50 flex flex-col items-center justify-center gap-4 bg-white p-6" role="dialog" aria-modal="true" onClick={() => setGrande(false)}>
          <p className="text-center text-sm font-bold uppercase tracking-[0.16em] text-grafito-medio">Escanee para firmar la asistencia</p>
          <Qr texto={url} className="h-auto w-full max-w-[min(80vw,70vh)]" titulo="QR para firmar asistencia" />
          <p className="font-mono text-4xl font-bold tracking-[0.3em] text-naranjo">{codigo}</p>
          <p className="text-lg font-bold">{lista.length} firma{lista.length === 1 ? "" : "s"}</p>
          <button type="button" className="btn-ghost">Cerrar</button>
        </div>
      )}
    </div>
  );
}
