// @ts-nocheck -- imported legacy code written for a looser tsconfig
import React, { useMemo, useRef, useState } from 'react';
import Tesseract from 'tesseract.js';
import {
  AlertTriangle,
  CalendarDays,
  Check,
  CheckCircle2,
  ImagePlus,
  Package,
  Pencil,
  Plus,
  Search,
  Trash2,
  Truck,
  Upload,
  X,
} from 'lucide-react';

export interface KedatanganItem {
  id: string;
  po: string;
  sup: string;
  dt: string; // YYYY-MM-DD
  name: string;
  qty: number;
  unit: string;
  note: string;
  done: boolean;
}

export interface ParsedPoItemDraft {
  name: string;
  qty: number;
  unit: string;
  note: string;
  nameConf?: number;
  qtyConf?: number;
  lowConfidence?: boolean;
}

export interface ParsedPoDraft {
  po: string;
  sup: string;
  dt: string;
  supConf?: number;
  dtConf?: number;
  rawText?: string;
  sourceFileName?: string;
  items: ParsedPoItemDraft[];
}

export interface EditableReviewRow {
  rowId: string;
  name: string;
  sup: string;
  qtyText: string;
  dtDisplay: string; // DD/MM/YYYY
  lowConfidence: boolean;
  warnings: string[];
}

export const KEDATANGAN_STORAGE_KEY = 'kedatangan_v1';

export function makeKedatanganUid(): string {
  return Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
}

const RESTORED_FULL_PRODUCT_NAMES: [RegExp, string][] = [
  [/^Tong\s+Tji\s+Super$/i, 'Tong Tji Super Jasmine Tea'],
  [/^Bungkus\s+Dimsum$/i, 'Bungkus Dimsum / Sushi'],
  [/^Bungkus\s+Mie\s*\/?$/i, 'Bungkus Mie / Rice Bowl'],
  [/^Bow!\s*650\s*ml$/i, 'Bowl 650ml'],
  [/^Tas\s+Spunbond$/i, 'Tas Spunbond Besar'],
];

export function cleanProductDisplayName(rawName: string): string {
  let s = String(rawName ?? '')
    .replace(/\s+/g, ' ')
    .trim();
  if (!s) return '';

  // Remove any product code prefix + dash (e.g. "Amn 101 - ", "Dry 123 - ", "WIP 005 - ", "Amn-101 - ")
  // Requires a space or hyphen between the code prefix and the digits so "Bowl 650ml" is never mistaken for a code!
  const codeWithDashMatch = s.match(
    /(?:^|\s)(?:[A-Za-z]{2,6}\s+\d{2,5}\b|[A-Za-z]{2,5}-\d{2,5}\b)\s*[-–—:]\s*(.+)$/i
  );
  if (codeWithDashMatch && codeWithDashMatch[1].trim().length >= 2) {
    s = codeWithDashMatch[1].trim();
  } else {
    s = s
      .replace(
        /^(?:(?:Amn|Dry|Wet|Frz|Pkg|Wip|Raw|Bhn|Atk|Mkt)\s+\d{2,5}\b)\s*[-–—:.,]?\s*/i,
        ''
      )
      .trim();
  }

  // Strip any remaining leading row number or stray leading punctuation
  s = s
    .replace(/^\d{1,2}\s+(?=[A-Za-z])/, '')
    .replace(/^[-–—:/]+\s*/, '')
    .trim();

  // Fix common OCR character substitutions without altering valid product names
  s = s
    .replace(/\bBow!\b/g, 'Bowl')
    .replace(/\bBunghus\b/gi, 'Bungkus')
    .replace(/\bSpumbond\b/gi, 'Spunbond')
    .replace(/\bLidTutup\b/g, 'Lid/Tutup')
    .replace(/\bIsushi\b/g, '/ Sushi')
    .replace(/\b[{}]\s*Sushi\b/g, '/ Sushi')
    .replace(/(\d+)\s*mi\b/g, '$1 ml')
    .replace(/(\d+)\s*m!\b/g, '$1ml')
    .replace(/\s*\/\s*Sushi\b/i, ' / Sushi')
    .replace(/\bMie\s*\/\s*Rice\b/i, 'Mie / Rice')
    .replace(/\s+/g, ' ')
    .trim();

  for (const [pattern, full] of RESTORED_FULL_PRODUCT_NAMES) {
    if (pattern.test(s)) {
      s = full;
      break;
    }
  }

  return s;
}

export function cleanSupplierDisplayName(rawSup: string): string {
  return String(rawSup ?? '')
    .replace(/\bP[O0]O?\s*\d{6,}[A-Z0-9/-]*\b/gi, '')
    .replace(/\b(?:Purchase\s*Date|Required\s*Date|Purchase\s*Number|Branch|Wizzmie\s*Bandar\s*Padang)\b.*$/i, '')
    .replace(/T\)I/g, 'TJI')
    .replace(/^[:.\-©;\s]+|[:.\-©;\s]+$/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

export function loadKedatanganData(): KedatanganItem[] {
  try {
    const raw = localStorage.getItem(KEDATANGAN_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter(
        (x) =>
          x &&
          typeof x === 'object' &&
          typeof x.name === 'string' &&
          typeof x.dt === 'string' &&
          !/^(?:Rice\s+Bowl|Jasmine\s+Tea|\/?\s*Sushi)$/i.test(
            cleanProductDisplayName(x.name)
          )
      )
      .map((x) => ({
        id: typeof x.id === 'string' && x.id ? x.id : makeKedatanganUid(),
        po: typeof x.po === 'string' ? x.po : '',
        sup: cleanSupplierDisplayName(typeof x.sup === 'string' ? x.sup : ''),
        dt: x.dt,
        name: cleanProductDisplayName(x.name),
        qty:
          typeof x.qty === 'number' && Number.isFinite(x.qty)
            ? x.qty
            : Number(x.qty) || 0,
        unit: typeof x.unit === 'string' && x.unit ? x.unit : 'Pcs',
        note: '',
        done: Boolean(x.done),
      }));
  } catch {
    return [];
  }
}

export function saveKedatanganData(items: KedatanganItem[]): void {
  try {
    localStorage.setItem(KEDATANGAN_STORAGE_KEY, JSON.stringify(items));
  } catch {
    // ignore storage quota errors
  }
}

const MON_MAP: Record<string, number> = {
  jan: 1,
  feb: 2,
  mar: 3,
  apr: 4,
  may: 5,
  mei: 5,
  jun: 6,
  jul: 7,
  aug: 8,
  agu: 8,
  ags: 8,
  sep: 9,
  oct: 10,
  okt: 10,
  nov: 11,
  dec: 12,
  des: 12,
};

const MONTH_NAMES_ID: Record<number, string> = {
  1: 'Januari',
  2: 'Februari',
  3: 'Maret',
  4: 'April',
  5: 'Mei',
  6: 'Juni',
  7: 'Juli',
  8: 'Agustus',
  9: 'September',
  10: 'Oktober',
  11: 'November',
  12: 'Desember',
};

function formatMonthKeyLabel(monthKey: string): string {
  const parts = monthKey.split('-').map(Number);
  if (parts.length !== 2 || parts.some((n) => Number.isNaN(n))) return monthKey;
  const [y, m] = parts;
  return `${MONTH_NAMES_ID[m] || m} ${y}`;
}

function toISO(
  d: string | number,
  m: string | number,
  y: string | number
): string {
  const numM = Number(m);
  const mm = Number.isNaN(numM)
    ? MON_MAP[String(m).toLowerCase().slice(0, 3)]
    : numM;
  if (!mm || mm < 1 || mm > 12) return '';
  const dd = Number(d);
  if (!dd || dd < 1 || dd > 31) return '';
  let yy = Number(y);
  if (yy < 100) yy += 2000;
  if (!yy || yy < 2000 || yy > 2100) return '';
  return `${yy}-${String(mm).padStart(2, '0')}-${String(dd).padStart(2, '0')}`;
}

export function isoToDdMmYyyy(iso: string): string {
  const m = String(iso ?? '')
    .trim()
    .match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!m) return String(iso ?? '').trim();
  return `${m[3]}/${m[2]}/${m[1]}`;
}

export function parseDdMmYyyyToIso(input: string): string {
  const s = String(input ?? '').trim();
  if (!s) return '';
  const isoMatch = s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/);
  if (isoMatch) {
    return toISO(isoMatch[3], isoMatch[2], isoMatch[1]);
  }
  const dmyMatch = s.match(
    /^(\d{1,2})\s*[\/\-.]\s*([A-Za-z]{3,9}|\d{1,2})\s*[\/\-.]\s*(\d{2,4})$/
  );
  if (dmyMatch) {
    return toISO(dmyMatch[1], dmyMatch[2], dmyMatch[3]);
  }
  return '';
}

function parseOcrNumber(s: string): number {
  let clean = String(s ?? '').replace(/[^\d.,]/g, '');
  if (!clean) return 0;
  // ESB PO format uses Indonesian number formatting: 1.800,00 or 5.040,00
  if (/,\d{1,2}$/.test(clean)) {
    clean = clean.replace(/\./g, '').replace(',', '.');
  } else if (/^\d{1,3}\.\d{3}\.00$/.test(clean)) {
    // e.g. OCR read comma as dot in "1.500.00" -> 1500
    clean = clean.replace(/\.00$/, '').replace(/\./g, '');
  } else if (/^\d{3,6}\.00$/.test(clean)) {
    // e.g. "1500.00" -> 1500
    clean = clean.replace(/\.00$/, '');
  } else if (/^\d{1,3}\.\d{3}$/.test(clean)) {
    // e.g. "1.800" -> 1800
    clean = clean.replace(/\./g, '');
  } else if (
    /\.\d{1,2}$/.test(clean) &&
    (clean.match(/\./g) || []).length === 1
  ) {
    clean = clean.replace(/,/g, '');
  } else {
    clean = clean.replace(/,/g, '');
  }
  return parseFloat(clean) || 0;
}

