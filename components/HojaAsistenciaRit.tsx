"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { HojaAsistencia } from "./HojaAsistencia";

/** En una RIT ya enviada: permite seguir recibiendo firmas (atrasados) y refrescar el listado guardado. */
export function HojaAsistenciaRit({ codigo, rotulo }: { codigo: string; rotulo: string }) {
  const [abierta, setAbierta] = useState(false);
  const router = useRouter();
  return (
    <div className="mb-5 rounded-xl border border-grafito-linea bg-white p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-sm"><b>Asistencia por QR</b> · hoja {codigo}</p>
        <div className="flex gap-2">
          <button type="button" className="btn-ghost" onClick={() => router.refresh()}>Actualizar listado</button>
          <button type="button" className="btn-dark" onClick={() => setAbierta((v) => !v)}>{abierta ? "Ocultar QR" : "Mostrar QR de asistencia"}</button>
        </div>
      </div>
      {abierta && <div className="mt-4"><HojaAsistencia codigo={codigo} rotulo={rotulo} /></div>}
    </div>
  );
}
