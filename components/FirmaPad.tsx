"use client";

import { useEffect, useRef, useState } from "react";

/**
 * Recuadro para firmar con el dedo o el mouse. Entrega la firma como PNG en base64
 * (achicada a 480 × 160 para que pese poco) o "" si está en blanco.
 */
export function FirmaPad({ valor, onChange, alto = 160, etiqueta = "Firme aquí con el dedo" }: { valor: string; onChange: (png: string) => void; alto?: number; etiqueta?: string }) {
  const lienzo = useRef<HTMLCanvasElement>(null);
  const dibujando = useRef(false);
  const ultimo = useRef<{ x: number; y: number } | null>(null);
  const trazos = useRef(0);
  const [vacia, setVacia] = useState(!valor);

  // Ajusta la resolución del lienzo al ancho real (nítido en celulares de alta densidad).
  useEffect(() => {
    const c = lienzo.current;
    if (!c) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    c.width = c.clientWidth * dpr;
    c.height = alto * dpr;
    const ctx = c.getContext("2d")!;
    ctx.scale(dpr, dpr);
    ctx.lineWidth = 2.4;
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    ctx.strokeStyle = "#1f2a44";
    if (valor) {
      const img = new Image();
      trazos.current = 10;
      img.onload = () => ctx.drawImage(img, 0, 0, c.clientWidth, alto);
      img.src = valor;
    }
    // Solo al montar: después el lienzo manda.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [alto]);

  const punto = (e: React.PointerEvent) => {
    const r = lienzo.current!.getBoundingClientRect();
    return { x: e.clientX - r.left, y: e.clientY - r.top };
  };
  const exportar = () => {
    const c = lienzo.current!;
    if (trazos.current < 3) return onChange("");
    const out = document.createElement("canvas");
    out.width = 480;
    out.height = 160;
    const o = out.getContext("2d")!;
    o.drawImage(c, 0, 0, out.width, out.height);
    onChange(out.toDataURL("image/png"));
  };

  return (
    <div>
      <div className="relative overflow-hidden rounded-lg border-2 border-dashed border-grafito-linea bg-white">
        <canvas
          ref={lienzo}
          className="block w-full touch-none"
          style={{ height: alto }}
          onPointerDown={(e) => {
            e.currentTarget.setPointerCapture(e.pointerId);
            dibujando.current = true;
            ultimo.current = punto(e);
          }}
          onPointerMove={(e) => {
            if (!dibujando.current || !ultimo.current) return;
            const p = punto(e);
            const ctx = lienzo.current!.getContext("2d")!;
            ctx.beginPath();
            ctx.moveTo(ultimo.current.x, ultimo.current.y);
            ctx.lineTo(p.x, p.y);
            ctx.stroke();
            ultimo.current = p;
            trazos.current++;
            if (vacia) setVacia(false);
          }}
          onPointerUp={() => {
            dibujando.current = false;
            ultimo.current = null;
            exportar();
          }}
          onPointerCancel={() => {
            dibujando.current = false;
            ultimo.current = null;
          }}
        />
        {vacia && <span className="pointer-events-none absolute inset-0 flex items-center justify-center text-sm text-grafito-medio">{etiqueta}</span>}
        <span className="pointer-events-none absolute inset-x-6 bottom-6 border-b border-grafito-linea" />
      </div>
      <button
        type="button"
        className="mt-1 text-xs font-semibold text-grafito-medio underline"
        onClick={() => {
          const c = lienzo.current!;
          c.getContext("2d")!.clearRect(0, 0, c.width, c.height);
          trazos.current = 0;
          setVacia(true);
          onChange("");
        }}
      >
        Borrar firma
      </button>
    </div>
  );
}
