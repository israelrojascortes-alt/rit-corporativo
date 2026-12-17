import Link from "next/link";
import { cookies } from "next/headers";
import { Shell } from "@/components/Shell";
import { COOKIE_ADMIN, esSelloValido } from "@/lib/admin";
import { contarPendientes } from "@/lib/solicitudes";
import { enviadasHoy, estadisticas, listarRits, opcionesFiltro, POR_PAGINA } from "@/lib/rit-repo";
import { filtrosDe, qs } from "@/lib/filtros";
import { RF_BY_CODE, RF_NA, RF_NA_NOMBRE } from "@/lib/rf";
import { GraficoDiario, GraficoSemana } from "@/components/GraficoDiario";
import { GraficoTurno, GraficoPreparacion, GraficoOrigen } from "@/components/GraficoTurno";
import { ListaBarras, type FilaBarra } from "@/components/ListaBarras";
import { SinRit } from "@/components/SinRit";
import { normalizaGerencia, siglaGerencia } from "@/lib/gerencias";
import { GraficoHora } from "@/components/GraficoHora";
import { diaCL, fechaISOCL, horaCL } from "@/lib/fechas";
import { empresasSinRit } from "@/lib/sin-rit";
import { limpiarDemoAntigua } from "@/lib/demo";
import { panelDemoActivo } from "@/lib/ajustes";
import { SoloAdmin } from "@/components/SoloAdmin";

export const dynamic = "force-dynamic";
export const metadata = { title: "Panel GSSO" };

const TOP_EECC = 15;

// El «hoy» del panel es el día en Chile, no el del servidor (que corre en UTC).
const dia = (offset = 0) => diaCL(offset);

