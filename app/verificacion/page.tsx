import Link from "next/link";
import { Shell } from "@/components/Shell";
import { estadisticasVerificacion, listarRits, opcionesFiltro, POR_PAGINA } from "@/lib/rit-repo";
import { filtrosDe, qs } from "@/lib/filtros";
import { fechaHoraCL, diaCL } from "@/lib/fechas";
import { panelDemoActivo } from "@/lib/ajustes";
import { RF_BY_CODE, RF_NA, RF_NA_NOMBRE } from "@/lib/rf";

export const dynamic = "force-dynamic";
export const metadata = { title: "Tablero de verificación · RIT" };

const num = (n: number) => n.toLocaleString("es-CL");
const pct = (a: number, b: number) => (b ? Math.round((a / b) * 100) : 0);
/** Semáforo de cobertura: verde ≥ 80 %, amarillo 50–79 %, rojo < 50 %. */
const color = (p: number) => (p >= 80 ? "#2E7D32" : p >= 50 ? "#F2A900" : "#C62828");

function Cobertura({ filas, tope = 12, enlace }: { filas: { clave: string; rits: number; ver: number }[]; tope?: number; enlace: (clave: string) => string }) {
  if (!filas.length) return <p className="text-sm text-grafito-medio">Sin RIT en el período.</p>;
  return (
    <ul className="space-y-1.5">
      {filas.slice(0, tope).map((g) => {
        const p = pct(g.ver, g.rits);
        return (
          <li key={g.clave}>
            <Link href={enlace(g.clave)} className="grid grid-cols-[minmax(0,1fr)_110px_92px] items-center gap-2 rounded px-1 py-0.5 text-sm hover:bg-grafito-claro">
              <span className="truncate" title={g.clave}>{g.clave || "—"}</span>
              <span className="h-3 rounded-sm bg-grafito-claro"><span className="block h-3 rounded-sm" style={{ width: `${Math.max(p, g.ver ? 3 : 0)}%`, background: color(p) }} /></span>
              <span className="text-right tabular-nums"><b>{p}%</b> <span className="text-xs text-grafito-medio">{g.ver}/{g.rits}</span></span>
            </Link>
          </li>
        );
      })}
      {filas.length > tope && <li className="px-1 text-xs text-grafito-medio">… y {filas.length - tope} más</li>}
    </ul>
  );
}

