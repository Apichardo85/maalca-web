// src/lib/csv.ts — lector de CSV sin dependencias (reportes de KDP, IngramSpark, Lulu exportados a CSV).
// Detecta el separador (coma, punto y coma o tabulador), respeta comillas y saltos de línea dentro de comillas,
// y quita el BOM. Devuelve filas de texto; la interpretación (montos, fechas) la hace quien lo usa.

export function detectDelimiter(text: string): string {
  const firstLine = text.slice(0, text.indexOf('\n') > 0 ? text.indexOf('\n') : text.length);
  const counts: [string, number][] = [',', ';', '\t'].map((d) => [d, firstLine.split(d).length - 1]);
  counts.sort((a, b) => b[1] - a[1]);
  return counts[0][1] > 0 ? counts[0][0] : ',';
}

export function parseCsv(input: string): string[][] {
  const text = input.replace(/^﻿/, '');
  const d = detectDelimiter(text);
  const rows: string[][] = [];
  let row: string[] = [];
  let field = '';
  let quoted = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (quoted) {
      if (c === '"') {
        if (text[i + 1] === '"') { field += '"'; i++; } else quoted = false;
      } else field += c;
      continue;
    }
    if (c === '"') quoted = true;
    else if (c === d) { row.push(field); field = ''; }
    else if (c === '\n' || c === '\r') {
      if (c === '\r' && text[i + 1] === '\n') i++;
      row.push(field); field = '';
      if (row.some((x) => x.trim() !== '')) rows.push(row);
      row = [];
    } else field += c;
  }
  row.push(field);
  if (row.some((x) => x.trim() !== '')) rows.push(row);
  return rows;
}

/** "1,234.56", "1.234,56", "$12.30", "(3.50)" → número; vacío o ilegible → null. */
export function parseAmount(raw: string | undefined): number | null {
  if (raw == null) return null;
  let v = raw.trim().replace(/[^\d.,()-]/g, '');
  if (!v) return null;
  const negative = v.startsWith('(') && v.endsWith(')');
  v = v.replace(/[()]/g, '');
  const lastComma = v.lastIndexOf(',');
  const lastDot = v.lastIndexOf('.');
  if (lastComma > lastDot) v = v.replace(/\./g, '').replace(',', '.');
  else v = v.replace(/,/g, '');
  const n = Number(v);
  if (!Number.isFinite(n)) return null;
  return negative ? -Math.abs(n) : n;
}
