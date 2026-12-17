import Link from "next/link";
import { notFound } from "next/navigation";
import { Shell } from "@/components/Shell";
import { Verificacion } from "@/components/Verificacion";
import { obtenerRit } from "@/lib/rit-repo";

export const dynamic = "force-dynamic";
export const metadata = { title: "Verificación en terreno · RIT" };

export default async function Verificar({ params }: { params: { id: string } }) {
  const rit = await obtenerRit(Number(params.id));
  if (!rit) notFound();
  return (
    <Shell
      eyebrow={`RIT N.º ${rit.id} · ${rit.fecha} · Turno ${rit.turno}`}
      title="Control implementado y verificado en terreno"
      actions={<Link href={`/rit/${rit.id}`} className="btn bg-white text-naranjo hover:bg-naranjo-claro">← Volver a la RIT</Link>}
    >
      <Verificacion rit={rit} />
    </Shell>
  );
}