export default async function Panel({ searchParams }: { searchParams: Record<string, string | undefined> }) {
  await limpiarDemoAntigua().catch(() => {});
  const demoActivo = await panelDemoActivo();
  const f = filtrosDe(searchParams);
  // La vista de demostración solo existe mientras el administrador la tenga activa.
  if (!demoActivo) f.vista = undefined;
  const esVistaDemo = f.vista === "demo";
  // Sin fechas elegidas el panel parte en los últimos 30 días; el botón «Todo el periodo» quita ese recorte.
  const todoElPeriodo = searchParams.periodo === "todo";
  if (!f.desde && !f.hasta && !todoElPeriodo) { f.desde = dia(-29); f.hasta = dia(0); }
  const pagina = Math.max(1, Number(searchParams.pagina) || 1);
  const [st, lista, op, hoy, sinRit, enviadas] = await Promise.all([
    estadisticas(f),
    listarRits(f, POR_PAGINA, (pagina - 1) * POR_PAGINA),
    opcionesFiltro(esVistaDemo),
    estadisticas({ ...f, desde: dia(0), hasta: dia(0) }),
    empresasSinRit(f).catch(() => []),
    enviadasHoy(f).catch(() => 0),
  ]);
  // estadisticas() cuenta todas las RIT del filtro, sin el tope de la tabla.
  const total = st.rits;
  const paginas = Math.max(1, Math.ceil(total / POR_PAGINA));
  const desdeN = total === 0 ? 0 : (pagina - 1) * POR_PAGINA + 1;
  const hastaN = Math.min(pagina * POR_PAGINA, total);
  const enlace = (p: number) => `/panel?${new URLSearchParams({ ...(todoElPeriodo ? { periodo: "todo" } : {}), ...Object.fromEntries(new URLSearchParams(qs(f))), ...(p > 1 ? { pagina: String(p) } : {}) }).toString()}`;
  const esAdmin = await esSelloValido(cookies().get(COOKIE_ADMIN)?.value);
  const pendientes = esAdmin ? await contarPendientes().catch(() => 0) : 0;
  // «No aplica» no es un RF: se cuenta aparte y no compite en el ranking de RF declarados.
  const rfDeclarados = st.rf.filter((r) => r.rf !== RF_NA);
  const sinRf = st.rf.find((r) => r.rf === RF_NA)?.n ?? 0;
  const maxRf = Math.max(1, ...rfDeclarados.map((r) => r.n));
  // La gerencia va bajo el nombre: deja claro a quién pertenece el contrato o quién contrata a la empresa.
  const conGerencia = (gerencia: string, nGer: number) =>
    !gerencia ? "" : nGer > 1 ? `${gerencia} +${nGer - 1} gerencia${nGer > 2 ? "s" : ""}` : gerencia;
  const filaEmpresa = (e: { eecc: string; n: number; personas: number; gerencia: string; nGer: number }): FilaBarra => ({
    clave: e.eecc,
    titulo: e.eecc,
    sub: conGerencia(e.gerencia, e.nGer),
    n: e.n,
    personas: e.personas,
    href: `/panel?${qs({ ...f, eecc: e.eecc })}`,
    activa: f.eecc === e.eecc,
    color: e.eecc === "CODELCO" ? "#333333" : "#E4450D",
  });
  const filaContrato = (c: { contrato: string; servicio: string; empresa: string; propia: string; n: number; personas: number; gerencia: string; nGer: number }): FilaBarra => ({
    clave: `${c.empresa}·${c.contrato}·${c.propia}`,
    // El personal propio no tiene contrato: se identifica con la sigla de su gerencia.
    titulo: c.propia ? `CODELCO - ${siglaGerencia(c.propia)}` : `${c.contrato} · ${c.empresa}`,
    sub: c.propia ? normalizaGerencia(c.propia) : conGerencia(c.gerencia, c.nGer),
    n: c.n,
    personas: c.personas,
    href: c.propia
      ? `/panel?${qs({ ...f, eecc: c.empresa, gerencia: c.propia })}`
      : `/panel?${qs({ ...f, eecc: c.empresa, q: c.contrato.startsWith("Sin ") ? undefined : c.contrato })}`,
    color: c.empresa === "CODELCO" ? "#333333" : "#E4450D",
  });
  const pctNo = st.actividades ? Math.round((st.noPreparadas / st.actividades) * 100) : 0;

  const kpis = [
    { k: "RIT enviadas hoy", v: enviadas, sub: `${hoy.rits.toLocaleString("es-CL")} con fecha de hoy` },
    { k: "RIT en el período", v: st.rits },
    { k: "Actividades registradas", v: st.actividades },
    { k: "Actividades con requisito NO", v: `${st.noPreparadas}`, sub: `${pctNo}% del total`, alerta: st.noPreparadas > 0 },
    {
      k: "Controles verificados en terreno",
      v: st.verificacion.filas ? `${Math.round(((st.verificacion.si + st.verificacion.no) / st.verificacion.filas) * 100)}%` : "–",
      sub: `${st.verificacion.si.toLocaleString("es-CL")} SÍ · ${st.verificacion.no.toLocaleString("es-CL")} NO · ${st.verificacion.ritsVerificadas.toLocaleString("es-CL")} RIT`,
      alerta: st.verificacion.no > 0,
    },
    { k: "Personas en RIT", v: st.asistentes },
    { k: "EECC con RIT", v: st.eecc },
  ];

  return (
    <Shell
      eyebrow="Gerencia de Seguridad y Salud Ocupacional"
      title={esVistaDemo ? "Panel de seguimiento RIT · Demostración" : "Panel de seguimiento RIT"}
      actions={<div className="flex flex-wrap gap-2"><SoloAdmin><Link href="/configuracion" className="btn bg-white/15 text-white ring-1 ring-white/60 hover:bg-white/25">Configurar listas</Link></SoloAdmin><Link href={`/verificacion?${qs(f)}${todoElPeriodo ? "&periodo=todo" : ""}`} className="btn bg-white/15 text-white ring-1 ring-white/60 hover:bg-white/25">Tablero de verificación</Link><a href={`/api/export?${qs(f)}`} className="btn bg-white text-naranjo hover:bg-naranjo-claro">Exportar Excel</a></div>}
    >
      {pendientes > 0 && (
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-xl bg-naranjo-claro p-4 text-sm font-semibold text-naranjo-oscuro">
          <p>{pendientes === 1 ? "Hay 1 solicitud de eliminación esperando su aprobación." : `Hay ${pendientes} solicitudes de eliminación esperando su aprobación.`}</p>
          <Link href="/admin" className="btn-dark">Revisar solicitudes →</Link>
        </div>
      )}
      {demoActivo && (
        <div className="mb-4 flex flex-wrap items-center gap-3">
          <div className="inline-flex rounded-lg bg-white p-1 ring-1 ring-grafito-linea" role="tablist" aria-label="Datos del panel">
            <Link href="/panel" role="tab" aria-selected={!esVistaDemo} className={`rounded-md px-4 py-2 text-sm font-bold ${!esVistaDemo ? "bg-grafito text-white" : "text-grafito hover:bg-grafito-claro"}`}>Datos reales</Link>
            <Link href="/panel?vista=demo" role="tab" aria-selected={esVistaDemo} className={`rounded-md px-4 py-2 text-sm font-bold ${esVistaDemo ? "bg-amber-400 text-grafito" : "text-grafito hover:bg-grafito-claro"}`}>Demostración</Link>
          </div>
          {esVistaDemo && <p className="text-sm font-semibold text-amber-800">Datos ficticios para mostrar el piloto · no corresponden a RIT reales</p>}
        </div>
      )}
      <form className={`card mb-5 grid ${esVistaDemo ? "ring-2 ring-amber-400" : ""} gap-3 sm:grid-cols-2 lg:grid-cols-[150px_150px_110px_1fr_1fr_1fr_auto]`} method="get">
        {todoElPeriodo && <input type="hidden" name="periodo" value="todo" />}
        {esVistaDemo && <input type="hidden" name="vista" value="demo" />}
        <label><span className="label">Desde</span><input type="date" name="desde" defaultValue={f.desde} className="input" /></label>
        <label><span className="label">Hasta</span><input type="date" name="hasta" defaultValue={f.hasta} className="input" /></label>
        <label><span className="label">Turno</span>
          <select name="turno" defaultValue={f.turno ?? ""} className="input"><option value="">Ambos</option><option value="A">A</option><option value="B">B</option></select>
        </label>
        <label><span className="label">Gerencia</span>
          <select name="gerencia" defaultValue={f.gerencia ?? ""} className="input"><option value="">Todas</option>{op.gerencias.map((g) => <option key={g}>{g}</option>)}</select>
        </label>
        <label><span className="label">EECC</span>
          <select name="eecc" defaultValue={f.eecc ?? ""} className="input"><option value="">Todas</option>{op.eecc.map((g) => <option key={g}>{g}</option>)}</select>
        </label>
        <label><span className="label">Buscar</span><input name="q" defaultValue={f.q} placeholder="Supervisor, área, contrato…" className="input" /></label>
        <div className="flex flex-wrap items-end gap-2">
          <button className="btn-dark">Filtrar</button>
          {/* Sin fechas el panel muestra solo los últimos 30 días; este atajo quita ese recorte. */}
          <Link href={esVistaDemo ? "/panel?vista=demo&periodo=todo" : "/panel?periodo=todo"} className="btn-ghost" aria-current={todoElPeriodo ? "page" : undefined}>
            Todo el periodo
          </Link>
          <Link href={esVistaDemo ? "/panel?vista=demo" : "/panel"} className="btn-ghost">Limpiar</Link>
        </div>
      </form>

      <div className="mb-5 grid grid-cols-2 gap-3 md:grid-cols-4 xl:grid-cols-7">
        {kpis.map((k) => (
          <div key={k.k} className={`card ${k.alerta ? "ring-2 ring-naranjo" : ""}`}>
            <p className="text-xs font-semibold text-grafito-medio">{k.k}</p>
            <p className={`mt-1 text-3xl font-bold ${k.alerta ? "text-naranjo" : "text-grafito"}`}>{k.v}</p>
            {k.sub && <p className="text-xs text-grafito-medio">{k.sub}</p>}
          </div>
        ))}
      </div>

      <div className="mb-5 grid gap-5 lg:grid-cols-[1.6fr_1fr]">
        <section className="card min-w-0">
          <h2 className="section-title mb-1">RIT por día</h2>
          <p className="mb-3 text-xs text-grafito-medio">Una barra por día, con la media del período. Las barras claras están bajo la media.</p>
          <GraficoDiario datos={st.porDia} />
        </section>
        <section className="card">
          <h2 className="section-title mb-1">RIT por día de la semana</h2>
          <p className="mb-3 text-xs text-grafito-medio">Promedio de cada día, de lunes a domingo. Abajo, cuántos días de ese tipo trae el período.</p>
          <GraficoSemana datos={st.porDiaSemana} />
        </section>
      </div>

      <div className="mb-5 grid gap-5 lg:grid-cols-2 xl:grid-cols-3">
        <section className="card">
          <h2 className="section-title mb-1">RIT por turno</h2>
          <p className="mb-3 text-xs text-grafito-medio">Reparto entre el turno A y el turno B en el período</p>
          <GraficoTurno datos={st.porTurno} />
        </section>
        <section className="card">
          <h2 className="section-title mb-1">Personas: Codelco y EECC</h2>
          <p className="mb-3 text-xs text-grafito-medio">Personas que participaron en las RIT, según quién las convoca</p>
          <GraficoOrigen datos={st.porOrigen} />
        </section>
        <section className="card">
          <h2 className="section-title mb-1">Revisión de requisitos</h2>
          <p className="mb-3 text-xs text-grafito-medio">Actividades en que se respondió NO a cada requisito</p>
          <GraficoPreparacion datos={st.preparacion} actividades={st.actividades} />
        </section>
      </div>


      <section className="card mb-5">
        <h2 className="section-title mb-1">Condiciones de los trabajadores y el entorno</h2>
        <p className="mb-3 text-xs text-grafito-medio">RIT que respondieron NO en cada pregunta de la cartilla SIGO-F-076</p>
        <ul className="space-y-1.5">
          {st.condiciones.map((c, k) => {
            const pct = c.respondidas ? (c.no / c.respondidas) * 100 : 0;
            return (
              <li key={c.key} className="grid grid-cols-[minmax(0,1fr)_120px_90px] items-center gap-3 text-sm">
                <span className="truncate" title={c.texto}><b className="text-naranjo-oscuro">{k + 1}.</b> {c.texto}</span>
                <span className="h-3 rounded-sm bg-grafito-claro"><span className="block h-3 rounded-sm bg-naranjo" style={{ width: `${Math.max(pct, c.no ? 3 : 0)}%` }} /></span>
                <span className="text-right tabular-nums"><b>{c.no.toLocaleString("es-CL")}</b> NO <span className="text-xs text-grafito-medio">({pct.toFixed(1)}%)</span></span>
              </li>
            );
          })}
        </ul>
      </section>

      <section className="card mb-5">
        <h2 className="section-title mb-1">RIT por hora de envío</h2>
        <p className="mb-3 text-xs text-grafito-medio">Hora de Chile en que se envió cada RIT, de 00 a 23</p>
        <GraficoHora datos={st.porHora} />
      </section>

      <div className="mb-5 grid gap-5 lg:grid-cols-[1.3fr_1fr]">
        <section className="card">
          <h2 className="section-title mb-1">RF más declarados en el período</h2>
          <p className="mb-3 text-xs text-grafito-medio">N.º de RIT en que se marcó cada riesgo de fatalidad</p>
          {rfDeclarados.length === 0 ? <p className="text-sm text-grafito-medio">Sin datos en el período.</p> : (
            <ul className="space-y-1.5">
              {rfDeclarados.slice(0, 12).map((r) => (
                <li key={r.rf} className="grid grid-cols-[190px_1fr_36px] items-center gap-2 text-sm">
                  <span className="truncate"><b className="text-naranjo-oscuro">{r.rf}</b> {RF_BY_CODE[r.rf]?.name}</span>
                  <span className="h-4 rounded-sm bg-naranjo" style={{ width: `${(r.n / maxRf) * 100}%` }} />
                  <span className="text-right font-semibold tabular-nums">{r.n}</span>
                </li>
              ))}
            </ul>
          )}
          {sinRf > 0 && (
            <p className="mt-3 border-t border-grafito-linea pt-2 text-xs text-grafito-medio">
              <b className="text-grafito">{RF_NA_NOMBRE} (sin RF)</b>: {sinRf.toLocaleString("es-CL")} RIT
            </p>
          )}
        </section>
        <section className="card">
          <h2 className="section-title mb-1">RIT por gerencia</h2>
          <p className="mb-3 text-xs text-grafito-medio">N.º de RIT enviadas en el período</p>
          {st.porGerencia.length === 0 ? <p className="text-sm text-grafito-medio">Sin datos en el período.</p> : (
            <ul className="space-y-1.5">
              {st.porGerencia.map((g) => (
                <li key={g.gerencia} className="grid grid-cols-[minmax(0,220px)_1fr_36px] items-center gap-2 text-sm">
                  <span className="truncate font-semibold">{g.gerencia}</span>
                  <span className="h-4 rounded-sm bg-grafito" style={{ width: `${(g.n / Math.max(1, ...st.porGerencia.map((x) => x.n))) * 100}%` }} />
                  <span className="text-right font-semibold tabular-nums">{g.n}</span>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>

      <section className="card mb-5">
        <div className="mb-3 flex flex-wrap items-baseline justify-between gap-2">
          <div>
            <h2 className="section-title mb-1">RIT por empresa</h2>
            <p className="text-xs text-grafito-medio">Codelco y las empresas colaboradoras (EECC){st.porEecc.length > TOP_EECC ? ` · se muestran las ${TOP_EECC} con más RIT de ${st.porEecc.length}` : ""}</p>
          </div>
          {st.porEecc.length > 0 && <p className="text-xs text-grafito-medio">Toque una barra para filtrar el panel por esa empresa</p>}
        </div>
        <ListaBarras filas={st.porEecc.map(filaEmpresa)} tope={TOP_EECC} rotuloResto="empresas" fem />
      </section>

      <section className="card mb-5">
        <div className="mb-3 flex flex-wrap items-baseline justify-between gap-2">
          <div>
            <h2 className="section-title mb-1">RIT por contrato</h2>
            <p className="text-xs text-grafito-medio">
              N.º de contrato, con su empresa y la gerencia que lo administra{st.porContrato.length > TOP_EECC ? ` · se muestran los ${TOP_EECC} con más RIT de ${st.porContrato.length}` : ""}
            </p>
          </div>
          {st.porContrato.length > 0 && <p className="text-xs text-grafito-medio">Toque una barra para ver las RIT de ese contrato</p>}
        </div>
        <ListaBarras filas={st.porContrato.map(filaContrato)} tope={TOP_EECC} rotuloResto="contratos" />
      </section>

      <section className="card mb-5">
        <h2 className="section-title mb-1">Empresas sin RIT</h2>
        <p className="mb-3 text-xs text-grafito-medio">Empresas con contrato vigente en el catálogo que no registran RIT en el período filtrado</p>
        <SinRit datos={sinRit} />
      </section>

      <section className="card">
        <div className="mb-3 flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
          <h2 className="section-title">RIT enviadas ({total.toLocaleString("es-CL")})</h2>
          {total > 0 && (
            <p className="text-sm text-grafito-medio">
              Mostrando {desdeN.toLocaleString("es-CL")}–{hastaN.toLocaleString("es-CL")}
              {paginas > 1 && <> · página {pagina} de {paginas}</>}
            </p>
          )}
        </div>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[940px] text-left text-sm">
            <thead className="border-b-2 border-grafito text-xs text-grafito-medio">
              <tr><th className="py-2 pr-3">N.º</th><th className="pr-3">Fecha cartilla</th><th className="pr-3">Creado</th><th className="pr-3">Turno</th><th className="pr-3">Gerencia</th><th className="pr-3">EECC / contrato</th><th className="pr-3">Área</th><th className="pr-3">Supervisor</th><th className="pr-3 text-right">Asist.</th><th className="pr-3 text-right">Act.</th><th className="pr-3">RF</th><th className="pr-3">Verificación</th><th></th></tr>
            </thead>
            <tbody>
              {lista.length === 0 && <tr><td colSpan={13} className="py-6 text-center text-grafito-medio">No hay RIT para los filtros seleccionados.</td></tr>}
              {lista.map((r) => (
                <tr key={r.id} className="border-b border-grafito-linea align-top">
                  <td className="py-2 pr-3 font-semibold">{r.id}</td>
                  <td className="whitespace-nowrap pr-3 tabular-nums">{r.fecha}</td>
                  {/* Fecha declarada y fecha de envío van separadas: cuando no coinciden, la cartilla se llenó otro día. */}
                  <td className="whitespace-nowrap pr-3 tabular-nums">
                    <span className={fechaISOCL(r.creadoEn) !== r.fecha ? "font-semibold text-naranjo-oscuro" : ""} title={fechaISOCL(r.creadoEn) !== r.fecha ? "Enviada en una fecha distinta a la declarada en la cartilla" : undefined}>{fechaISOCL(r.creadoEn)}</span>
                    <span className="block text-xs text-grafito-medio">{horaCL(r.creadoEn)}</span>
                  </td>
                  <td className="pr-3 font-semibold">{r.turno}</td>
                  <td className="pr-3">{r.gerencia}</td>
                  <td className="pr-3">{r.eecc || "CODELCO"}{r.nContrato && <span className="block text-xs text-grafito-medio">{r.nContrato}</span>}</td>
                  <td className="pr-3">{r.area}</td>
                  <td className="pr-3">{r.supervisor}</td>
                  <td className="pr-3 text-right tabular-nums">{r.nAsistentes}</td>
                  <td className="pr-3 text-right tabular-nums">{r.actividades}{r.noPreparadas > 0 && <span className="ml-1 rounded bg-naranjo px-1 text-xs font-bold text-white" title="Actividades no preparadas">{r.noPreparadas} NO</span>}</td>
                  <td className="pr-3 text-xs">{r.rfs.map((c) => (c === RF_NA ? "Otros" : c)).join(" · ")}</td>
                  <td className="pr-3">
                    {r.nVerificaciones === 0 ? (
                      <span className="rounded bg-amber-100 px-1.5 py-0.5 text-xs font-bold text-amber-900">Pendiente</span>
                    ) : (
                      <span className={`whitespace-nowrap rounded px-1.5 py-0.5 text-xs font-bold ${r.verNo ? "bg-naranjo-claro text-naranjo-oscuro" : "bg-ok-claro text-ok"}`}>{r.nVerificaciones}× · {r.verNo ? `${r.verNo} NO` : "SÍ"}</span>
                    )}
                  </td>
                  <td className="whitespace-nowrap">
                    <Link href={`/rit/${r.id}`} className="font-semibold text-naranjo-oscuro underline">Ver</Link>
                    <Link href={`/rit/${r.id}/verificar`} className="ml-2 font-semibold text-grafito underline">Verificar</Link>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {paginas > 1 && (
          <nav className="mt-4 flex items-center justify-between gap-3" aria-label="Paginación de RIT">
            {pagina > 1 ? <Link href={enlace(pagina - 1)} className="btn-ghost">← Anteriores</Link> : <span />}
            <span className="text-sm text-grafito-medio">Página {pagina} de {paginas}</span>
            {pagina < paginas ? <Link href={enlace(pagina + 1)} className="btn-ghost">Siguientes →</Link> : <span />}
          </nav>
        )}
      </section>
    </Shell>
  );
}
