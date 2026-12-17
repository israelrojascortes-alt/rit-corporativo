"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { RF, RF_BY_CODE, RF_NA, RF_NA_NOMBRE } from "@/lib/rf";
import { CartillaPreview } from "./CartillaPreview";
import { CartillaPanel } from "./CartillaPanel";
import { CartillaFoco, type Foco } from "./CartillaFoco";
import { Selector } from "./Selector";
import { HojaAsistencia } from "./HojaAsistencia";
import { FirmaPad } from "./FirmaPad";
import { CENTROS_TRABAJO, CENTRO_PILOTO } from "@/lib/centros";
import { gerenciaConocida, normalizaGerencia } from "@/lib/gerencias";
import { CATALOGO_VACIO, CODELCO, esCodelco, resumirServicio, subcontrato, type Catalogo, type ItemCatalogo } from "@/lib/catalogo-tipos";
import { agregarPendiente } from "@/lib/pendientes";
import {
  CONTROL_DE_CATALOGO,
  CONDICIONES,
  condicionesConNo,
  condicionesVacias,
  type CondicionKey,
  MAX_CONTROLES_POR_RIESGO,
  ITEMS_PREPARACION,
  RESPUESTAS_PREP,
  ETIQUETA_PREP,
  normalizaPrep,
  MAX_ACTIVIDADES_POR_TURNO,
  MAX_ANALISIS_POR_ACTIVIDAD,
  noPreparada,
  ritSchema,
  type ActividadInput,
  type AnalisisInput,
  type ItemKey,
  type RespuestaPrep,
  type RitInput,
  type Turno,
} from "@/lib/validacion";

type FormRit = Omit<RitInput, "turno"> & { turno: Turno | "" };
const DRAFT_KEY = "rit-borrador-sigo-f-076";
/** Marca un control del formulario con la zona de la cartilla que modifica (para la vista en vivo enfocada). */
const f = (sel: string, titulo: string) => ({ "data-foco": sel, "data-foco-titulo": titulo });
const enAct = (i: number, c: string) => c.split(",").map((x) => `tr[data-act="${i}"] [data-c~="${x.trim()}"]`).join(", ");
const enAn = (i: number, j: number, c: string) => c.split(",").map((x) => `tr[data-act="${i}"][data-an="${j}"] [data-c~="${x.trim()}"]`).join(", ");

const ALFABETO = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";
const nuevoCodigo = () => Array.from(crypto.getRandomValues(new Uint8Array(6)), (n) => ALFABETO[n % ALFABETO.length]).join("");
const VIVO_KEY = "rit-vivo-codigo";
/** Identificador anónimo de este celular: la pantalla en vivo acepta cambios de un solo celular a la vez. */
const idDispositivo = () => {
  try {
    let id = localStorage.getItem("rit-dispositivo");
    if (!id) {
      id = Array.from(crypto.getRandomValues(new Uint8Array(12)), (n) => (n % 36).toString(36)).join("");
      localStorage.setItem("rit-dispositivo", id);
    }
    return id;
  } catch {
    return "sinalmacenamiento";
  }
};
const soltarPantalla = (codigo: string) => {
  fetch(`/api/vivo/${codigo}?dueno=${idDispositivo()}`, { method: "DELETE", keepalive: true }).catch(() => {});
};

const hoy = () => new Date(Date.now() - new Date().getTimezoneOffset() * 60000).toISOString().slice(0, 10);

const nuevaActividad = (): ActividadInput => ({
  descripcion: "",
  arp: null,
  instructivos: null,
  codigoDocumento: "",
  materiales: null,
  herramientas: null,
  epp: null,
  vehiculos: null,
  analisis: [{ rf: "", riesgo: "", consecuencia: "", controles: [] }],
});

const inicial = (): FormRit => ({
  fecha: hoy(),
  turno: "",
  centroTrabajo: "",
  gerencia: "",
  superintendencia: "",
  area: "",
  supervisor: "",
  liderRit: "",
  diaTurno: 0,
  diasTurno: 0,
  condiciones: condicionesVacias(),
  codigoAsistencia: "",
  firmaSupervisor: "",
  nAsistentes: 0,
  eecc: "",
  nContrato: "",
  nombreContrato: "",
  rfs: [],
  actividades: [nuevaActividad()],
  aportes: [],
  reconocimientos: [],
});

const igual = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();
const unicos = (l: string[]) => Array.from(new Set(l.filter(Boolean))).sort((a, b) => a.localeCompare(b, "es"));
const CODIGO_RE = /^[A-HJ-KMNP-Z2-9]{6}$/;

