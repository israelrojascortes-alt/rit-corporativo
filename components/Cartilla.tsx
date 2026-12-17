/* eslint-disable @next/next/no-img-element */
import type { CSSProperties } from "react";
import { AjusteCartilla } from "./AjusteCartilla";
import { RF, RF_BY_CODE, RF_NA, RF_NA_NOMBRE, etiquetaRf, textoControl } from "@/lib/rf";
import {
  CONDICIONES,
  ETIQUETA_PREP,
  ITEMS_PREPARACION,
  type CondicionKey,
  type ItemKey,
  type RespuestaPrep,
  type Verificacion,
} from "@/lib/validacion";
import { fechaHoraCL } from "@/lib/fechas";
import { formatoRut } from "@/lib/rut";

export type AsistenteCartilla = { nombre: string; rut: string; firma: string; creadoEn: string; lat: number | null };

/** Datos mínimos para dibujar la cartilla: sirve tanto para una RIT guardada como para el borrador en edición. */
export type CartillaData = {
  id?: number;
  creadoEn?: string;
  fecha: string;
  turno: string;
  centroTrabajo: string;
  gerencia: string;
  superintendencia: string;
  area: string;
  supervisor: string;
  liderRit?: string;
  diaTurno?: number | null;
  diasTurno?: number | null;
  condiciones?: Partial<Record<CondicionKey, RespuestaPrep>>;
  codigoAsistencia?: string;
  firmaSupervisor?: string;
  verificadoPor?: string;
  verificadoEn?: string | null;
  nAsistentes: number | string;
  eecc: string;
  nContrato: string;
  nombreContrato: string;
  rfs: string[];
  actividades: ({
    descripcion: string;
    codigoDocumento?: string;
    analisis: { rf: string; riesgo: string; consecuencia: string; controles: string[]; verificado?: Verificacion }[];
  } & Partial<Record<ItemKey, RespuestaPrep>>)[];
  aportes: { propuesta: string; responsable: string; fecha: string | null }[];
  reconocimientos: { quien: string; motivo: string }[];
  asistentes?: AsistenteCartilla[];
};

/** Ancho natural de la cartilla (A3 horizontal menos márgenes) en píxeles CSS. */
export const CARTILLA_ANCHO_PX = Math.round(406 * 3.7795);

/** Filas de la revisión de requisitos (SIGO-F-076): los 6 ítems más el código del documento. */
const FILAS_REQ: ({ key: ItemKey; label: string; na: boolean } | { key: "codigo"; label: string; na: false })[] = [
  ITEMS_PREPARACION[0],
  ITEMS_PREPARACION[1],
  { key: "codigo", label: "Código documento:", na: false },
  ...ITEMS_PREPARACION.slice(2),
];

/** Actividades en la hoja 1 (junto a identificación y condiciones) y en cada hoja de continuación. */
export const ACT_HOJA1 = 4;
export const ACT_POR_HOJA = 6;
/** Firmas en la hoja de mejoras y en cada hoja adicional de asistentes. */
export const FIRMAS_HOJA = 24;
export const FIRMAS_POR_HOJA = 40;

/** Filas que ocupan las actividades dadas: cada actividad usa al menos las 7 filas de requisitos. */
export const filasCartilla = (actividades: ({ analisis: unknown[] } | undefined)[]) =>
  actividades.map((a) => Math.max(FILAS_REQ.length, a?.analisis.length ?? 0)).reduce((a, b) => a + b, 0);

/** Escala inicial según el número de filas; AjusteCartilla la corrige midiendo el alto real. */
export function escalaCartilla(filas: number) {
  if (filas <= 28) return 1;
  if (filas <= 42) return 0.8;
  return 0.64;
}

/** Reparte una lista en trozos: el primero de `primero` elementos y el resto de `resto`. */
const trozos = <T,>(l: T[], primero: number, resto: number): T[][] => {
  const out: T[][] = [l.slice(0, primero)];
  for (let i = primero; i < l.length; i += resto) out.push(l.slice(i, i + resto));
  return out;
};

