"use client";

import { useEffect, useState } from "react";
import { FirmaPad } from "./FirmaPad";

type Hoja = { codigo: string; creadoEn: string; vigente: boolean; rotulo: string };
type Gps = { lat: number; lng: number; precision: number } | null;

const CLAVE = "rit-asistente";
const hora = (iso: string) => new Date(iso).toLocaleTimeString("es-CL", { hour: "2-digit", minute: "2-digit", hourCycle: "h23" });

/** Página que abre el trabajador al escanear el QR: nombre, RUT, firma y ubicación. */
export function FirmarAsistencia({ codigo }: { codigo: string }) {
  const [hoja, setHoja] = useState<Hoja | null | undefined>(undefined);
  const [nombre, setNombre] = useState("");
  const [rut, setRut] = useState("");
  const [firma, setFirma] = useState("");
  const [gps, setGps] = useState<Gps>(null);
  const [estadoGps, setEstadoGps] = useState<"buscando" | "ok" | "denegado" | "no">("buscando");
  const [error, setError] = useState("");
  const [enviando, setEnviando] = useState(false);
  const [listo, setListo] = useState<{ hora: string; actualizado: boolean } | null>(null);

  useEffect(() => {
    fetch(`/api/asistencia/${codigo}?firmas=0`, { cache: "no-store" })
      .then((r) => r.json())
      .then((d) => setHoja(d.hoja ?? null))
      .catch(() => setHoja(null));
    // El nombre y el RUT se recuerdan en este celular para la próxima RIT.
    try {
      const g = JSON.parse(localStorage.getItem(CLAVE) ?? "{}");
      if (g.nombre) setNombre(g.nombre);
      if (g.rut) setRut(g.rut);
    } catch {}
    if (!navigator.geolocation) return setEstadoGps("no");
    navigator.geolocation.getCurrentPosition(
      (p) => {
        setGps({ lat: p.coords.latitude, lng: p.coords.longitude, precision: Math.round(p.coords.accuracy) });
        setEstadoGps("ok");
      },
      (e) => setEstadoGps(e.code === e.PERMISSION_DENIED ? "denegado" : "no"),
      { enableHighAccuracy: true, timeout: 15000, maximumAge: 60000 },
    );
  }, [codigo]);

  async function enviar() {
    setError("");
    if (nombre.trim().length < 5) return setError("Escriba su nombre y apellido.");
    if (rut.trim().length < 3) return setError("Escriba su RUT.");
    if (!firma) return setError("Firme en el recuadro.");
    setEnviando(true);
    try {
      const r = await fetch(`/api/asistencia/${codigo}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ nombre, rut, firma, lat: gps?.lat ?? null, lng: gps?.lng ?? null, precision: gps?.precision ?? null }),
      });
      const d = await r.json();
      if (!r.ok) return setError(d.error ?? "No se pudo registrar la firma.");
      try { localStorage.setItem(CLAVE, JSON.stringify({ nombre, rut })); } catch {}
      setListo({ hora: hora(new Date().toISOString()), actualizado: d.actualizado });
    } catch {
      setError("Sin conexión. Revise la señal e intente nuevamente.");
    } finally {
      setEnviando(false);
    }
  }

  if (hoja === undefined) return <p className="card text-sm text-grafito-medio">Cargando la hoja de asistencia…</p>;
  if (hoja === null)
    return (
      <div className="card space-y-2">
        <p className="font-bold">No encontramos esta hoja de asistencia ({codigo}).</p>
        <p className="text-sm text-grafito-medio">Pida al supervisor que muestre nuevamente el código QR de la RIT.</p>
      </div>
    );
  if (listo)
    return (
      <div className="card space-y-3 text-center">
        <p className="mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-ok text-3xl text-white">✓</p>
        <p className="text-lg font-bold text-ok">{listo.actualizado ? "Firma actualizada" : "Asistencia registrada"}</p>
        <p className="text-sm">{nombre} · {listo.hora}</p>
        <p className="text-sm text-grafito-medio">Ya aparece en el listado de asistentes de la RIT. Puede cerrar esta página.</p>
      </div>
    );
  if (!hoja.vigente)
    return (
      <div className="card space-y-2">
        <p className="font-bold">Esta hoja de asistencia ya está cerrada.</p>
        <p className="text-sm text-grafito-medio">Si alcanzó a participar en la RIT, avise a su supervisor para que la reabra.</p>
      </div>
    );

  return (
    <div className="space-y-4">
      <section className="rounded-xl bg-grafito p-4 text-white">
        <p className="text-[11px] font-bold uppercase tracking-[0.16em] text-white/70">Listado de asistentes al RIT</p>
        <p className="mt-1 font-semibold">{hoja.rotulo || "Reunión de Inicio de Turno"}</p>
        <p className="mt-1 text-xs text-white/70">Código {hoja.codigo}</p>
      </section>
      <section className="card space-y-3">
        <label className="block">
          <span className="label">Nombre y apellido *</span>
          <input className="input" value={nombre} maxLength={120} autoComplete="name" onChange={(e) => setNombre(e.target.value)} />
        </label>
        <label className="block">
          <span className="label">RUT *</span>
          <input className="input" value={rut} maxLength={14} inputMode="text" placeholder="12.345.678-9" onChange={(e) => setRut(e.target.value)} />
        </label>
        <div>
          <span className="label">Firma *</span>
          <FirmaPad valor={firma} onChange={setFirma} />
        </div>
        <p className={`flex items-center gap-2 rounded-lg px-3 py-2 text-xs ${estadoGps === "ok" ? "bg-ok-claro text-ok" : "bg-grafito-claro text-grafito-medio"}`}>
          <span className={`h-2 w-2 rounded-full ${estadoGps === "ok" ? "bg-ok" : estadoGps === "buscando" ? "animate-pulse bg-grafito-medio" : "bg-naranjo"}`} />
          {estadoGps === "ok" && `Ubicación registrada (±${gps!.precision} m)`}
          {estadoGps === "buscando" && "Buscando ubicación… acepte el permiso si el celular lo pide"}
          {estadoGps === "denegado" && "Sin permiso de ubicación: la firma se registra igual, con la hora"}
          {estadoGps === "no" && "Ubicación no disponible: la firma se registra igual, con la hora"}
        </p>
        {error && <p className="rounded-lg bg-naranjo-claro px-3 py-2 text-sm font-semibold text-naranjo-oscuro" role="alert">{error}</p>}
        <button type="button" className="btn-primary w-full py-3 text-base" disabled={enviando} onClick={enviar}>
          {enviando ? "Registrando…" : "Firmar asistencia"}
        </button>
        <p className="text-center text-xs text-grafito-medio">Al firmar declara que participó en esta Reunión de Inicio de Turno.</p>
      </section>
    </div>
  );
}
