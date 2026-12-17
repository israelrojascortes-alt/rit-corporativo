import Link from "next/link";
import { notFound } from "next/navigation";
import { Shell } from "@/components/Shell";
import { RitDetalle } from "@/components/RitDetalle";
import { AccionesRit } from "@/components/AccionesRit";
import { historialVerificaciones, obtenerRit } from "@/lib/rit-repo";
import { solicitudPendiente } from "@/lib/solicitudes";
import { CORREO_AVISOS } from "@/lib/correo";
import { listarAsistentes } from "@/lib/asistencia";
import { HojaAsistenciaRit } from "@/components/HojaAsistenciaRit";

export const dynamic = "force-dynamic";

export default async function VerRit({ params, searchParams }: { params: { id: string }; searchParams: { enviada?: string } }) {
  const rit = await obtenerRit(Number(params.id));
  if (!rit) notFound();
  const pendiente = await solicitudPendiente(rit.id).catch(() => null);
  const historial = await historialVerificaciones(rit.id).catch(() => []);
  const asistentes = rit.codigoAsistencia ? await listarAsistentes(rit.codigoAsistencia).catch(() => []) : [];
  return (
    <Shell
      eyebrow={`RIT N.º ${rit.id} · ${rit.fecha}`}
      title={`${rit.area} · ${rit.supervisor}`}
      actions={
        <div className="flex flex-wrap gap-2">
          <Link href={`/rit/${rit.id}/verificar`} className="btn bg-white text-naranjo hover:bg-naranjo-claro">{historial.length ? "Verificar de nuevo" : "Verificar en terreno"}</Link>
          <Link href={`/rit/${rit.id}/imprimir`} className="btn bg-white text-naranjo hover:bg-naranjo-claro">Cartilla PDF</Link>
          <Link href="/rit/nueva" className="btn bg-grafito text-white hover:bg-black">Nueva RIT</Link>
        </div>
      }
    >
      {rit.eliminada && (
        <div className="mb-5 rounded-xl border-2 border-dashed border-grafito bg-grafito-claro p-4 text-sm font-semibold text-grafito">
          RIT eliminada: no se cuenta en el Panel GSSO ni en el Excel.{rit.eliminadaMotivo ? ` Motivo: ${rit.eliminadaMotivo}` : ""}
        </div>
      )}
      {rit.demo && (
        <div className="mb-5 rounded-xl border-2 border-dashed border-amber-500 bg-amber-50 p-4 text-sm font-semibold text-amber-900">
          RIT de demostración: datos ficticios generados para mostrar el panel del piloto.
        </div>
      )}
      {searchParams.enviada && (
        <div className="mb-5 rounded-xl bg-ok-claro p-4 text-sm text-ok">
          <b>RIT enviada.</b> La cuadrilla debe mantener una copia en terreno: descargue la cartilla en PDF o comparta este enlace.
          Después, durante el turno, use <b>Verificar en terreno</b> para registrar si cada control quedó implementado.
        </div>
      )}
      {rit.codigoAsistencia && <HojaAsistenciaRit codigo={rit.codigoAsistencia} rotulo={`${rit.area} · Sup. ${rit.supervisor} · RIT N.º ${rit.id}`} />}
      <RitDetalle rit={rit} asistentes={asistentes} historial={historial} />
      <AccionesRit
        ritId={rit.id}
        eliminada={rit.eliminada}
        pendiente={pendiente ? { id: pendiente.id, solicitante: pendiente.solicitante, motivo: pendiente.motivo, creadoEn: pendiente.creadoEn } : null}
        correoAvisos={CORREO_AVISOS}
      />
    </Shell>
  );
}
