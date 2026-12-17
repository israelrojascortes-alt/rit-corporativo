"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef } from "react";
import { useEsAdmin } from "./SoloAdmin";

export const MENU = [
  { href: "/", label: "Inicio" },
  { href: "/rit/nueva", label: "Nueva RIT" },
  { href: "/vivo", label: "En vivo" },
  { href: "/verificacion", label: "Verificación" },
  { href: "/panel", label: "Panel GSSO" },
  { href: "/guia", label: "Guía RF" },
  { href: "/preguntas", label: "Preguntas" },
  { href: "/manual", label: "Manual de uso" },
];
/** Pestañas que solo ve el administrador con sesión iniciada. */
const MENU_ADMIN = [
  { href: "/configuracion", label: "Configuración" },
  { href: "/admin", label: "Administrador" },
];

const activo = (ruta: string, href: string) => (href === "/" ? ruta === "/" : ruta === href || ruta.startsWith(href + "/"));

/** Pestañas superiores, visibles en celular y computador (en celular se deslizan de lado). */
export function PestanasMenu({ ancho }: { ancho: string }) {
  const ruta = usePathname() ?? "/";
  const barra = useRef<HTMLDivElement>(null);
  const admin = useEsAdmin();
  const items = admin ? [...MENU, ...MENU_ADMIN] : MENU;
  // En celular, la pestaña activa se desliza a la vista.
  useEffect(() => {
    barra.current?.querySelector<HTMLElement>('[aria-current="page"]')?.scrollIntoView({ block: "nearest", inline: "center" });
  }, [ruta]);
  return (
    <nav aria-label="Menú principal" className="border-t border-grafito-linea bg-white print:hidden">
      <div ref={barra} className={`mx-auto flex ${ancho} gap-1 overflow-x-auto px-2 sm:px-4 [scrollbar-width:none]`}>
        {items.map((n) => {
          const on = activo(ruta, n.href);
          return (
            <Link
              key={n.href}
              href={n.href}
              aria-current={on ? "page" : undefined}
              className={`shrink-0 whitespace-nowrap border-b-[3px] px-3 py-2.5 text-sm font-semibold transition ${on ? "border-naranjo text-naranjo-oscuro" : "border-transparent text-grafito hover:border-grafito-linea hover:bg-grafito-claro"}`}
            >
              {n.label}
            </Link>
          );
        })}
      </div>
    </nav>
  );
}

/** Barra inferior en celular: Inicio y las 4 secciones más usadas. */
export function BarraInferior() {
  const ruta = usePathname() ?? "/";
  const items = MENU.filter((n) => ["/", "/rit/nueva", "/verificacion", "/panel", "/guia"].includes(n.href));
  return (
    <nav aria-label="Accesos rápidos" className="sticky bottom-0 grid grid-cols-5 border-t border-grafito-linea bg-white md:hidden print:hidden">
      {items.map((n) => (
        <Link key={n.href} href={n.href} className={`px-1 py-3 text-center text-[12px] font-semibold ${activo(ruta, n.href) ? "text-naranjo-oscuro" : "text-grafito"}`}>
          {n.label}
        </Link>
      ))}
    </nav>
  );
}
