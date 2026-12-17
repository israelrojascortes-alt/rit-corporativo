import Link from "next/link";
import { Shell } from "@/components/Shell";
import { listarParaVerificar } from "@/lib/rit-repo";
import { fechaHoraCL } from "@/lib/fechas";
import { panelDemoActivo } from "@/lib/ajustes";

export const dynamic = "force-dynamic";
export const metadata = { title: "Verificación en terreno · RIT" };

export default async function Verificacion({ searchParams }: { searchParams: { vista?: string } }) {
  const demoActivo = await panelDemoActivo();
  const esDemo = demoActivo && searchParams.vista === "demo";
  const rits = await listarParaVerificar(7, esDemo);
  const pendientes = rits.filter((r) => !r.verificadoEn);
  const hechas = rits.filter((r) => r.verificadoEn);
  const Fila = ({ r }: { r: (typeof rits)[number] }) => (
    <Link href={r.verificadoEn ? `/rit/${r.id}` : `/rit/${r.id}/verificar`} className="flex items-center gap-3 border-t border-grafito-linea px-3 py-2.5 text-sm hover:bg-grafito-claro">
      <span className="w-14 shrink-0 text-xs text-grafito-medio">N.º {r.id}</span>
      <span className="min-w-0 flex-1">
        <b className="block truncate">{r.area}</b>
        <span className="text-xs text-grafito-medio">{r.fecha} · Turno {r.turno} · {r.supervisor}{r.eecc ? ` · ${r.eecc}` : ""}</span>
      </span>
      {r.verificadoEn ? (
        <span className={`shrink-0 rounded px-2 py-0.5 text-xs font-bold ${r.nos ? "bg-naranjo-claro text-naranjo-oscuro" : "bg-ok-claro text-ok"}`}>
          {r.nos ? `${r.nos} NO` : "Todo SÍ"} · {fechaHoraCL(r.verificadoEn)}
        </span>
      ) : (
        <span className="shrink-0 rounded bg-naranjo px-2 py-1 text-xs font-bold text-white">Verificar · {r.filas} riesgos</span>
      )}
    </Link>
  );
  return (
    <Shell eyebrow="Después de la RIT" title="Verificación en terreno">
      <div className="space-y-5">
        {demoActivo && (
          <div className="flex flex-wrap items-center gap-3">
            <div className="inline-flex rounded-lg bg-white p-1 ring-1 ring-grafito-linea" role="tablist" aria-label="Datos">
              <Link href="/verificacion" role="tab" aria-selected={!esDemo} className={`rounded-md px-4 py-2 text-sm font-bold ${!esDemo ? "bg-grafito text-white" : "text-grafito hover:bg-grafito-claro"}`}>Datos reales</Link>
              <Link href="/verificacion?vista=demo" role="tab" aria-selected={esDemo} className={`rounded-md px-4 py-2 text-sm font-bold ${esDemo ? "bg-amber-400 text-grafito" : "text-grafito hover:bg-grafito-claro"}`}>Demostración</Link>
            </div>
            {esDemo && <p className="text-sm font-semibold text-amber-800">RIT ficticias para mostrar la verificación en terreno</p>}
          </div>
        )}
        <p className="card text-sm">
          La cartilla SIGO-F-076 pide registrar si cada <b>control quedó implementado y verificado en terreno</b>. Esto se hace después de la reunión, recorriendo el área:
          elija la RIT, marque SÍ o NO en cada riesgo y guarde. Se muestran las RIT de los últimos 7 días.
        </p>
        <section className="card p-0">
          <h2 className="section-title px-4 py-3">Pendientes · {pendientes.length}</h2>
          {pendientes.length === 0 ? <p className="border-t border-grafito-linea px-4 py-3 text-sm text-grafito-medio">No hay RIT pendientes de verificar.</p> : pendientes.map((r) => <Fila key={r.id} r={r} />)}
        </section>
        <section className="card p-0">
          <h2 className="section-title px-4 py-3">Verificadas · {hechas.length}</h2>
          {hechas.length === 0 ? <p className="border-t border-grafito-linea px-4 py-3 text-sm text-grafito-medio">Aún no hay verificaciones.</p> : hechas.map((r) => <Fila key={r.id} r={r} />)}
        </section>
      </div>
    </Shell>
  );
}