/** Casilla de verificación. Con `escala` sigue el tamaño reducido de la tabla de actividades. */
const Box = ({ on, escala = false }: { on?: boolean | null; escala?: boolean }) => (
  <span
    className={`inline-flex items-center justify-center border border-grafito font-bold leading-none ${
      escala ? "h-[calc(3mm*var(--e))] w-[calc(3mm*var(--e))] text-[calc(2.4mm*var(--e))]" : "h-[3.2mm] w-[3.2mm] text-[2.6mm]"
    } ${on ? "bg-grafito text-white" : ""}`}
  >
    {on ? "✓" : ""}
  </span>
);

/** ☐ SÍ ☐ NO (☐ N/A) */
const Opciones = ({ valor, na = true, escala = false }: { valor: RespuestaPrep | undefined; na?: boolean; escala?: boolean }) => (
  <span className={`inline-flex items-center gap-[1.6mm] whitespace-nowrap font-bold text-grafito-medio ${escala ? "text-[calc(2.2mm*var(--e))]" : "text-[2.4mm]"}`}>
    {(na ? (["si", "no", "na"] as const) : (["si", "no"] as const)).map((v) => (
      <span key={v} className="inline-flex items-center gap-[0.6mm]">
        <Box escala={escala} on={valor === v} /> {ETIQUETA_PREP[v]}
      </span>
    ))}
  </span>
);

const fechaLarga = (f: string) => (f ? new Date(f + "T12:00:00").toLocaleDateString("es-CL", { day: "2-digit", month: "2-digit", year: "numeric" }) : "");
const hora = (iso: string) => new Date(iso).toLocaleTimeString("es-CL", { hour: "2-digit", minute: "2-digit", hourCycle: "h23", timeZone: "America/Santiago" });

