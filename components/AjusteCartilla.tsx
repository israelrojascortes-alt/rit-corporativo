"use client";

import { useEffect, useLayoutEffect, useRef } from "react";

/** Escalas que se prueban, de mayor a menor. El piso evita letra ilegible: si ni así entra, la cartilla usa dos hojas. */
const PASOS = [1, 0.92, 0.86, 0.8, 0.74, 0.68, 0.64, 0.6, 0.56, 0.52, 0.5];

/** Alto útil de una hoja A3 horizontal con márgenes de 7 mm (283 mm), menos un margen de seguridad para el redondeo del navegador. */
export const ALTO_HOJA_MM = 278;

/** Pausa antes de reajustar en la vista previa: medir una tabla grande cuesta, no se hace en cada tecla. */
const ESPERA_MS = 150;

const MM = 3.7795;
const usarEfecto = typeof window === "undefined" ? useEffect : useLayoutEffect;

/** Prueba combinaciones de recuadros en blanco y tamaño de letra hasta que la cartilla entre en el alto dado. */
function ajustar(art: HTMLElement, limite: number) {
  // Solo la hoja 1 (identificación, condiciones y actividades) debe caber en una página; la hoja 2 va aparte.
  const hoja = art.querySelector<HTMLElement>('[data-hoja="1"]') ?? art;
  const cabe = () => hoja.offsetHeight <= limite; // offsetHeight ignora los transform de la vista previa y del proyector.

  const escala = (e: number) => {
    art.style.setProperty("--e", String(e));
    art.style.setProperty("--a", e < 1 ? "1" : "0");
  };

  const filas = Array.from(art.querySelectorAll<HTMLElement>("tr[data-relleno]"));
  const bloques = [...new Set(filas.map((f) => f.dataset.relleno))];
  /** Deja visibles los primeros n recuadros en blanco. */
  const enBlanco = (n: number) => filas.forEach((f) => (f.style.display = bloques.indexOf(f.dataset.relleno) < n ? "" : "none"));

  escala(1);
  for (let n = bloques.length; n >= 0; n--) {
    enBlanco(n);
    if (cabe()) return;
  }
  for (const e of PASOS.slice(1)) {
    escala(e);
    if (cabe()) return;
  }
}

/**
 * Deja la cartilla en una sola hoja. Mide el alto real, así que considera tanto la cantidad de riesgos
 * como el largo de los textos. Primero suelta los recuadros de actividad que quedaron en blanco
 * (sirven para escribir a mano, pero son lo primero que sobra) y recién después achica la letra.
 * Se monta dentro de la cartilla; busca su propio <article> contenedor.
 */
export function AjusteCartilla({ altoMm = ALTO_HOJA_MM }: { altoMm?: number }) {
  const ancla = useRef<HTMLSpanElement>(null);
  const primera = useRef(true);

  usarEfecto(() => {
    const art = ancla.current?.closest("article");
    if (!(art instanceof HTMLElement)) return;
    const limite = altoMm * MM;
    // Al imprimir la cartilla se ajusta de inmediato; en la vista previa, al parar de escribir.
    if (primera.current) {
      primera.current = false;
      ajustar(art, limite);
      return;
    }
    const id = window.setTimeout(() => ajustar(art, limite), ESPERA_MS);
    return () => window.clearTimeout(id);
  });

  return <span ref={ancla} hidden aria-hidden />;
}
