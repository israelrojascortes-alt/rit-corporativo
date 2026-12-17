import Link from "next/link";
import { Shell } from "@/components/Shell";

const CARDS = [
  { href: "/rit/nueva", t: "Registrar RIT", d: "Llena la cartilla SIGO-F-076 desde el celular: condiciones de los trabajadores y el entorno, revisión de requisitos (ARP, procedimiento, vehículos/equipos) y análisis de RF u otros tipos de riesgos, viendo la cartilla en vivo.", cta: "Comenzar", primary: true },
  { href: "/rit/nueva#asistentes", t: "Asistencia con QR", d: "Cada trabajador escanea el código del supervisor y firma desde su celular con nombre, RUT, firma, hora y ubicación GPS. El listado de asistentes se llena solo.", cta: "Iniciar RIT con QR" },
  { href: "/verificacion", t: "Verificación en terreno", d: "Después de la reunión, recorre el área y marca si cada control quedó implementado y verificado en terreno (SÍ / NO), como pide la nueva cartilla.", cta: "Verificar" },
  { href: "/rit/nueva?prueba=1", t: "Practicar (no se guarda)", d: "Llena una RIT de prueba para aprender a usar la app. Se revisa igual que una real y se puede proyectar, pero no queda registrada ni aparece en el panel.", cta: "Practicar" },
  { href: "/panel", t: "Panel de seguimiento", d: "RIT enviadas por fecha, gerencia y empresa colaboradora (EECC), RF más declarados, condiciones marcadas NO, requisitos pendientes y controles verificados en terreno.", cta: "Ver panel" },
  { href: "/guia", t: "Guía de consulta RF", d: "Evento top, energía y controles críticos preventivos (CCP) y mitigadores (CCM) de cada riesgo de fatalidad.", cta: "Consultar" },
  { href: "/vivo", t: "Proyectar en la sala", d: "Muestra la cartilla en grande en el proyector o la TV y ve en línea cómo se llena desde el celular, como una presentación compartida.", cta: "Abrir pantalla" },
  { href: "/manual", t: "Manual de uso", d: "Paso a paso para llenar, practicar, proyectar y descargar la RIT, y qué hacer si algo falla.", cta: "Leer manual" },
  { href: "/preguntas", t: "Preguntas frecuentes", d: "Criterios acordados con Seguridad: cuándo, quién y cómo se realiza la RIT.", cta: "Revisar" },
];

export default function Home() {
  return (
    <Shell eyebrow="Gestión de Riesgos Codelco (GRC) · Formulario SIGO-F-076" title="Reunión de Inicio de Turno (RIT)">
      <p className="mb-5 max-w-2xl text-[15px] text-grafito-medio">
        Antes de empezar a trabajar, conversamos en equipo para cuidarnos. Se realiza en la reunión de planificación, antes de salir a terreno, por cada cuadrilla.
      </p>
      <div className="grid gap-4 sm:grid-cols-2">
        {CARDS.map((c) => (
          <Link key={c.t} href={c.href} className="card group flex flex-col gap-2 border-t-4 border-naranjo transition hover:-translate-y-0.5 hover:shadow-md">
            <h2 className="text-lg font-bold">{c.t}</h2>
            <p className="flex-1 text-sm text-grafito-medio">{c.d}</p>
            <span className={c.primary ? "btn-primary mt-2 self-start" : "btn-ghost mt-2 self-start"}>{c.cta} →</span>
          </Link>
        ))}
      </div>
      <p className="mt-4 text-right text-xs md:hidden">
        <Link href="/admin" className="text-grafito-medio underline">Acceso administrador</Link>
      </p>
      <div className="mt-5 flex items-center gap-4 rounded-xl bg-grafito p-4 text-white">
        <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-naranjo text-xl font-bold">!</span>
        <div>
          <p className="font-bold">¿Ves algo inseguro? Detén la tarea.</p>
          <p className="text-sm text-white/80">Ninguna urgencia justifica no planificar: si cambia la actividad, el área o el frente de trabajo, se hace una nueva RIT.</p>
        </div>
      </div>
    </Shell>
  );
}