export function getTodayIso(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(
    2,
    '0'
  )}-${String(d.getDate()).padStart(2, '0')}`;
}

const UNIT_SET = new Set([
  'KG',
  'KGS',
  'GRAM',
  'GR',
  'PCS',
  'PC',
  'PES',
  'PEG',
  'POS',
  'PACK',
  'PAK',
  'PAX',
  'LTR',
  'LITER',
  'L',
  'ML',
  'BOX',
  'DUS',
  'DOS',
  'KARTON',
  'CTN',
  'ROLL',
  'ROL',
  'SAK',
  'ZAK',
  'BTL',
  'BOTOL',
  'UNIT',
  'KALENG',
  'KLG',
  'JERIGEN',
  'JRG',
  'GALON',
  'GLN',
  'SLOP',
  'BALL',
  'BAL',
  'IKAT',
  'BUNGKUS',
  'BKS',
  'PORSI',
  'PRS',
  'SET',
  'TABUNG',
  'TBG',
  'LEMBAR',
  'LBR',
  'KOLI',
  'PAIL',
  'DRUM',
  'TUBE',
  'CUP',
  'TRAY',
  'CAN',
]);

function isUnitToken(raw: string): boolean {
  const s = String(raw ?? '').trim();
  if (!s) return false;
  const upper = s.toUpperCase();
  if (UNIT_SET.has(upper)) return true;
  if (/^[A-Za-z]{2,14}\s*@\s*\d+[A-Za-z0-9.,/%-]*$/i.test(s)) return true;
  const prefix = upper.split(/[@/(\-]/)[0].trim();
  if (prefix && UNIT_SET.has(prefix) && /\d/.test(upper)) return true;
  return false;
}

export function formatUnitDisplay(raw: string): string {
  const s = String(raw ?? '').trim();
  if (!s) return 'Pcs';
  if (s.includes('@')) return s.replace(/\s+/g, '');
  const u = s.toUpperCase();
  if (u === 'PCS' || u === 'PC' || u === 'PES' || u === 'PEG' || u === 'POS') {
    return 'Pcs';
  }
  if (u === 'KGS' || u === 'KG') return 'KG';
  if (u === 'GRAM' || u === 'GR') return 'Gr';
  if (u === 'PAK' || u === 'PAX' || u === 'PACK') return 'Pack';
  if (u === 'LITER' || u === 'L' || u === 'LTR') return 'Ltr';
  if (u === 'DOS' || u === 'DUS') return 'Dus';
  if (u === 'KARTON' || u === 'CTN') return 'Karton';
  if (u === 'BOTOL' || u === 'BTL') return 'Botol';
  if (u === 'ROL' || u === 'ROLL') return 'Roll';
  return s;
}

export function formatQtyNum(n: number): string {
  if (!Number.isFinite(n)) return '0';
  return n.toLocaleString('id-ID');
}

export function formatQtyWithUnit(qty: number, unit: string): string {
  const qStr = formatQtyNum(qty);
  const uStr = formatUnitDisplay(unit);
  return uStr ? `${qStr} ${uStr}` : qStr;
}

export function parseEditableQtyAndUnit(rawInput: string): {
  qty: number;
  unit: string;
} {
  const trimmed = String(rawInput ?? '').trim();
  if (!trimmed) return { qty: 0, unit: 'Pcs' };
  const m = trimmed.match(/^([\d.,]+)\s*(.*)$/);
  if (!m) {
    return { qty: parseOcrNumber(trimmed), unit: 'Pcs' };
  }
  const qty = parseOcrNumber(m[1]);
  const unitRaw = m[2].trim();
  return {
    qty,
    unit: unitRaw ? formatUnitDisplay(unitRaw) : 'Pcs',
  };
}

interface TsvWord {
  x: number;
  y: number;
  w: number;
  h: number;
  right: number;
  bottom: number;
  cx: number;
  cy: number;
  conf: number;
  text: string;
}

function parseTsvWords(tsv: string): TsvWord[] {
  const words: TsvWord[] = [];
  for (const line of String(tsv ?? '').split('\n')) {
    if (!line.startsWith('5\t')) continue;
    const p = line.split('\t');
    const text = (p[11] || '').trim();
    if (!text) continue;
    const x = Number(p[6]) || 0;
    const y = Number(p[7]) || 0;
    const w = Number(p[8]) || 0;
    const h = Number(p[9]) || 0;
    const conf = Number(p[10]) || 0;
    words.push({
      x,
      y,
      w,
      h,
      right: x + w,
      bottom: y + h,
      cx: x + w / 2,
      cy: y + h / 2,
      conf,
      text,
    });
  }
  return words;
}

/**
 * Spatial Bounding-Box & TSV Parser for Purchase Orders.
 * Groups recognized words by their 2D (x, y) coordinates into header fields and table columns:
 * - Supplier (strictly from the Supplier row, never Company or Branch)
 * - Required Date (strictly from Required Date row, never Purchase Date)
 * - Product Name (multi-line grouped within the item row band, stripping the leading item code + dash)
 * - Unit & Qty (strictly from the Unit and Qty columns, ignoring Price, Discount, VAT, Total, and NOTES)
 */
export function parsePOFromTsvAndText(
  tsv: string,
  rawText: string
): ParsedPoDraft {
  const words = parseTsvWords(tsv);
  if (words.length < 10) {
    return parsePOFromOcrText(rawText);
  }

  const heights = words
    .map((w) => w.h)
    .filter((h) => h >= 8 && h <= 140)
    .sort((a, b) => a - b);
  const medianH = heights[Math.floor(heights.length / 2)] || 28;

  // Locate Table Header row ("No.", "Product Name", "Unit", "Qty", "Price", "Discount", "VAT", "Total")
  const headerKeywords = words.filter((w) =>
    /^(?:Product|Name|Unit|Qty|aty|Price|Discount|VAT|Total)$/i.test(
      w.text.replace(/[^A-Za-z]/g, '')
    )
  );

  let tableHeaderY = 0;
  const colCenters: Record<string, number> = {};

  if (headerKeywords.length >= 3) {
    // Find Y cluster with maximum header keywords
    let bestCluster: TsvWord[] = [];
    for (const candidate of headerKeywords) {
      const cluster = headerKeywords.filter(
        (w) => Math.abs(w.cy - candidate.cy) <= medianH * 1.4
      );
      if (cluster.length > bestCluster.length) {
        bestCluster = cluster;
      }
    }
    if (bestCluster.length >= 3) {
      tableHeaderY =
        bestCluster.reduce((sum, w) => sum + w.cy, 0) / bestCluster.length;
      const rowWords = words.filter(
        (w) => Math.abs(w.cy - tableHeaderY) <= medianH * 1.4
      );
      for (const hw of rowWords) {
        const k = hw.text.replace(/[^A-Za-z]/g, '').toLowerCase();
        if (k === 'no') colCenters.no = hw.cx;
        else if (k === 'product') colCenters.product = hw.x;
        else if (k === 'name') colCenters.name = hw.cx;
        else if (k === 'unit') colCenters.unit = hw.cx;
        else if (k === 'qty' || k === 'aty') colCenters.qty = hw.cx;
        else if (k === 'price') colCenters.price = hw.cx;
        else if (k === 'discount') colCenters.discount = hw.cx;
        else if (k === 'vat') colCenters.vat = hw.cx;
        else if (k === 'total') colCenters.total = hw.cx;
      }
    }
  }

  // If table header wasn't detected via bounding boxes, fall back to text parser
  if (!tableHeaderY || (!colCenters.qty && !colCenters.unit)) {
    return parsePOFromOcrText(rawText);
  }

  const topWords = words.filter((w) => w.cy < tableHeaderY - medianH * 0.8);

  // 1. Extract PO Number
  let poNumber = '';
  const poWord = topWords.find((w) =>
    /^P[O0]O?\d{6,}[A-Z0-9/-]*$/i.test(w.text)
  );
  if (poWord) {
    poNumber = poWord.text.replace(/^p[o0]o?/i, 'PO').toUpperCase();
  }

  // 2. Extract Required Date (Strictly from Required Date label, never Purchase Date)
  let requiredDateIso = '';
  let requiredDateConf = 0;

  const reqLabel = topWords.find((w) =>
    /^Re[gq]uired$/i.test(w.text.replace(/[^A-Za-z]/g, ''))
  );
  const dateTokenRe =
    /^(\d{1,2})\s*[\/\-.]\s*([A-Za-z]{3,9}|\d{1,2})\s*[\/\-.]\s*(\d{4})$/;
  const dateTokens = topWords.filter((w) => dateTokenRe.test(w.text));

  if (reqLabel && dateTokens.length > 0) {
    const rightDates = dateTokens.filter((d) => d.x > reqLabel.x);
    const pool = rightDates.length > 0 ? rightDates : dateTokens;
    const closest = [...pool].sort(
      (a, b) => Math.abs(a.cy - reqLabel.cy) - Math.abs(b.cy - reqLabel.cy)
    )[0];
    if (closest && Math.abs(closest.cy - reqLabel.cy) <= medianH * 1.8) {
      const m = closest.text.match(dateTokenRe);
      if (m) {
        requiredDateIso = toISO(m[1], m[2], m[3]);
        requiredDateConf = Math.round(closest.conf);
      }
    }
  }

  // Fallback for Required Date if split across words or slightly different spacing
  if (!requiredDateIso) {
    // Check tokens on the same horizontal band as reqLabel
    if (reqLabel) {
      const bandTokens = topWords
        .filter(
          (w) =>
            w.x > reqLabel.right &&
            Math.abs(w.cy - reqLabel.cy) <= medianH * 1.1
        )
        .sort((a, b) => a.x - b.x);
      const joinedBand = bandTokens.map((w) => w.text).join(' ');
      const mBand = joinedBand.match(
        /(\d{1,2})\s*[\/\-.]\s*([A-Za-z]{3,9}|\d{1,2})\s*[\/\-.]\s*(\d{4})/
      );
      if (mBand) {
        requiredDateIso = toISO(mBand[1], mBand[2], mBand[3]);
        requiredDateConf = bandTokens.length
          ? Math.round(
              bandTokens.reduce((s, w) => s + w.conf, 0) / bandTokens.length
            )
          : 75;
      }
    }
  }

  // Second fallback: compare all header dates and pick Required Date (always >= Purchase Date)
  if (!requiredDateIso) {
    const dre =
      /(\d{1,2})\s*[\/\-.]\s*([A-Za-z]{3,9}|\d{1,2})\s*[\/\-.]\s*(\d{4})/g;
    const allDates = [...String(rawText ?? '').matchAll(dre)]
      .map((m) => toISO(m[1], m[2], m[3]))
      .filter(Boolean)
      .sort();
    if (allDates.length > 0) {
      requiredDateIso = allDates[allDates.length - 1];
      requiredDateConf = 75;
    }
  }

  // 3. Extract Supplier (Strictly between "Purchase Type" and "Branch" on the left side, never Company or Branch)
  let supplier = '';
  let supplierConf = 0;

  const supLabel = topWords.find((w) =>
    /^Supplier$/i.test(w.text.replace(/[^A-Za-z]/g, ''))
  );
  const branchLabel = topWords.find((w) =>
    /^Branch$/i.test(w.text.replace(/[^A-Za-z]/g, ''))
  );
  const typeLabel = topWords.find(
    (w) =>
      /^Type$/i.test(w.text.replace(/[^A-Za-z]/g, '')) &&
      (!supLabel || w.cy < supLabel.cy)
  );
  const purchaseLeftLabel = topWords.find(
    (w) =>
      /^Purchase$/i.test(w.text.replace(/[^A-Za-z]/g, '')) &&
      (!supLabel ||
        (Math.abs(w.x - supLabel.x) < medianH * 3 && w.cy < supLabel.cy))
  );

  // Right-side header labels ("Purchase Number", "Purchase Date", "Required Date", "Due Days")
  const rightHeaderLabels = topWords.filter(
    (w) =>
      /^(?:Purchase|Required|Due|Currency|Rate)$/i.test(
        w.text.replace(/[^A-Za-z]/g, '')
      ) && w.x > (supLabel ? supLabel.right + medianH * 3 : 700)
  );
  const rightColMinX = rightHeaderLabels.length
    ? Math.min(...rightHeaderLabels.map((w) => w.x)) - medianH * 0.5
    : Infinity;

  if (supLabel) {
    const minValX = supLabel.right + 4;
    const topBoundY = typeLabel
      ? typeLabel.bottom + 2
      : purchaseLeftLabel
      ? purchaseLeftLabel.bottom + 2
      : supLabel.y - medianH * 1.1;
    const bottomBoundY = branchLabel
      ? branchLabel.y - 2
      : supLabel.bottom + medianH * 1.3;

    const supTokens = topWords.filter(
      (w) =>
        w.x >= minValX &&
        w.right <= rightColMinX &&
        w.cy >= topBoundY &&
        w.cy <= bottomBoundY &&
        !/^[:.\-©;]+$/.test(w.text) &&
        !/^(?:Goods|Wizzmie|Bandar|Padang|Company|079)$/i.test(w.text)
    );

    const supLines: { cy: number; tokens: TsvWord[] }[] = [];
    for (const tk of [...supTokens].sort((a, b) => a.cy - b.cy)) {
      let ln = supLines.find((l) => Math.abs(l.cy - tk.cy) <= medianH * 0.65);
      if (!ln) {
        ln = { cy: tk.cy, tokens: [] };
        supLines.push(ln);
      }
      ln.tokens.push(tk);
    }
    supLines.sort((a, b) => a.cy - b.cy);
    const orderedSup = supLines.flatMap((l) =>
      l.tokens.sort((a, b) => a.x - b.x)
    );
    supplier = cleanSupplierDisplayName(
      orderedSup.map((t) => t.text).join(' ')
    );
    if (orderedSup.length > 0) {
      supplierConf = Math.round(
        orderedSup.reduce((s, t) => s + t.conf, 0) / orderedSup.length
      );
    }
  }

  // 4. Parse Table Items by Column X-Boundaries and Row Y-Bands
  const unitCenterX = colCenters.unit || (colCenters.qty ? colCenters.qty - medianH * 8 : 700);
  const qtyCenterX = colCenters.qty || unitCenterX + medianH * 8;
  const priceCenterX = colCenters.price || qtyCenterX + medianH * 8;
  const nameRightAnchor = colCenters.name || (colCenters.product ? colCenters.product + medianH * 4 : unitCenterX - medianH * 6);

  const unitMinX = (nameRightAnchor + unitCenterX) / 2 - medianH * 0.6;
  const unitMaxX = (unitCenterX + qtyCenterX) / 2;
  const qtyMinX = unitMaxX;
  const qtyMaxX = (qtyCenterX + priceCenterX) / 2;

  const tableBodyWords = words.filter(
    (w) => w.cy > tableHeaderY + medianH * 0.75
  );

  // Determine bottom of table (Grand Total, Terbilang words at bottom-left, or Additional Information)
  const grandWord = tableBodyWords.find((w) =>
    /^Grand$/i.test(w.text.replace(/[^A-Za-z]/g, ''))
  );
  const addInfoWord = tableBodyWords.find((w) =>
    /^Additional$/i.test(w.text.replace(/[^A-Za-z]/g, ''))
  );
  const terbilangWord = tableBodyWords.find(
    (w) =>
      w.x < unitMinX &&
      /^(?:Satu|Dua|Tiga|Empat|Lima|Enam|Tujuh|Delapan|Sembilan|Sepuluh|Sebelas|Seratus|Seribu)$/i.test(
        w.text.replace(/[^A-Za-z]/g, '')
      )
  );

  const tableEndY = Math.min(
    grandWord ? grandWord.y - medianH * 0.35 : Infinity,
    terbilangWord ? terbilangWord.y - medianH * 0.35 : Infinity,
    addInfoWord ? addInfoWord.y - medianH * 0.35 : Infinity
  );

  const activeTableWords = tableBodyWords.filter((w) => w.cy < tableEndY);

  // Identify NOTES rows so they are strictly excluded from product names, units, and quantities
  const notesWords = activeTableWords.filter(
    (w) =>
      w.x < unitMinX &&
      /^(?:NOTES?|WoTES|oTES|N0TES)$/i.test(w.text.replace(/[^A-Za-z0-9]/g, ''))
  );
  const notesYs = notesWords.map((w) => w.cy);

  const isOnNotesRow = (cy: number) =>
    notesYs.some((ny) => Math.abs(cy - ny) <= medianH * 0.6);

  // Find every Qty cell in [qtyMinX, qtyMaxX]
  const qtyTokens = activeTableWords
    .filter(
      (w) =>
        w.cx >= qtyMinX &&
        w.cx <= qtyMaxX &&
        /\d/.test(w.text) &&
        !isOnNotesRow(w.cy)
    )
    .sort((a, b) => a.cy - b.cy);

  // Merge any Qty tokens that belong to the same row (e.g. if thousands separator split)
  const mergedQtyRows: { cy: number; text: string; conf: number }[] = [];
  for (const qt of qtyTokens) {
    const existing = mergedQtyRows.find(
      (r) => Math.abs(r.cy - qt.cy) <= medianH * 0.6
    );
    if (existing) {
      existing.text += qt.text;
      existing.conf = Math.min(existing.conf, qt.conf);
    } else {
      mergedQtyRows.push({ cy: qt.cy, text: qt.text, conf: qt.conf });
    }
  }

  const noColMaxX = colCenters.no
    ? colCenters.no + medianH * 1.05
    : colCenters.product
    ? colCenters.product - medianH * 1.5
    : 165;

  const items: ParsedPoItemDraft[] = [];

  for (let idx = 0; idx < mergedQtyRows.length; idx++) {
    const qRow = mergedQtyRows[idx];
    const prevQtyY = idx > 0 ? mergedQtyRows[idx - 1].cy : tableHeaderY;
    const nextQtyY =
      idx < mergedQtyRows.length - 1 ? mergedQtyRows[idx + 1].cy : tableEndY;

    // Use NOTES row Y between items as an exact horizontal divider if present
    const noteAbove = notesYs
      .filter((ny) => ny > prevQtyY && ny < qRow.cy)
      .pop();
    const noteBelow = notesYs.find((ny) => ny > qRow.cy && ny < nextQtyY);

    const bandTop = noteAbove
      ? noteAbove + medianH * 0.55
      : idx === 0
      ? tableHeaderY + medianH * 0.65
      : (prevQtyY + qRow.cy) / 2;

    const bandBottom = noteBelow
      ? noteBelow - medianH * 0.55
      : idx === mergedQtyRows.length - 1
      ? tableEndY
      : (qRow.cy + nextQtyY) / 2;

    // 4a. Unit token in [unitMinX, unitMaxX] within [bandTop, bandBottom]
    const unitTokens = activeTableWords
      .filter(
        (w) =>
          w.cy >= bandTop &&
          w.cy <= bandBottom &&
          w.cx >= unitMinX &&
          w.cx <= unitMaxX &&
          !isOnNotesRow(w.cy)
      )
      .sort((a, b) => a.x - b.x);

    const rawUnit = unitTokens.map((w) => w.text).join('').trim() || 'Pcs';
    const unitDisplay = formatUnitDisplay(rawUnit);

    // 4b. Product Name tokens in [0, unitMinX) within [bandTop, bandBottom]
    // Exclude standalone row numbers ("1", "2", "3", "4") in the No. column
    const nameTokens = activeTableWords.filter(
      (w) =>
        w.cy >= bandTop &&
        w.cy <= bandBottom &&
        w.cx < unitMinX &&
        !isOnNotesRow(w.cy) &&
        !(w.cx <= noColMaxX && /^\d{1,2}$/.test(w.text))
    );

    // Cluster nameTokens into visual lines by cy (top-to-bottom), then sort each line left-to-right by x
    const nameLines: { cy: number; words: TsvWord[] }[] = [];
    for (const nw of [...nameTokens].sort((a, b) => a.cy - b.cy)) {
      let nl = nameLines.find((l) => Math.abs(l.cy - nw.cy) <= medianH * 0.55);
      if (!nl) {
        nl = { cy: nw.cy, words: [] };
        nameLines.push(nl);
      }
      nl.words.push(nw);
    }
    nameLines.sort((a, b) => a.cy - b.cy);

    const orderedNameTokens = nameLines.flatMap((l) =>
      l.words.sort((a, b) => a.x - b.x)
    );

    // Use the product code + dash as the exact anchor for where the product name starts
    // Example tokens: ["Amn", "101", "-", "Bowl", "650ml"] or ["Dry", "123", "-", "Bungkus", "Dimsum", "/", "Sushi"]
    const rawJoinedName = orderedNameTokens.map((w) => w.text).join(' ');
    const cleanName = cleanProductDisplayName(rawJoinedName);

    const nameConf = orderedNameTokens.length
      ? Math.round(
          orderedNameTokens.reduce((s, w) => s + w.conf, 0) /
            orderedNameTokens.length
        )
      : 0;
    const qtyVal = parseOcrNumber(qRow.text);
    const qtyConf = Math.round(qRow.conf);
    const lowConfidence =
      !cleanName ||
      qtyVal <= 0 ||
      nameConf < 65 ||
      qtyConf < 65 ||
      supplierConf < 65 ||
      requiredDateConf < 65;

    if (cleanName || qtyVal > 0) {
      items.push({
        name: cleanName,
        qty: qtyVal,
        unit: unitDisplay,
        note: '',
        nameConf,
        qtyConf,
        lowConfidence,
      });
    }
  }

  if (items.length === 0) {
    return parsePOFromOcrText(rawText);
  }

  return {
    po: poNumber,
    sup: supplier,
    dt: requiredDateIso,
    supConf: supplierConf,
    dtConf: requiredDateConf,
    rawText,
    items,
  };
}

export function parsePOFromOcrText(text: string): ParsedPoDraft {
  const out: ParsedPoDraft = {
    po: '',
    sup: '',
    dt: '',
    supConf: 80,
    dtConf: 80,
    rawText: text,
    items: [],
  };
  const t = String(text ?? '').replace(/\r/g, '');
  const lines = t
    .split('\n')
    .map((l) => l.replace(/^[|:;.\s©]+|[|:;\s©]+$/g, '').trim())
    .filter(Boolean);

  // 1. Extract PO Number
  const mPO = t.match(/\bP[O0]O?\s*\d{6,}[A-Z0-9/-]*/i);
  if (mPO) {
    out.po = mPO[0]
      .replace(/\s+/g, '')
      .replace(/^p[o0]o?/i, 'PO')
      .toUpperCase();
  }

  // 2. Extract Required Date (Strictly prefer explicit Required Date line; fallback to latest header date)
  const reqLineMatch = t.match(
    /Required\s*Date\s*[:\-©.]?\s*(\d{1,2})\s*[\/\-.]\s*([A-Za-z]{3,9}|\d{1,2})\s*[\/\-.]\s*(\d{4})/i
  );
  if (reqLineMatch) {
    out.dt = toISO(reqLineMatch[1], reqLineMatch[2], reqLineMatch[3]);
  }
  if (!out.dt) {
    const dre =
      /(\d{1,2})\s*[\/\-.]\s*([A-Za-z]{3,9}|\d{1,2})\s*[\/\-.]\s*(\d{4})/g;
    const allDates = [...t.matchAll(dre)]
      .map((m) => toISO(m[1], m[2], m[3]))
      .filter(Boolean)
      .sort();
    if (allDates.length) {
      out.dt = allDates[allDates.length - 1];
    }
  }

  // 3. Extract Supplier
  const supParts: string[] = [];
  for (let i = 0; i < lines.length; i++) {
    const l = lines[i];
    if (/^(?:No\.?|Product\s*Name|Unit|Qty|Price|Total)$/i.test(l)) break;

    const inlineSup = l.match(/^Supplier\s*[:\-©]?\s*(.+)/i);
    if (inlineSup && inlineSup[1].trim().length > 2) {
      const cleaned = inlineSup[1]
        .split(/\b(?:Purchase\s*Date|Required\s*Date|Branch)\b/i)[0]
        .replace(/^[©:.\-\s]+/, '')
        .trim();
      if (cleaned) supParts.push(cleaned);
      const nextCand = lines[i + 1] || '';
      if (
        nextCand &&
        /^[A-Z0-9().&\s\-]+\)?$/.test(nextCand) &&
        nextCand.length < 30 &&
        !/^(?:Purchase|Goods|P[O0]O?\d|\d{1,2}\/|Branch|Wizzmie|Required|Due|JI\.|Jl\.|Address|Currency|IDR|Padang|Barat|Rate|Company|079)/i.test(
          nextCand
        )
      ) {
        supParts.push(nextCand);
      }
      break;
    }

    if (/^Supplier$/i.test(l)) {
      for (const idx of [i - 3, i - 2, i - 1, i + 1, i + 2]) {
        const cand = lines[idx] || '';
        if (!cand) continue;
        if (
          /^(?:Purchase|Goods|P[O0]O?\d|\d{1,2}\/|Branch|Wizzmie|Required|Due|JI\.|Jl\.|Address|Currency|IDR|Padang|Barat|Rate|Company|079)/i.test(
            cand
          )
        ) {
          continue;
        }
        if (/^[A-Z0-9().&\s\-]+$/.test(cand) && cand.length >= 3) {
          supParts.push(cand);
        }
      }
      break;
    }
  }

  if (supParts.length) {
    out.sup = cleanSupplierDisplayName(
      [...new Set(supParts)]
        .join(' ')
        .replace(/\(\s+/g, '(')
        .replace(/\s+\)/g, ')')
    );
  } else {
    const mPt = t.match(
      /\b((?:PT|CV|UD|DEPOT|TOKO)\.?\s+[A-Z0-9][A-Z0-9 .,&()\-]{2,45})/i
    );
    if (mPt) {
      out.sup = cleanSupplierDisplayName(
        mPt[1]
          .split(/\b(?:Purchase|Branch|Required|Delivery|Address|Date)\b/i)[0]
          .trim()
      );
    }
  }

  // 4. Parse Table Items
  let tableStart = 0;
  for (let i = 0; i < lines.length; i++) {
    if (
      /^(?:Total|VAT|Discount|Price|Qty|Product\s*Name)$/i.test(lines[i]) ||
      /No\.?\s+Product\s+Name/i.test(lines[i])
    ) {
      tableStart = i + 1;
    }
  }

  const STOP_TABLE_RE =
    /^(?:Grand\s*Total|Subtotal|Sub\s*Total|Additional\s*Information|Status\b|Authorized\b|(?:Satu|Dua|Tiga|Empat|Lima|Enam|Tujuh|Delapan|Sembilan|Sepuluh|Sebelas|Seratus|Seribu)\s+(?:puluh|ratus|ribu|juta|belas))/i;
  const HEADER_TOKEN_RE =
    /^(?:No\.?|Product\s*Name|Unit|Qty|Price|Discount|VAT|Total)$/i;

  let i = tableStart;
  let currentNameParts: string[] = [];
  let lastItem: ParsedPoItemDraft | null = null;

  while (i < lines.length) {
    const l = lines[i];
    if (STOP_TABLE_RE.test(l) || /Grand\s*Total/i.test(l)) break;
    if (HEADER_TOKEN_RE.test(l)) {
      i++;
      continue;
    }

    // Skip NOTES rows completely (we only extract Nama Barang, Supplier, Qty, Tanggal Kedatangan)
    if (/^(?:NOTES?|WoTES|oTES)$/i.test(l)) {
      if (
        lines[i + 1] &&
        !HEADER_TOKEN_RE.test(lines[i + 1]) &&
        !STOP_TABLE_RE.test(lines[i + 1]) &&
        !/^(?:\d{1,2}\s+)?(?:[A-Za-z]{2,6}\s*\d{2,5})\s*[-–—:]/i.test(
          lines[i + 1]
        )
      ) {
        i += 2;
        continue;
      }
      i++;
      continue;
    }

    if (/^NOTES?\s+[:\-]?\s*(.+)$/i.test(l)) {
      i++;
      continue;
    }

    const singleLineMatch = l.match(
      /^(?:\d{1,2}\s+)?([A-Za-z0-9][A-Za-z0-9\s\-/().,&+_]{2,65}?)\s+([A-Za-z]{2,14}@[A-Za-z0-9.,/%-]+|KG|KGS|PCS|PC|PES|PEG|POS|PACK|PAK|LTR|BOX|DUS|ROLL|SAK|GR|ZAK|BTL|CTN|UNIT|GALON|JERIGEN|TABUNG|SLOP|BALL|KALENG|PAIL|DRUM|TUBE|CUP|TRAY)\s+([\d.,]+)(?:\s|$)/i
    );
    if (singleLineMatch) {
      const rawMatchedName = singleLineMatch[1].trim();
      const combinedRaw =
        currentNameParts.length > 0 &&
        !/^(?:[A-Za-z]{2,6}\s*\d{2,5})\s*[-–—:]/i.test(rawMatchedName)
          ? [...currentNameParts, rawMatchedName].join(' ')
          : rawMatchedName;
      const item: ParsedPoItemDraft = {
        name: cleanProductDisplayName(combinedRaw),
        unit: formatUnitDisplay(singleLineMatch[2]),
        qty: parseOcrNumber(singleLineMatch[3]),
        note: '',
        nameConf: 80,
        qtyConf: 80,
      };
      out.items.push(item);
      lastItem = item;
      currentNameParts = [];
      i++;
      continue;
    }

    if (/^\d{1,2}$/.test(l)) {
      i++;
      continue;
    }

    if (
      isUnitToken(l) &&
      currentNameParts.length > 0 &&
      lines[i + 1] &&
      /^[\d.,]+$/.test(lines[i + 1])
    ) {
      const qtyVal = parseOcrNumber(lines[i + 1]);
      const fullName = cleanProductDisplayName(currentNameParts.join(' '));
      const item: ParsedPoItemDraft = {
        name: fullName,
        unit: formatUnitDisplay(l),
        qty: qtyVal,
        note: '',
        nameConf: 80,
        qtyConf: 80,
      };
      out.items.push(item);
      lastItem = item;
      currentNameParts = [];
      i += 2;
      while (
        i < lines.length &&
        /^[\d.,\s]+$/.test(lines[i]) &&
        !/^\d{1,2}$/.test(lines[i])
      ) {
        i++;
      }
      continue;
    }

    if (
      currentNameParts.length > 0 &&
      !/^[\d.,]+$/.test(l) &&
      l.length <= 20 &&
      lines[i + 1] &&
      /^\d+(?:[.,]\d+)?$/.test(lines[i + 1]) &&
      lines[i + 2] &&
      /^\d[\d.,]*$/.test(lines[i + 2])
    ) {
      const qtyVal = parseOcrNumber(lines[i + 1]);
      const fullName = cleanProductDisplayName(currentNameParts.join(' '));
      const item: ParsedPoItemDraft = {
        name: fullName,
        unit: formatUnitDisplay(l),
        qty: qtyVal,
        note: '',
        nameConf: 75,
        qtyConf: 75,
      };
      out.items.push(item);
      lastItem = item;
      currentNameParts = [];
      i += 2;
      while (
        i < lines.length &&
        /^[\d.,\s]+$/.test(lines[i]) &&
        !/^\d{1,2}$/.test(lines[i])
      ) {
        i++;
      }
      continue;
    }

    if (/^[\d.,]+$/.test(l)) {
      i++;
      continue;
    }

    const cleanedPart = l
      .replace(/^\d{1,2}\s+(?=[A-Za-z]{2,})/, '')
      .replace(/^(?:pon|mn)\s+(\d{2,4}\s*-)/i, 'Amn $1')
      .trim();
    if (cleanedPart) {
      const startsWithProductCode =
        /^(?:[A-Za-z]{2,6}\s*\d{2,5}|[A-Za-z]{2,5}-\d{2,5})\s*[-–—:]/i.test(
          cleanedPart
        );
      const nextLine = (lines[i + 1] || '').trim();
      const nextIsCodeOrStopOrNotes =
        !nextLine ||
        /^(?:NOTES?|WoTES|oTES)\b/i.test(nextLine) ||
        STOP_TABLE_RE.test(nextLine) ||
        /Grand\s*Total/i.test(nextLine) ||
        /^(?:\d{1,2}\s+)?(?:[A-Za-z]{2,6}\s*\d{2,5}|[A-Za-z]{2,5}-\d{2,5})\s*[-–—:]/i.test(
          nextLine
        ) ||
        (/^\d{1,2}$/.test(nextLine) &&
          /^(?:[A-Za-z]{2,6}\s*\d{2,5}|[A-Za-z]{2,5}-\d{2,5})\s*[-–—:]/i.test(
            (lines[i + 2] || '').trim()
          ));

      if (
        lastItem &&
        currentNameParts.length === 0 &&
        !startsWithProductCode &&
        (/^\/\s*[A-Za-z]/.test(cleanedPart) ||
          /\/\s*$/.test(lastItem.name) ||
          nextIsCodeOrStopOrNotes)
      ) {
        lastItem.name = cleanProductDisplayName(
          `${lastItem.name} ${cleanedPart}`
        );
      } else {
        currentNameParts.push(cleanedPart);
      }
    }
    i++;
  }

  return out;
}

/**
 * Multi-method HTML5 Canvas preprocessing:
 * 1. Method A ('soft_gray'): 3.2x high-resolution upscaling with natural grayscale & gentle percentile contrast stretch
 *    that preserves thin characters ('l', '/', 'i', '650ml', 'Kecil') without binary clipping.
 * 2. Method B ('adaptive'): 3.2x upscaling with local adaptive contrast enhancement for low-contrast photos.
 */
async function preprocessPoImageForOcr(
  file: File,
  mode: 'soft_gray' | 'adaptive' = 'soft_gray'
): Promise<string> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      try {
        const origW = img.naturalWidth || img.width || 800;
        const origH = img.naturalHeight || img.height || 500;
        // Ensure target width is ~2300-2600px so 8px font becomes ~28px for Tesseract v5
        const scale =
          origW < 900
            ? 3.4
            : origW < 1400
            ? Math.min(3.0, Math.max(2.2, 2400 / origW))
            : 1.5;
        const targetW = Math.round(origW * scale);
        const targetH = Math.round(origH * scale);

        const canvas = document.createElement('canvas');
        canvas.width = targetW;
        canvas.height = targetH;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          URL.revokeObjectURL(url);
          resolve(URL.createObjectURL(file));
          return;
        }

        ctx.fillStyle = '#FFFFFF';
        ctx.fillRect(0, 0, targetW, targetH);
        ctx.imageSmoothingEnabled = true;
        ctx.imageSmoothingQuality = 'high';
        ctx.drawImage(img, 0, 0, targetW, targetH);

        const imgData = ctx.getImageData(0, 0, targetW, targetH);
        const d = imgData.data;

        if (mode === 'soft_gray') {
          // Gentle grayscale & contrast stretch [12..245] -> [0..255] with gamma 0.92
          // Preserves anti-aliased thin strokes ('l', '/', 'i')
          for (let i = 0; i < d.length; i += 4) {
            const lum = 0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2];
            let norm = (lum - 14) / (244 - 14);
            if (norm < 0) norm = 0;
            if (norm > 1) norm = 1;
            const val = Math.round(Math.pow(norm, 0.92) * 255);
            d[i] = val;
            d[i + 1] = val;
            d[i + 2] = val;
          }
        } else {
          // Stronger contrast stretch for faded / unevenly lit images without harsh binary cutoff
          for (let i = 0; i < d.length; i += 4) {
            const lum = 0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2];
            const stretched =
              lum > 228
                ? 255
                : lum < 45
                ? 0
                : Math.round(((lum - 45) / 183) * 255);
            d[i] = stretched;
            d[i + 1] = stretched;
            d[i + 2] = stretched;
          }
        }

        ctx.putImageData(imgData, 0, 0);

        const dataUrl = canvas.toDataURL('image/png');
        URL.revokeObjectURL(url);
        resolve(dataUrl);
      } catch (err) {
        URL.revokeObjectURL(url);
        reject(err);
      }
    };
    img.onerror = (err) => {
      URL.revokeObjectURL(url);
      reject(err);
    };
    img.src = url;
  });
}

function scoreParsedDraft(draft: ParsedPoDraft): number {
  if (!draft) return 0;
  let score = draft.items.length * 100;
  if (draft.sup && draft.sup.length >= 3) score += 45;
  if (draft.dt && /^\d{4}-\d{2}-\d{2}$/.test(draft.dt)) score += 45;
  for (const it of draft.items) {
    if (it.name && it.name.length >= 3) score += 25;
    if (it.qty > 0) score += 25;
    score += Math.round(((it.nameConf ?? 75) + (it.qtyConf ?? 75)) / 10);
  }
  return score;
}

export async function runPoImageOcrBatch(
  files: { blob: Blob; name: string }[],
  onProgress?: (statusText: string, pct: number) => void
): Promise<ParsedPoDraft[]> {
  if (!files.length) return [];

  const totalFiles = files.length;
  let currentFileIndex = 0;

  onProgress?.(
    totalFiles > 1
      ? `Menyiapkan pembacaan untuk ${totalFiles} gambar PO...`
      : 'Menyiapkan pembacaan gambar PO...',
    5
  );

  const worker = await Tesseract.createWorker('eng', 1, {
    logger: (m) => {
      if (m.status === 'recognizing text') {
        const filePct = Math.max(
          10,
          Math.min(98, Math.round((m.progress || 0) * 100))
        );
        const overallPct = Math.max(
          8,
          Math.min(
            99,
            Math.round(((currentFileIndex + filePct / 100) / totalFiles) * 100)
          )
        );
        onProgress?.(
          totalFiles > 1
            ? `[Gambar ${currentFileIndex + 1}/${totalFiles}] Membaca tabel PO... ${filePct}%`
            : `Membaca tabel PO... ${filePct}%`,
          overallPct
        );
      }
    },
  });

  const results: ParsedPoDraft[] = [];

  try {
    for (let idx = 0; idx < totalFiles; idx++) {
      currentFileIndex = idx;
      const item = files[idx];
      const basePct = Math.max(5, Math.round((idx / totalFiles) * 100));

      try {
        onProgress?.(
          totalFiles > 1
            ? `[Gambar ${idx + 1}/${totalFiles}] Meningkatkan resolusi & ketajaman gambar...`
            : 'Meningkatkan resolusi & ketajaman gambar...',
          basePct
        );

        const asFile = new File([item.blob], item.name || `po-${idx + 1}.jpg`, {
          type: item.blob.type || 'image/jpeg',
        });

        // Method 1: High-res 3.4x soft grayscale preprocessing + PSM 11 with TSV bounding boxes
        const softDataUrl = await preprocessPoImageForOcr(asFile, 'soft_gray');
        await worker.setParameters({
          tessedit_pageseg_mode: '11',
          preserve_interword_spaces: '1',
        });
        const res11 = await worker.recognize(
          softDataUrl,
          {},
          { text: true, tsv: true }
        );
        let bestDraft = parsePOFromTsvAndText(
          res11?.data?.tsv ?? '',
          res11?.data?.text ?? ''
        );

        // If items or header fields are incomplete, try Method 2 (Adaptive contrast + PSM 11 & PSM 6) and pick highest score
        if (
          bestDraft.items.length === 0 ||
          !bestDraft.sup ||
          !bestDraft.dt ||
          bestDraft.items.some((x) => !x.name || x.qty <= 0)
        ) {
          const adaptiveDataUrl = await preprocessPoImageForOcr(
            asFile,
            'adaptive'
          );
          const resAdaptive11 = await worker.recognize(
            adaptiveDataUrl,
            {},
            { text: true, tsv: true }
          );
          const candAdaptive11 = parsePOFromTsvAndText(
            resAdaptive11?.data?.tsv ?? '',
            resAdaptive11?.data?.text ?? ''
          );

          // Merge missing supplier or required date if found in second pass
          if (!bestDraft.sup && candAdaptive11.sup) {
            bestDraft.sup = candAdaptive11.sup;
            bestDraft.supConf = candAdaptive11.supConf;
          }
          if (!bestDraft.dt && candAdaptive11.dt) {
            bestDraft.dt = candAdaptive11.dt;
            bestDraft.dtConf = candAdaptive11.dtConf;
          }
          if (scoreParsedDraft(candAdaptive11) > scoreParsedDraft(bestDraft)) {
            bestDraft = candAdaptive11;
          }
        }

        if (bestDraft.items.length === 0) {
          await worker.setParameters({
            tessedit_pageseg_mode: '6',
          });
          const res6 = await worker.recognize(
            softDataUrl,
            {},
            { text: true, tsv: true }
          );
          const cand6 = parsePOFromTsvAndText(
            res6?.data?.tsv ?? '',
            res6?.data?.text ?? ''
          );
          if (scoreParsedDraft(cand6) > scoreParsedDraft(bestDraft)) {
            bestDraft = cand6;
          }
        }

        // Even if some field couldn't be read, never discard partial results — create at least 1 editable row so user can review/fix
        if (bestDraft.items.length === 0) {
          bestDraft.items.push({
            name: '',
            qty: 0,
            unit: 'Pcs',
            note: '',
            nameConf: 0,
            qtyConf: 0,
            lowConfidence: true,
          });
        }

        bestDraft.sourceFileName = item.name;
        results.push(bestDraft);
      } catch {
        // Still allow user to inspect/fill manually if an unexpected error occurs on one image
        results.push({
          po: '',
          sup: '',
          dt: '',
          supConf: 0,
          dtConf: 0,
          sourceFileName: item.name,
          items: [
            {
              name: '',
              qty: 0,
              unit: 'Pcs',
              note: '',
              nameConf: 0,
              qtyConf: 0,
              lowConfidence: true,
            },
          ],
        });
      }
    }

    onProgress?.('Selesai membaca gambar PO! Silakan periksa hasil scan.', 100);
    return results;
  } finally {
    await worker.terminate();
  }
}

export async function runPoImageOcr(
  file: File,
  onProgress?: (statusText: string, pct: number) => void
): Promise<ParsedPoDraft> {
  const buf = await file.arrayBuffer();
  const blob = new Blob([buf], { type: file.type || 'image/jpeg' });
  const batch = await runPoImageOcrBatch(
    [{ blob, name: file.name }],
    onProgress
  );
  return (
    batch[0] ?? {
      po: '',
      sup: '',
      dt: '',
      items: [],
    }
  );
}

export function buildReviewRowsFromDrafts(
  drafts: ParsedPoDraft[]
): EditableReviewRow[] {
  const rows: EditableReviewRow[] = [];
  for (const d of drafts) {
    const dtDisplay = d.dt ? isoToDdMmYyyy(d.dt) : '';
    for (const it of d.items) {
      const warnings: string[] = [];
      const cleanName = cleanProductDisplayName(it.name);
      const cleanSup = cleanSupplierDisplayName(d.sup);
      if (!cleanName) warnings.push('Nama barang belum terbaca');
      if (!cleanSup) warnings.push('Supplier belum terbaca');
      if (!it.qty || it.qty <= 0) warnings.push('Qty perlu diperiksa');
      if (!dtDisplay) warnings.push('Required Date belum terbaca');
      if (
        (it.nameConf !== undefined && it.nameConf < 68) ||
        (it.qtyConf !== undefined && it.qtyConf < 68) ||
        (d.supConf !== undefined && d.supConf < 68) ||
        (d.dtConf !== undefined && d.dtConf < 68)
      ) {
        if (warnings.length === 0) {
          warnings.push('Keyakinan OCR rendah, mohon periksa');
        }
      }
      rows.push({
        rowId: makeKedatanganUid(),
        name: cleanName,
        sup: cleanSup,
        qtyText: it.qty > 0 ? formatQtyWithUnit(it.qty, it.unit) : '',
        dtDisplay,
        lowConfidence: Boolean(it.lowConfidence || warnings.length > 0),
        warnings,
      });
    }
  }
  return rows;
}

function validateReviewRow(row: EditableReviewRow): string[] {
  const warnings: string[] = [];
  if (!row.name.trim()) warnings.push('Nama barang kosong');
  if (!row.sup.trim()) warnings.push('Supplier kosong');
  const { qty } = parseEditableQtyAndUnit(row.qtyText);
  if (!qty || qty <= 0) warnings.push('Qty tidak valid');
  const iso = parseDdMmYyyyToIso(row.dtDisplay);
  if (!iso) warnings.push('Format tanggal gunakan DD/MM/YYYY');
  return warnings;
}

/**
 * Interactive Review & Validation Table Component:
 * Displays ONLY the 4 required columns:
 * Nama Barang | Supplier | Qty | Tanggal Kedatangan
 * Allows manual editing, row addition/removal, and highlights low-confidence or missing fields before saving.
 */
export function PoScanReviewTable({
  rows,
  onChangeRows,
  onConfirmSave,
  onCancel,
}: {
  rows: EditableReviewRow[];
  onChangeRows: (next: EditableReviewRow[]) => void;
  onConfirmSave: () => void;
  onCancel: () => void;
}) {
  if (!rows.length) return null;

  const handleFieldChange = (
    rowId: string,
    field: 'name' | 'sup' | 'qtyText' | 'dtDisplay',
    value: string
  ) => {
    onChangeRows(
      rows.map((r) => {
        if (r.rowId !== rowId) return r;
        const updated = { ...r, [field]: value };
        const newWarnings = validateReviewRow(updated);
        return {
          ...updated,
          warnings: newWarnings,
          lowConfidence: newWarnings.length > 0,
        };
      })
    );
  };

  const handleDeleteRow = (rowId: string) => {
    const next = rows.filter((r) => r.rowId !== rowId);
    if (next.length === 0) {
      onCancel();
    } else {
      onChangeRows(next);
    }
  };

  const handleAddRow = () => {
    const last = rows[rows.length - 1];
    onChangeRows([
      ...rows,
      {
        rowId: makeKedatanganUid(),
        name: '',
        sup: last?.sup || '',
        qtyText: '1 Pcs',
        dtDisplay: last?.dtDisplay || isoToDdMmYyyy(getTodayIso()),
        lowConfidence: true,
        warnings: ['Nama barang kosong'],
      },
    ]);
  };

  const anyInvalid = rows.some((r) => validateReviewRow(r).length > 0);

  return (
    <div className="rounded-[22px] bg-white dark:bg-[#1A1417] border-2 border-purple-500/70 dark:border-purple-500/50 p-4 sm:p-5 shadow-md space-y-4 text-left">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 className="text-sm sm:text-base font-extrabold text-slate-900 dark:text-white">
            Hasil Scan Purchase Order ({rows.length} Barang)
          </h3>
          <p className="text-xs text-slate-500 dark:text-[#96ACC0]">
            Periksa atau edit Nama Barang, Supplier, Qty, dan Tanggal Kedatangan sebelum disimpan.
          </p>
        </div>

        <button
          type="button"
          onClick={handleAddRow}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-slate-200 dark:border-[#3A2E35] bg-slate-50 dark:bg-white/5 text-xs font-extrabold text-slate-700 dark:text-slate-200 hover:border-purple-400 cursor-pointer"
        >
          <Plus className="w-3.5 h-3.5" />
          <span>Tambah Baris</span>
        </button>
      </div>

      {/* Simple 4-Column Editable Table: Nama Barang | Supplier | Qty | Tanggal Kedatangan */}
      <div className="overflow-x-auto -mx-2 px-2">
        <table className="w-full min-w-[580px] border-collapse text-left text-xs sm:text-sm">
          <thead>
            <tr className="border-b border-slate-200 dark:border-white/10 text-[11px] sm:text-xs font-extrabold uppercase tracking-wider text-slate-500 dark:text-[#96ACC0]">
              <th className="py-2.5 px-2 w-[34%]">Nama Barang</th>
              <th className="py-2.5 px-2 w-[28%]">Supplier</th>
              <th className="py-2.5 px-2 w-[18%]">Qty</th>
              <th className="py-2.5 px-2 w-[16%]">Tanggal Kedatangan</th>
              <th className="py-2.5 px-1 w-[4%] text-center"></th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-200/70 dark:divide-white/10">
            {rows.map((r) => {
              const rowWarnings = validateReviewRow(r);
              const needsAttention = r.lowConfidence || rowWarnings.length > 0;
              return (
                <tr
                  key={r.rowId}
                  className={
                    needsAttention
                      ? 'bg-amber-50/70 dark:bg-amber-500/10'
                      : 'hover:bg-slate-50/60 dark:hover:bg-white/[0.02]'
                  }
                >
                  <td className="py-2 px-1.5 align-top">
                    <input
                      type="text"
                      value={r.name}
                      onChange={(e) =>
                        handleFieldChange(r.rowId, 'name', e.target.value)
                      }
                      placeholder="Nama barang..."
                      className={`w-full px-2.5 py-1.5 rounded-lg border text-xs sm:text-sm font-bold bg-white dark:bg-[#130E0B] text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-purple-500 ${
                        !r.name.trim()
                          ? 'border-red-400 dark:border-red-500'
                          : 'border-slate-200 dark:border-[#37302A]'
                      }`}
                    />
                    {needsAttention && (
                      <div className="mt-1 flex items-center gap-1 text-[11px] font-bold text-amber-700 dark:text-amber-300">
                        <AlertTriangle className="w-3 h-3 shrink-0" />
                        <span>
                          {rowWarnings.length > 0
                            ? rowWarnings.join(' • ')
                            : 'Periksa kembali hasil bacaan'}
                        </span>
                      </div>
                    )}
                  </td>

                  <td className="py-2 px-1.5 align-top">
                    <input
                      type="text"
                      value={r.sup}
                      onChange={(e) =>
                        handleFieldChange(r.rowId, 'sup', e.target.value)
                      }
                      placeholder="Nama supplier..."
                      className={`w-full px-2.5 py-1.5 rounded-lg border text-xs sm:text-sm font-semibold bg-white dark:bg-[#130E0B] text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-purple-500 ${
                        !r.sup.trim()
                          ? 'border-red-400 dark:border-red-500'
                          : 'border-slate-200 dark:border-[#37302A]'
                      }`}
                    />
                  </td>

                  <td className="py-2 px-1.5 align-top">
                    <input
                      type="text"
                      value={r.qtyText}
                      onChange={(e) =>
                        handleFieldChange(r.rowId, 'qtyText', e.target.value)
                      }
                      placeholder="1.800 Pcs"
                      className={`w-full px-2.5 py-1.5 rounded-lg border text-xs sm:text-sm font-extrabold font-mono bg-white dark:bg-[#130E0B] text-[#15803D] dark:text-[#22C55E] focus:outline-none focus:ring-2 focus:ring-purple-500 ${
                        parseEditableQtyAndUnit(r.qtyText).qty <= 0
                          ? 'border-red-400 dark:border-red-500'
                          : 'border-slate-200 dark:border-[#37302A]'
                      }`}
                    />
                  </td>

                  <td className="py-2 px-1.5 align-top">
                    <input
                      type="text"
                      value={r.dtDisplay}
                      onChange={(e) =>
                        handleFieldChange(r.rowId, 'dtDisplay', e.target.value)
                      }
                      placeholder="DD/MM/YYYY"
                      className={`w-full px-2.5 py-1.5 rounded-lg border text-xs sm:text-sm font-bold font-mono bg-white dark:bg-[#130E0B] text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-purple-500 ${
                        !parseDdMmYyyyToIso(r.dtDisplay)
                          ? 'border-red-400 dark:border-red-500'
                          : 'border-slate-200 dark:border-[#37302A]'
                      }`}
                    />
                  </td>

                  <td className="py-2 px-1 align-top text-center">
                    <button
                      type="button"
                      onClick={() => handleDeleteRow(r.rowId)}
                      className="p-1.5 rounded-lg text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/30 cursor-pointer"
                      title="Hapus baris"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      <div className="flex flex-wrap items-center justify-end gap-2.5 pt-2 border-t border-slate-200/80 dark:border-white/10">
        <button
          type="button"
          onClick={onCancel}
          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl border border-slate-300 dark:border-[#3A2E35] text-xs sm:text-sm font-bold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-white/5 cursor-pointer"
        >
          <X className="w-4 h-4" />
          <span>Batal</span>
        </button>

        <button
          type="button"
          onClick={onConfirmSave}
          disabled={anyInvalid}
          className="inline-flex items-center gap-1.5 px-5 py-2 rounded-xl bg-gradient-to-r from-purple-600 via-fuchsia-600 to-pink-600 text-white text-xs sm:text-sm font-extrabold shadow-xs hover:brightness-110 disabled:opacity-50 cursor-pointer"
        >
          <Check className="w-4 h-4" />
          <span>Simpan ke Daftar Kedatangan ({rows.length})</span>
        </button>
      </div>
    </div>
  );
}

function formatArrivalDateFull(iso: string): string {
  const parts = iso.split('-').map(Number);
  if (parts.length !== 3 || parts.some((n) => Number.isNaN(n))) return iso;
  const [y, m, d] = parts;
  return new Date(y, m - 1, d).toLocaleDateString('id-ID', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  });
}

function getArrivalDayTag(iso: string): { label: string; className: string } {
  const parts = iso.split('-').map(Number);
  if (parts.length !== 3 || parts.some((n) => Number.isNaN(n))) {
    return {
      label: iso,
      className:
        'bg-slate-100 dark:bg-white/10 text-slate-700 dark:text-slate-300 border-slate-300 dark:border-white/20',
    };
  }
  const [y, m, d] = parts;
  const now = new Date();
  const todayDate = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const targetDate = new Date(y, m - 1, d);
  const diff = Math.round(
    (targetDate.getTime() - todayDate.getTime()) / 86_400_000
  );

  if (diff === 0) {
    return {
      label: 'Hari ini',
      className:
        'bg-emerald-100/90 dark:bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-300 dark:border-emerald-500/35',
    };
  }
  if (diff === 1) {
    return {
      label: 'Besok',
      className:
        'bg-amber-100/90 dark:bg-amber-500/15 text-amber-800 dark:text-amber-300 border-amber-300 dark:border-amber-500/35',
    };
  }
  if (diff < 0) {
    return {
      label: `Lewat ${-diff} hari`,
      className:
        'bg-red-100/90 dark:bg-red-500/15 text-red-700 dark:text-red-400 border-red-300 dark:border-red-500/35',
    };
  }
  return {
    label: `Dalam ${diff} hari`,
    className:
      'bg-slate-100 dark:bg-white/10 text-slate-700 dark:text-slate-300 border-slate-300 dark:border-white/20',
  };
}

export function PengaturanPoImageUploader({
  onItemsAdded,
  onOpenKedatanganMenu,
}: {
  onItemsAdded: (newItems: KedatanganItem[], summaryText: string) => void;
  onOpenKedatanganMenu: () => void;
}) {
  const imgInputRef = useRef<HTMLInputElement | null>(null);
  const [ocrStatus, setOcrStatus] = useState<string>('');
  const [ocrProgress, setOcrProgress] = useState<number>(0);
  const [isScanning, setIsScanning] = useState<boolean>(false);
  const [isError, setIsError] = useState<boolean>(false);
  const [reviewRows, setReviewRows] = useState<EditableReviewRow[]>([]);

  const handleImageChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const inputEl = e.target;
    const rawFiles = inputEl.files ? Array.from(inputEl.files) : [];
    if (!rawFiles.length) return;

    const validFiles = rawFiles.filter(
      (f) =>
        /^image\/(jpe?g|png|webp)$/i.test(f.type) ||
        /\.(jpe?g|png|webp)$/i.test(f.name)
    );

    if (!validFiles.length) {
      inputEl.value = '';
      setIsError(true);
      setOcrStatus('Pilih file gambar berformat JPG, PNG, atau JPEG.');
      return;
    }

    setIsScanning(true);
    setIsError(false);
    setReviewRows([]);
    setOcrStatus(
      validFiles.length > 1
        ? `Menyiapkan ${validFiles.length} gambar PO...`
        : 'Menyiapkan gambar PO...'
    );
    setOcrProgress(5);

    try {
      const memoryFiles: { blob: Blob; name: string }[] = [];
      for (const f of validFiles) {
        try {
          const buf = await f.arrayBuffer();
          memoryFiles.push({
            blob: new Blob([buf], { type: f.type || 'image/jpeg' }),
            name: f.name,
          });
        } catch {
          memoryFiles.push({ blob: f.slice(0, f.size, f.type), name: f.name });
        }
      }

      inputEl.value = '';

      const parsedDrafts = await runPoImageOcrBatch(
        memoryFiles,
        (txt, pct) => {
          setOcrStatus(txt);
          setOcrProgress(pct);
        }
      );

      const builtRows = buildReviewRowsFromDrafts(parsedDrafts);
      if (builtRows.length > 0) {
        setReviewRows(builtRows);
        setOcrProgress(100);
        setOcrStatus(
          `Berhasil membaca ${builtRows.length} baris barang dari ${parsedDrafts.length} gambar PO. Silakan periksa tabel di bawah lalu klik Simpan.`
        );
      } else {
        setIsError(true);
        setOcrStatus(
          'Tidak ditemukan daftar barang pada gambar tersebut. Pastikan foto tabel PO terlihat jelas.'
        );
      }
    } catch {
      inputEl.value = '';
      setIsError(true);
      setOcrStatus(
        'Gagal membaca gambar PO. Silakan coba upload ulang gambar yang lebih jelas.'
      );
    } finally {
      setIsScanning(false);
    }
  };

  const handleConfirmSaveReview = () => {
    const created: KedatanganItem[] = [];
    for (const r of reviewRows) {
      const cleanName = cleanProductDisplayName(r.name);
      const cleanSup = cleanSupplierDisplayName(r.sup);
      const { qty, unit } = parseEditableQtyAndUnit(r.qtyText);
      const dtIso = parseDdMmYyyyToIso(r.dtDisplay) || getTodayIso();
      if (!cleanName || qty <= 0) continue;
      created.push({
        id: makeKedatanganUid(),
        po: '',
        sup: cleanSup,
        dt: dtIso,
        name: cleanName,
        qty,
        unit,
        note: '',
        done: false,
      });
    }
    if (created.length > 0) {
      onItemsAdded(
        created,
        `Berhasil menyimpan ${created.length} barang kedatangan.`
      );
      setReviewRows([]);
      setOcrStatus(
        `Tersimpan! ${created.length} barang telah masuk ke Menu Kedatangan.`
      );
      onOpenKedatanganMenu();
    }
  };

  return (
    <div className="w-full max-w-3xl mx-auto space-y-3.5">
      <input
        ref={imgInputRef}
        type="file"
        multiple
        accept="image/jpeg,image/png,.jpg,.jpeg,.png"
        className="hidden"
        onChange={handleImageChange}
      />

      <div className="flex flex-col items-center gap-3">
        <button
          type="button"
          disabled={isScanning}
          onClick={() => imgInputRef.current?.click()}
          className="inline-flex items-center justify-center gap-2.5 px-6 py-3.5 rounded-full border border-purple-400/80 dark:border-purple-500/50 bg-gradient-to-r from-purple-600 via-fuchsia-600 to-pink-600 hover:brightness-110 text-white text-sm font-extrabold shadow-sm cursor-pointer transition-all disabled:opacity-60"
        >
          <ImagePlus className="w-4 h-4 shrink-0" />
          <span>
            {isScanning
              ? 'Sedang Membaca Gambar PO...'
              : 'Upload Gambar Kedatangan (Bisa Banyak Sekaligus)'}
          </span>
        </button>
      </div>

      {(isScanning || ocrStatus) && (
        <div
          className={`rounded-2xl border p-3.5 space-y-2 text-center ${
            isError
              ? 'bg-red-50/90 dark:bg-red-950/30 border-red-200 dark:border-red-800/60'
              : 'bg-white dark:bg-[#1A1417] border-slate-200 dark:border-[#3A2E35]'
          }`}
        >
          {isScanning && (
            <div className="w-full h-2 rounded-full bg-slate-200 dark:bg-white/10 overflow-hidden">
              <div
                className="h-full bg-gradient-to-r from-pink-500 to-purple-600 transition-all duration-200"
                style={{ width: `${ocrProgress}%` }}
              />
            </div>
          )}

          {ocrStatus && (
            <div
              className={`text-xs sm:text-sm font-bold ${
                isError
                  ? 'text-red-700 dark:text-red-300'
                  : 'text-slate-700 dark:text-slate-200'
              }`}
            >
              {ocrStatus}
            </div>
          )}
        </div>
      )}

      {reviewRows.length > 0 && (
        <PoScanReviewTable
          rows={reviewRows}
          onChangeRows={setReviewRows}
          onConfirmSave={handleConfirmSaveReview}
          onCancel={() => {
            setReviewRows([]);
            setOcrStatus('');
          }}
        />
      )}
    </div>
  );
}

export function KedatanganView({
  items,
  onChangeItems,
  onGoToPengaturan,
}: {
  items: KedatanganItem[];
  onChangeItems: (next: KedatanganItem[]) => void;
  onGoToPengaturan: () => void;
}) {
  const inlineImgInputRef = useRef<HTMLInputElement | null>(null);

  const [hideDone, setHideDone] = useState<boolean>(false);
  const [search, setSearch] = useState<string>('');
  const [selectedMonth, setSelectedMonth] = useState<string>('ALL');

  const [isScanning, setIsScanning] = useState<boolean>(false);
  const [ocrStatus, setOcrStatus] = useState<string>('');
  const [ocrProgress, setOcrProgress] = useState<number>(0);
  const [isError, setIsError] = useState<boolean>(false);
  const [reviewRows, setReviewRows] = useState<EditableReviewRow[]>([]);

  const handleInlineImageChange = async (
    e: React.ChangeEvent<HTMLInputElement>
  ) => {
    const inputEl = e.target;
    const rawFiles = inputEl.files ? Array.from(inputEl.files) : [];
    if (!rawFiles.length) return;

    const validFiles = rawFiles.filter(
      (f) =>
        /^image\/(jpe?g|png|webp)$/i.test(f.type) ||
        /\.(jpe?g|png|webp)$/i.test(f.name)
    );

    if (!validFiles.length) {
      inputEl.value = '';
      setIsError(true);
      setOcrStatus('Pilih file gambar berformat JPG, PNG, atau JPEG.');
      return;
    }

    setIsScanning(true);
    setIsError(false);
    setReviewRows([]);
    setOcrStatus(
      validFiles.length > 1
        ? `Menyiapkan ${validFiles.length} gambar PO...`
        : 'Menyiapkan gambar PO...'
    );
    setOcrProgress(5);

    try {
      const memoryFiles: { blob: Blob; name: string }[] = [];
      for (const f of validFiles) {
        try {
          const buf = await f.arrayBuffer();
          memoryFiles.push({
            blob: new Blob([buf], { type: f.type || 'image/jpeg' }),
            name: f.name,
          });
        } catch {
          memoryFiles.push({ blob: f.slice(0, f.size, f.type), name: f.name });
        }
      }

      inputEl.value = '';

      const parsedDrafts = await runPoImageOcrBatch(
        memoryFiles,
        (txt, pct) => {
          setOcrStatus(txt);
          setOcrProgress(pct);
        }
      );

      const builtRows = buildReviewRowsFromDrafts(parsedDrafts);
      if (builtRows.length > 0) {
        setReviewRows(builtRows);
        setOcrProgress(100);
        setOcrStatus(
          `Berhasil membaca ${builtRows.length} barang dari ${parsedDrafts.length} gambar PO. Silakan periksa tabel hasil scan di bawah sebelum disimpan.`
        );
      } else {
        setIsError(true);
        setOcrStatus(
          'Tidak ditemukan daftar barang pada gambar tersebut. Pastikan foto tabel PO terlihat jelas.'
        );
      }
    } catch {
      inputEl.value = '';
      setIsError(true);
      setOcrStatus(
        'Gagal membaca gambar PO. Silakan coba upload ulang gambar yang lebih jelas.'
      );
    } finally {
      setIsScanning(false);
    }
  };

  const handleConfirmSaveInlineReview = () => {
    const created: KedatanganItem[] = [];
    for (const r of reviewRows) {
      const cleanName = cleanProductDisplayName(r.name);
      const cleanSup = cleanSupplierDisplayName(r.sup);
      const { qty, unit } = parseEditableQtyAndUnit(r.qtyText);
      const dtIso = parseDdMmYyyyToIso(r.dtDisplay) || getTodayIso();
      if (!cleanName || qty <= 0) continue;
      created.push({
        id: makeKedatanganUid(),
        po: '',
        sup: cleanSup,
        dt: dtIso,
        name: cleanName,
        qty,
        unit,
        note: '',
        done: false,
      });
    }
    if (created.length > 0) {
      onChangeItems([...items, ...created]);
      setReviewRows([]);
      setOcrStatus(
        `Berhasil menyimpan ${created.length} barang ke Daftar Kedatangan.`
      );
    }
  };

  // Extract distinct months (YYYY-MM) from all arrival items
  const availableMonths = useMemo(() => {
    const counts = new Map<string, number>();
    for (const item of items) {
      if (typeof item.dt === 'string' && item.dt.length >= 7) {
        const mk = item.dt.slice(0, 7);
        counts.set(mk, (counts.get(mk) ?? 0) + 1);
      }
    }
    return Array.from(counts.entries())
      .sort(([m1], [m2]) => m1.localeCompare(m2))
      .map(([monthKey, count]) => ({
        monthKey,
        label: formatMonthKeyLabel(monthKey),
        count,
      }));
  }, [items]);

  const effectiveSelectedMonth = useMemo(() => {
    if (selectedMonth === 'ALL') return 'ALL';
    return availableMonths.some((m) => m.monthKey === selectedMonth)
      ? selectedMonth
      : 'ALL';
  }, [selectedMonth, availableMonths]);

  const filteredItems = useMemo(() => {
    const q = search.trim().toLowerCase();
    return items
      .filter((x) => {
        if (effectiveSelectedMonth === 'ALL') return true;
        return x.dt.slice(0, 7) === effectiveSelectedMonth;
      })
      .filter((x) => !(hideDone && x.done))
      .filter((x) => {
        if (!q) return true;
        return (
          cleanProductDisplayName(x.name).toLowerCase().includes(q) ||
          cleanSupplierDisplayName(x.sup).toLowerCase().includes(q) ||
          x.dt.toLowerCase().includes(q) ||
          isoToDdMmYyyy(x.dt).toLowerCase().includes(q)
        );
      })
      .sort((a, b) => a.dt.localeCompare(b.dt));
  }, [items, effectiveSelectedMonth, hideDone, search]);

  const groupedByDate = useMemo(() => {
    const map = new Map<string, KedatanganItem[]>();
    for (const item of filteredItems) {
      const list = map.get(item.dt) ?? [];
      list.push(item);
      map.set(item.dt, list);
    }
    return Array.from(map.entries()).sort(([d1], [d2]) => d1.localeCompare(d2));
  }, [filteredItems]);

  const [editingItemId, setEditingItemId] = useState<string | null>(null);
  const [editDraft, setEditDraft] = useState<{
    name: string;
    sup: string;
    qtyText: string;
    dtDisplay: string;
  }>({
    name: '',
    sup: '',
    qtyText: '',
    dtDisplay: '',
  });
  const [editError, setEditError] = useState<string>('');

  const handleStartEditItem = (x: KedatanganItem) => {
    setEditingItemId(x.id);
    setEditError('');
    setEditDraft({
      name: cleanProductDisplayName(x.name),
      sup: cleanSupplierDisplayName(x.sup),
      qtyText: formatQtyWithUnit(x.qty, x.unit),
      dtDisplay: isoToDdMmYyyy(x.dt),
    });
  };

  const handleCancelEditItem = () => {
    setEditingItemId(null);
    setEditError('');
  };

  const handleSaveEditItem = (id: string) => {
    const cleanName = cleanProductDisplayName(editDraft.name);
    const cleanSup = cleanSupplierDisplayName(editDraft.sup);
    const { qty, unit } = parseEditableQtyAndUnit(editDraft.qtyText);
    const dtIso = parseDdMmYyyyToIso(editDraft.dtDisplay);

    if (!cleanName) {
      setEditError('Nama barang tidak boleh kosong.');
      return;
    }
    if (!qty || qty <= 0) {
      setEditError('Jumlah Qty harus lebih dari 0 (contoh: 1.800 Pcs).');
      return;
    }
    if (!dtIso) {
      setEditError('Format Tanggal Kedatangan gunakan DD/MM/YYYY (contoh: 08/12/2026).');
      return;
    }

    onChangeItems(
      items.map((x) =>
        x.id === id
          ? {
              ...x,
              name: cleanName,
              sup: cleanSup,
              qty,
              unit,
              dt: dtIso,
            }
          : x
      )
    );
    setEditingItemId(null);
    setEditError('');
  };

  const handleToggleDone = (id: string) => {
    onChangeItems(
      items.map((x) => (x.id === id ? { ...x, done: !x.done } : x))
    );
  };

  const handleToggleDateGroupDone = (
    groupItems: KedatanganItem[],
    nextDone: boolean
  ) => {
    const idSet = new Set(groupItems.map((g) => g.id));
    onChangeItems(
      items.map((x) => (idSet.has(x.id) ? { ...x, done: nextDone } : x))
    );
  };

  const handleDeleteItem = (id: string) => {
    if (editingItemId === id) {
      setEditingItemId(null);
      setEditError('');
    }
    onChangeItems(items.filter((x) => x.id !== id));
  };

  return (
    <div className="space-y-4">
      <input
        ref={inlineImgInputRef}
        type="file"
        multiple
        accept="image/jpeg,image/png,.jpg,.jpeg,.png"
        className="hidden"
        onChange={handleInlineImageChange}
      />

      {/* Top Header, Scan PO Button, Month Filter & Search Card */}
      <div className="rounded-[22px] bg-white dark:bg-[#1A1417] border border-slate-200/90 dark:border-[#3A2E35] p-4 sm:p-5 shadow-xs space-y-3.5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-stretch gap-2.5 min-w-0">
            <span
              aria-hidden="true"
              className="w-1.5 sm:w-2 rounded-full bg-gradient-to-b from-purple-600 to-fuchsia-600 shrink-0 my-0.5"
            />
            <h2 className="text-base sm:text-xl font-extrabold text-slate-900 dark:text-white leading-tight">
              Daftar Kedatangan Barang
            </h2>
          </div>

          <button
            type="button"
            disabled={isScanning}
            onClick={() => inlineImgInputRef.current?.click()}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-gradient-to-r from-purple-600 via-fuchsia-600 to-pink-600 hover:brightness-110 text-white text-xs sm:text-sm font-extrabold shadow-xs cursor-pointer transition-all disabled:opacity-60"
          >
            <ImagePlus className="w-4 h-4 shrink-0" />
            <span>
              {isScanning ? 'Sedang Membaca PO...' : 'Scan Gambar PO'}
            </span>
          </button>
        </div>

        {(isScanning || ocrStatus) && (
          <div
            className={`rounded-xl border p-3 space-y-2 ${
              isError
                ? 'bg-red-50/90 dark:bg-red-950/30 border-red-200 dark:border-red-800/60'
                : 'bg-slate-50 dark:bg-[#130E0B] border-slate-200 dark:border-[#37302A]'
            }`}
          >
            {isScanning && (
              <div className="w-full h-2 rounded-full bg-slate-200 dark:bg-white/10 overflow-hidden">
                <div
                  className="h-full bg-gradient-to-r from-pink-500 to-purple-600 transition-all duration-200"
                  style={{ width: `${ocrProgress}%` }}
                />
              </div>
            )}
            {ocrStatus && (
              <div
                className={`text-xs sm:text-sm font-bold ${
                  isError
                    ? 'text-red-700 dark:text-red-300'
                    : 'text-slate-700 dark:text-slate-200'
                }`}
              >
                {ocrStatus}
              </div>
            )}
          </div>
        )}

        {/* Filter Bulan (Month Filter Pills) */}
        {availableMonths.length > 0 && (
          <div className="flex flex-wrap items-center gap-2 pt-1">
            <button
              type="button"
              onClick={() => setSelectedMonth('ALL')}
              className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs sm:text-sm font-extrabold transition-all cursor-pointer ${
                effectiveSelectedMonth === 'ALL'
                  ? 'wizzmie-pink-pill text-white shadow-xs'
                  : 'border border-slate-200 dark:border-[#37302A] bg-slate-50 dark:bg-[#130E0B] text-slate-700 dark:text-slate-200 hover:border-pink-400'
              }`}
            >
              <CalendarDays className="w-3.5 h-3.5 shrink-0" />
              <span>Semua Bulan ({items.length})</span>
            </button>

            {availableMonths.map((m) => {
              const isActive = effectiveSelectedMonth === m.monthKey;
              return (
                <button
                  key={m.monthKey}
                  type="button"
                  onClick={() => setSelectedMonth(m.monthKey)}
                  className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs sm:text-sm font-extrabold transition-all cursor-pointer ${
                    isActive
                      ? 'wizzmie-pink-pill text-white shadow-xs'
                      : 'border border-slate-200 dark:border-[#37302A] bg-slate-50 dark:bg-[#130E0B] text-slate-700 dark:text-slate-200 hover:border-pink-400'
                  }`}
                >
                  <CalendarDays className="w-3.5 h-3.5 shrink-0" />
                  <span>
                    {m.label} ({m.count})
                  </span>
                </button>
              );
            })}
          </div>
        )}

        {/* Search & Hide Done Filter */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 pt-2 border-t border-slate-200/70 dark:border-white/10">
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Cari nama barang, supplier, atau tanggal kedatangan..."
              className="w-full pl-9 pr-3 py-2 text-xs sm:text-sm rounded-xl border border-slate-200 dark:border-[#37302A] bg-slate-50 dark:bg-[#130E0B] text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-pink-500"
            />
          </div>

          <label className="inline-flex items-center gap-2 text-xs sm:text-sm font-semibold text-slate-700 dark:text-slate-200 cursor-pointer select-none shrink-0">
            <input
              type="checkbox"
              checked={hideDone}
              onChange={(e) => setHideDone(e.target.checked)}
              className="w-4 h-4 rounded accent-pink-600 cursor-pointer"
            />
            <span>Sembunyikan yang sudah diterima</span>
          </label>
        </div>
      </div>

      {/* Interactive 4-Column Review Table before saving */}
      {reviewRows.length > 0 && (
        <PoScanReviewTable
          rows={reviewRows}
          onChangeRows={setReviewRows}
          onConfirmSave={handleConfirmSaveInlineReview}
          onCancel={() => {
            setReviewRows([]);
            setOcrStatus('');
          }}
        />
      )}

      {/* Daftar Kedatangan Grouped by Arrival Date */}
      {groupedByDate.length === 0 ? (
        <div className="rounded-[22px] bg-white dark:bg-[#1A1417] border border-slate-200/90 dark:border-[#3A2E35] p-8 text-center space-y-3">
          <div className="w-12 h-12 rounded-2xl bg-pink-500/10 border border-pink-500/20 text-pink-600 dark:text-pink-400 flex items-center justify-center mx-auto">
            <Package className="w-6 h-6" />
          </div>
          <div className="space-y-1">
            <div className="text-base font-extrabold text-slate-900 dark:text-white">
              Belum Ada Data Barang Kedatangan
            </div>
            <p className="text-xs sm:text-sm text-slate-500 dark:text-[#96ACC0] max-w-md mx-auto">
              Klik tombol <strong>Scan Gambar PO</strong> di atas atau upload melalui menu <strong>Pengaturan</strong>.
            </p>
          </div>
          <div className="pt-1 flex flex-wrap items-center justify-center gap-2.5">
            <button
              type="button"
              onClick={() => inlineImgInputRef.current?.click()}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-gradient-to-r from-purple-600 via-fuchsia-600 to-pink-600 text-white text-xs sm:text-sm font-extrabold cursor-pointer"
            >
              <ImagePlus className="w-3.5 h-3.5" />
              <span>Scan Gambar PO Sekarang</span>
            </button>
            <button
              type="button"
              onClick={onGoToPengaturan}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-slate-900 dark:bg-white text-white dark:text-slate-900 text-xs sm:text-sm font-extrabold cursor-pointer"
            >
              <Upload className="w-3.5 h-3.5" />
              <span>Buka Menu Pengaturan</span>
            </button>
          </div>
        </div>
      ) : (
        <div className="space-y-4">
          {groupedByDate.map(([dt, groupItems]) => {
            const tag = getArrivalDayTag(dt);
            const allInDateDone =
              groupItems.length > 0 && groupItems.every((g) => g.done);
            return (
              <div
                key={dt}
                className="rounded-[22px] bg-white dark:bg-[#1A1417] border border-slate-200/90 dark:border-[#3A2E35] overflow-hidden shadow-xs"
              >
                {/* Date Group Header */}
                <div className="px-4 py-3 sm:px-5 bg-slate-50/90 dark:bg-white/[0.03] border-b border-slate-200/80 dark:border-white/10 flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <CalendarDays className="w-4 h-4 text-pink-600 dark:text-pink-400 shrink-0" />
                    <span className="font-extrabold text-sm sm:text-base text-slate-900 dark:text-white">
                      Tanggal Kedatangan: {formatArrivalDateFull(dt)} ({isoToDdMmYyyy(dt)})
                    </span>
                    <span
                      className={`px-2.5 py-0.5 rounded-full text-[11px] font-extrabold border ${tag.className}`}
                    >
                      {tag.label}
                    </span>
                  </div>

                  {/* Right side of Date Group Header: Checkbox + "Semua" + Jumlah barang */}
                  <div className="flex items-center gap-3">
                    <label className="inline-flex items-center gap-1.5 text-xs sm:text-sm font-extrabold text-slate-800 dark:text-white cursor-pointer select-none">
                      <input
                        type="checkbox"
                        checked={allInDateDone}
                        onChange={(e) =>
                          handleToggleDateGroupDone(
                            groupItems,
                            e.target.checked
                          )
                        }
                        className="w-4 h-4 sm:w-5 sm:h-5 rounded accent-emerald-600 cursor-pointer shrink-0"
                        title="Centang semua barang di tanggal ini"
                      />
                      <span>Semua</span>
                    </label>
                    <span className="text-xs font-bold text-slate-500 dark:text-[#96ACC0]">
                      ({groupItems.length} barang)
                    </span>
                  </div>
                </div>

                {/* Items in this Date — strictly displaying ONLY Nama Barang, Supplier, Qty + Unit (plus inline Edit & Delete) */}
                <div className="divide-y divide-slate-200/80 dark:divide-white/10">
                  {groupItems.map((x) => {
                    const displayName = cleanProductDisplayName(x.name);
                    const displaySup = cleanSupplierDisplayName(x.sup);
                    const displayUnit = formatUnitDisplay(x.unit);
                    const isEditing = editingItemId === x.id;

                    if (isEditing) {
                      return (
                        <div
                          key={x.id}
                          className="p-3.5 sm:px-5 sm:py-4 bg-purple-50/40 dark:bg-purple-950/20 space-y-3"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-xs font-extrabold uppercase tracking-wider text-purple-700 dark:text-purple-300">
                              Edit Data Barang Kedatangan
                            </span>
                            <button
                              type="button"
                              onClick={handleCancelEditItem}
                              className="p-1 rounded-lg text-slate-500 hover:bg-slate-200/60 dark:hover:bg-white/10 cursor-pointer"
                              title="Tutup edit"
                            >
                              <X className="w-4 h-4" />
                            </button>
                          </div>

                          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
                            <div>
                              <label className="block text-[11px] font-extrabold text-slate-600 dark:text-[#96ACC0] mb-1">
                                Nama Barang
                              </label>
                              <input
                                type="text"
                                value={editDraft.name}
                                onChange={(e) =>
                                  setEditDraft((prev) => ({
                                    ...prev,
                                    name: e.target.value,
                                  }))
                                }
                                placeholder="Contoh: Tas Spunbond Besar"
                                className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-[#3A2E35] bg-white dark:bg-[#130E0B] text-xs sm:text-sm font-bold text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-purple-500"
                              />
                            </div>

                            <div>
                              <label className="block text-[11px] font-extrabold text-slate-600 dark:text-[#96ACC0] mb-1">
                                Supplier
                              </label>
                              <input
                                type="text"
                                value={editDraft.sup}
                                onChange={(e) =>
                                  setEditDraft((prev) => ({
                                    ...prev,
                                    sup: e.target.value,
                                  }))
                                }
                                placeholder="Contoh: PT JACK SOLUSI NUTRINDO"
                                className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-[#3A2E35] bg-white dark:bg-[#130E0B] text-xs sm:text-sm font-semibold text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-purple-500"
                              />
                            </div>

                            <div>
                              <label className="block text-[11px] font-extrabold text-slate-600 dark:text-[#96ACC0] mb-1">
                                Qty & Satuan
                              </label>
                              <input
                                type="text"
                                value={editDraft.qtyText}
                                onChange={(e) =>
                                  setEditDraft((prev) => ({
                                    ...prev,
                                    qtyText: e.target.value,
                                  }))
                                }
                                placeholder="Contoh: 1.800 Pcs"
                                className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-[#3A2E35] bg-white dark:bg-[#130E0B] text-xs sm:text-sm font-extrabold font-mono text-[#15803D] dark:text-[#22C55E] focus:outline-none focus:ring-2 focus:ring-purple-500"
                              />
                            </div>

                            <div>
                              <label className="block text-[11px] font-extrabold text-slate-600 dark:text-[#96ACC0] mb-1">
                                Tanggal Kedatangan
                              </label>
                              <input
                                type="text"
                                value={editDraft.dtDisplay}
                                onChange={(e) =>
                                  setEditDraft((prev) => ({
                                    ...prev,
                                    dtDisplay: e.target.value,
                                  }))
                                }
                                placeholder="DD/MM/YYYY"
                                className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-[#3A2E35] bg-white dark:bg-[#130E0B] text-xs sm:text-sm font-bold font-mono text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-purple-500"
                              />
                            </div>
                          </div>

                          {editError && (
                            <div className="flex items-center gap-1.5 text-xs font-bold text-red-600 dark:text-red-400">
                              <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                              <span>{editError}</span>
                            </div>
                          )}

                          <div className="flex items-center justify-end gap-2 pt-1">
                            <button
                              type="button"
                              onClick={handleCancelEditItem}
                              className="inline-flex items-center gap-1 px-3.5 py-1.5 rounded-xl border border-slate-300 dark:border-[#3A2E35] bg-white dark:bg-[#1A1417] text-xs font-bold text-slate-700 dark:text-slate-200 hover:bg-slate-100 cursor-pointer"
                            >
                              <X className="w-3.5 h-3.5" />
                              <span>Batal</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => handleSaveEditItem(x.id)}
                              className="inline-flex items-center gap-1 px-4 py-1.5 rounded-xl bg-gradient-to-r from-purple-600 via-fuchsia-600 to-pink-600 text-white text-xs font-extrabold shadow-xs hover:brightness-110 cursor-pointer"
                            >
                              <Check className="w-3.5 h-3.5" />
                              <span>Simpan Perubahan</span>
                            </button>
                          </div>
                        </div>
                      );
                    }

                    return (
                      <div
                        key={x.id}
                        className={`p-3.5 sm:px-5 sm:py-4 flex items-start justify-between gap-2.5 sm:gap-4 transition-colors ${
                          x.done
                            ? 'bg-slate-50/60 dark:bg-white/[0.01]'
                            : 'hover:bg-slate-50/40 dark:hover:bg-white/[0.02]'
                        }`}
                      >
                        {/* Left: Checkbox + Nama Barang (atas) + Supplier (bawah) */}
                        <div className="flex items-start gap-2.5 sm:gap-3 min-w-0 flex-1">
                          <input
                            type="checkbox"
                            checked={x.done}
                            onChange={() => handleToggleDone(x.id)}
                            className="mt-1 w-4 h-4 sm:w-5 sm:h-5 rounded accent-emerald-600 cursor-pointer shrink-0"
                            title="Tandai sudah diterima"
                          />
                          <span
                            aria-hidden="true"
                            className="w-1.5 sm:w-2 self-stretch rounded-full bg-gradient-to-b from-purple-600 to-fuchsia-600 shrink-0 my-0.5"
                          />
                          <div className="min-w-0 flex-1">
                            <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
                              <span
                                className={`font-extrabold text-[13.5px] sm:text-lg leading-snug break-words ${
                                  x.done
                                    ? 'line-through text-slate-400 dark:text-slate-500'
                                    : 'text-slate-900 dark:text-white'
                                }`}
                              >
                                {displayName}
                              </span>
                              {x.done && (
                                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-emerald-100/80 dark:bg-emerald-500/15 text-[10px] font-extrabold text-emerald-700 dark:text-emerald-300">
                                  <CheckCircle2 className="w-3 h-3" />
                                  Diterima
                                </span>
                              )}
                            </div>

                            {/* Info Supplier di bawah Nama Barang */}
                            <div className="mt-1 flex items-start gap-1.5 text-[11.5px] sm:text-sm font-semibold text-slate-600 dark:text-[#96ACC0] leading-snug">
                              <Truck className="w-3.5 h-3.5 text-pink-600 dark:text-pink-400 shrink-0 mt-0.5" />
                              <span className="break-words">
                                Supplier: {displaySup || '-'}
                              </span>
                            </div>
                          </div>
                        </div>

                        {/* Right side: Qty + Unit + Edit + Delete */}
                        <div className="flex items-center gap-1 sm:gap-2 shrink-0">
                          <div className="text-right mr-1">
                            <div
                              className={`font-extrabold text-[13.5px] sm:text-lg font-mono tabular-nums whitespace-nowrap leading-snug ${
                                x.done
                                  ? 'line-through text-slate-400 dark:text-slate-500'
                                  : 'text-[#15803D] dark:text-[#22C55E]'
                              }`}
                            >
                              {formatQtyNum(x.qty)} {displayUnit}
                            </div>
                          </div>

                          <button
                            type="button"
                            onClick={() => handleStartEditItem(x)}
                            className="p-1.5 rounded-xl text-purple-600 dark:text-purple-400 hover:bg-purple-50 dark:hover:bg-purple-950/30 cursor-pointer shrink-0"
                            title="Edit barang ini"
                          >
                            <Pencil className="w-4 h-4" />
                          </button>

                          <button
                            type="button"
                            onClick={() => handleDeleteItem(x.id)}
                            className="p-1.5 rounded-xl text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/30 cursor-pointer shrink-0"
                            title="Hapus barang ini"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
