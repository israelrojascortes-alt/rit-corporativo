import { NextResponse } from "next/server";
import { z } from "zod";
import { guardarVerificacion } from "@/lib/rit-repo";

export const dynamic = "force-dynamic";

const schema = z.object({
  por: z.string().trim().min(3, "Indique quién verifica").max(120),
  obs: z.string().trim().max(1000).default(""),
  filas: z.array(z.object({ id: z.number().int(), verificado: z.enum(["si", "no"]).nullable() })).max(200),
  requisitos: z.array(z.object({ actividadId: z.number().int(), item: z.enum(["arp", "instructivos", "materiales", "herramientas", "epp", "vehiculos"]), verificado: z.enum(["si", "no"]).nullable() })).max(200).default([]),
});

export async function POST(req: Request, { params }: { params: { id: string } }) {
  const id = Number(params.id);
  const body = await req.json().catch(() => null);
  const p = schema.safeParse(body);
  if (!Number.isInteger(id) || !p.success) return NextResponse.json({ error: p.success ? "RIT inválida" : p.error.issues[0]?.message }, { status: 422 });
  if (p.data.filas.some((f) => f.verificado === null) || p.data.requisitos.some((r) => r.verificado === null))
    return NextResponse.json({ error: "Marque SÍ o NO en todos los requisitos y controles" }, { status: 422 });
  const ok = await guardarVerificacion(id, { ...p.data, requisitos: p.data.requisitos.map((r) => ({ ...r, verificado: r.verificado as "si" | "no" })) });
  return ok ? NextResponse.json({ ok: true }) : NextResponse.json({ error: "No se encontró la RIT" }, { status: 404 });
}
