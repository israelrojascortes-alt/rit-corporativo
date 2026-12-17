import { NextResponse } from "next/server";
import { z } from "zod";
import { CODIGO_ASISTENCIA, abrirHoja, cerrarHoja, listarAsistentes, obtenerHoja, quitarAsistente, registrarAsistente } from "@/lib/asistencia";
import { normalizaRut } from "@/lib/rut";

export const dynamic = "force-dynamic";

type Ctx = { params: { codigo: string } };
const codigoDe = (c: Ctx) => {
  const v = c.params.codigo.toUpperCase();
  return CODIGO_ASISTENCIA.test(v) ? v : null;
};

/** Hoja y lista de quienes firmaron. Con ?firmas=0 se omiten las imágenes (para refrescar rápido). */
export async function GET(req: Request, ctx: Ctx) {
  const codigo = codigoDe(ctx);
  if (!codigo) return NextResponse.json({ error: "Código inválido" }, { status: 400 });
  const hoja = await obtenerHoja(codigo);
  if (!hoja) return NextResponse.json({ hoja: null, asistentes: [] });
  const conFirma = new URL(req.url).searchParams.get("firmas") !== "0";
  return NextResponse.json({ hoja, asistentes: await listarAsistentes(codigo, conFirma) }, { headers: { "Cache-Control": "no-store" } });
}

const firmaSchema = z.object({
  nombre: z.string().trim().min(5, "Escriba su nombre y apellido").max(120),
  rut: z.string().trim().min(3, "Escriba su RUT").max(20),
  firma: z.string().startsWith("data:image/png;base64,", "Firme en el recuadro").max(150_000, "La firma es demasiado grande"),
  lat: z.number().min(-90).max(90).nullable().default(null),
  lng: z.number().min(-180).max(180).nullable().default(null),
  precision: z.number().min(0).max(100_000).nullable().default(null),
});

export async function POST(req: Request, ctx: Ctx) {
  const codigo = codigoDe(ctx);
  if (!codigo) return NextResponse.json({ error: "Código inválido" }, { status: 400 });
  let body: Record<string, unknown>;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Solicitud inválida" }, { status: 400 });
  }
  // El celular del supervisor abre la hoja (y le pone el rótulo que ven los trabajadores).
  if (body.accion === "abrir") {
    const hoja = await abrirHoja(codigo, String(body.rotulo ?? ""));
    return NextResponse.json({ hoja });
  }
  const hoja = await obtenerHoja(codigo);
  if (!hoja) return NextResponse.json({ error: "Esta hoja de asistencia no existe. Escanee nuevamente el código QR del supervisor." }, { status: 404 });
  if (!hoja.vigente) return NextResponse.json({ error: "La hoja de asistencia ya está cerrada. Avise a su supervisor." }, { status: 409 });
  const p = firmaSchema.safeParse(body);
  if (!p.success) return NextResponse.json({ error: p.error.issues[0]?.message ?? "Datos inválidos" }, { status: 422 });
  const rut = normalizaRut(p.data.rut);
  if (!rut) return NextResponse.json({ error: "El RUT no es válido. Revise el número y el dígito verificador." }, { status: 422 });
  const r = await registrarAsistente(codigo, { ...p.data, rut });
  return NextResponse.json({ ok: true, ...r }, { status: 201 });
}

/** Cerrar o reabrir la hoja: { cerrada: true | false }. */
export async function PATCH(req: Request, ctx: Ctx) {
  const codigo = codigoDe(ctx);
  if (!codigo) return NextResponse.json({ error: "Código inválido" }, { status: 400 });
  const body = await req.json().catch(() => ({}));
  await cerrarHoja(codigo, body?.cerrada === true);
  return NextResponse.json({ ok: true });
}

/** Quitar una firma equivocada: ?id=N */
export async function DELETE(req: Request, ctx: Ctx) {
  const codigo = codigoDe(ctx);
  const id = Number(new URL(req.url).searchParams.get("id"));
  if (!codigo || !Number.isInteger(id)) return NextResponse.json({ error: "Solicitud inválida" }, { status: 400 });
  await quitarAsistente(codigo, id);
  return NextResponse.json({ ok: true });
}
