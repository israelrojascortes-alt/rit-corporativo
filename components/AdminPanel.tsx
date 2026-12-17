"use client";

import Link from "next/link";
import { useState } from "react";

type Solicitud = {
  id: number;
  ritId: number;
  solicitante: string;
  motivo: string;
  estado: "pendiente" | "aprobada" | "rechazada";
  creadoEn: string;
  fecha: string;
  area: string;
  supervisor: string;
  eecc: string;
};
type Eliminada = { id: number; fecha: string; area: string; supervisor: string; eecc: string; demo: boolean; eliminadaEn: string | null; motivo: string };
export type EstadoAdmin = {
  panelDemo: boolean;
  reales: number;
  demo: number;
  eliminadas: number;
  solicitudes: Solicitud[];
  eliminadasLista: Eliminada[];
  correoConfigurado: boolean;
  correoAvisos: string;
};

const fechaHora = (iso: string | null) =>
  iso ? new Date(iso).toLocaleString("es-CL", { day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }) : "";

/** Inicio de sesión y herramientas del administrador. */
export function AdminPanel({ inicial, volver }: { inicial: EstadoAdmin | null; volver: string }) {
  const [estado, setEstado] = useState<EstadoAdmin | null>(inicial);
  const [usuario, setUsuario] = useState("");
  const [clave, setClave] = useState("");
  const [confirmar, setConfirmar] = useState("");
  const [ritBorrar, setRitBorrar] = useState("");
  const [motivoBorrar, setMotivoBorrar] = useState("");
  const [ocupado, setOcupado] = useState<string | null>(null);
  const [msg, setMsg] = useState<{ ok: boolean; t: string } | null>(null);

  async function entrar(e: React.FormEvent) {
    e.preventDefault();
    setOcupado("login");
    setMsg(null);
    const r = await fetch("/api/admin/login", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ usuario, clave }) }).catch(() => null);
    const d = await r?.json().catch(() => null);
    setOcupado(null);
    if (!r?.ok) return setMsg({ ok: false, t: d?.error ?? "No se pudo iniciar sesión." });
    // Recarga completa: así el menú muestra las opciones de administrador.
    window.location.href = volver || "/admin";
  }

  async function salir() {
    await fetch("/api/admin/salir", { method: "POST" }).catch(() => {});
    window.location.href = "/";
  }

  async function accion(nombre: string, texto: string, extra: Record<string, string | number> = {}) {
    setOcupado(nombre + (extra.solicitudId ?? extra.ritId ?? ""));
    setMsg(null);
    const r = await fetch("/api/admin/accion", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ accion: nombre, ...extra }) }).catch(() => null);
    const d = await r?.json().catch(() => null);
    setOcupado(null);
    if (r?.status === 401) return window.location.reload();
    if (!r?.ok) return setMsg({ ok: false, t: d?.error ?? "No se pudo completar la acción." });
    setEstado(d);
    setConfirmar("");
    setMsg({ ok: true, t: texto });
  }

  if (!estado)
    return (
      <form onSubmit={entrar} className="card mx-auto max-w-sm space-y-4">
        <p className="text-sm text-grafito-medio">Ingrese con el usuario y la clave de administrador para cambiar las listas, eliminar RIT y los ajustes del piloto. Llenar RIT y ver el panel no requiere clave.</p>
        <label className="block"><span className="label">Usuario</span><input className="input" autoComplete="username" value={usuario} onChange={(e) => setUsuario(e.target.value)} required /></label>
        <label className="block"><span className="label">Clave</span><input className="input" type="password" autoComplete="current-password" value={clave} onChange={(e) => setClave(e.target.value)} required /></label>
        {msg && <p className="text-sm font-semibold text-naranjo-oscuro" role="alert">{msg.t}</p>}
        <button type="submit" className="btn-primary w-full" disabled={ocupado === "login"}>{ocupado === "login" ? "Ingresando…" : "Ingresar"}</button>
      </form>
    );

  const pendientes = estado.solicitudes.filter((s) => s.estado === "pendiente");
  const resueltas = estado.solicitudes.filter((s) => s.estado !== "pendiente").slice(0, 8);

  return (
    <div className="mx-auto max-w-3xl space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-ok-claro p-4 text-sm text-ok">
        <p><b>Sesión de administrador activa</b> en este equipo (dura 12 horas).</p>
        <button type="button" className="btn-ghost" onClick={salir}>Salir del modo administrador</button>
      </div>
      {msg && <p className={`rounded-lg p-3 text-sm font-semibold ${msg.ok ? "bg-ok-claro text-ok" : "bg-naranjo-claro text-naranjo-oscuro"}`} role="status">{msg.t}</p>}

      <section className={`card space-y-3 ${pendientes.length ? "ring-2 ring-naranjo" : ""}`}>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="section-title">Solicitudes de eliminación</h2>
          <span className={`rounded-full px-3 py-1 text-xs font-bold ${pendientes.length ? "bg-naranjo text-white" : "bg-grafito-claro text-grafito-medio"}`}>
            {pendientes.length === 0 ? "Sin pendientes" : pendientes.length === 1 ? "1 por revisar" : `${pendientes.length} por revisar`}
          </span>
        </div>
        <p className="text-sm text-grafito-medio">
          Cuando alguien pide eliminar una RIT, la RIT <b>sigue en el panel</b> hasta que usted apruebe.
          {estado.correoConfigurado ? <> El aviso llega a <b>{estado.correoAvisos}</b>.</> : <> El aviso queda aquí; además la persona puede enviar el correo a <b>{estado.correoAvisos}</b> desde su propio celular con el botón que aparece al solicitar.</>}
        </p>

        {pendientes.length === 0 && <p className="text-sm text-grafito-medio">No hay solicitudes esperando aprobación.</p>}
        <ul className="space-y-3">
          {pendientes.map((s) => (
            <li key={s.id} className="rounded-xl border border-grafito-linea p-3">
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <p className="font-bold">
                  RIT N.º {s.ritId} · {s.fecha} · {s.area}
                  <span className="ml-2 font-normal text-grafito-medio">{s.eecc || "CODELCO"} · {s.supervisor}</span>
                </p>
                <Link href={`/rit/${s.ritId}`} className="text-sm font-semibold text-naranjo-oscuro underline">Ver la RIT →</Link>
              </div>
              <p className="mt-1 text-sm"><b>Solicita:</b> {s.solicitante} · {fechaHora(s.creadoEn)}</p>
              <p className="mt-1 text-sm"><b>Motivo:</b> {s.motivo}</p>
              <div className="mt-3 flex flex-wrap gap-2">
                <button type="button" className="btn bg-naranjo-oscuro text-white hover:bg-black" disabled={!!ocupado} onClick={() => accion("aprobar-solicitud", `RIT N.º ${s.ritId} eliminada: ya no aparece en el panel ni en el Excel.`, { solicitudId: s.id })}>
                  {ocupado === `aprobar-solicitud${s.id}` ? "Eliminando…" : "Aprobar y eliminar"}
                </button>
                <button type="button" className="btn-ghost" disabled={!!ocupado} onClick={() => accion("rechazar-solicitud", `Solicitud de la RIT N.º ${s.ritId} rechazada: la RIT se mantiene.`, { solicitudId: s.id })}>
                  Rechazar
                </button>
              </div>
            </li>
          ))}
        </ul>

        {resueltas.length > 0 && (
          <details className="text-sm">
            <summary className="cursor-pointer font-semibold text-grafito-medio">Últimas solicitudes resueltas ({resueltas.length})</summary>
            <ul className="mt-2 space-y-1">
              {resueltas.map((s) => (
                <li key={s.id} className="text-grafito-medio">
                  <b className={s.estado === "aprobada" ? "text-naranjo-oscuro" : "text-grafito"}>{s.estado === "aprobada" ? "Eliminada" : "Rechazada"}</b>
                  {" · "}RIT N.º {s.ritId} · {s.solicitante} · {s.motivo}
                </li>
              ))}
            </ul>
          </details>
        )}
      </section>

      <section className="card space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="section-title">Eliminar una RIT</h2>
          <span className="rounded-full bg-grafito-claro px-3 py-1 text-xs font-bold text-grafito-medio">{estado.eliminadas === 1 ? "1 eliminada" : `${estado.eliminadas} eliminadas`}</span>
        </div>
        <p className="text-sm text-grafito-medio">
          Escriba el número de la RIT para eliminarla sin esperar solicitud. También puede eliminarla desde la propia RIT, con el botón <b>Eliminar esta RIT</b>. La RIT deja de contar en el panel y en el Excel, y queda abajo por si hay que restaurarla.
        </p>
        <div className="flex flex-wrap items-end gap-2">
          <label className="block"><span className="label">N.º de RIT</span><input className="input w-28 tabular-nums" inputMode="numeric" value={ritBorrar} onChange={(e) => setRitBorrar(e.target.value.replace(/\D/g, ""))} /></label>
          <label className="block flex-1"><span className="label">Motivo</span><input className="input" placeholder="Duplicada, datos equivocados…" value={motivoBorrar} onChange={(e) => setMotivoBorrar(e.target.value)} /></label>
          <button
            type="button"
            className="btn bg-naranjo-oscuro text-white hover:bg-black"
            disabled={!ritBorrar || !!ocupado}
            onClick={() => accion("eliminar-rit", `RIT N.º ${ritBorrar} eliminada.`, { ritId: Number(ritBorrar), motivo: motivoBorrar }).then(() => { setRitBorrar(""); setMotivoBorrar(""); })}
          >
            Eliminar
          </button>
        </div>

        {estado.eliminadasLista.length > 0 && (
          <details className="text-sm" open={estado.eliminadasLista.length <= 3}>
            <summary className="cursor-pointer font-semibold text-grafito-medio">RIT eliminadas ({estado.eliminadasLista.length}) · se pueden restaurar</summary>
            <ul className="mt-2 space-y-2">
              {estado.eliminadasLista.map((r) => (
                <li key={r.id} className="flex flex-wrap items-baseline justify-between gap-2 border-b border-grafito-linea pb-2">
                  <span>
                    <b>N.º {r.id}</b> · {r.fecha} · {r.area} · {r.eecc || "CODELCO"}
                    {r.demo && <span className="ml-1 rounded bg-amber-100 px-1 text-xs font-bold text-amber-900">demostración</span>}
                    <span className="block text-xs text-grafito-medio">{fechaHora(r.eliminadaEn)}{r.motivo ? ` · ${r.motivo}` : ""}</span>
                  </span>
                  <button type="button" className="btn-ghost" disabled={!!ocupado} onClick={() => accion("restaurar-rit", `RIT N.º ${r.id} restaurada: vuelve a aparecer en el panel.`, { ritId: r.id })}>
                    Restaurar
                  </button>
                </li>
              ))}
            </ul>
          </details>
        )}
      </section>

      <section className="card space-y-3">
        <h2 className="section-title">Listas de la RIT</h2>
        <p className="text-sm text-grafito-medio">Gerencias, superintendencias, empresas colaboradoras (EECC) y contratos que se ofrecen al llenar la RIT. También se actualizan subiendo la planilla de dotaciones.</p>
        <Link href="/configuracion" className="btn-dark inline-flex">Configurar listas →</Link>
      </section>

      <section className="card space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="section-title">Panel de demostración</h2>
          <span className={`rounded-full px-3 py-1 text-xs font-bold ${estado.panelDemo ? "bg-ok-claro text-ok" : "bg-grafito-claro text-grafito-medio"}`}>{estado.panelDemo ? "Activo" : "Desactivado"}</span>
        </div>
        <p className="text-sm text-grafito-medio">
          Un panel con {estado.demo || 150} RIT ficticias armadas con las gerencias, empresas y contratos de las listas, para mostrar cómo se verá el seguimiento. Nunca se mezcla con los datos reales. Cuando está activo, en el Panel GSSO aparece el selector <b>Datos reales / Demostración</b>.
        </p>
        <div className="flex flex-wrap gap-2">
          {estado.panelDemo ? (
            <button type="button" className="btn-ghost" disabled={!!ocupado} onClick={() => accion("desactivar-demo", "Panel de demostración desactivado: el Panel GSSO muestra solo datos reales.")}>Desactivar demostración</button>
          ) : (
            <button type="button" className="btn-primary" disabled={!!ocupado} onClick={() => accion("activar-demo", "Panel de demostración activado.")}>{ocupado === "activar-demo" ? "Preparando datos…" : "Activar demostración"}</button>
          )}
          <button type="button" className="btn-ghost" disabled={!!ocupado} onClick={() => accion("regenerar-demo", "Datos de demostración generados de nuevo con las listas actuales.")}>{ocupado === "regenerar-demo" ? "Generando…" : "Regenerar datos ficticios"}</button>
          {estado.panelDemo && <Link href="/panel?vista=demo" className="btn-dark">Ver panel de demostración →</Link>}
        </div>
      </section>

      <section className="card space-y-3">
        <h2 className="section-title">Datos reales</h2>
        <p className="text-sm text-grafito-medio">
          Hay <b>{estado.reales}</b> RIT reales guardadas. Antes de partir el piloto puede borrar las pruebas para que el panel real quede en cero. <b>No se puede deshacer</b> (esto sí borra de verdad) y no afecta la demostración.
        </p>
        <div className="flex flex-wrap items-end gap-2">
          <label className="block"><span className="label">Escriba BORRAR para confirmar</span><input className="input w-40 font-mono uppercase" value={confirmar} onChange={(e) => setConfirmar(e.target.value.toUpperCase())} /></label>
          <button type="button" className="btn bg-naranjo-oscuro text-white hover:bg-black" disabled={confirmar !== "BORRAR" || !!ocupado} onClick={() => accion("borrar-reales", "RIT reales borradas: el panel real quedó en cero.", { confirmacion: confirmar })}>
            Borrar todas las RIT reales
          </button>
        </div>
      </section>
    </div>
  );
}
