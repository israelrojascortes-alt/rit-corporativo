/** RUT chileno: limpia puntos y guion, valida el dígito verificador y lo deja como 12345678-K. */
export function normalizaRut(v: string): string | null {
  const s = v.toUpperCase().replace(/[^0-9K]/g, "");
  if (s.length < 2) return null;
  const cuerpo = s.slice(0, -1);
  const dv = s.slice(-1);
  if (!/^\d{6,8}$/.test(cuerpo)) return null;
  let suma = 0;
  let mul = 2;
  for (let i = cuerpo.length - 1; i >= 0; i--) {
    suma += Number(cuerpo[i]) * mul;
    mul = mul === 7 ? 2 : mul + 1;
  }
  const r = 11 - (suma % 11);
  const esperado = r === 11 ? "0" : r === 10 ? "K" : String(r);
  return dv === esperado ? `${cuerpo}-${dv}` : null;
}

/** 12345678-5 → 12.345.678-5 */
export const formatoRut = (rut: string) => {
  const [c, dv] = rut.split("-");
  return c ? `${c.replace(/\B(?=(\d{3})+(?!\d))/g, ".")}-${dv}` : rut;
};
