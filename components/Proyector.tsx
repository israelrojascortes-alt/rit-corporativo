"use client";
/* eslint-disable @next/next/no-img-element */

import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { Cartilla, CARTILLA_ANCHO_PX, type CartillaData } from "./Cartilla";
import { zonaDe, type Rect } from "./CartillaFoco";
import { Qr } from "./Qr";
import { CONDICIONES, normalizaPrep } from "@/lib/validacion";

const arr = <T,>(x: unknown): T[] => (Array.isArray(x) ? (x as T[]) : []);

/** Completa lo que falte para que la cartilla se dibuje aunque el borrador venga incompleto. */
function normalizar(d: Record<string, unknown>): CartillaData {
  const txt = (k: string) => (typeof d[k] === "string" ? (d[k] as string) : "");
  return {
    fecha: txt("fecha"),
    turno: txt("turno"),
    centroTrabajo: txt("centroTrabajo"),
    gerencia: txt("gerencia"),
    superintendencia: txt("superintendencia"),
    area: txt("area"),
    supervisor: txt("supervisor"),
    liderRit: txt("liderRit"),
    diaTurno: typeof d.diaTurno === "number" ? d.diaTurno : 0,
    diasTurno: typeof d.diasTurno === "number" ? d.diasTurno : 0,
    condiciones: Object.fromEntries(CONDICIONES.map((c) => [c.key, normalizaPrep((d.condiciones as Record<string, unknown> | undefined)?.[c.key])])),
    codigoAsistencia: txt("codigoAsistencia"),
    firmaSupervisor: txt("firmaSupervisor"),
    nAsistentes: typeof d.nAsistentes === "number" ? d.nAsistentes : 0,
    eecc: txt("eecc"),
    nContrato: txt("nContrato"),
    nombreContrato: txt("nombreContrato"),
    rfs: arr<string>(d.rfs),
    actividades: arr<Record<string, unknown>>(d.actividades).map((a) => ({
      descripcion: typeof a.descripcion === "string" ? a.descripcion : "",
      codigoDocumento: typeof a.codigoDocumento === "string" ? a.codigoDocumento : "",
      arp: normalizaPrep(a.arp),
      instructivos: normalizaPrep(a.instructivos),
      materiales: normalizaPrep(a.materiales),
      herramientas: normalizaPrep(a.herramientas),
      epp: normalizaPrep(a.epp),
      vehiculos: normalizaPrep(a.vehiculos),
      analisis: arr<Record<string, unknown>>(a.analisis).map((x) => ({
        rf: String(x.rf ?? ""),
        riesgo: String(x.riesgo ?? ""),
        consecuencia: String(x.consecuencia ?? ""),
        controles: arr<string>(x.controles),
        verificado: null,
      })),
    })),
    aportes: arr<{ propuesta: string; responsable: string; fecha: string | null }>(d.aportes),
    reconocimientos: arr<{ quien: string; motivo: string }>(d.reconocimientos),
  };
}

const hace = (iso: string | null, ahora: number) => {
  if (!iso) return "";
  const s = Math.max(0, Math.round((ahora - new Date(iso).getTime()) / 1000));
  if (s < 5) return "recién";
  if (s < 60) return `hace ${s} s`;
  const m = Math.round(s / 60);
  return m < 60 ? `hace ${m} min` : `hace ${Math.round(m / 60)} h`;
};

/**
 * Pantalla de proyección: muestra la cartilla en grande y la actualiza sola mientras
 * se llena desde un celular, marcando en naranjo la parte que se está editando.
 */