export default function RitForm({ catalogo = CATALOGO_VACIO }: { catalogo?: Catalogo }) {
  const router = useRouter();
  const [rit, setRit] = useState<FormRit>(inicial);
  const [verPrevia, setVerPrevia] = useState(false);
  const [errores, setErrores] = useState<string[]>([]);
  const [enviando, setEnviando] = useState(false);
  const [cargado, setCargado] = useState(false);
  const [foco, setFoco] = useState<Foco>(null);
  const [enVivo, setEnVivo] = useState(true);
  // Proyección en pantalla grande: el borrador se envía al servidor y la sala lo ve en /vivo/<código>.
  const [codigoVivo, setCodigoVivo] = useState<string | null>(null);
  const [verProyectar, setVerProyectar] = useState(false);
  const [sync, setSync] = useState<"ok" | "enviando" | "error">("ok");
  const [codigoManual, setCodigoManual] = useState("");
  const [guardadaSinRed, setGuardadaSinRed] = useState(false);
  // Pantalla tomada por otro celular: se avisa y este celular sigue sin proyectar.
  const [ocupada, setOcupada] = useState<string | null>(null);
  // Modo práctica: la RIT se valida y se puede proyectar, pero nunca se guarda.
  const [prueba, setPrueba] = useState(false);
  const [pruebaOk, setPruebaOk] = useState(false);
  // Se recuperó lo escrito antes en este equipo: se avisa arriba y se ofrece partir en blanco.
  const [recuperado, setRecuperado] = useState(false);
  const claveBorrador = prueba ? "rit-borrador-prueba" : DRAFT_KEY;

  /** Deja el formulario en blanco y borra el borrador de este equipo. */
  const comenzarEnBlanco = () => {
    try {
      localStorage.removeItem(claveBorrador);
      localStorage.removeItem(DRAFT_KEY);
    } catch {}
    auto.current = {};
    setRit(inicial());
    setPruebaOk(false);
    setRecuperado(false);
    setErrores([]);
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  useEffect(() => {
    // Al escanear el QR de la pantalla se abre /rit/nueva?vivo=CÓDIGO: queda conectado a esa pantalla.
    const url = new URL(window.location.href);
    if (url.searchParams.get("prueba") === "1") setPrueba(true);
    const desdeQr = (url.searchParams.get("vivo") ?? "").toUpperCase();
    if (CODIGO_RE.test(desdeQr)) {
      conectar(desdeQr);
      url.searchParams.delete("vivo");
      window.history.replaceState(null, "", url.pathname + url.search);
      return;
    }
    try { setCodigoVivo(localStorage.getItem(VIVO_KEY)); } catch {}
  }, []);
  const conectar = (c: string) => {
    setOcupada(null);
    setCodigoVivo(c);
    try { localStorage.setItem(VIVO_KEY, c); } catch {}
  };
  const iniciarProyeccion = () => conectar(nuevoCodigo());
  const detenerProyeccion = () => {
    if (codigoVivo) soltarPantalla(codigoVivo);
    setCodigoVivo(null);
    try { localStorage.removeItem(VIVO_KEY); } catch {}
  };

  useEffect(() => {
    try { if (localStorage.getItem("rit-en-vivo") === "0") setEnVivo(false); } catch {}
  }, []);
  const cambiarEnVivo = (v: boolean) => {
    setEnVivo(v);
    try { localStorage.setItem("rit-en-vivo", v ? "1" : "0"); } catch {}
  };
  // El control tocado (o su contenedor más cercano) dice qué parte de la cartilla enfocar.
  const alTocar = (e: React.SyntheticEvent) => {
    const el = (e.target as HTMLElement).closest<HTMLElement>("[data-foco]");
    if (el?.dataset.foco) setFoco({ sel: el.dataset.foco, titulo: el.dataset.focoTitulo ?? "" });
  };

  // Borrador local: si se corta la señal en terreno, no se pierde lo escrito.
  useEffect(() => {
    try {
      const esPrueba = new URL(window.location.href).searchParams.get("prueba") === "1";
      const raw = localStorage.getItem(esPrueba ? "rit-borrador-prueba" : DRAFT_KEY);
      if (raw) {
        const crudo = { ...inicial(), ...JSON.parse(raw) } as FormRit;
        // Borradores de versiones anteriores guardaban true/false en los ítems de preparación.
        const guardado: FormRit = {
          ...crudo,
          condiciones: { ...condicionesVacias(), ...(crudo.condiciones ?? {}) },
          actividades: (crudo.actividades ?? []).map((a) => ({
            ...nuevaActividad(),
            ...a,
            arp: normalizaPrep(a.arp),
            instructivos: normalizaPrep(a.instructivos),
            materiales: normalizaPrep(a.materiales),
            herramientas: normalizaPrep(a.herramientas),
            epp: normalizaPrep(a.epp),
            vehiculos: normalizaPrep(a.vehiculos),
          })),
        };
        setRit(guardado);
        // Se avisa: si no, la próxima persona cree que la RIT nueva viene con datos de otro turno.
        const algoEscrito = !!(guardado.area || guardado.supervisor || guardado.eecc || guardado.gerencia || guardado.actividades.some((a) => a.descripcion));
        if (algoEscrito) setRecuperado(true);
      }
    } catch {}
    setCargado(true);
  }, []);
  useEffect(() => {
    if (!cargado) return;
    try {
      localStorage.setItem(claveBorrador, JSON.stringify(rit));
    } catch {}
  }, [rit, cargado, claveBorrador]);

  // Cada cambio (y el campo tocado) se envía a la pantalla medio segundo después de dejar de escribir.
  useEffect(() => {
    if (!codigoVivo || !cargado) return;
    setSync("enviando");
    const t = setTimeout(async () => {
      try {
        const r = await fetch(`/api/vivo/${codigoVivo}`, { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ datos: { ...rit, _prueba: prueba }, foco: foco?.sel ?? "", dueno: idDispositivo() }) });
        if (r.status === 409) {
          // Otro celular ya controla esta pantalla: se desconecta este y se avisa.
          setOcupada(codigoVivo);
          setCodigoVivo(null);
          try { localStorage.removeItem(VIVO_KEY); } catch {}
          setSync("ok");
          return;
        }
        setSync(r.ok ? "ok" : "error");
      } catch {
        setSync("error");
      }
    }, 500);
    return () => clearTimeout(t);
  }, [rit, foco, codigoVivo, cargado, prueba]);

  const set = <K extends keyof FormRit>(k: K, v: FormRit[K]) => setRit((r) => ({ ...r, [k]: v }));
  const turno = rit.turno || "";

  const updAct = (i: number, patch: Partial<ActividadInput>) =>
    setRit((r) => ({ ...r, actividades: r.actividades.map((a, k) => (k === i ? { ...a, ...patch } : a)) }));
  const updAn = (i: number, j: number, patch: Partial<AnalisisInput>) =>
    setRit((r) => {
      const actividades = r.actividades.map((a, k) =>
        k === i ? { ...a, analisis: a.analisis.map((x, m) => (m === j ? { ...x, ...patch } : x)) } : a,
      );
      // Si se elige un RF en el análisis, se marca automáticamente como RF del turno.
      const rfs = patch.rf && !r.rfs.includes(patch.rf) ? [...r.rfs, patch.rf].sort() : r.rfs;
      return { ...r, actividades, rfs };
    });

  // Listas sugeridas según lo ya elegido (si el filtro deja la lista vacía, se ofrece completa).
  const contratosDe = (eecc: string, ger: string) => {
    const c = catalogo.contratos;
    const ambos = c.filter((x) => (!eecc || igual(x.empresa, eecc)) && (!ger || igual(x.gerencia, ger)));
    if (ambos.length) return ambos;
    const soloEmpresa = eecc ? c.filter((x) => igual(x.empresa, eecc)) : [];
    return soloEmpresa.length ? soloEmpresa : c;
  };
  const listaGerencias = useMemo(() => unicos(catalogo.gerencias.map((g) => g.valor)), [catalogo]);
  /**
   * Aviso de tipeo en la gerencia: el campo es libre, y una letra de más abre una gerencia nueva
   * en el panel. Si lo escrito no es ninguna de las mapeadas ni de las del catálogo, se avisa;
   * si es una sigla o le falta el prefijo, se muestra cómo va a quedar guardada.
   */
  const avisoGerencia = useMemo(() => {
    const v = rit.gerencia.trim();
    if (!v) return null;
    const canon = normalizaGerencia(v);
    const mapeada = gerenciaConocida(v) || listaGerencias.some((g) => normalizaGerencia(g).toLowerCase() === canon.toLowerCase());
    if (!mapeada) return rit.centroTrabajo && !igual(rit.centroTrabajo, CENTRO_PILOTO) ? null : { ok: false, texto: `No reconocemos «${v}». Revise la escritura o elija una gerencia de la lista.` };
    if (canon.toLowerCase() !== v.toLowerCase()) return { ok: true, texto: `Se guardará como «${canon}».` };
    return null;
  }, [rit.gerencia, rit.centroTrabajo, listaGerencias]);
  const listaSup = useMemo(() => {
    const d = catalogo.superintendencias.filter((s) => !rit.gerencia || igual(s.gerencia, rit.gerencia));
    return unicos((d.length ? d : catalogo.superintendencias).map((s) => s.valor));
  }, [catalogo, rit.gerencia]);
  // Todas las EECC acreditadas, siempre. Las de la gerencia elegida salen primero y el resto
  // queda abajo: filtrar de verdad escondía empresas que sí trabajan en la división.
  const listaEecc = useMemo(() => {
    const todas = unicos(catalogo.eecc.map((e) => e.valor)).filter((e) => !esCodelco(e));
    const d = catalogo.contratos.filter((c) => (!rit.gerencia || igual(c.gerencia, rit.gerencia)) && (!rit.superintendencia || igual(c.superintendencia, rit.superintendencia)));
    const dela = rit.gerencia ? unicos(d.map((c) => c.empresa)).filter((e) => !esCodelco(e)) : [];
    if (!dela.length) return [{ valor: CODELCO }, ...todas.map((v) => ({ valor: v }))];
    const resto = todas.filter((e) => !dela.some((x) => igual(x, e)));
    return [
      { valor: CODELCO },
      ...dela.map((v) => ({ valor: v })),
      ...resto.map((v) => ({ valor: v, grupo: "Otras EECC de la división" })),
    ];
  }, [catalogo, rit.gerencia, rit.superintendencia]);
  const listaContratos = useMemo(() => contratosDe(rit.eecc, rit.gerencia), [catalogo, rit.eecc, rit.gerencia]); // eslint-disable-line react-hooks/exhaustive-deps

  // Campos completados automáticamente desde la lista (y con qué valor). Si luego se cambia o borra
  // la empresa o el contrato, solo se limpian los campos que siguen con el valor que se completó solo.
  type CampoAuto = "eecc" | "gerencia" | "superintendencia" | "nContrato" | "nombreContrato";
  const auto = useRef<Partial<Record<CampoAuto, string>>>({});
  const buscarContrato = (v: string) => catalogo.contratos.find((x) => igual(x.valor, v));
  const limpiarAuto = (r: FormRit, campos: CampoAuto[]): FormRit => {
    const n = { ...r };
    for (const k of campos) {
      const v = auto.current[k];
      if (v !== undefined && n[k] === v) n[k] = "";
      delete auto.current[k];
    }
    return n;
  };
  const completar = (r: FormRit, valores: Partial<Record<CampoAuto, string>>, soloVacios: boolean): FormRit => {
    const n = { ...r };
    for (const [k, v] of Object.entries(valores) as [CampoAuto, string][]) {
      if (!v || (soloVacios && n[k] && auto.current[k] !== n[k])) continue;
      if (n[k] !== v) {
        n[k] = v;
        auto.current[k] = v;
      }
    }
    return n;
  };

  /** Al elegir un contrato de la lista se completan empresa, gerencia, superintendencia y servicio. */
  const elegirContrato = (v: string) => {
    let r = limpiarAuto({ ...rit, nContrato: v }, ["eecc", "gerencia", "superintendencia", "nombreContrato"]);
    delete auto.current.nContrato;
    const c = buscarContrato(v);
    if (c) r = completar(r, { eecc: c.empresa, gerencia: c.gerencia, superintendencia: c.superintendencia, nombreContrato: resumirServicio(c.servicio) }, false);
    setRit(r);
  };
  /** Al cambiar o borrar la empresa se quita el contrato que no le corresponde; si tiene un solo contrato, se propone. */
  const elegirEecc = (v: string) => {
    delete auto.current.eecc;
    let r: FormRit = { ...rit, eecc: v };
    const actual = buscarContrato(r.nContrato);
    const contratoAjeno = !!r.nContrato && (auto.current.nContrato === r.nContrato || esCodelco(v) || (!!actual && !igual(actual.empresa, v)));
    if (contratoAjeno || !v.trim()) {
      const eraAuto = auto.current.nContrato === r.nContrato || (!!actual && !igual(actual.empresa, v));
      r = limpiarAuto(r, ["gerencia", "superintendencia", "nombreContrato"]);
      if (eraAuto || esCodelco(v)) {
        if (actual && (igual(r.nombreContrato, actual.servicio) || igual(r.nombreContrato, resumirServicio(actual.servicio)))) r.nombreContrato = "";
        r.nContrato = "";
        delete auto.current.nContrato;
      }
    }
    if (esCodelco(v)) {
      r.nContrato = "";
      r.nombreContrato = "";
    } else if (!r.nContrato && catalogo.eecc.some((e) => igual(e.valor, v))) {
      const propios = catalogo.contratos.filter((c) => igual(c.empresa, v) && (!r.gerencia || igual(c.gerencia, r.gerencia)));
      if (propios.length === 1) {
        const c = propios[0];
        r = completar(r, { nContrato: c.valor }, false);
        r = completar(r, { gerencia: c.gerencia, superintendencia: c.superintendencia, nombreContrato: resumirServicio(c.servicio) }, true);
      }
    }
    setRit(r);
  };
  const limpiarEmpresa = () => {
    auto.current = {};
    setRit((r) => ({ ...r, eecc: "", nContrato: "", nombreContrato: "" }));
  };
  const etiquetaContrato = (c: ItemCatalogo) => {
    const sub = subcontrato(c.valor);
    const madre = sub && buscarContrato(sub.madre);
    return sub ? `${c.empresa} · ${sub.nombre} de ${madre?.empresa || sub.madre}` : `${c.empresa} · ${resumirServicio(c.servicio, 110)}`;
  };
  const esPersonalCodelco = esCodelco(rit.eecc);

  // «Otros tipos de riesgos» convive con los RF: un turno puede tener actividades con y sin RF.
  const toggleRf = (code: string) => {
    if (rit.rfs.includes(code)) return set("rfs", rit.rfs.filter((c) => c !== code));
    set("rfs", [...rit.rfs, code].sort());
  };
  const setCond = (k: CondicionKey, v: RespuestaPrep) => setRit((r) => ({ ...r, condiciones: { ...r.condiciones, [k]: v } }));
  const [firmados, setFirmados] = useState(0);
  const rotuloAsistencia = [rit.area, rit.supervisor && `Sup. ${rit.supervisor}`, rit.eecc, rit.fecha && new Date(rit.fecha + "T12:00:00").toLocaleDateString("es-CL"), rit.turno && `Turno ${rit.turno}`]
    .filter(Boolean)
    .join(" · ");
  const esPiloto = !rit.centroTrabajo || igual(rit.centroTrabajo, CENTRO_PILOTO);

  // Sin señal: la RIT validada se guarda en este equipo y se envía sola cuando vuelve la conexión.
  const guardarSinRed = () => {
    agregarPendiente(rit);
    localStorage.removeItem(DRAFT_KEY);
    auto.current = {};
    setRit(inicial());
    setGuardadaSinRed(true);
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  async function enviar() {
    setErrores([]);
    setGuardadaSinRed(false);
    const valida = ritSchema.safeParse(rit);
    if (!valida.success) {
      setErrores(Array.from(new Set(valida.error.issues.map((i) => i.message))));
      window.scrollTo({ top: 0, behavior: "smooth" });
      return;
    }
    if (prueba) {
      // Práctica: se valida igual que una RIT real, pero no se envía ni se guarda.
      if (codigoVivo) soltarPantalla(codigoVivo);
      setCodigoVivo(null);
      try { localStorage.removeItem(VIVO_KEY); } catch {}
      setPruebaOk(true);
      window.scrollTo({ top: 0, behavior: "smooth" });
      return;
    }
    if (!navigator.onLine) return guardarSinRed();
    setEnviando(true);
    try {
      let res: Response;
      try {
        res = await fetch("/api/rit", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(rit) });
      } catch {
        return guardarSinRed();
      }
      const data = await res.json();
      if (!res.ok) {
        setErrores(data.errores ?? ["No se pudo enviar la RIT."]);
        window.scrollTo({ top: 0, behavior: "smooth" });
        return;
      }
      localStorage.removeItem(DRAFT_KEY);
      // Enviada la RIT, este celular suelta la pantalla (la cartilla queda visible en la sala).
      if (codigoVivo) soltarPantalla(codigoVivo);
      try { localStorage.removeItem(VIVO_KEY); } catch {}
      router.push(`/rit/${data.id}?enviada=1`);
    } catch {
      setErrores(["No se pudo enviar la RIT. Quedó guardada como borrador en este equipo; intente nuevamente."]);
    } finally {
      setEnviando(false);
    }
  }

  const totalNo = rit.actividades.filter(noPreparada).length;

  return (
    <div className="xl:grid xl:grid-cols-[minmax(0,1fr)_minmax(0,0.62fr)] xl:items-start xl:gap-6">
    <div className="space-y-5 pb-24 max-xl:[&_input]:scroll-mt-[36vh] max-xl:[&_textarea]:scroll-mt-[36vh] max-xl:[&_select]:scroll-mt-[36vh]" onFocusCapture={alTocar} onPointerDownCapture={alTocar}>
      {enVivo ? (
        <CartillaFoco rit={rit} foco={foco} onAbrir={() => setVerPrevia(true)} onOcultar={() => cambiarEnVivo(false)} />
      ) : (
        <button type="button" className="sticky top-0 z-20 w-full rounded-b-xl bg-grafito-claro/95 py-2 text-xs font-bold text-naranjo-oscuro backdrop-blur xl:hidden" onClick={() => cambiarEnVivo(true)}>
          Mostrar cartilla en vivo
        </button>
      )}
      {prueba && !pruebaOk && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border-2 border-dashed border-amber-500 bg-amber-50 p-4 text-sm text-amber-900" role="status">
          <div>
            <p className="font-bold">Modo práctica · esta RIT no se guarda</p>
            <p>Llénela para aprender a usar la app (puede proyectarla). Al final se revisa igual que una real, pero no queda registrada.</p>
          </div>
          <a href="/rit/nueva" className="btn-ghost whitespace-nowrap">Salir de la práctica</a>
        </div>
      )}
      {pruebaOk && (
        <div className="space-y-3 rounded-xl border border-ok bg-ok-claro p-4 text-sm text-ok" role="status">
          <p className="text-base font-bold">¡Práctica completa! La RIT estaba bien llenada.</p>
          <p>Como era de práctica, no se guardó ni aparece en el panel.</p>
          <div className="flex flex-wrap gap-2">
            <button type="button" className="btn-ghost" onClick={() => { localStorage.removeItem("rit-borrador-prueba"); auto.current = {}; setRit(inicial()); setPruebaOk(false); }}>Practicar otra vez</button>
            <a href="/rit/nueva" className="btn-primary">Hacer una RIT real</a>
          </div>
        </div>
      )}
      {recuperado && !prueba && (
        <div className="rounded-xl border border-grafito-linea bg-grafito-claro p-4 text-sm text-grafito" role="status">
          <p className="font-bold">Esta RIT trae lo que se escribió antes en este equipo.</p>
          <p>Se guarda sola para no perder nada si se corta la señal. Si va a llenar una RIT distinta, comience en blanco.</p>
          <div className="mt-3 flex flex-wrap gap-2">
            <button type="button" className="btn-dark" onClick={comenzarEnBlanco}>Comenzar una RIT en blanco</button>
            <button type="button" className="btn-ghost" onClick={() => setRecuperado(false)}>Seguir con esta</button>
          </div>
        </div>
      )}
      {ocupada && (
        <div className="rounded-xl border border-naranjo bg-naranjo-claro p-4 text-sm text-naranjo-oscuro" role="alert">
          <p className="font-bold">La pantalla {ocupada} ya está conectada a otro celular.</p>
          <p>Solo una persona puede llenar la RIT en cada pantalla. Puede seguir llenando la suya en este celular; no se mostrará en el proyector.</p>
          <button type="button" className="mt-2 text-xs font-semibold underline" onClick={() => setOcupada(null)}>Entendido</button>
        </div>
      )}
      {guardadaSinRed && (
        <div className="rounded-xl border border-ok bg-ok-claro p-4 text-sm text-ok" role="status">
          <p className="font-bold">RIT guardada en este equipo (sin conexión).</p>
          <p>Se enviará automáticamente cuando vuelva la señal; no cierre sesión ni borre los datos del navegador. Ya puede llenar una nueva RIT.</p>
        </div>
      )}
      {errores.length > 0 && (
        <div className="rounded-xl border border-naranjo bg-naranjo-claro p-4 text-sm text-naranjo-oscuro" role="alert">
          <p className="mb-1 font-bold">Revise lo siguiente antes de enviar:</p>
          <ul className="list-disc pl-5">{errores.map((e, i) => <li key={i}>{e}</li>)}</ul>
        </div>
      )}

      {/* 1 · Identificación */}
      <section className="card space-y-4" {...f('[data-k~="centroTrabajo"], [data-k~="nombreContrato"]', "Identificación")}>
        <h2 className="section-title">1 · Identificación</h2>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <Campo label="Fecha" foco={f('[data-k~="fecha"]', "Fecha")}><input type="date" className="input" value={rit.fecha} onChange={(e) => set("fecha", e.target.value)} /></Campo>
          <div {...f('[data-c="banda"]', "Turno")}>
            <span className="label">Turno *</span>
            <div className="grid grid-cols-2 gap-2" role="radiogroup" aria-label="Turno">
              {(["A", "B"] as Turno[]).map((t) => (
                <button
                  key={t}
                  type="button"
                  role="radio"
                  aria-checked={rit.turno === t}
                  onClick={() => set("turno", t)}
                  className={`rounded-lg border py-2.5 text-[15px] font-bold transition ${rit.turno === t ? "border-naranjo bg-naranjo text-white" : "border-grafito-linea bg-white text-grafito hover:bg-grafito-claro"}`}
                >
                  Turno {t}
                </button>
              ))}
            </div>
          </div>
          <Campo label="Centro de trabajo *" foco={f('[data-k~="centroTrabajo"]', "Centro de trabajo")}>
            <Selector valor={rit.centroTrabajo} onChange={(v) => set("centroTrabajo", v)} opciones={CENTROS_TRABAJO.map((v) => ({ valor: v }))} placeholder="División o centro de trabajo" />
          </Campo>
          <Campo label="Gerencia *" foco={f('[data-k~="gerencia"]', "Gerencia")}>
            {/* El aviso va sobre el campo: la lista desplegable tapa lo que queda debajo. */}
            {avisoGerencia && (
              <span className={`mb-1 block text-xs font-semibold ${avisoGerencia.ok ? "text-grafito-medio" : "text-naranjo-oscuro"}`}>
                {avisoGerencia.ok ? "" : "⚠ "}{avisoGerencia.texto}
              </span>
            )}
            <Selector valor={rit.gerencia} onChange={(v) => set("gerencia", v)} opciones={listaGerencias.map((v) => ({ valor: v }))} placeholder="Elija o escriba" />
          </Campo>
          <Campo label="Superintendencia / Dirección" foco={f('[data-k~="superintendencia"]', "Superintendencia / Dirección")}><Selector valor={rit.superintendencia} onChange={(v) => set("superintendencia", v)} opciones={listaSup.map((v) => ({ valor: v }))} placeholder="Elija o escriba" /></Campo>
          <Campo label="Área / Frente de trabajo *" className="sm:col-span-2" foco={f('[data-k~="area"]', "Área / Frente de trabajo")}><input className="input" maxLength={160} value={rit.area} onChange={(e) => set("area", e.target.value)} /></Campo>
          <Campo label="Nombre supervisor o líder de cuadrilla *" foco={f('[data-k~="supervisor"]', "Supervisor o líder de cuadrilla")}><input className="input" maxLength={120} value={rit.supervisor} onChange={(e) => set("supervisor", e.target.value)} autoComplete="name" /></Campo>
          <Campo label="Nombre trabajador que dirige la RIT *" foco={f('[data-k~="liderRit"]', "Trabajador que dirige la RIT")}>
            <input className="input" maxLength={120} value={rit.liderRit} onChange={(e) => set("liderRit", e.target.value)} />
            {rit.supervisor && !rit.liderRit && (
              <button type="button" className="mt-1 text-xs font-semibold text-naranjo-oscuro underline" onClick={() => set("liderRit", rit.supervisor)}>La dirige el supervisor</button>
            )}
          </Campo>
          <Campo label="Día de turno *" foco={f('[data-k~="diaTurno"]', "Día de turno")}>
            <div className="flex items-center gap-2 text-sm">
              <span>Día</span>
              <input type="number" inputMode="numeric" min={1} max={31} className="input w-16 text-center" value={rit.diaTurno || ""} onChange={(e) => set("diaTurno", Number(e.target.value))} />
              <span>de</span>
              <input type="number" inputMode="numeric" min={1} max={31} className="input w-16 text-center" value={rit.diasTurno || ""} onChange={(e) => set("diasTurno", Number(e.target.value))} />
              <span className="whitespace-nowrap">días</span>
            </div>
          </Campo>
          <Campo label="N.º de asistentes *" foco={f('[data-k~="nAsistentes"]', "N.º de asistentes")}>
            <input type="number" inputMode="numeric" min={1} className="input" value={rit.nAsistentes || ""} onChange={(e) => set("nAsistentes", Number(e.target.value))} />
            {rit.codigoAsistencia && firmados > 0 && firmados !== rit.nAsistentes && (
              <button type="button" className="mt-1 text-xs font-semibold text-naranjo-oscuro underline" onClick={() => set("nAsistentes", firmados)}>Usar los {firmados} que firmaron por QR</button>
            )}
          </Campo>
          <Campo label="Empresa" foco={f('[data-k~="eecc"]', "Empresa")}>
            <div className="flex gap-2">
              <div className="min-w-0 flex-1">
                <Selector valor={rit.eecc} onChange={elegirEecc} opciones={listaEecc} placeholder="EECC o CODELCO · elija o escriba" />
              </div>
              {(rit.eecc || rit.nContrato) && (
                <button type="button" onClick={limpiarEmpresa} className="shrink-0 rounded-lg border border-grafito-linea px-3 text-sm font-semibold text-grafito hover:bg-grafito-claro" title="Borrar empresa, contrato y servicio">
                  Borrar
                </button>
              )}
            </div>
          </Campo>
          <Campo label="N.º de contrato / subcontrato (SC · SE)" foco={f('[data-k~="nContrato"]', "N.º de contrato")}>
            <Selector
              valor={esPersonalCodelco ? "" : rit.nContrato}
              onChange={elegirContrato}
              opciones={listaContratos.map((c) => ({ valor: c.valor, etiqueta: etiquetaContrato(c) }))}
              disabled={esPersonalCodelco}
              placeholder={esPersonalCodelco ? "No aplica · personal Codelco" : "Elija o escriba"}
            />
          </Campo>
          <Campo label="Servicio del contrato" className="sm:col-span-2" foco={f('[data-k~="nombreContrato"]', "Servicio del contrato")}><input className="input disabled:bg-grafito-claro" maxLength={200} value={rit.nombreContrato} onChange={(e) => set("nombreContrato", e.target.value)} disabled={esPersonalCodelco} placeholder={esPersonalCodelco ? "No aplica" : "Se completa al elegir el contrato"} /></Campo>
        </div>
        <p className="text-xs text-grafito-medio">
          {esPiloto
            ? "Gerencia, superintendencia, empresa y contrato muestran sugerencias de la división piloto; al elegir el contrato o subcontrato (SC/SE) se completan los demás datos. Para personal propio elija CODELCO. Si no encuentra la suya, escríbala."
            : "Escriba la gerencia, superintendencia, empresa y contrato de su centro de trabajo. Para personal propio elija CODELCO."}
        </p>
      </section>

      {/* 2 · Condiciones de los trabajadores y el entorno */}
      <section className="card space-y-3" {...f('[data-z="cond"]', "Condiciones de los trabajadores y el entorno")}>
        <h2 className="section-title">2 · Condiciones de los trabajadores y el entorno</h2>
        <div className="space-y-2">
          {CONDICIONES.map((c, k) => (
            <div key={c.key} {...f(`[data-cond="${c.key}"]`, `Condición ${k + 1}`)}>
              <SiNo label={`${k + 1}. ${c.texto}`} value={rit.condiciones[c.key]} conNa={c.na} onChange={(v) => setCond(c.key, v)} />
            </div>
          ))}
        </div>
        {condicionesConNo(rit.condiciones) > 0 && (
          <p className="rounded-lg bg-naranjo-claro px-3 py-2 text-sm font-semibold text-naranjo-oscuro">
            Hay condiciones marcadas NO: resuélvalas con la cuadrilla antes de iniciar el trabajo.
          </p>
        )}
      </section>

      {/* 2 · RF del turno */}
      <section className="card space-y-3" {...f('[data-z="rf"]', "Riesgos de fatalidad del turno")}>
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h2 className="section-title">3 · Riesgos de fatalidad presentes en el turno</h2>
          <span className="text-xs text-grafito-medio">{rit.rfs.length} marcados</span>
        </div>
        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
          {RF.map((r) => {
            const on = rit.rfs.includes(r.code);
            return (
              <button
                key={r.code}
                type="button"
                {...f(`[data-rf="${r.code}"]`, `${r.code} · ${r.name}`)}
                onClick={() => toggleRf(r.code)}
                aria-pressed={on}
                className={`flex items-center gap-3 rounded-lg border px-3 py-2.5 text-left text-sm transition ${on ? "border-naranjo bg-naranjo-claro" : "border-grafito-linea bg-white hover:bg-grafito-claro"}`}
              >
                <span className={`flex h-5 w-5 shrink-0 items-center justify-center rounded border-2 text-[11px] font-bold ${on ? "border-naranjo bg-naranjo text-white" : "border-grafito"}`}>{on ? "✓" : ""}</span>
                <span className="w-11 shrink-0 font-bold text-naranjo-oscuro">{r.code}</span>
                <span>{r.name}</span>
              </button>
            );
          })}
        </div>
        {/* Turnos sin ningún RF presente: excluyente con los de arriba */}
        <button
          type="button"
          {...f(`[data-rf="${RF_NA}"]`, RF_NA_NOMBRE)}
          onClick={() => toggleRf(RF_NA)}
          aria-pressed={rit.rfs.includes(RF_NA)}
          className={`flex w-full items-center gap-3 rounded-lg border px-3 py-2.5 text-left text-sm transition ${rit.rfs.includes(RF_NA) ? "border-grafito bg-grafito-claro" : "border-grafito-linea bg-white hover:bg-grafito-claro"}`}
        >
          <span className={`flex h-5 w-5 shrink-0 items-center justify-center rounded border-2 text-[11px] font-bold ${rit.rfs.includes(RF_NA) ? "border-grafito bg-grafito text-white" : "border-grafito"}`}>{rit.rfs.includes(RF_NA) ? "✓" : ""}</span>
          <span className="w-11 shrink-0 font-bold text-grafito">Otros</span>
          <span>{RF_NA_NOMBRE} <span className="text-grafito-medio">(actividades sin RF: se indican sus riesgos generales y controles)</span></span>
        </button>
      </section>

      {/* 3 · Actividades */}
      <section className="card space-y-4">
        <h2 className="section-title">4 · Actividades · Revisión de requisitos y análisis de riesgos</h2>
        <p className="text-sm text-grafito-medio">
          {rit.turno ? <>Turno <b>{rit.turno}</b> · {rit.actividades.length} de {MAX_ACTIVIDADES_POR_TURNO} actividades</> : "Elija el turno en la sección 1."}
        </p>

        {rit.actividades.length === 0 && <p className="text-sm text-grafito-medio">Sin actividades registradas.</p>}

        {rit.actividades.map((a, i) => (
          <div key={i} className="space-y-3 rounded-xl border border-grafito-linea p-3 sm:p-4" {...f(enAct(i, "desc, prep"), `Actividad ${turno}${i + 1}`)}>
            <div className="flex items-center justify-between">
              <span className="text-sm font-bold text-naranjo-oscuro">Actividad {turno}{i + 1}</span>
              <button type="button" className="text-xs font-semibold text-grafito-medio underline" onClick={() => set("actividades", rit.actividades.filter((_, k) => k !== i))}>
                Quitar
              </button>
            </div>
            <textarea {...f(enAct(i, "desc"), `Actividad ${turno}${i + 1} · descripción`)} maxLength={1000} className="input min-h-[64px]" placeholder="Describa la actividad (igual que en la ART)" value={a.descripcion} onChange={(e) => updAct(i, { descripcion: e.target.value })} />

            <p className="eyebrow">Revisión de requisitos</p>
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              {ITEMS_PREPARACION.map((it) => (
                <div key={it.key} className={it.key === "instructivos" ? "space-y-1.5" : ""}>
                  <SiNo label={it.label} value={a[it.key]} conNa={it.na} onChange={(v) => updAct(i, { [it.key]: v } as Partial<Record<ItemKey, RespuestaPrep>>)} />
                  {it.key === "instructivos" && (
                    <label className="flex items-center gap-2 rounded-lg border border-grafito-linea px-3 py-1.5">
                      <span className="shrink-0 text-sm font-medium">Código documento:</span>
                      <input className="w-full min-w-0 border-0 bg-transparent py-1 text-[15px] outline-none" maxLength={80} placeholder="ej. PRO-MIN-045" value={a.codigoDocumento} onChange={(e) => updAct(i, { codigoDocumento: e.target.value })} />
                    </label>
                  )}
                </div>
              ))}
            </div>
            {noPreparada(a) && (
              <p className="rounded-lg bg-naranjo-claro px-3 py-2 text-sm font-semibold text-naranjo-oscuro">
                No están dadas las condiciones: no inicie esta actividad hasta resolver los ítems marcados NO.
              </p>
            )}

            <div className="space-y-3">
              <p className="eyebrow">Análisis de riesgos de fatalidad y controles críticos</p>
              {a.analisis.map((an, j) => {
                const rf = RF_BY_CODE[an.rf];
                return (
                  <div key={j} className="space-y-2 rounded-lg bg-grafito-claro p-3" {...f(enAn(i, j, "rf, riesgo"), `Actividad ${turno}${i + 1} · riesgo ${j + 1}`)}>
                    <div className="grid gap-2">
                      <select
                        className="input"
                        value={an.rf}
                        onChange={(e) => {
                          const code = e.target.value;
                          const ev = RF_BY_CODE[code]?.evento ?? "";
                          updAn(i, j, { rf: code, controles: [], riesgo: an.riesgo && an.rf === code ? an.riesgo : ev });
                        }}
                      >
                        <option value="">Nombre del RF…</option>
                        <option value={RF_NA}>{RF_NA_NOMBRE} (sin RF)</option>
                        {RF.map((r) => (
                          <option key={r.code} value={r.code}>{r.code} · {r.name}</option>
                        ))}
                      </select>
                      {an.rf === RF_NA && (
                        <input className="input" maxLength={1000} placeholder="Riesgo general de la actividad (ej. golpes, caídas al mismo nivel, exposición a polvo)" value={an.riesgo} onChange={(e) => updAn(i, j, { riesgo: e.target.value })} />
                      )}
                    </div>
                    <fieldset {...f(enAn(i, j, "ctrl"), `Actividad ${turno}${i + 1} · controles críticos ${j + 1}`)}>
                      <legend className="label">{an.rf === RF_NA ? "Controles del riesgo (en palabras del trabajador)" : "Controles críticos (CCP), mitigadores (CCM) y otros controles"}</legend>
                      {rf && (
                        <div className="grid gap-1.5">
                          {rf.controles.map((c) => {
                            const code = `${rf.code}-${c.code}`;
                            const on = an.controles.includes(code);
                            return (
                              <label key={code} className={`flex cursor-pointer items-start gap-2 rounded-md px-2 py-1.5 text-sm ${on ? "bg-white" : ""}`}>
                                <input
                                  type="checkbox"
                                  className="mt-0.5 h-4 w-4 accent-naranjo"
                                  checked={on}
                                  onChange={() => updAn(i, j, { controles: on ? an.controles.filter((x) => x !== code) : [...an.controles, code] })}
                                />
                                <span>
                                  <b className={c.code.startsWith("CCP") ? "text-grafito" : "text-naranjo-oscuro"}>{c.code}</b> {c.text}
                                </span>
                              </label>
                            );
                          })}
                        </div>
                      )}
                      <ControlesPropios valores={an.controles} onChange={(v) => updAn(i, j, { controles: v })} />
                    </fieldset>
                    {an.rf && <p className="text-xs text-grafito-medio">«Control implementado y verificado en terreno» se marca después, en la verificación de la RIT.</p>}
                    {a.analisis.length > 1 && (
                      <button type="button" className="text-xs font-semibold text-grafito-medio underline" onClick={() => updAct(i, { analisis: a.analisis.filter((_, m) => m !== j) })}>
                        Quitar fila de análisis
                      </button>
                    )}
                  </div>
                );
              })}
              {a.analisis.length < MAX_ANALISIS_POR_ACTIVIDAD && (
                <button type="button" className="btn-ghost w-full sm:w-auto" onClick={() => updAct(i, { analisis: [...a.analisis, { rf: "", riesgo: "", consecuencia: "", controles: [] }] })}>
                  + Agregar riesgo a esta actividad
                </button>
              )}
            </div>
          </div>
        ))}

        {rit.actividades.length < MAX_ACTIVIDADES_POR_TURNO && (
          <button type="button" className="btn-dark w-full" {...f(enAct(rit.actividades.length, "desc, prep"), `Actividad ${turno}${rit.actividades.length + 1}`)} onClick={() => set("actividades", [...rit.actividades, nuevaActividad()])}>
            + Agregar actividad{rit.turno ? ` al turno ${rit.turno}` : ""}
          </button>
        )}
      </section>

      {/* 4 · Aportes y reconocimientos */}
      <section className="card space-y-4" {...f('[data-z="aportes"], [data-z="recon"]', "Aportes y reconocimientos")}>
        <h2 className="section-title">5 · Mejoras a la gestión de riesgos <span className="text-sm font-normal italic text-grafito-medio">(a lo menos el último día del turno)</span></h2>
        {rit.aportes.map((ap, k) => (
          <div key={k} className="grid gap-2 rounded-lg bg-grafito-claro p-3 sm:grid-cols-[1fr_200px_160px_auto]" {...f(`[data-z="aportes"] tr[data-i="${k}"]`, `Aporte ${k + 1}`)}>
            <input className="input" maxLength={1000} placeholder="Propuesta" value={ap.propuesta} onChange={(e) => set("aportes", rit.aportes.map((x, m) => (m === k ? { ...x, propuesta: e.target.value } : x)))} />
            <input className="input" maxLength={120} placeholder="Responsable" value={ap.responsable} onChange={(e) => set("aportes", rit.aportes.map((x, m) => (m === k ? { ...x, responsable: e.target.value } : x)))} />
            <input type="date" className="input" value={ap.fecha} onChange={(e) => set("aportes", rit.aportes.map((x, m) => (m === k ? { ...x, fecha: e.target.value } : x)))} />
            <button type="button" className="text-xs font-semibold text-grafito-medio underline" onClick={() => set("aportes", rit.aportes.filter((_, m) => m !== k))}>Quitar</button>
          </div>
        ))}
        <button type="button" className="btn-ghost" onClick={() => set("aportes", [...rit.aportes, { propuesta: "", responsable: rit.supervisor, fecha: "" }])}>+ Agregar mejora</button>

        <h2 className="section-title pt-2">6 · Reconocimientos <span className="text-sm font-normal italic text-grafito-medio">(a lo menos el último día del turno)</span></h2>
        {rit.reconocimientos.map((rc, k) => (
          <div key={k} className="grid gap-2 rounded-lg bg-grafito-claro p-3 sm:grid-cols-[220px_1fr_auto]" {...f(`[data-z="recon"] tr[data-i="${k}"]`, `Reconocimiento ${k + 1}`)}>
            <input className="input" maxLength={120} placeholder="Quién" value={rc.quien} onChange={(e) => set("reconocimientos", rit.reconocimientos.map((x, m) => (m === k ? { ...x, quien: e.target.value } : x)))} />
            <input className="input" maxLength={1000} placeholder="Motivo" value={rc.motivo} onChange={(e) => set("reconocimientos", rit.reconocimientos.map((x, m) => (m === k ? { ...x, motivo: e.target.value } : x)))} />
            <button type="button" className="text-xs font-semibold text-grafito-medio underline" onClick={() => set("reconocimientos", rit.reconocimientos.filter((_, m) => m !== k))}>Quitar</button>
          </div>
        ))}
        <button type="button" className="btn-ghost" {...f('[data-z="recon"]', "Reconocimientos")} onClick={() => set("reconocimientos", [...rit.reconocimientos, { quien: "", motivo: "" }])}>+ Agregar reconocimiento</button>
      </section>

      {/* 7 · Listado de asistentes */}
      <section id="asistentes" className="card scroll-mt-4 space-y-4" {...f('[data-z="asistentes"]', "Listado de asistentes al RIT")}>
        <h2 className="section-title">7 · Listado de asistentes al RIT</h2>
        {rit.codigoAsistencia ? (
          <HojaAsistencia codigo={rit.codigoAsistencia} rotulo={rotuloAsistencia} onCantidad={setFirmados} />
        ) : (
          <div className="space-y-3 rounded-xl border-2 border-dashed border-naranjo/50 bg-naranjo-claro/40 p-4">
            <p className="text-sm">En vez de pasar la hoja de papel, muestre un <b>código QR</b>: cada trabajador firma desde su celular con nombre, RUT, firma, hora y ubicación, y el listado se llena solo.</p>
            <button type="button" className="btn-primary" onClick={() => set("codigoAsistencia", nuevoCodigo())}>Iniciar asistencia con QR</button>
          </div>
        )}
        <div className="grid gap-3 sm:grid-cols-[1fr_1fr] sm:items-start" {...f('[data-k~="firmaSupervisor"]', "Firma del supervisor")}>
          <div>
            <span className="label">Firma del supervisor o líder de cuadrilla</span>
            <p className="text-sm font-semibold">{rit.supervisor || "—"}</p>
          </div>
          <FirmaPad valor={rit.firmaSupervisor} onChange={(v) => set("firmaSupervisor", v)} alto={140} etiqueta="Firma del supervisor" />
        </div>
      </section>

      {/* Barra de envío */}
      <div className="fixed inset-x-0 bottom-[49px] z-10 border-t border-grafito-linea bg-white/95 backdrop-blur md:bottom-0">
        <div className="mx-auto flex max-w-[1680px] items-center justify-end gap-3 px-4 py-3 sm:justify-between sm:px-6">
          <p className="hidden text-xs text-grafito-medio sm:block">
            {rit.turno ? `Turno ${rit.turno} · ` : ""}{rit.actividades.length} actividad{rit.actividades.length === 1 ? "" : "es"} · {rit.rfs.length} RF
            {totalNo > 0 && <b className="ml-1 text-naranjo-oscuro">· {totalNo} no preparada{totalNo > 1 ? "s" : ""}</b>}
            <span className="hidden sm:inline"> · borrador guardado en este equipo</span>
          </p>
          <div className="flex gap-2">
            <button type="button" className={`btn-ghost whitespace-nowrap ${codigoVivo ? "border-naranjo text-naranjo-oscuro" : ""}`} onClick={() => setVerProyectar(true)}>
              {codigoVivo ? (<><span className={`mr-1.5 inline-block h-2 w-2 rounded-full ${sync === "error" ? "bg-naranjo" : "animate-pulse bg-ok"}`} />{codigoVivo}</>) : "Proyectar"}
            </button>
            <button type="button" className="btn-ghost hidden whitespace-nowrap sm:inline-flex xl:hidden" onClick={() => setVerPrevia(true)}>Ver cartilla</button>
            <button type="button" className="btn-ghost whitespace-nowrap" onClick={() => { if (confirm("¿Borrar todo y comenzar una RIT nueva?")) comenzarEnBlanco(); }}>
              Limpiar
            </button>
            <button type="button" className="btn-primary whitespace-nowrap" disabled={enviando} onClick={enviar}>{enviando ? "Enviando…" : prueba ? "Revisar práctica" : "Enviar RIT"}</button>
          </div>
        </div>
      </div>
    </div>

      {/* Vista previa en vivo: columna fija en pantallas grandes, acercada al campo que se está llenando */}
      <aside className="sticky top-4 hidden xl:block">
        <CartillaPanel rit={rit} foco={foco} onAbrir={() => setVerPrevia(true)} />
      </aside>

      {/* Proyectar en pantalla grande */}
      {verProyectar && (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/50 sm:items-center" role="dialog" aria-modal="true" aria-label="Proyectar en pantalla" onClick={() => setVerProyectar(false)}>
          <div className="w-full max-w-md space-y-4 rounded-t-2xl bg-white p-5 sm:rounded-2xl" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="eyebrow">Pantalla de la sala</p>
                <h2 className="text-lg font-bold">Proyectar la cartilla en vivo</h2>
              </div>
              <button type="button" className="text-sm font-semibold underline" onClick={() => setVerProyectar(false)}>Cerrar</button>
            </div>
            {codigoVivo ? (
              <>
                <p className="text-sm text-grafito-medio">En el computador del proyector o la TV, abra esta dirección. La cartilla se verá en grande y cambiará a medida que usted escribe.</p>
                <div className="rounded-xl bg-grafito-claro p-4 text-center">
                  <p className="break-all font-semibold text-grafito">{typeof window !== "undefined" ? window.location.host : ""}/vivo</p>
                  <p className="mt-2 text-xs font-bold uppercase tracking-[0.16em] text-grafito-medio">Código</p>
                  <p className="font-mono text-4xl font-bold tracking-[0.3em] text-naranjo">{codigoVivo}</p>
                </div>
                <p className="rounded-lg bg-grafito-claro px-3 py-2 text-xs text-grafito-medio">Mientras proyecta, solo este celular puede modificar la cartilla en esa pantalla. Al enviar la RIT o detener la proyección, la pantalla queda libre.</p>
                <p className="flex items-center gap-2 text-sm">
                  <span className={`h-2.5 w-2.5 rounded-full ${sync === "error" ? "bg-naranjo" : "animate-pulse bg-ok"}`} />
                  {sync === "error" ? "No se pudo enviar el último cambio; se reintentará con el próximo." : sync === "enviando" ? "Enviando cambios…" : "Proyectando: los cambios se ven en la pantalla."}
                </p>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    className="btn-dark"
                    onClick={() => {
                      const url = `${window.location.origin}/vivo/${codigoVivo}`;
                      if (navigator.share) navigator.share({ title: "RIT en vivo", url }).catch(() => {});
                      else navigator.clipboard?.writeText(url).catch(() => {});
                    }}
                  >
                    Compartir enlace
                  </button>
                  <button type="button" className="btn-ghost" onClick={detenerProyeccion}>Detener proyección</button>
                </div>
              </>
            ) : (
              <>
                <p className="text-sm text-grafito-medio">Muestre la cartilla en el proyector o la TV de la sala mientras la llena desde este celular, como una presentación en línea.</p>
                <p className="text-sm text-grafito-medio">Lo más simple: en la pantalla abra <b>{typeof window !== "undefined" ? window.location.host : ""}/vivo</b>, toque <b>Iniciar proyección</b> y escanee el QR con este celular.</p>
                <form
                  className="flex gap-2"
                  onSubmit={(e) => {
                    e.preventDefault();
                    const c = codigoManual.toUpperCase().replace(/[^A-Z0-9]/g, "");
                    if (CODIGO_RE.test(c)) { conectar(c); setCodigoManual(""); }
                  }}
                >
                  <input className="input text-center font-mono font-bold uppercase tracking-[0.25em]" placeholder="Usar código" maxLength={6} value={codigoManual} onChange={(e) => setCodigoManual(e.target.value)} aria-label="Código que muestra la pantalla" />
                  <button type="submit" className="btn-dark whitespace-nowrap" disabled={!CODIGO_RE.test(codigoManual.toUpperCase())}>Conectar</button>
                </form>
                <button type="button" className="btn-ghost w-full" onClick={iniciarProyeccion}>O crear un código desde este celular</button>
              </>
            )}
          </div>
        </div>
      )}

      {/* Vista previa en celular y tablet: pantalla completa con desplazamiento */}
      {verPrevia && (
        <div className="fixed inset-0 z-40 flex flex-col bg-grafito-claro" role="dialog" aria-modal="true" aria-label="Vista previa de la cartilla">
          <div className="flex items-center justify-between bg-white px-4 py-3">
            <p className="font-bold">Vista previa de la cartilla</p>
            <button type="button" className="btn-dark" onClick={() => setVerPrevia(false)}>Cerrar</button>
          </div>
          <p className="bg-white px-4 pb-2 text-xs text-grafito-medio xl:hidden">Deslice para recorrer la hoja completa.</p>
          <div className="flex-1 overflow-auto p-3">
            <div className="w-[1100px] xl:mx-auto xl:w-full xl:max-w-[1600px]">
              <CartillaPreview rit={rit} />
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function Campo({ label, className = "", foco, children }: { label: string; className?: string; foco?: Record<string, string>; children: React.ReactNode }) {
  return (
    <label className={`block ${className}`} {...foco}>
      <span className="label">{label}</span>
      {children}
    </label>
  );
}

/**
 * Controles que el supervisor agrega en terreno, fuera del catálogo del RF.
 * Se guardan en la misma lista que los del catálogo: lo que no tiene forma de código (RF01-CCP2) es texto libre.
 */
function ControlesPropios({ valores, onChange }: { valores: string[]; onChange: (v: string[]) => void }) {
  const [texto, setTexto] = useState("");
  const propios = valores.filter((c) => !CONTROL_DE_CATALOGO.test(c));
  const lleno = valores.length >= MAX_CONTROLES_POR_RIESGO;
  const agregar = () => {
    const v = texto.trim();
    if (!v || lleno || valores.includes(v)) return;
    onChange([...valores, v]);
    setTexto("");
  };
  return (
    <div className="mt-2 space-y-1.5">
      {propios.length > 0 && (
        <ul className="flex flex-wrap gap-1.5">
          {propios.map((c) => (
            <li key={c} className="inline-flex max-w-full items-start gap-1.5 rounded-md bg-white px-2 py-1 text-sm ring-1 ring-grafito-linea">
              <span className="min-w-0 break-words">{c}</span>
              <button type="button" aria-label={`Quitar control ${c}`} className="shrink-0 font-bold text-grafito-medio hover:text-naranjo-oscuro" onClick={() => onChange(valores.filter((x) => x !== c))}>
                ×
              </button>
            </li>
          ))}
        </ul>
      )}
      <div className="flex gap-2">
        <input
          className="input"
          maxLength={200}
          placeholder={lleno ? "Máximo de controles alcanzado" : "Agregar un control propio de terreno"}
          value={texto}
          disabled={lleno}
          onChange={(e) => setTexto(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              e.preventDefault();
              agregar();
            }
          }}
        />
        <button type="button" className="btn-ghost shrink-0" onClick={agregar} disabled={!texto.trim() || lleno}>
          Agregar
        </button>
      </div>
    </div>
  );
}

function SiNo({ label, value, onChange, conNa = true }: { label: string; value: RespuestaPrep; onChange: (v: RespuestaPrep) => void; conNa?: boolean }) {
  const colores: Record<string, string> = {
    si: "bg-ok text-white border-ok",
    no: "bg-naranjo text-white border-naranjo",
    na: "bg-grafito text-white border-grafito",
  };
  const opt = (v: Exclude<RespuestaPrep, null>) => {
    const on = value === v;
    return (
      <button key={v} type="button" aria-pressed={on} onClick={() => onChange(on ? null : v)} className={`w-12 rounded-md border py-1.5 text-sm font-bold transition ${on ? colores[v] : "border-grafito-linea bg-white text-grafito-medio"}`}>
        {ETIQUETA_PREP[v]}
      </button>
    );
  };
  return (
    <div className="flex items-center justify-between gap-2 rounded-lg border border-grafito-linea px-3 py-2">
      <span className="text-sm font-medium">{label}</span>
      <span className="flex shrink-0 gap-1.5">{RESPUESTAS_PREP.filter((v) => conNa || v !== "na").map(opt)}</span>
    </div>
  );
}