export default async function TableroVerificacion({ searchParams }: { searchParams: Record<string, string | undefined> }) {
  const demoActivo = await panelDemoActivo();
  const f = filtrosDe(searchParams);
  if (!demoActivo) f.vista = undefined;
  const esDemo = f.vista === "demo";
  const todoElPeriodo = searchParams.periodo === "todo";
  if (!f.desde && !f.hasta && !todoElPeriodo) { f.desde = diaCL(-29); f.hasta = diaCL(0); }
  const estado = searchParams.estado === "pendientes" || searchParams.estado === "verificadas" ? searchParams.estado : "";
  const [st, lista, op] = await Promise.all([estadisticasVerificacion(f), listarRits(f, POR_PAGINA, 0), opcionesFiltro(esDemo)]);
  const filtradas = lista.filter((r) => (estado === "pendientes" ? !r.nVerificaciones : estado === "verificadas" ? r.nVerificaciones > 0 : true));
  const pendientes = st.rits - st.ritsVerificadas;
  const cob = pct(st.ritsVerificadas, st.rits);
  const controles = st.si + st.no;
  const base = { ...Object.fromEntries(new URLSearchParams(qs(f))), ...(todoElPeriodo ? { periodo: "todo" } : {}) };
  const url = (extra: Record<string, string | undefined>) => `/verificacion?${new URLSearchParams(Object.entries({ ...base, ...extra }).filter(([, v]) => v) as [string, string][]).toString()}`;
  const maxDia = Math.max(1, ...st.porDia.map((d) => d.n));
  const rfs = st.porRf.filter((r) => r.si + r.no > 0);

  const kpis = [
    { k: "RIT en el período", v: num(st.rits) },
    { k: "RIT verificadas", v: `${cob}%`, sub: `${num(st.ritsVerificadas)} de ${num(st.rits)}`, c: color(cob) },
    { k: "Pendientes de verificar", v: num(pendientes), alerta: pendientes > 0, href: url({ estado: "pendientes" }) },
    { k: "Verificaciones realizadas", v: num(st.verificaciones), sub: `${num(st.multiples)} RIT verificadas más de una vez` },
    { k: "Requisitos en terreno", v: `${pct(st.reqSi, st.reqSi + st.reqNo)}%`, sub: `${num(st.reqSi)} SÍ · ${num(st.reqNo)} NO`, c: color(pct(st.reqSi, st.reqSi + st.reqNo)) },
    { k: "Controles implementados", v: `${pct(st.si, controles)}%`, sub: `${num(st.si)} SÍ de ${num(controles)} revisados`, c: color(pct(st.si, controles)) },
    { k: "Controles en NO", v: num(st.no), alerta: st.no > 0, sub: `${num(st.verificadores)} verificador${st.verificadores === 1 ? "" : "es"}` },
  ];

  return (
    <Shell
      eyebrow="Control implementado y verificado en terreno"
      title={esDemo ? "Tablero de verificación · Demostración" : "Tablero de verificación"}
      actions={<Link href={`/panel?${qs(f)}${todoElPeriodo ? "&periodo=todo" : ""}`} className="btn bg-white text-naranjo hover:bg-naranjo-claro">Ver en Panel GSSO</Link>}
    >
      {demoActivo && (
        <div className="mb-4 flex flex-wrap items-center gap-3">
          <div className="inline-flex rounded-lg bg-white p-1 ring-1 ring-grafito-linea" role="tablist" aria-label="Datos">
            <Link href="/verificacion" role="tab" aria-selected={!esDemo} className={`rounded-md px-4 py-2 text-sm font-bold ${!esDemo ? "bg-grafito text-white" : "text-grafito hover:bg-grafito-claro"}`}>Datos reales</Link>
            <Link href="/verificacion?vista=demo" role="tab" aria-selected={esDemo} className={`rounded-md px-4 py-2 text-sm font-bold ${esDemo ? "bg-amber-400 text-grafito" : "text-grafito hover:bg-grafito-claro"}`}>Demostración</Link>
          </div>
          {esDemo && <p className="text-sm font-semibold text-amber-800">RIT ficticias para mostrar la verificación en terreno</p>}
        </div>
      )}

      <form className={`card mb-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-4 ${esDemo ? "ring-2 ring-amber-400" : ""}`} method="get">
        {todoElPeriodo && <input type="hidden" name="periodo" value="todo" />}
        {esDemo && <input type="hidden" name="vista" value="demo" />}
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
        <label><span className="label">Área, supervisor o contrato</span><input name="q" defaultValue={f.q} className="input" placeholder="Buscar" /></label>
        <label><span className="label">Estado</span>
          <select name="estado" defaultValue={estado} className="input"><option value="">Todas</option><option value="pendientes">Pendientes</option><option value="verificadas">Verificadas</option></select>
        </label>
        <div className="flex items-end gap-2">
          <button className="btn-dark">Filtrar</button>
          <Link href={esDemo ? "/verificacion?vista=demo&periodo=todo" : "/verificacion?periodo=todo"} className="btn-ghost whitespace-nowrap">Todo el período</Link>
        </div>
      </form>

      <div className="mb-5 grid grid-cols-2 gap-3 md:grid-cols-4 xl:grid-cols-7">
        {kpis.map((k) => {
          const cuerpo = (
            <>
              <p className="text-xs font-semibold text-grafito-medio">{k.k}</p>
              <p className="mt-1 text-3xl font-bold" style={{ color: k.c ?? (k.alerta ? "#E4450D" : undefined) }}>{k.v}</p>
              {k.sub && <p className="text-xs text-grafito-medio">{k.sub}</p>}
            </>
          );
          return k.href ? (
            <Link key={k.k} href={k.href} className={`card hover:shadow-md ${k.alerta ? "ring-2 ring-naranjo" : ""}`}>{cuerpo}</Link>
          ) : (
            <div key={k.k} className={`card ${k.alerta ? "ring-2 ring-naranjo" : ""}`}>{cuerpo}</div>
          );
        })}
      </div>
      <p className="-mt-3 mb-5 flex flex-wrap gap-4 text-xs text-grafito-medio">
        <span><span className="mr-1 inline-block h-2.5 w-2.5 rounded-sm" style={{ background: "#2E7D32" }} />≥ 80 %</span>
        <span><span className="mr-1 inline-block h-2.5 w-2.5 rounded-sm" style={{ background: "#F2A900" }} />50–79 %</span>
        <span><span className="mr-1 inline-block h-2.5 w-2.5 rounded-sm" style={{ background: "#C62828" }} />&lt; 50 %</span>
      </p>

      <div className="mb-5 grid gap-5 lg:grid-cols-2">
        <section className="card">
          <h2 className="section-title mb-1">Cobertura por gerencia</h2>
          <p className="mb-3 text-xs text-grafito-medio">RIT con al menos una verificación en terreno · toque una gerencia para filtrar</p>
          <Cobertura filas={st.porGerencia} enlace={(g) => url({ gerencia: g })} />
        </section>
        <section className="card">
          <h2 className="section-title mb-1">Cobertura por empresa</h2>
          <p className="mb-3 text-xs text-grafito-medio">Codelco y empresas colaboradoras (EECC) · toque una empresa para filtrar</p>
          <Cobertura filas={st.porEecc} tope={15} enlace={(e) => url({ eecc: e })} />
        </section>
      </div>

      <section className="card mb-5">
        <h2 className="section-title mb-1">Requisitos de las actividades en terreno</h2>
        <p className="mb-3 text-xs text-grafito-medio">Revisión en terreno de los requisitos declarados en la RIT: presentes (SÍ) y no presentes (NO)</p>
        {st.reqSi + st.reqNo === 0 ? <p className="text-sm text-grafito-medio">Aún no hay requisitos verificados.</p> : (
          <ul className="grid gap-x-8 gap-y-1.5 md:grid-cols-2">
            {st.porRequisito.map((r) => {
              const t = r.si + r.no;
              const p = pct(r.si, t);
              return (
                <li key={r.item} className="grid grid-cols-[minmax(0,180px)_1fr_120px] items-center gap-2 text-sm">
                  <span className="truncate font-semibold">{r.item}</span>
                  <span className="flex h-3 overflow-hidden rounded-sm bg-grafito-claro">
                    {t > 0 && <><span style={{ width: `${(r.si / t) * 100}%`, background: "#2E7D32" }} /><span style={{ width: `${(r.no / t) * 100}%`, background: "#C62828" }} /></>}
                  </span>
                  <span className="text-right tabular-nums text-xs"><b style={{ color: color(p) }}>{t ? `${p}%` : "–"}</b> · <b className="text-[#C62828]">{r.no}</b> NO</span>
                </li>
              );
            })}
          </ul>
        )}
      </section>

      <div className="mb-5 grid gap-5 lg:grid-cols-[1.2fr_1fr]">
        <section className="card">
          <h2 className="section-title mb-1">Resultado por riesgo de fatalidad</h2>
          <p className="mb-3 text-xs text-grafito-medio">Controles revisados en terreno: implementados (SÍ) y no implementados (NO)</p>
          {rfs.length === 0 ? <p className="text-sm text-grafito-medio">Aún no hay controles verificados.</p> : (
            <ul className="space-y-1.5">
              {rfs.map((r) => {
                const t = r.si + r.no;
                return (
                  <li key={r.rf} className="grid grid-cols-[minmax(0,210px)_1fr_86px] items-center gap-2 text-sm">
                    <span className="truncate">{r.rf === RF_NA ? <b>{RF_NA_NOMBRE}</b> : <><b className="text-naranjo-oscuro">{r.rf}</b> {RF_BY_CODE[r.rf]?.name}</>}</span>
                    <span className="flex h-3 overflow-hidden rounded-sm bg-grafito-claro">
                      <span style={{ width: `${(r.si / t) * 100}%`, background: "#2E7D32" }} />
                      <span style={{ width: `${(r.no / t) * 100}%`, background: "#C62828" }} />
                    </span>
                    <span className="text-right tabular-nums text-xs"><b className="text-ok">{r.si}</b> SÍ · <b className="text-[#C62828]">{r.no}</b> NO</span>
                  </li>
                );
              })}
            </ul>
          )}
        </section>
        <section className="card">
          <h2 className="section-title mb-1">Verificaciones por día</h2>
          <p className="mb-3 text-xs text-grafito-medio">Verificaciones registradas cada día (hora de Chile)</p>
          {st.porDia.length === 0 ? <p className="text-sm text-grafito-medio">Sin verificaciones en el período.</p> : (
            <div className="flex h-40 items-end gap-1">
              {st.porDia.map((d) => (
                <div key={d.fecha} className="flex flex-1 flex-col items-center justify-end gap-1" title={`${d.fecha}: ${d.n}`}>
                  <span className="text-[10px] font-semibold tabular-nums">{d.n}</span>
                  <span className="w-full rounded-t-sm bg-naranjo" style={{ height: `${(d.n / maxDia) * 110}px` }} />
                  <span className="text-[9px] text-grafito-medio">{d.fecha.slice(8)}</span>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>

      <section className="card mb-5">
        <h2 className="section-title mb-3">Últimas verificaciones</h2>
        {st.ultimas.length === 0 ? <p className="text-sm text-grafito-medio">Aún no hay verificaciones en el período.</p> : (
          <ul className="divide-y divide-grafito-linea text-sm">
            {st.ultimas.slice(0, 10).map((v) => (
              <li key={v.id}>
                <Link href={`/rit/${v.ritId}`} className="flex flex-wrap items-center justify-between gap-2 py-2 hover:bg-grafito-claro">
                  <span><b>RIT N.º {v.ritId}</b> · {v.area} · {v.empresa} <span className="text-grafito-medio">· {fechaHoraCL(v.creadoEn)} · {v.por}</span></span>
                  <span className={`rounded px-2 py-0.5 text-xs font-bold ${v.no ? "bg-naranjo-claro text-naranjo-oscuro" : "bg-ok-claro text-ok"}`}>{v.si} SÍ · {v.no} NO</span>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="card">
        <div className="mb-3 flex flex-wrap items-baseline justify-between gap-2">
          <h2 className="section-title">RIT del período · {num(filtradas.length)}</h2>
          <p className="text-xs text-grafito-medio">Una RIT se puede verificar más de una vez: cada verificación queda en su historial.</p>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[860px] text-left text-sm">
            <thead className="border-b-2 border-grafito text-xs text-grafito-medio">
              <tr><th className="py-2 pr-3">N.º</th><th className="pr-3">Fecha</th><th className="pr-3">Turno</th><th className="pr-3">Gerencia</th><th className="pr-3">Empresa</th><th className="pr-3">Área</th><th className="pr-3">Supervisor</th><th className="pr-3">Verificación</th><th></th></tr>
            </thead>
            <tbody>
              {filtradas.length === 0 && <tr><td colSpan={9} className="py-6 text-center text-grafito-medio">No hay RIT para los filtros seleccionados.</td></tr>}
              {filtradas.map((r) => (
                <tr key={r.id} className="border-b border-grafito-linea align-middle">
                  <td className="py-2 pr-3 font-semibold"><Link href={`/rit/${r.id}`} className="underline">{r.id}</Link></td>
                  <td className="whitespace-nowrap pr-3 tabular-nums">{r.fecha}</td>
                  <td className="pr-3 font-semibold">{r.turno}</td>
                  <td className="pr-3">{r.gerencia}</td>
                  <td className="pr-3">{r.eecc || "CODELCO"}</td>
                  <td className="pr-3">{r.area}</td>
                  <td className="pr-3">{r.supervisor}</td>
                  <td className="pr-3">
                    {r.nVerificaciones === 0 ? (
                      <span className="rounded bg-amber-100 px-2 py-0.5 text-xs font-bold text-amber-900">Pendiente</span>
                    ) : (
                      <span className={`rounded px-2 py-0.5 text-xs font-bold ${r.verNo ? "bg-naranjo-claro text-naranjo-oscuro" : "bg-ok-claro text-ok"}`}>
                        {r.nVerificaciones} {r.nVerificaciones === 1 ? "vez" : "veces"} · {r.verNo ? `${r.verNo} NO` : "todo SÍ"}
                      </span>
                    )}
                  </td>
                  <td className="whitespace-nowrap text-right">
                    <Link href={`/rit/${r.id}/verificar`} className={r.nVerificaciones ? "btn-ghost !py-1.5" : "btn-primary !py-1.5"}>{r.nVerificaciones ? "Verificar de nuevo" : "Verificar"}</Link>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </Shell>
  );
}