export function Proyector({ codigo }: { codigo: string }) {
  const [rit, setRit] = useState<CartillaData | null>(null);
  const [foco, setFoco] = useState("");
  const [estado, setEstado] = useState<"cargando" | "esperando" | "conectado" | "sin-red">("cargando");
  const [actualizado, setActualizado] = useState<string | null>(null);
  const [ahora, setAhora] = useState(() => Date.now());
  const [ajuste, setAjuste] = useState<"hoja" | "ancho">("hoja");
  const version = useRef(0);
  // Enlace que abre el formulario en el celular ya conectado a esta pantalla (se lee con el QR).
  const [enlace, setEnlace] = useState("");
  const [verQr, setVerQr] = useState(false);
  // libre: ningún celular controla la pantalla; práctica: la RIT que se muestra no se guardará.
  const [libre, setLibre] = useState(true);
  const [practica, setPractica] = useState(false);
  useEffect(() => setEnlace(`${window.location.origin}/rit/nueva?vivo=${codigo}`), [codigo]);

  // Consulta el borrador cada ~1 s (más lento si la pestaña no está visible).
  useEffect(() => {
    let activo = true;
    let t: ReturnType<typeof setTimeout>;
    const tick = async () => {
      try {
        const r = await fetch(`/api/vivo/${codigo}?v=${version.current}`, { cache: "no-store" });
        if (r.status === 404) setEstado("esperando");
        else if (r.ok) {
          const d = await r.json();
          setEstado("conectado");
          setActualizado(d.actualizado);
          setLibre(Boolean(d.libre));
          if (!d.sinCambios) {
            setPractica(Boolean(d.datos?._prueba));
            version.current = d.version;
            setRit(normalizar(d.datos ?? {}));
            setFoco(d.foco ?? "");
          }
        } else setEstado("sin-red");
      } catch {
        setEstado("sin-red");
      }
      if (activo) t = setTimeout(tick, document.hidden ? 5000 : 1000);
    };
    tick();
    const reloj = setInterval(() => setAhora(Date.now()), 1000);
    return () => {
      activo = false;
      clearTimeout(t);
      clearInterval(reloj);
    };
  }, [codigo]);

  const caja = useRef<HTMLDivElement>(null);
  const hoja = useRef<HTMLDivElement>(null);
  const [vista, setVista] = useState({ s: 0.5, w: 0, h: 0 });
  const [zona, setZona] = useState<Rect | null>(null);

  useLayoutEffect(() => {
    const medir = () => {
      const c = caja.current;
      const art = hoja.current?.querySelector("article") as HTMLElement | null;
      if (!c || !art) return;
      const W = art.offsetWidth;
      const H = art.offsetHeight;
      const s = ajuste === "hoja" ? Math.min((c.clientWidth - 32) / W, (c.clientHeight - 32) / H) : (c.clientWidth - 32) / W;
      setVista({ s, w: W * s, h: H * s });
      const z = foco ? zonaDe(art, foco) : null;
      setZona(z);
      // En modo "ancho", desplaza la pantalla para que siempre se vea lo que se está editando.
      if (ajuste === "ancho" && z) {
        const y = z.y * s + 16 - c.clientHeight / 2 + (z.h * s) / 2;
        c.scrollTo({ top: Math.max(0, y), behavior: "smooth" });
      }
    };
    medir();
    const ro = new ResizeObserver(medir);
    if (caja.current) ro.observe(caja.current);
    const art = hoja.current?.querySelector("article");
    if (art) ro.observe(art);
    document.fonts?.ready.then(medir).catch(() => {});
    return () => ro.disconnect();
  }, [rit, foco, ajuste]);

  const pantallaCompleta = () => {
    if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
    else document.documentElement.requestFullscreen?.().catch(() => {});
  };

  const punto = estado === "conectado" ? "bg-ok" : estado === "sin-red" ? "bg-naranjo" : "bg-white/50";
  const texto =
    estado === "conectado" && libre ? "Sin celular conectado · la pantalla está libre" : estado === "conectado" ? `En vivo · 1 celular conectado · actualizado ${hace(actualizado, ahora)}` : estado === "sin-red" ? "Sin conexión · reintentando…" : estado === "esperando" ? "Esperando al celular…" : "Conectando…";

  return (
    <div className="flex h-[100dvh] flex-col bg-[#2B2B2B] text-white">
      <header className="flex flex-wrap items-center justify-between gap-3 border-b-4 border-naranjo bg-grafito px-4 py-2">
        <div className="flex items-center gap-3">
          <a href="/vivo" onClick={() => document.fullscreenElement && document.exitFullscreen().catch(() => {})} className="flex items-center gap-1.5 rounded-md bg-white/10 px-3 py-1.5 text-sm font-semibold hover:bg-white/20" title="Volver a la pantalla anterior">
            <span aria-hidden>←</span> Volver
          </a>
          <a href="/" onClick={() => document.fullscreenElement && document.exitFullscreen().catch(() => {})} className="rounded-md bg-white/10 px-3 py-1.5 text-sm font-semibold hover:bg-white/20" title="Ir a la pantalla principal">
            Inicio
          </a>
          <img src="/logos/codelco.png" alt="Codelco" className="h-8 w-auto rounded bg-white p-0.5" />
          <div className="leading-tight">
            <p className="text-[11px] font-bold uppercase tracking-[0.16em] text-white/70">RIT en vivo · Radomiro Tomic</p>
            <p className="text-sm font-bold">
              Código <span className="font-mono tracking-[0.2em] text-naranjo">{codigo}</span>
            </p>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-3 text-sm">
          {enlace && rit && (
            <button type="button" onClick={() => setVerQr(true)} className="flex items-center gap-2 rounded-md bg-white/10 py-1 pl-1 pr-3 font-semibold hover:bg-white/20" title="Mostrar código QR de ingreso">
              <Qr texto={enlace} className="h-10 w-10 rounded-sm" />
              QR de ingreso
            </button>
          )}
          <span className="flex items-center gap-2">
            <span className={`h-2.5 w-2.5 rounded-full ${punto} ${estado === "conectado" ? "animate-pulse" : ""}`} />
            {texto}
          </span>
          <button type="button" className="rounded-md bg-white/10 px-3 py-1.5 font-semibold hover:bg-white/20" onClick={() => setAjuste(ajuste === "hoja" ? "ancho" : "hoja")}>
            {ajuste === "hoja" ? "Ajustar al ancho" : "Ver hoja completa"}
          </button>
          <button type="button" className="rounded-md bg-naranjo px-3 py-1.5 font-semibold hover:bg-naranjo-oscuro" onClick={pantallaCompleta}>
            Pantalla completa
          </button>
        </div>
      </header>

      {rit && (
        <div className={`flex flex-wrap items-center justify-center gap-x-4 gap-y-1 px-4 py-1.5 text-center text-sm font-semibold ${practica ? "bg-amber-400 text-grafito" : "bg-white/10 text-white/85"}`}>
          {practica && <span className="uppercase tracking-[0.14em]">Modo práctica · esta RIT no se guarda</span>}
          <span>{libre ? "Pantalla libre: escanee el QR de ingreso para llenar la próxima RIT" : "Solo una persona puede modificar la RIT en esta pantalla: el celular conectado"}</span>
        </div>
      )}
      <div ref={caja} className={`relative flex-1 ${ajuste === "ancho" ? "overflow-y-auto" : "overflow-hidden"}`}>
        {rit ? (
          <div className="mx-auto my-4" style={{ width: vista.w || undefined, height: vista.h || undefined }}>
            <div ref={hoja} className="relative shadow-2xl" style={{ width: CARTILLA_ANCHO_PX, transform: `scale(${vista.s})`, transformOrigin: "0 0" }}>
              <Cartilla rit={rit} borrador />
              {zona && (
                <div
                  className="pointer-events-none absolute rounded-md bg-naranjo/10 transition-all duration-300 ease-out"
                  style={{ left: zona.x - 4, top: zona.y - 4, width: zona.w + 8, height: zona.h + 8, boxShadow: `0 0 0 ${Math.max(3, 3 / vista.s)}px #E4450D` }}
                />
              )}
            </div>
          </div>
        ) : (
          <div className="flex h-full flex-col items-center justify-center gap-4 px-6 text-center">
            <p className="text-2xl font-bold sm:text-3xl">Escanee el código para llenar la RIT</p>
            {enlace && <Qr texto={enlace} className="h-[min(46vh,420px)] w-[min(46vh,420px)] rounded-xl p-2 shadow-2xl" titulo="Código QR para abrir la RIT en el celular" />}
            <p className="max-w-xl text-white/80">
              Apunte la cámara del celular al código. Se abrirá <b>Nueva RIT</b> conectada a esta pantalla y la cartilla aparecerá aquí mientras se llena.
            </p>
            <p className="max-w-xl rounded-lg border border-naranjo/60 bg-naranjo/15 px-4 py-2 font-semibold text-white">
              Solo una persona puede llenar la RIT en esta pantalla: el primer celular que escanee el código. El resto del equipo la sigue aquí.
            </p>
            <p className="text-sm text-white/60">
              Sin cámara: en el celular toque <b>Proyectar</b> → <b>Usar código</b> e ingrese <span className="font-mono font-bold tracking-[0.2em] text-naranjo">{codigo}</span>
            </p>
          </div>
        )}
      </div>

      {verQr && enlace && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-6" onClick={() => setVerQr(false)} role="dialog" aria-modal="true" aria-label="Código QR de ingreso">
          <div className="flex flex-col items-center gap-4 rounded-2xl bg-white p-6 text-center text-grafito shadow-2xl" onClick={(e) => e.stopPropagation()}>
            <p className="eyebrow">RIT en vivo · código <span className="font-mono text-naranjo">{codigo}</span></p>
            <Qr texto={enlace} className="h-[min(60vh,480px)] w-[min(60vh,480px)]" titulo="Código QR para abrir la RIT en el celular" />
            <p className="max-w-md text-sm text-grafito-medio">Escanee con el celular para abrir la RIT conectada a esta pantalla.</p>
            <p className="max-w-md text-sm font-semibold text-naranjo-oscuro">{libre ? "La pantalla está libre: el próximo celular que escanee la tomará." : "Ya hay un celular conectado: otro celular no podrá modificar hasta que este envíe su RIT o detenga la proyección."}</p>
            <button type="button" className="btn-dark" onClick={() => setVerQr(false)}>Cerrar</button>
          </div>
        </div>
      )}
    </div>
  );
}
