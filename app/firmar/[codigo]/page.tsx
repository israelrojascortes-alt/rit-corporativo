import Image from "next/image";
import { FirmarAsistencia } from "@/components/FirmarAsistencia";

export const metadata = { title: "Firmar asistencia RIT" };

export default function Firmar({ params }: { params: { codigo: string } }) {
  return (
    <div className="min-h-screen bg-grafito-claro">
      <header className="flex items-center gap-3 bg-white px-4 py-3">
        <Image src="/logos/codelco.png" alt="Codelco" width={64} height={43} className="h-8 w-auto" />
        <span className="h-7 w-0.5 bg-naranjo" />
        <span className="leading-tight">
          <span className="block text-[10px] font-semibold uppercase tracking-[0.16em] text-grafito-medio">Reunión de Inicio de Turno</span>
          <span className="block text-sm font-bold text-grafito">Registro de asistencia</span>
        </span>
      </header>
      <div className="h-1.5 bg-naranjo" />
      <main className="mx-auto max-w-md px-4 py-5">
        <FirmarAsistencia codigo={params.codigo.toUpperCase()} />
      </main>
    </div>
  );
}
