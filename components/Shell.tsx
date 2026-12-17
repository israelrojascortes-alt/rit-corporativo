import Image from "next/image";
import Link from "next/link";
const esDemo = () => process.env.DEMO_MODE === "1";
import { InstallApp } from "./InstallApp";
import { Pendientes } from "./Pendientes";
import { BarraInferior, PestanasMenu } from "./Navegacion";


export function Shell({ title, eyebrow, actions, ancho = false, children }: { title: string; eyebrow?: string; actions?: React.ReactNode; ancho?: boolean; children: React.ReactNode }) {
  const w = ancho ? "max-w-[1680px]" : "max-w-6xl";
  return (
    <div className="flex min-h-screen flex-col">
      <div className="bg-grafito px-4 py-2 text-center text-xs font-semibold text-white print:hidden">
        Demo corporativo · Cartilla SIGO-F-076 Rev. 00{esDemo() ? " · datos de prueba" : ""}
      </div>
      <header className="bg-white print:hidden">
        <div className={`mx-auto flex ${w} items-center justify-between gap-4 px-4 py-3 sm:px-6`}>
          <Link href="/" className="flex items-center gap-3">
            <Image src="/logos/codelco.png" alt="Codelco" width={64} height={43} priority className="h-9 w-auto" />
            <span className="h-8 w-0.5 bg-naranjo" />
            <span className="leading-tight">
              <span className="block text-[10px] font-semibold uppercase tracking-[0.16em] text-grafito-medio">Reunión de Inicio de Turno</span>
              <span className="block text-base font-bold text-grafito">RIT Codelco</span>
            </span>
          </Link>
          <div className="flex items-center gap-2">
          <InstallApp />
          </div>
        </div>
        <PestanasMenu ancho={w} />
      </header>
      <Pendientes />
      <div className="bg-naranjo text-white print:hidden">
        <div className={`mx-auto flex ${w} flex-wrap items-end justify-between gap-3 px-4 py-4 sm:px-6`}>
          <div>
            {eyebrow && <p className="text-[11px] font-bold uppercase tracking-[0.16em] text-white/85">{eyebrow}</p>}
            <h1 className="text-xl font-bold sm:text-2xl">{title}</h1>
          </div>
          {actions}
        </div>
      </div>
      <main className={`mx-auto w-full ${w} flex-1 px-4 py-5 sm:px-6`}>{children}</main>
      <BarraInferior />
      <footer className="hidden border-t-4 border-naranjo bg-white md:block print:hidden">
        <div className={`mx-auto flex ${w} items-center justify-between gap-4 px-6 py-3 text-xs text-grafito-medio`}>
          <div className="flex items-center gap-5">
            <span className="flex items-center gap-2">
              <Image src="/logos/seguridad-salud-bienestar.png" alt="" width={28} height={26} className="h-7 w-auto" />
              Seguridad, Salud y Bienestar
            </span>
            <span className="flex items-center gap-2">
              <Image src="/logos/5-valores.png" alt="" width={28} height={28} className="h-7 w-auto" />
              5 valores que nos unen
            </span>
          </div>
          <span>
            Gerencia Corporativa de Seguridad y Salud Ocupacional · © 2026 Codelco Chile · Uso interno ·{" "}
            <Link href="/admin" className="underline hover:text-naranjo-oscuro">Acceso administrador</Link>
          </span>
        </div>
      </footer>
    </div>
  );
}