export function Cartilla({ rit, borrador = false }: { rit: CartillaData; borrador?: boolean }) {
  const td = "border border-[#BDBDBD] px-[1.2mm] align-middle";
  const th = "border border-[#BDBDBD] bg-grafito px-[1mm] py-[0.8mm] text-center font-bold text-white";
  const turno = rit.turno || "";
  const asistentes = rit.asistentes ?? [];
  // Hoja 1 lleva hasta 4 actividades (con recuadros en blanco para escribir a mano); las demás van en hojas de continuación.
  const nAct = rit.actividades.length;
  const gruposAct = trozos(Array.from({ length: Math.max(ACT_HOJA1, nAct) }, (_, k) => k), ACT_HOJA1, ACT_POR_HOJA);
  // Firmas: 24 en la hoja de mejoras; si hay más, se agregan hojas de asistentes.
  const gruposFirmas = trozos(asistentes.map((_, i) => i), FIRMAS_HOJA, FIRMAS_POR_HOJA);
  const totalHojas = gruposAct.length + gruposFirmas.length;
  const hojaFirmas = gruposAct.length + 1;

  const Encabezado = ({ hoja, titulo }: { hoja: number; titulo?: string }) => (
    <>
      <header className="grid grid-cols-[1fr_auto_1fr] items-center gap-[4mm] border-b-[0.5mm] border-grafito px-[7mm] pb-[2mm] pt-[3mm]">
        <div className="flex items-center gap-[3mm]">
          <img src="/logos/codelco.png" alt="Codelco" className="h-[11mm] w-auto" />
          <span className="h-[9mm] w-[0.5mm] bg-naranjo" />
          <div>
            <p className="text-[2.3mm] font-bold uppercase tracking-[0.18em] text-grafito-medio">Formulario</p>
            <p className="text-[4.2mm] font-bold text-grafito">SIGO-F-076</p>
          </div>
        </div>
        <div className="text-center">
          <h1 className="text-[5.6mm] font-bold tracking-wide text-grafito">REUNIÓN DE INICIO DE TURNO (RIT)</h1>
          <p className="text-[2.6mm] text-grafito-medio">
            {rit.id ? `RIT N.º ${rit.id}${rit.creadoEn ? ` · enviada ${fechaHoraCL(rit.creadoEn)}` : ""}` : borrador ? "Vista previa · aún no enviada" : ""}
            {totalHojas > 1 ? ` · Hoja ${hoja} de ${totalHojas}` : ""}
            {titulo ? ` · ${titulo}` : ""}
          </p>
        </div>
        <table className="justify-self-end border-collapse text-[2.4mm]">
          <tbody>
            {[["Código:", "SIGO-F-076"], ["Revisión:", "00"], ["Vigencia:", "14.12.2026"]].map(([k, v]) => (
              <tr key={k}>
                <td className="border border-[#BDBDBD] px-[1.5mm] py-[0.3mm] font-bold">{k}</td>
                <td className="border border-[#BDBDBD] px-[1.5mm] py-[0.3mm]">{v}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </header>
      <div className="flex items-center justify-between bg-naranjo px-[7mm] py-[1.2mm] text-white">
        <span className="text-[3mm] font-bold tracking-wide">{rit.centroTrabajo || "Centro de trabajo"}</span>
        <span data-c="banda" className="px-[1mm] text-[3.2mm] font-bold tracking-[0.2em]">{borrador ? "BORRADOR · " : ""}TURNO {turno || "–"}</span>
      </div>
    </>
  );

  const Pie = () => (
    <footer className="flex items-center justify-between border-b-[2mm] border-naranjo px-[7mm] py-[2mm] text-grafito-medio">
      <div className="flex items-center gap-[5mm]">
        <span className="flex items-center gap-[1.5mm]"><img src="/logos/seguridad-salud-bienestar.png" alt="" className="h-[6mm]" /> Seguridad, Salud y Bienestar</span>
        <span className="flex items-center gap-[1.5mm]"><img src="/logos/5-valores.png" alt="" className="h-[6mm]" /> 5 valores que nos unen</span>
      </div>
      <span>Gerencia Corporativa de Seguridad y Salud Ocupacional · Gestión de Riesgos Codelco (GRC) · © 2026 Codelco Chile · Uso interno</span>
    </footer>
  );

  /** Hoja A3: cada una tiene su propia escala de letra, que AjusteCartilla corrige para que quepa en una página. */
  const Hoja = ({ n, filas, children }: { n: number; filas: number; children: React.ReactNode }) => {
    const e = escalaCartilla(filas);
    return (
      <div
        data-hoja={n}
        data-ajuste
        style={{ "--e": e, "--a": e < 1 ? 1 : 0 } as CSSProperties}
        className={n > 1 ? "mt-[10mm] border-t-[1mm] border-dashed border-grafito-linea pt-[6mm] print:mt-0 print:break-before-page print:border-0 print:pt-0" : ""}
      >
        <AjusteCartilla />
        {children}
      </div>
    );
  };

  const TablaActividades = ({ indices }: { indices: number[] }) => (
    <>
          {/* Actividades: revisión de requisitos y análisis de RF · la letra baja cuando hay muchos riesgos */}
          <table className="w-full table-fixed border-collapse text-[calc(2.6mm*var(--e))] leading-[1.15] [&_th]:py-[calc(0.7mm*var(--e))] [&_th]:text-[calc(2.5mm*var(--e))]">
            <colgroup>
              <col className="w-[52mm]" />
              <col className="w-[33mm]" />
              <col className="w-[8mm]" />
              <col className="w-[8mm]" />
              <col className="w-[8mm]" />
              <col className="w-[62mm]" />
              <col />
              <col className="w-[30mm]" />
            </colgroup>
            <thead>
              <tr>
                <th rowSpan={2} className={th}>ACTIVIDAD{turno ? ` · TURNO ${turno}` : ""}</th>
                <th colSpan={4} className={th}>REVISIÓN DE REQUISITOS</th>
                <th colSpan={3} className={`${th} bg-naranjo`}>
                  ANÁLISIS DE RIESGOS DE FATALIDAD Y CONTROLES CRÍTICOS
                  <span className="block text-[calc(2mm*var(--e))] font-normal">(si la actividad no tiene RF se indican sus riesgos generales y sus controles)</span>
                </th>
              </tr>
              <tr>
                {["ÍTEM", "SÍ", "NO", "N/A"].map((h) => (<th key={h} className={th}>{h}</th>))}
                <th className={`${th} bg-naranjo-oscuro`}>NOMBRE DEL RF</th>
                <th className={`${th} bg-naranjo-oscuro`}>
                  CONTROLES CRÍTICOS · CRÍTICOS MITIGADORES (CCM) · OTROS CONTROLES
                  <span className="block text-[calc(1.9mm*var(--e))] font-normal">(en lenguaje simple, con palabras del trabajador, sin códigos de RF)</span>
                </th>
                <th className={`${th} bg-naranjo-oscuro`}>CONTROL IMPLEMENTADO Y VERIFICADO EN TERRENO</th>
              </tr>
            </thead>
            <tbody>
              {indices.map((k) => {
                const a = rit.actividades[k];
                const rows = Math.max(FILAS_REQ.length, a?.analisis.length ?? 0);
                return Array.from({ length: rows }).map((__, m) => {
                  const x = a?.analisis[m];
                  const req = FILAS_REQ[m];
                  const v = req && req.key !== "codigo" ? a?.[req.key] : undefined;
                  return (
                    <tr
                      key={`${k}-${m}`}
                      data-act={k}
                      data-an={m}
                      data-relleno={a ? undefined : k}
                      className={m === 0 ? "border-t-[0.45mm] border-t-grafito" : ""}
                    >
                      {m === 0 && (
                        <td rowSpan={rows} data-c="desc" className={`${td} align-top`}>
                          <b className="text-naranjo-oscuro">{turno}{k + 1}</b> {a?.descripcion}
                        </td>
                      )}
                      {req ? (
                        req.key === "codigo" ? (
                          <td colSpan={4} data-c={`prep codigo`} className={`${td} h-[calc(4.6mm*var(--e))]`}>
                            <b className="text-grafito">Código documento:</b> {a?.codigoDocumento}
                          </td>
                        ) : (
                          <>
                            <td data-c={`prep ${req.key}`} className={`${td} h-[calc(4.6mm*var(--e))] ${v === "no" ? "bg-naranjo-claro font-bold" : ""}`}>{req.label}</td>
                            {(["si", "no", "na"] as const).map((o) => (
                              <td key={o} data-c={`prep ${req.key}`} className={`${td} text-center ${!req.na && o === "na" ? "bg-[#EDEDED]" : ""}`}>
                                {(req.na || o !== "na") && <Box escala on={v === o} />}
                              </td>
                            ))}
                          </>
                        )
                      ) : (
                        <td colSpan={4} className={td} />
                      )}
                      <td data-c="an rf riesgo" className={`${td} ${x?.rf === RF_NA ? "" : "font-semibold text-naranjo-oscuro"}`}>
                        {x?.rf === RF_NA ? (
                          <><b className="text-grafito">Otros:</b> {x.riesgo}</>
                        ) : x?.rf ? (
                          <>{etiquetaRf(x.rf)} · <span className="font-normal text-[#2B2B2B]">{RF_BY_CODE[x.rf]?.name}</span></>
                        ) : null}
                      </td>
                      <td data-c="an ctrl" className={td}>
                        {x?.controles.map((c, i) => {
                          const t = textoControl(c);
                          return (
                            <span key={i}>
                              {i > 0 && <span className="text-grafito-medio"> · </span>}
                              {t.mitigador && <b className="text-naranjo-oscuro">CCM </b>}
                              {t.texto}
                            </span>
                          );
                        })}
                      </td>
                      <td data-c="ver" className={`${td} text-center ${x?.verificado === "no" ? "bg-naranjo-claro" : ""}`}>
                        {x?.rf ? <Opciones escala valor={x.verificado ?? null} na={false} /> : null}
                      </td>
                    </tr>
                  );
                });
              })}
            </tbody>
          </table>
    </>
  );

  const ListaFirmas = ({ desde, cupos }: { desde: number; cupos: number }) => (
    <table className="w-full table-fixed border-collapse text-[2.6mm]">
      <colgroup>
        {[0, 1].map((c) => [
          <col key={`n${c}`} className="w-[7mm]" />,
          <col key={`a${c}`} />,
          <col key={`r${c}`} className="w-[27mm]" />,
          <col key={`h${c}`} className="w-[14mm]" />,
          <col key={`f${c}`} className="w-[48mm]" />,
        ])}
      </colgroup>
      <thead>
        <tr>
          {[0, 1].map((c) => ["N.º", "NOMBRE", "RUT", "HORA", "FIRMA"].map((h) => (<th key={`${c}${h}`} className={th}>{h}</th>)))}
        </tr>
      </thead>
      <tbody>
        {Array.from({ length: cupos / 2 }).map((_, f) => (
          <tr key={f}>
            {[desde + f * 2, desde + f * 2 + 1].map((i) => {
              const a = asistentes[i];
              return [
                <td key={`n${i}`} className={`${td} text-center text-grafito-medio`}>{i + 1}</td>,
                <td key={`a${i}`} className={td}>{a?.nombre}</td>,
                <td key={`r${i}`} className={td}>{a ? formatoRut(a.rut) : ""}</td>,
                <td key={`h${i}`} className={`${td} text-center`}>{a ? `${hora(a.creadoEn)}${a.lat != null ? " 📍" : ""}` : ""}</td>,
                <td key={`f${i}`} className={`${td} h-[9mm] p-0 text-center`}>{a?.firma && <img src={a.firma} alt={`Firma de ${a.nombre}`} className="mx-auto h-[8.5mm]" />}</td>,
              ];
            })}
          </tr>
        ))}
      </tbody>
    </table>
  );

  const TituloSeccion = ({ children }: { children: React.ReactNode }) => (
    <p className="mb-[0.8mm] font-bold tracking-wide text-grafito">
      <span className="mr-[1.5mm] inline-block h-[2.4mm] w-[2.4mm] bg-naranjo" />
      {children}
    </p>
  );

  return (
    <article data-cartilla className="relative w-[406mm] bg-white text-[2.75mm] leading-tight text-[#2B2B2B] print:w-full">
      {/* ───────────── Hoja 1: identificación, condiciones, RF del turno y primeras actividades ───────────── */}
      <Hoja n={1} filas={filasCartilla(gruposAct[0].map((k) => rit.actividades[k])) + 10}>
        <Encabezado hoja={1} />
        <div className="space-y-[calc(2.4mm-1mm*var(--a))] px-[7mm] py-[calc(2.4mm-1mm*var(--a))]">
          {/* Identificación */}
          <table className="w-full table-fixed border-collapse">
            <tbody>
              {[
                [["Centro de trabajo", rit.centroTrabajo, "centroTrabajo"], ["Gerencia / Suptcia.", [rit.gerencia, rit.superintendencia].filter(Boolean).join(" · "), "gerencia superintendencia"], ["Empresa", rit.eecc, "eecc"], ["N.º de contrato", [rit.nContrato, rit.nombreContrato].filter(Boolean).join(" · "), "nContrato nombreContrato"]],
                [["Fecha", fechaLarga(rit.fecha), "fecha"], ["Área / Lugar de trabajo", rit.area, "area"], ["Nombre supervisor o líder de cuadrilla", rit.supervisor, "supervisor"], ["Turno", turno, "turno"]],
                [["N.º de asistentes", rit.nAsistentes ? String(rit.nAsistentes) : "", "nAsistentes"], ["Nombre trabajador que dirige la RIT", rit.liderRit ?? "", "liderRit"], ["Día de turno", rit.diaTurno ? `Día ${rit.diaTurno} de ${rit.diasTurno || "__"} días de turno` : "Día ____ de ____ días de turno", "diaTurno"], ["Firma supervisor", "", "firmaSupervisor"]],
              ].map((row, i) => (
                <tr key={i}>
                  {row.map(([k, v, key]) => (
                    <td key={k} data-k={key} className={`${td} h-[calc(6mm-1.2mm*var(--a))]`}>
                      <b className="text-grafito">{k}:</b>{" "}
                      {key === "firmaSupervisor" ? (
                        rit.firmaSupervisor ? <img src={rit.firmaSupervisor} alt="Firma del supervisor" className="inline h-[calc(6mm-1.4mm*var(--a))] align-middle" /> : null
                      ) : (
                        v
                      )}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>

          {/* Condiciones de los trabajadores y el entorno */}
          <div data-z="cond">
            <p className="mb-[0.8mm] font-bold tracking-wide text-grafito">
              <span className="mr-[1.5mm] inline-block h-[2.4mm] w-[2.4mm] bg-naranjo" />
              CONDICIONES DE LOS TRABAJADORES Y EL ENTORNO
            </p>
            <table className="w-full table-fixed border-collapse">
              <colgroup><col /><col className="w-[30mm]" /><col /><col className="w-[30mm]" /></colgroup>
              <tbody>
                {Array.from({ length: Math.ceil(CONDICIONES.length / 2) }).map((_, f) => (
                  <tr key={f}>
                    {[CONDICIONES[f], CONDICIONES[f + 4]].map((c, j) =>
                      c ? (
                        [
                          <td key={`t${j}`} data-cond={c.key} className={`${td} py-[calc(0.7mm-0.3mm*var(--a))] ${rit.condiciones?.[c.key] === "no" ? "bg-naranjo-claro" : ""}`}>
                            <b className="text-naranjo-oscuro">{CONDICIONES.indexOf(c) + 1}.</b> {c.texto}
                          </td>,
                          <td key={`o${j}`} data-cond={c.key} className={`${td} text-center`}>
                            <Opciones valor={rit.condiciones?.[c.key]} na={c.na} />
                          </td>,
                        ]
                      ) : (
                        <td key={`v${j}`} colSpan={2} className={td} />
                      ),
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>


          {/* Riesgos de fatalidad presentes en el turno */}
          <div data-z="rf" className="rounded-[1.5mm] bg-grafito-claro px-[3mm] py-[calc(1.6mm-0.6mm*var(--a))]">
            <TituloSeccion>RIESGOS DE FATALIDAD PRESENTES EN EL TURNO</TituloSeccion>
            <div className="grid grid-cols-7 gap-x-[3mm] gap-y-[calc(1.2mm-0.6mm*var(--a))]">
              {RF.map((r) => (
                <div key={r.code} data-rf={r.code} className="flex items-center gap-[1.4mm]">
                  <Box on={rit.rfs.includes(r.code)} />
                  <b className="text-naranjo-oscuro">{r.code}</b>
                  <span className="truncate">{r.name}</span>
                </div>
              ))}
              <div data-rf={RF_NA} className="col-span-2 flex items-center gap-[1.4mm]">
                <Box on={rit.rfs.includes(RF_NA)} />
                <b className="text-grafito">{RF_NA_NOMBRE}</b>
                <span className="truncate">(actividades sin RF)</span>
              </div>
            </div>
          </div>

          <TablaActividades indices={gruposAct[0]} />
          {rit.verificadoEn && (
            <p className="text-[2.5mm] text-grafito-medio">
              <b className="text-grafito">Verificación en terreno:</b> {rit.verificadoPor} · {fechaHoraCL(rit.verificadoEn)}
            </p>
          )}
        </div>
        <Pie />
      </Hoja>

      {/* ───────────── Hojas de continuación de actividades ───────────── */}
      {gruposAct.slice(1).map((g, j) => (
        <Hoja key={`act${j}`} n={j + 2} filas={filasCartilla(g.map((k) => rit.actividades[k]))}>
          <Encabezado hoja={j + 2} titulo="Actividades (continuación)" />
          <div className="px-[7mm] py-[3mm]">
            <TablaActividades indices={g} />
          </div>
          <Pie />
        </Hoja>
      ))}

      {/* ───────────── Mejoras, reconocimientos y listado de asistentes ───────────── */}
      <Hoja n={hojaFirmas} filas={0}>
        <Encabezado hoja={hojaFirmas} />
        <div className="space-y-[4mm] px-[7mm] py-[3mm]">
          <div className="grid grid-cols-[60%_1fr] gap-[5mm]">
            {[
              { z: "aportes", t: "MEJORAS A LA GESTIÓN DE RIESGOS (A LO MENOS EL ÚLTIMO DÍA DEL TURNO)", h: ["PROPUESTA", "RESPONSABLE", "FECHA"], rows: rit.aportes.map((a) => [a.propuesta, a.responsable, a.fecha ? fechaLarga(a.fecha) : ""]) },
              { z: "recon", t: "RECONOCIMIENTOS (A LO MENOS EL ÚLTIMO DÍA DEL TURNO)", h: ["QUIÉN", "MOTIVO"], rows: rit.reconocimientos.map((r) => [r.quien, r.motivo]) },
            ].map((b) => (
              <div key={b.t} data-z={b.z}>
                <p className="mb-[1mm] font-bold tracking-wide text-grafito">
                  <span className="mr-[1.5mm] inline-block h-[2.2mm] w-[2.2mm] bg-naranjo" />
                  {b.t}
                </p>
                <table className="w-full border-collapse">
                  <thead><tr>{b.h.map((h) => (<th key={h} className={th}>{h}</th>))}</tr></thead>
                  <tbody>
                    {Array.from({ length: Math.max(3, b.rows.length) }).map((_, i) => (
                      <tr key={i} data-i={i}>{b.h.map((h, j) => (<td key={h} className={`${td} h-[6mm]`}>{b.rows[i]?.[j]}</td>))}</tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ))}
          </div>

          <div data-z="asistentes">
            <p className="mb-[1mm] flex items-baseline justify-between font-bold tracking-wide text-grafito">
              <span>
                <span className="mr-[1.5mm] inline-block h-[2.2mm] w-[2.2mm] bg-naranjo" />
                LISTADO DE ASISTENTES AL RIT
              </span>
              <span className="text-[2.5mm] font-normal text-grafito-medio">
                {rit.codigoAsistencia
                  ? `Firmas electrónicas por QR · hoja ${rit.codigoAsistencia} · ${asistentes.length} firma${asistentes.length === 1 ? "" : "s"} con hora${asistentes.some((a) => a.lat != null) ? " y ubicación GPS" : ""}${gruposFirmas.length > 1 ? ` · continúa en la hoja ${hojaFirmas + 1}` : ""}`
                  : ""}
              </span>
            </p>
            <table className="mb-[2mm] w-full table-fixed border-collapse" data-k="firmaSupervisor">
              <tbody>
                <tr>
                  <td className={`${td} w-[45mm] bg-grafito-claro font-bold`}>Nombre de supervisor o líder de cuadrilla</td>
                  <td className={td}>{rit.supervisor}</td>
                  <td className={`${td} w-[20mm] bg-grafito-claro font-bold`}>Firma:</td>
                  <td className={`${td} h-[12mm] w-[90mm] text-center`}>
                    {rit.firmaSupervisor && <img src={rit.firmaSupervisor} alt="Firma del supervisor" className="mx-auto h-[11mm]" />}
                  </td>
                </tr>
              </tbody>
            </table>
            <ListaFirmas desde={0} cupos={FIRMAS_HOJA} />
          </div>
        </div>
        <Pie />
      </Hoja>

      {/* ───────────── Hojas adicionales de asistentes (más de 24 firmas) ───────────── */}
      {gruposFirmas.slice(1).map((g, j) => (
        <Hoja key={`fir${j}`} n={hojaFirmas + j + 1} filas={0}>
          <Encabezado hoja={hojaFirmas + j + 1} titulo="Listado de asistentes (continuación)" />
          <div className="px-[7mm] py-[3mm]">
            <TituloSeccion>LISTADO DE ASISTENTES AL RIT · FIRMAS {g[0] + 1} A {g[0] + FIRMAS_POR_HOJA}</TituloSeccion>
            <ListaFirmas desde={g[0]} cupos={FIRMAS_POR_HOJA} />
          </div>
          <Pie />
        </Hoja>
      ))}
    </article>
  );
}
