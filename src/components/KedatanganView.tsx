import React, { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import Tesseract from 'tesseract.js';
import {
  AlertTriangle,
  CalendarDays,
  Check,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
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
          tessedit_pageseg_mode: '11' as any,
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
            tessedit_pageseg_mode: '6' as any,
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
  const [pickingRowId, setPickingRowId] = useState<string | null>(null);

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
    <div className="rounded-xl bg-white dark:bg-[#171316] border border-pink-500/40 dark:border-pink-500/30 p-3.5 sm:p-4 shadow-sm space-y-3 text-left">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 className="text-sm font-bold text-slate-900 dark:text-white">
            Periksa Hasil Scan PO ({rows.length} Barang)
          </h3>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Ketuk kolom di bawah jika ada teks yang ingin disesuaikan sebelum disimpan.
          </p>
        </div>

        <button
          type="button"
          onClick={handleAddRow}
          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-white/5 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:border-pink-400 cursor-pointer whitespace-nowrap shrink-0"
        >
          <Plus className="w-3.5 h-3.5" />
          <span>Tambah Baris</span>
        </button>
      </div>

      {/* 4-Column Editable Table: Nama Barang | Supplier | Qty | Tanggal Kedatangan */}
      <div className="overflow-x-auto -mx-1 px-1">
        <table className="w-full min-w-[540px] border-collapse text-left text-xs">
          <thead>
            <tr className="border-b border-slate-200 dark:border-white/10 text-[11px] font-semibold text-slate-500 dark:text-slate-400">
              <th className="py-2 px-1.5 w-[35%]">Nama Barang</th>
              <th className="py-2 px-1.5 w-[29%]">Supplier</th>
              <th className="py-2 px-1.5 w-[17%]">Qty</th>
              <th className="py-2 px-1.5 w-[15%]">Tanggal Kedatangan</th>
              <th className="py-2 px-1 w-[4%] text-center"></th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 dark:divide-white/5">
            {rows.map((r) => {
              const rowWarnings = validateReviewRow(r);
              const needsAttention = r.lowConfidence || rowWarnings.length > 0;
              return (
                <tr
                  key={r.rowId}
                  className={
                    needsAttention
                      ? 'bg-amber-50/50 dark:bg-amber-500/5'
                      : 'hover:bg-slate-50/60 dark:hover:bg-white/[0.02]'
                  }
                >
                  <td className="py-1.5 px-1 align-top">
                    <input
                      type="text"
                      value={r.name}
                      onChange={(e) =>
                        handleFieldChange(r.rowId, 'name', e.target.value)
                      }
                      placeholder="Nama barang..."
                      className={`w-full px-2 py-1.5 rounded-md border text-xs font-semibold bg-white dark:bg-[#100D0F] text-slate-900 dark:text-white focus:outline-none focus:ring-1 focus:ring-pink-500 ${
                        !r.name.trim()
                          ? 'border-red-400 dark:border-red-500'
                          : 'border-slate-200 dark:border-white/10'
                      }`}
                    />
                    {needsAttention && (
                      <div className="mt-0.5 flex items-center gap-1 text-[10px] font-medium text-amber-700 dark:text-amber-300">
                        <AlertTriangle className="w-3 h-3 shrink-0" />
                        <span>
                          {rowWarnings.length > 0
                            ? rowWarnings.join(' · ')
                            : 'Periksa kembali hasil bacaan'}
                        </span>
                      </div>
                    )}
                  </td>

                  <td className="py-1.5 px-1 align-top">
                    <input
                      type="text"
                      value={r.sup}
                      onChange={(e) =>
                        handleFieldChange(r.rowId, 'sup', e.target.value)
                      }
                      placeholder="Nama supplier..."
                      className={`w-full px-2 py-1.5 rounded-md border text-xs font-medium bg-white dark:bg-[#100D0F] text-slate-900 dark:text-white focus:outline-none focus:ring-1 focus:ring-pink-500 ${
                        !r.sup.trim()
                          ? 'border-red-400 dark:border-red-500'
                          : 'border-slate-200 dark:border-white/10'
                      }`}
                    />
                  </td>

                  <td className="py-1.5 px-1 align-top">
                    <input
                      type="text"
                      value={r.qtyText}
                      onChange={(e) =>
                        handleFieldChange(r.rowId, 'qtyText', e.target.value)
                      }
                      placeholder="1.800 Pcs"
                      className={`w-full px-2 py-1.5 rounded-md border text-xs font-bold font-mono tabular-nums bg-white dark:bg-[#100D0F] text-emerald-700 dark:text-emerald-400 focus:outline-none focus:ring-1 focus:ring-pink-500 ${
                        parseEditableQtyAndUnit(r.qtyText).qty <= 0
                          ? 'border-red-400 dark:border-red-500'
                          : 'border-slate-200 dark:border-white/10'
                      }`}
                    />
                  </td>

                  <td className="py-1.5 px-1 align-top">
                    <button
                      type="button"
                      onClick={() => setPickingRowId(r.rowId)}
                      className={`w-full px-2 py-1.5 rounded-md border text-xs font-semibold font-mono tabular-nums bg-white dark:bg-[#100D0F] text-slate-900 dark:text-white cursor-pointer inline-flex items-center justify-between gap-1 focus:outline-none focus:ring-1 focus:ring-pink-500 ${
                        !parseDdMmYyyyToIso(r.dtDisplay)
                          ? 'border-red-400 dark:border-red-500'
                          : 'border-slate-200 dark:border-white/10 hover:border-pink-400'
                      }`}
                    >
                      <span>{r.dtDisplay || 'Pilih Tanggal'}</span>
                      <CalendarDays className="w-3.5 h-3.5 text-pink-500 shrink-0" />
                    </button>
                  </td>

                  <td className="py-1.5 px-0.5 align-top text-center">
                    <button
                      type="button"
                      onClick={() => handleDeleteRow(r.rowId)}
                      className="p-1.5 rounded-md text-slate-400 hover:text-red-600 dark:hover:text-red-400 cursor-pointer"
                      title="Hapus baris"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      <div className="flex flex-wrap items-center justify-end gap-2 pt-2 border-t border-slate-100 dark:border-white/10">
        <button
          type="button"
          onClick={onCancel}
          className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-white/15 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-white/5 cursor-pointer whitespace-nowrap shrink-0"
        >
          <X className="w-3.5 h-3.5" />
          <span>Batal</span>
        </button>

        <button
          type="button"
          onClick={onConfirmSave}
          disabled={anyInvalid}
          className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-lg bg-pink-600 hover:bg-pink-700 text-white text-xs font-bold shadow-xs disabled:opacity-50 cursor-pointer whitespace-nowrap shrink-0"
        >
          <Check className="w-3.5 h-3.5" />
          <span>Simpan Jadwal ({rows.length})</span>
        </button>
      </div>

      {pickingRowId && (
        <ArrivalDatePickerModal
          isOpen={true}
          onClose={() => setPickingRowId(null)}
          selectedDate={
            parseDdMmYyyyToIso(
              rows.find((r) => r.rowId === pickingRowId)?.dtDisplay || ''
            ) || getTodayIso()
          }
          onSelectDate={(iso) => {
            if (iso && iso !== 'ALL') {
              handleFieldChange(pickingRowId, 'dtDisplay', isoToDdMmYyyy(iso));
            }
          }}
          allowAllDates={false}
          title="Pilih Tanggal Kedatangan"
          initialFocusIso={
            parseDdMmYyyyToIso(
              rows.find((r) => r.rowId === pickingRowId)?.dtDisplay || ''
            ) || getTodayIso()
          }
        />
      )}
    </div>
  );
}

const SHORT_MONTHS_ID = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'Mei',
  'Jun',
  'Jul',
  'Agu',
  'Sep',
  'Okt',
  'Nov',
  'Des',
];

const SHORT_DAYS_ID = ['Min', 'Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab'];

function formatArrivalDateCompact(iso: string): {
  weekday: string;
  dayNum: string;
  monthShort: string;
  fullText: string;
} {
  const parts = iso.split('-').map(Number);
  if (parts.length !== 3 || parts.some((n) => Number.isNaN(n))) {
    return {
      weekday: '',
      dayNum: iso,
      monthShort: '',
      fullText: iso,
    };
  }
  const [y, m, d] = parts;
  const dateObj = new Date(y, m - 1, d);
  const weekday = SHORT_DAYS_ID[dateObj.getDay()] || '';
  const monthShort = SHORT_MONTHS_ID[m - 1] || '';
  const fullDay = dateObj.toLocaleDateString('id-ID', {
    weekday: 'long',
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
  return {
    weekday,
    dayNum: String(d).padStart(2, '0'),
    monthShort,
    fullText: fullDay,
  };
}

function getArrivalRelativeDiff(iso: string): {
  diff: number;
  label: string;
  tone: 'today' | 'tomorrow' | 'overdue' | 'upcoming';
} {
  const parts = iso.split('-').map(Number);
  if (parts.length !== 3 || parts.some((n) => Number.isNaN(n))) {
    return { diff: 999, label: iso, tone: 'upcoming' };
  }
  const [y, m, d] = parts;
  const now = new Date();
  const todayDate = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const targetDate = new Date(y, m - 1, d);
  const diff = Math.round(
    (targetDate.getTime() - todayDate.getTime()) / 86_400_000
  );

  if (diff === 0) {
    return { diff, label: 'Hari ini', tone: 'today' };
  }
  if (diff === 1) {
    return { diff, label: 'Besok', tone: 'tomorrow' };
  }
  if (diff === -1) {
    return { diff, label: 'Kemarin', tone: 'overdue' };
  }
  if (diff < -1) {
    return { diff, label: `${-diff} hari lalu`, tone: 'overdue' };
  }
  return { diff, label: `${diff} hari lagi`, tone: 'upcoming' };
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
    <div className="w-full max-w-3xl mx-auto space-y-3">
      <input
        ref={imgInputRef}
        type="file"
        multiple
        accept="image/jpeg,image/png,.jpg,.jpeg,.png"
        className="hidden"
        onChange={handleImageChange}
      />

      <div className="flex flex-col items-center gap-2.5">
        <button
          type="button"
          disabled={isScanning}
          onClick={() => imgInputRef.current?.click()}
          className="inline-flex items-center justify-center gap-2 px-5 py-3 rounded-xl bg-pink-600 hover:bg-pink-700 text-white text-sm font-bold shadow-xs cursor-pointer transition-colors disabled:opacity-60"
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
          className={`rounded-xl border p-3 space-y-2 text-center ${
            isError
              ? 'bg-red-50/90 dark:bg-red-950/30 border-red-200 dark:border-red-800/60'
              : 'bg-white dark:bg-[#171316] border-slate-200 dark:border-white/10'
          }`}
        >
          {isScanning && (
            <div className="w-full h-1.5 rounded-full bg-slate-200 dark:bg-white/10 overflow-hidden">
              <div
                className="h-full bg-pink-600 transition-all duration-200"
                style={{ width: `${ocrProgress}%` }}
              />
            </div>
          )}

          {ocrStatus && (
            <div
              className={`text-xs font-semibold ${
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

const SHORT_DOW_ID = ['Min', 'Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab'];

const MONTHS_PICKER_ID = [
  { num: '01', name: 'Januari', short: 'Jan' },
  { num: '02', name: 'Februari', short: 'Feb' },
  { num: '03', name: 'Maret', short: 'Mar' },
  { num: '04', name: 'April', short: 'Apr' },
  { num: '05', name: 'Mei', short: 'Mei' },
  { num: '06', name: 'Juni', short: 'Jun' },
  { num: '07', name: 'Juli', short: 'Jul' },
  { num: '08', name: 'Agustus', short: 'Agu' },
  { num: '09', name: 'September', short: 'Sep' },
  { num: '10', name: 'Oktober', short: 'Okt' },
  { num: '11', name: 'November', short: 'Nov' },
  { num: '12', name: 'Desember', short: 'Des' },
];

function ArrivalDatePickerModal({
  isOpen,
  onClose,
  selectedDate,
  onSelectDate,
  dateStatsMap,
  initialFocusIso,
  allowAllDates = true,
  title = 'Pilih Tanggal Kedatangan',
}: {
  isOpen: boolean;
  onClose: () => void;
  selectedDate: string;
  onSelectDate: (isoDate: string) => void;
  dateStatsMap?: Map<string, { total: number; pending: number; done: number }>;
  initialFocusIso: string;
  allowAllDates?: boolean;
  title?: string;
}) {
  const [selectedYear, setSelectedYear] = useState<number>(() => {
    const base =
      selectedDate !== 'ALL' && /^\d{4}-\d{2}-\d{2}$/.test(selectedDate)
        ? selectedDate
        : initialFocusIso;
    return Number(base.slice(0, 4)) || new Date().getFullYear();
  });

  const [selectedMonthNum, setSelectedMonthNum] = useState<string>(() => {
    const base =
      selectedDate !== 'ALL' && /^\d{4}-\d{2}-\d{2}$/.test(selectedDate)
        ? selectedDate
        : initialFocusIso;
    return (
      base.slice(5, 7) || String(new Date().getMonth() + 1).padStart(2, '0')
    );
  });

  useEffect(() => {
    if (!isOpen) return;
    const base =
      selectedDate !== 'ALL' && /^\d{4}-\d{2}-\d{2}$/.test(selectedDate)
        ? selectedDate
        : initialFocusIso;
    const yr = Number(base.slice(0, 4)) || new Date().getFullYear();
    const mo =
      base.slice(5, 7) || String(new Date().getMonth() + 1).padStart(2, '0');
    setSelectedYear(yr);
    setSelectedMonthNum(mo);
  }, [isOpen, selectedDate, initialFocusIso]);

  useEffect(() => {
    if (!isOpen) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      document.body.style.overflow = prevOverflow;
    };
  }, [isOpen, onClose]);

  if (!isOpen || typeof document === 'undefined') return null;

  const activeMonthKey = `${selectedYear}-${selectedMonthNum}`;
  const daysInMonth =
    new Date(selectedYear, Number(selectedMonthNum), 0).getDate() || 30;
  const firstDayDow = new Date(
    selectedYear,
    Number(selectedMonthNum) - 1,
    1
  ).getDay();
  const activeMonthObj =
    MONTHS_PICKER_ID.find((m) => m.num === selectedMonthNum) ||
    MONTHS_PICKER_ID[0];

  const allDatesWithData = dateStatsMap ? Array.from(dateStatsMap.keys()) : [];
  const datesInActiveMonth = allDatesWithData.filter((d) =>
    d.startsWith(activeMonthKey)
  );

  const handlePrevMonth = () => {
    const mIdx = Number(selectedMonthNum);
    if (mIdx <= 1) {
      setSelectedYear((y) => y - 1);
      setSelectedMonthNum('12');
    } else {
      setSelectedMonthNum(String(mIdx - 1).padStart(2, '0'));
    }
  };

  const handleNextMonth = () => {
    const mIdx = Number(selectedMonthNum);
    if (mIdx >= 12) {
      setSelectedYear((y) => y + 1);
      setSelectedMonthNum('01');
    } else {
      setSelectedMonthNum(String(mIdx + 1).padStart(2, '0'));
    }
  };

  const todayIso = getTodayIso();

  const daysArray = Array.from({ length: daysInMonth }, (_, i) => {
    const day = i + 1;
    const iso = `${activeMonthKey}-${String(day).padStart(2, '0')}`;
    const dowIdx = (firstDayDow + i) % 7;
    const info = dateStatsMap?.get(iso);
    return {
      day,
      iso,
      isWeekend: dowIdx === 0 || dowIdx === 6,
      isToday: iso === todayIso,
      info,
    };
  });

  const leadingBlanks = Array.from({ length: firstDayDow }, (_, i) => i);

  const modalNode = (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={title}
      data-lenis-prevent
      className="fixed inset-0 z-[120] flex items-center justify-center p-3.5 sm:p-4 bg-slate-950/65 backdrop-blur-xs"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-[350px] sm:max-w-[380px] bg-white dark:bg-[#171316] border border-slate-200 dark:border-white/15 rounded-2xl overflow-hidden shadow-2xl flex flex-col"
      >
        {/* Compact Header */}
        <div className="px-3.5 py-2.5 bg-gradient-to-r from-pink-600 to-fuchsia-600 text-white flex items-center justify-between gap-2">
          <div className="min-w-0 flex items-center gap-2">
            <CalendarDays className="w-4 h-4 text-white shrink-0" />
            <div className="min-w-0">
              <div className="text-xs sm:text-sm font-extrabold tracking-tight truncate">
                {selectedDate !== 'ALL' && /^\d{4}-\d{2}-\d{2}$/.test(selectedDate)
                  ? formatArrivalDateCompact(selectedDate).fullText
                  : title}
              </div>
              {dateStatsMap && (
                <div className="text-[10px] text-pink-100 font-medium truncate">
                  {datesInActiveMonth.length > 0
                    ? `${datesInActiveMonth.length} tanggal ada jadwal di ${activeMonthObj.name}`
                    : `Tidak ada jadwal di ${activeMonthObj.name}`}
                </div>
              )}
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup"
            className="w-7 h-7 rounded-full bg-white/15 hover:bg-white/25 flex items-center justify-center text-white shrink-0 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-3 space-y-2.5">
          {/* Month & Year Navigation Bar */}
          <div className="flex items-center justify-between gap-1 bg-slate-100/80 dark:bg-white/5 rounded-xl px-2 py-1.5">
            <button
              type="button"
              onClick={handlePrevMonth}
              className="p-1 rounded-lg hover:bg-white dark:hover:bg-white/10 text-slate-700 dark:text-slate-200 cursor-pointer"
              aria-label="Bulan sebelumnya"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>

            <span className="text-xs sm:text-sm font-extrabold text-slate-900 dark:text-white">
              {activeMonthObj.name} {selectedYear}
            </span>

            <button
              type="button"
              onClick={handleNextMonth}
              className="p-1 rounded-lg hover:bg-white dark:hover:bg-white/10 text-slate-700 dark:text-slate-200 cursor-pointer"
              aria-label="Bulan berikutnya"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>

          {/* Horizontal Month Quick Strip with Dot Indicators */}
          <div className="flex items-center gap-1 overflow-x-auto no-scrollbar pb-0.5">
            {MONTHS_PICKER_ID.map((m) => {
              const isSelected = m.num === selectedMonthNum;
              const mKeyCandidate = `${selectedYear}-${m.num}`;
              const hasData = allDatesWithData.some((d) =>
                d.startsWith(mKeyCandidate)
              );
              return (
                <button
                  key={m.num}
                  type="button"
                  onClick={() => setSelectedMonthNum(m.num)}
                  className={`px-2 py-1 rounded-lg text-[11px] font-bold shrink-0 transition-colors cursor-pointer inline-flex items-center gap-1 ${
                    isSelected
                      ? 'bg-pink-600 text-white'
                      : hasData
                      ? 'bg-pink-50 dark:bg-pink-500/15 text-pink-700 dark:text-pink-300 border border-pink-200 dark:border-pink-500/30'
                      : 'bg-slate-100 dark:bg-white/5 text-slate-500 dark:text-slate-400'
                  }`}
                >
                  <span>{m.short}</span>
                  {hasData && (
                    <span
                      className={`w-1.5 h-1.5 rounded-full ${
                        isSelected ? 'bg-white' : 'bg-pink-500'
                      }`}
                    />
                  )}
                </button>
              );
            })}
          </div>

          {/* 7-Column Day-of-Week Header */}
          <div className="grid grid-cols-7 gap-1 text-center">
            {SHORT_DOW_ID.map((dow, idx) => (
              <div
                key={dow}
                className={`text-[10px] font-extrabold uppercase py-0.5 ${
                  idx === 0 || idx === 6
                    ? 'text-rose-500 dark:text-rose-400'
                    : 'text-slate-400 dark:text-slate-500'
                }`}
              >
                {dow}
              </div>
            ))}
          </div>

          {/* 7-Column Mobile-Friendly Calendar Grid with Dot Underneath Date Number */}
          <div className="grid grid-cols-7 gap-1 select-none">
            {leadingBlanks.map((b) => (
              <div key={`blank-${b}`} className="h-10" />
            ))}
            {daysArray.map(({ day, iso, isWeekend, isToday, info }) => {
              const isSelected = selectedDate === iso;
              const hasSavedData = Boolean(info && info.total > 0);
              const hasPending = Boolean(info && info.pending > 0);

              return (
                <button
                  key={day}
                  type="button"
                  onClick={() => {
                    onSelectDate(iso);
                    onClose();
                  }}
                  className={`relative h-10 rounded-xl flex flex-col items-center justify-center transition-all cursor-pointer border ${
                    isSelected
                      ? 'bg-pink-600 text-white border-pink-500 shadow-xs font-extrabold'
                      : hasSavedData
                      ? 'bg-pink-50/70 dark:bg-pink-500/10 text-slate-900 dark:text-white border-pink-200 dark:border-pink-500/30 hover:border-pink-400 font-bold'
                      : isToday
                      ? 'bg-slate-100 dark:bg-white/10 text-slate-900 dark:text-white border-slate-300 dark:border-white/20 font-bold'
                      : 'bg-slate-50/50 dark:bg-white/[0.02] text-slate-600 dark:text-slate-400 border-transparent hover:border-slate-200 dark:hover:border-white/10'
                  }`}
                >
                  <span
                    className={`text-xs font-mono tabular-nums leading-none ${
                      !isSelected && isWeekend && !hasSavedData
                        ? 'text-rose-500 dark:text-rose-400'
                        : ''
                    }`}
                  >
                    {day}
                  </span>
                  {/* Tanda titik di bawah angka tanggal jika ada data */}
                  <span
                    className={`w-1.5 h-1.5 rounded-full mt-1 ${
                      hasSavedData
                        ? isSelected
                          ? 'bg-white opacity-100'
                          : hasPending
                          ? 'bg-pink-500 dark:bg-pink-400 opacity-100'
                          : 'bg-emerald-500 dark:bg-emerald-400 opacity-100'
                        : 'opacity-0'
                    }`}
                  />
                </button>
              );
            })}
          </div>

          {/* Bottom Legend & Action Buttons */}
          <div className="pt-1.5 border-t border-slate-100 dark:border-white/10 flex flex-wrap items-center justify-between gap-2">
            {dateStatsMap ? (
              <div className="flex items-center gap-2.5 text-[10px] font-semibold text-slate-500 dark:text-slate-400">
                <span className="inline-flex items-center gap-1">
                  <span className="w-2 h-2 rounded-full bg-pink-500 inline-block" />
                  <span>Belum diterima</span>
                </span>
                <span className="inline-flex items-center gap-1">
                  <span className="w-2 h-2 rounded-full bg-emerald-500 inline-block" />
                  <span>Sudah diterima</span>
                </span>
              </div>
            ) : (
              <div />
            )}

            <div className="flex items-center gap-1.5 ml-auto">
              {allowAllDates && selectedDate !== 'ALL' && (
                <button
                  type="button"
                  onClick={() => {
                    onSelectDate('ALL');
                    onClose();
                  }}
                  className="px-2.5 py-1.5 rounded-xl text-xs font-bold text-pink-600 dark:text-pink-400 bg-pink-50 dark:bg-pink-500/10 hover:bg-pink-100 cursor-pointer"
                >
                  Semua Tanggal
                </button>
              )}
              <button
                type="button"
                onClick={onClose}
                className="px-3 py-1.5 rounded-xl text-xs font-bold text-slate-600 dark:text-slate-300 bg-slate-100 dark:bg-white/5 hover:bg-slate-200 cursor-pointer"
              >
                Tutup
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );

  return createPortal(modalNode, document.body);
}

type ArrivalQuickStatus = 'PENDING' | 'DONE';

export function KedatanganView({
  items,
  onChangeItems,
  onGoToPengaturan,
  resetKey,
}: {
  items: KedatanganItem[];
  onChangeItems: (next: KedatanganItem[]) => void;
  onGoToPengaturan: () => void;
  resetKey?: number;
}) {
  const inlineImgInputRef = useRef<HTMLInputElement | null>(null);

  const [statusFilter, setStatusFilter] =
    useState<ArrivalQuickStatus>('PENDING');
  const [selectedDate, setSelectedDate] = useState<string>('ALL');
  const [isDateModalOpen, setIsDateModalOpen] = useState<boolean>(false);
  const [isQuickAddDateModalOpen, setIsQuickAddDateModalOpen] =
    useState<boolean>(false);
  const [isEditDateModalOpen, setIsEditDateModalOpen] =
    useState<boolean>(false);
  const [search, setSearch] = useState<string>('');

  useEffect(() => {
    setStatusFilter('PENDING');
    setSelectedDate('ALL');
    setIsDateModalOpen(false);
    setIsQuickAddDateModalOpen(false);
    setIsEditDateModalOpen(false);
  }, [resetKey]);

  const [isScanning, setIsScanning] = useState<boolean>(false);
  const [ocrStatus, setOcrStatus] = useState<string>('');
  const [ocrProgress, setOcrProgress] = useState<number>(0);
  const [isError, setIsError] = useState<boolean>(false);
  const [reviewRows, setReviewRows] = useState<EditableReviewRow[]>([]);

  // Quick manual add drawer
  const [showQuickAdd, setShowQuickAdd] = useState<boolean>(false);
  const [quickAddDraft, setQuickAddDraft] = useState<{
    name: string;
    sup: string;
    qtyText: string;
    dtDisplay: string;
  }>(() => ({
    name: '',
    sup: '',
    qtyText: '',
    dtDisplay: isoToDdMmYyyy(getTodayIso()),
  }));
  const [quickAddError, setQuickAddError] = useState<string>('');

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
          `Terbaca ${builtRows.length} barang dari ${parsedDrafts.length} PO. Periksa tabel di bawah lalu klik Simpan Jadwal.`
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
      setOcrStatus(`Tersimpan ${created.length} barang ke jadwal kedatangan.`);
    }
  };

  const handleSaveQuickAdd = () => {
    const cleanName = cleanProductDisplayName(quickAddDraft.name);
    const cleanSup = cleanSupplierDisplayName(quickAddDraft.sup);
    const { qty, unit } = parseEditableQtyAndUnit(quickAddDraft.qtyText);
    const dtIso = parseDdMmYyyyToIso(quickAddDraft.dtDisplay);

    if (!cleanName) {
      setQuickAddError('Isi nama barang terlebih dahulu.');
      return;
    }
    if (!qty || qty <= 0) {
      setQuickAddError('Isi jumlah Qty (contoh: 1.500 Pcs).');
      return;
    }
    if (!dtIso) {
      setQuickAddError('Gunakan format tanggal DD/MM/YYYY (contoh: 08/12/2026).');
      return;
    }

    const newItem: KedatanganItem = {
      id: makeKedatanganUid(),
      po: '',
      sup: cleanSup || '-',
      dt: dtIso,
      name: cleanName,
      qty,
      unit,
      note: '',
      done: false,
    };

    onChangeItems([...items, newItem]);
    setQuickAddDraft((prev) => ({
      ...prev,
      name: '',
      qtyText: '',
    }));
    setQuickAddError('');
    setShowQuickAdd(false);
  };

  // Summary counts & nearest arrival spotlight
  const stats = useMemo(() => {
    let pendingCount = 0;
    let doneCount = 0;
    let todayTomorrowPending = 0;
    let overduePending = 0;
    const dateStats = new Map<
      string,
      { total: number; pending: number; done: number; suppliers: Set<string> }
    >();
    const supplierCounts = new Map<string, { total: number; pending: number }>();

    for (const item of items) {
      const supName = cleanSupplierDisplayName(item.sup) || 'Tanpa Supplier';
      const rel = getArrivalRelativeDiff(item.dt);

      if (item.done) {
        doneCount++;
      } else {
        pendingCount++;
        if (rel.diff === 0 || rel.diff === 1) todayTomorrowPending++;
        if (rel.diff < 0) overduePending++;
      }

      const dEntry = dateStats.get(item.dt) ?? {
        total: 0,
        pending: 0,
        done: 0,
        suppliers: new Set<string>(),
      };
      dEntry.total++;
      if (item.done) dEntry.done++;
      else dEntry.pending++;
      if (supName !== 'Tanpa Supplier') dEntry.suppliers.add(supName);
      dateStats.set(item.dt, dEntry);

      const sEntry = supplierCounts.get(supName) ?? { total: 0, pending: 0 };
      sEntry.total++;
      if (!item.done) sEntry.pending++;
      supplierCounts.set(supName, sEntry);
    }

    const sortedDates = Array.from(dateStats.entries())
      .sort(([d1], [d2]) => d1.localeCompare(d2))
      .map(([dt, info]) => ({
        dt,
        total: info.total,
        pending: info.pending,
        done: info.done,
        supplierCount: info.suppliers.size,
        compact: formatArrivalDateCompact(dt),
        rel: getArrivalRelativeDiff(dt),
      }));

    const sortedSuppliers = Array.from(supplierCounts.entries())
      .sort((a, b) => b[1].pending - a[1].pending || b[1].total - a[1].total)
      .map(([name, info]) => ({
        name,
        total: info.total,
        pending: info.pending,
      }));

    // Find next active date with pending items (prefer today or upcoming, otherwise earliest pending)
    const upcomingPendingDate =
      sortedDates.find((d) => d.pending > 0 && d.rel.diff >= 0) ||
      sortedDates.find((d) => d.pending > 0) ||
      null;

    return {
      total: items.length,
      pendingCount,
      doneCount,
      todayTomorrowPending,
      overduePending,
      dateStatsMap: dateStats,
      sortedDates,
      sortedSuppliers,
      upcomingPendingDate,
    };
  }, [items]);

  const handlePickDateFromModal = (isoDate: string) => {
    setSelectedDate(isoDate);
    if (isoDate !== 'ALL') {
      const info = stats.dateStatsMap.get(isoDate);
      if (info) {
        if (statusFilter === 'PENDING' && info.pending === 0 && info.done > 0) {
          setStatusFilter('DONE');
        } else if (
          statusFilter === 'DONE' &&
          info.done === 0 &&
          info.pending > 0
        ) {
          setStatusFilter('PENDING');
        }
      }
    }
  };

  const filteredItems = useMemo(() => {
    const q = search.trim().toLowerCase();
    return items
      .filter((x) => {
        if (selectedDate !== 'ALL' && x.dt !== selectedDate) return false;
        if (statusFilter === 'PENDING' && x.done) return false;
        if (statusFilter === 'DONE' && !x.done) return false;
        if (!q) return true;
        return (
          cleanProductDisplayName(x.name).toLowerCase().includes(q) ||
          cleanSupplierDisplayName(x.sup).toLowerCase().includes(q) ||
          x.dt.toLowerCase().includes(q) ||
          isoToDdMmYyyy(x.dt).toLowerCase().includes(q)
        );
      })
      .sort((a, b) => {
        if (a.dt !== b.dt) return a.dt.localeCompare(b.dt);
        if (a.done !== b.done) return a.done ? 1 : -1;
        const supA = cleanSupplierDisplayName(a.sup);
        const supB = cleanSupplierDisplayName(b.sup);
        if (supA !== supB) return supA.localeCompare(supB);
        return cleanProductDisplayName(a.name).localeCompare(
          cleanProductDisplayName(b.name)
        );
      });
  }, [items, selectedDate, statusFilter, search]);

  // Group by (Date + Supplier) so different suppliers on the same arrival date are never merged into one card
  const groupedByDate = useMemo(() => {
    const map = new Map<
      string,
      { dt: string; supplier: string; groupItems: KedatanganItem[] }
    >();
    for (const item of filteredItems) {
      const supDisplay = cleanSupplierDisplayName(item.sup) || 'Tanpa Supplier';
      const supKey = supDisplay.toUpperCase();
      const key = `${item.dt}__${supKey}`;
      const existing = map.get(key);
      if (existing) {
        existing.groupItems.push(item);
      } else {
        map.set(key, {
          dt: item.dt,
          supplier: supDisplay,
          groupItems: [item],
        });
      }
    }
    return Array.from(map.entries())
      .sort(([, a], [, b]) => {
        if (a.dt !== b.dt) return a.dt.localeCompare(b.dt);
        return a.supplier.localeCompare(b.supplier);
      })
      .map(([groupKey, { dt, supplier, groupItems }]) => {
        const doneInGroup = groupItems.filter((g) => g.done).length;
        return {
          groupKey,
          dt,
          supplier,
          groupItems,
          doneInGroup,
          pendingInGroup: groupItems.length - doneInGroup,
          compact: formatArrivalDateCompact(dt),
          rel: getArrivalRelativeDiff(dt),
        };
      });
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
      setEditError('Format tanggal gunakan DD/MM/YYYY (contoh: 08/12/2026).');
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

  const hasActiveFilter =
    selectedDate !== 'ALL' || search.trim().length > 0;

  return (
    <div className="space-y-3">
      <input
        ref={inlineImgInputRef}
        type="file"
        multiple
        accept="image/jpeg,image/png,.jpg,.jpeg,.png"
        className="hidden"
        onChange={handleInlineImageChange}
      />

      {/* 1. Compact Command & Summary Strip */}
      <section className="rounded-2xl bg-white dark:bg-[#171316] border border-slate-200/90 dark:border-white/10 p-3.5 sm:p-4 shadow-xs space-y-3">
        {/* Top Row: Title + Quick Summary Metrics + Primary Actions */}
        <div className="flex flex-wrap items-center justify-between gap-2.5">
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <h2 className="text-base sm:text-lg font-extrabold text-slate-900 dark:text-white tracking-tight">
                Jadwal Kedatangan Barang
              </h2>
              {stats.total > 0 && (
                <span className="text-xs font-semibold text-slate-500 dark:text-slate-400 tabular-nums">
                  · {stats.pendingCount} menunggu · {stats.doneCount} diterima
                </span>
              )}
            </div>
            {stats.upcomingPendingDate ? (
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 truncate">
                Jadwal terdekat:{' '}
                <strong className="text-slate-800 dark:text-slate-200">
                  {stats.upcomingPendingDate.compact.fullText} (
                  {stats.upcomingPendingDate.rel.label})
                </strong>{' '}
                · {stats.upcomingPendingDate.pending} barang belum diterima
              </p>
            ) : stats.total > 0 ? (
              <p className="text-xs text-emerald-700 dark:text-emerald-400 font-medium mt-0.5">
                Semua jadwal kedatangan ({stats.total} barang) sudah diterima.
              </p>
            ) : (
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Scan foto Purchase Order (PO) atau catat jadwal barang datang.
              </p>
            )}
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => setShowQuickAdd((prev) => !prev)}
              className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border text-xs font-bold transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                showQuickAdd
                  ? 'border-pink-500 bg-pink-50 dark:bg-pink-500/15 text-pink-700 dark:text-pink-300'
                  : 'border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-white/5 text-slate-700 dark:text-slate-200 hover:border-pink-400'
              }`}
            >
              <Plus className="w-3.5 h-3.5 shrink-0" />
              <span>Input Manual</span>
            </button>

            <button
              type="button"
              disabled={isScanning}
              onClick={() => inlineImgInputRef.current?.click()}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-pink-600 hover:bg-pink-700 text-white text-xs font-bold shadow-xs cursor-pointer transition-colors disabled:opacity-60 whitespace-nowrap shrink-0"
            >
              <ImagePlus className="w-3.5 h-3.5 shrink-0" />
              <span>{isScanning ? 'Membaca PO...' : 'Scan Foto PO'}</span>
            </button>
          </div>
        </div>

        {/* OCR Progress / Status Banner */}
        {(isScanning || ocrStatus) && (
          <div
            className={`rounded-xl border px-3 py-2.5 space-y-1.5 ${
              isError
                ? 'bg-red-50/90 dark:bg-red-950/30 border-red-200 dark:border-red-800/60'
                : 'bg-slate-50 dark:bg-[#110E10] border-slate-200 dark:border-white/10'
            }`}
          >
            {isScanning && (
              <div className="w-full h-1.5 rounded-full bg-slate-200 dark:bg-white/10 overflow-hidden">
                <div
                  className="h-full bg-pink-600 transition-all duration-200"
                  style={{ width: `${ocrProgress}%` }}
                />
              </div>
            )}
            {ocrStatus && (
              <div className="flex items-center justify-between gap-2">
                <span
                  className={`text-xs font-semibold ${
                    isError
                      ? 'text-red-700 dark:text-red-300'
                      : 'text-slate-700 dark:text-slate-200'
                  }`}
                >
                  {ocrStatus}
                </span>
                {!isScanning && (
                  <button
                    type="button"
                    onClick={() => setOcrStatus('')}
                    className="text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 p-0.5 cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            )}
          </div>
        )}

        {/* Quick Manual Add Form (Collapsible, ultra-compact) */}
        {showQuickAdd && (
          <div className="rounded-xl bg-slate-50 dark:bg-[#110E10] border border-slate-200/80 dark:border-white/10 p-3 space-y-2.5">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-slate-800 dark:text-slate-200">
                Tambah Jadwal Kedatangan Manual
              </span>
              <button
                type="button"
                onClick={() => {
                  setShowQuickAdd(false);
                  setQuickAddError('');
                }}
                className="text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-12 gap-2">
              <input
                type="text"
                value={quickAddDraft.name}
                onChange={(e) =>
                  setQuickAddDraft((p) => ({ ...p, name: e.target.value }))
                }
                placeholder="Nama Barang (cth: Bowl 650ml)"
                className="sm:col-span-4 px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-white/10 bg-white dark:bg-[#171316] text-xs font-semibold text-slate-900 dark:text-white focus:outline-none focus:ring-1 focus:ring-pink-500"
              />
              <input
                type="text"
                value={quickAddDraft.sup}
                onChange={(e) =>
                  setQuickAddDraft((p) => ({ ...p, sup: e.target.value }))
                }
                placeholder="Supplier (cth: GRAFIK KREATIV)"
                className="sm:col-span-3 px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-white/10 bg-white dark:bg-[#171316] text-xs font-medium text-slate-900 dark:text-white focus:outline-none focus:ring-1 focus:ring-pink-500"
              />
              <input
                type="text"
                value={quickAddDraft.qtyText}
                onChange={(e) =>
                  setQuickAddDraft((p) => ({ ...p, qtyText: e.target.value }))
                }
                placeholder="Qty (cth: 1.500 Pcs)"
                className="sm:col-span-2 px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-white/10 bg-white dark:bg-[#171316] text-xs font-bold font-mono tabular-nums text-emerald-700 dark:text-emerald-400 focus:outline-none focus:ring-1 focus:ring-pink-500"
              />
              <button
                type="button"
                onClick={() => setIsQuickAddDateModalOpen(true)}
                className="sm:col-span-2 px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-white/10 hover:border-pink-400 bg-white dark:bg-[#171316] text-xs font-semibold font-mono tabular-nums text-slate-900 dark:text-white cursor-pointer inline-flex items-center justify-between gap-1.5 focus:outline-none focus:ring-1 focus:ring-pink-500"
              >
                <span>{quickAddDraft.dtDisplay || 'Pilih Tanggal'}</span>
                <CalendarDays className="w-3.5 h-3.5 text-pink-500 shrink-0" />
              </button>
              <button
                type="button"
                onClick={handleSaveQuickAdd}
                className="sm:col-span-1 px-3 py-1.5 rounded-lg bg-pink-600 hover:bg-pink-700 text-white text-xs font-bold cursor-pointer whitespace-nowrap"
              >
                Simpan
              </button>
            </div>
            {quickAddError && (
              <p className="text-[11px] font-semibold text-red-600 dark:text-red-400">
                {quickAddError}
              </p>
            )}
          </div>
        )}

        {/* Status Filter (Belum Diterima / Sudah Diterima) + Tombol Pop-up Tanggal + Search in One Compact Row */}
        {stats.total > 0 && (
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pt-1 border-t border-slate-100 dark:border-white/5">
            {/* Left: Segmented status filter + Tombol Tanggal (Pop-up Kalender) */}
            <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5 scrollbar-none">
              {(
                [
                  ['PENDING', 'Belum Diterima', stats.pendingCount],
                  ['DONE', 'Sudah Diterima', stats.doneCount],
                ] as [ArrivalQuickStatus, string, number][]
              ).map(([key, label, count]) => {
                const on = statusFilter === key;
                return (
                  <button
                    key={key}
                    type="button"
                    onClick={() => setStatusFilter(key)}
                    className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                      on
                        ? 'bg-slate-900 dark:bg-white text-white dark:text-slate-900'
                        : 'bg-slate-100 dark:bg-white/5 text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                    }`}
                  >
                    {label}{' '}
                    <span className="opacity-70 font-mono tabular-nums ml-0.5">
                      ({count})
                    </span>
                  </button>
                );
              })}

              {/* Tombol Tanggal -> membuka Pop-up Kalender dengan tanda titik di bawah tanggal yang ada datanya */}
              <div className="inline-flex items-center shrink-0">
                <button
                  type="button"
                  onClick={() => setIsDateModalOpen(true)}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold transition-colors cursor-pointer whitespace-nowrap border ${
                    selectedDate !== 'ALL'
                      ? 'rounded-l-lg bg-pink-600 text-white border-pink-600'
                      : 'rounded-lg bg-slate-100 dark:bg-white/5 text-slate-700 dark:text-slate-200 border-slate-200/80 dark:border-white/10 hover:border-pink-400'
                  }`}
                >
                  <CalendarDays className="w-3.5 h-3.5 shrink-0" />
                  <span>
                    {selectedDate !== 'ALL'
                      ? `${formatArrivalDateCompact(selectedDate).dayNum} ${formatArrivalDateCompact(selectedDate).monthShort} ${selectedDate.slice(0, 4)}`
                      : 'Pilih Tanggal'}
                  </span>
                </button>
                {selectedDate !== 'ALL' && (
                  <button
                    type="button"
                    onClick={() => setSelectedDate('ALL')}
                    title="Tampilkan semua tanggal"
                    className="px-2 py-1.5 rounded-r-lg bg-pink-700 hover:bg-pink-800 text-white border border-l-0 border-pink-600 text-xs font-bold cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            </div>

            {/* Right: Search input */}
            <div className="flex items-center gap-2 flex-1 sm:max-w-xs">
              <div className="relative flex-1 min-w-0">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="search"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Cari barang atau supplier..."
                  className="w-full pl-8 pr-2.5 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-[#110E10] text-slate-900 dark:text-white focus:outline-none focus:ring-1 focus:ring-pink-500"
                />
              </div>

              {hasActiveFilter && (
                <button
                  type="button"
                  onClick={() => {
                    setSelectedDate('ALL');
                    setSearch('');
                  }}
                  className="px-2 py-1.5 text-[11px] font-bold text-pink-600 dark:text-pink-400 hover:underline cursor-pointer whitespace-nowrap shrink-0"
                >
                  Reset
                </button>
              )}
            </div>
          </div>
        )}
      </section>

      {/* Pop-up Kalender Pilih Tanggal Kedatangan dengan tanda titik pada tanggal yang memiliki data */}
      <ArrivalDatePickerModal
        isOpen={isDateModalOpen}
        onClose={() => setIsDateModalOpen(false)}
        selectedDate={selectedDate}
        onSelectDate={handlePickDateFromModal}
        dateStatsMap={stats.dateStatsMap}
        initialFocusIso={
          stats.upcomingPendingDate?.dt ||
          stats.sortedDates[stats.sortedDates.length - 1]?.dt ||
          getTodayIso()
        }
      />

      {/* Pop-up Kalender untuk Input Manual */}
      <ArrivalDatePickerModal
        isOpen={isQuickAddDateModalOpen}
        onClose={() => setIsQuickAddDateModalOpen(false)}
        selectedDate={
          parseDdMmYyyyToIso(quickAddDraft.dtDisplay) || getTodayIso()
        }
        onSelectDate={(iso) => {
          if (iso && iso !== 'ALL') {
            setQuickAddDraft((p) => ({
              ...p,
              dtDisplay: isoToDdMmYyyy(iso),
            }));
          }
        }}
        dateStatsMap={stats.dateStatsMap}
        allowAllDates={false}
        title="Pilih Tanggal Kedatangan"
        initialFocusIso={
          parseDdMmYyyyToIso(quickAddDraft.dtDisplay) || getTodayIso()
        }
      />

      {/* Pop-up Kalender untuk Edit Barang */}
      <ArrivalDatePickerModal
        isOpen={isEditDateModalOpen}
        onClose={() => setIsEditDateModalOpen(false)}
        selectedDate={
          parseDdMmYyyyToIso(editDraft.dtDisplay) || getTodayIso()
        }
        onSelectDate={(iso) => {
          if (iso && iso !== 'ALL') {
            setEditDraft((prev) => ({
              ...prev,
              dtDisplay: isoToDdMmYyyy(iso),
            }));
          }
        }}
        dateStatsMap={stats.dateStatsMap}
        allowAllDates={false}
        title="Ubah Tanggal Kedatangan"
        initialFocusIso={
          parseDdMmYyyyToIso(editDraft.dtDisplay) || getTodayIso()
        }
      />

      {/* 2. Interactive 4-Column Review Table before saving OCR scan */}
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

      {/* 3. High-Density Arrival Schedule Manifest */}
      {items.length === 0 ? (
        <div className="rounded-2xl bg-white dark:bg-[#171316] border border-slate-200/90 dark:border-white/10 p-6 sm:p-8 text-center space-y-3">
          <div className="w-10 h-10 rounded-xl bg-pink-500/10 text-pink-600 dark:text-pink-400 flex items-center justify-center mx-auto">
            <Package className="w-5 h-5" />
          </div>
          <div className="space-y-1">
            <h3 className="text-sm sm:text-base font-bold text-slate-900 dark:text-white">
              Belum Ada Jadwal Kedatangan Barang
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 max-w-md mx-auto">
              Upload atau scan foto dokumen Purchase Order (PO) untuk melihat kapan barang datang, dari supplier mana, dan berapa jumlahnya.
            </p>
          </div>
          <div className="pt-1 flex flex-wrap items-center justify-center gap-2">
            <button
              type="button"
              onClick={() => inlineImgInputRef.current?.click()}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-pink-600 hover:bg-pink-700 text-white text-xs font-bold cursor-pointer"
            >
              <ImagePlus className="w-3.5 h-3.5" />
              <span>Scan Foto PO Sekarang</span>
            </button>
            <button
              type="button"
              onClick={() => setShowQuickAdd(true)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-slate-200 dark:border-white/15 text-slate-700 dark:text-slate-200 text-xs font-bold cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Input Manual</span>
            </button>
          </div>
        </div>
      ) : groupedByDate.length === 0 ? (
        <div className="rounded-2xl bg-white dark:bg-[#171316] border border-slate-200/90 dark:border-white/10 p-6 text-center space-y-2">
          <div className="text-sm font-bold text-slate-800 dark:text-slate-200">
            {selectedDate !== 'ALL'
              ? `Tidak ada jadwal kedatangan (${statusFilter === 'PENDING' ? 'Belum Diterima' : 'Sudah Diterima'}) pada tanggal ${formatArrivalDateCompact(selectedDate).fullText}`
              : search.trim().length > 0
              ? 'Tidak ada jadwal kedatangan yang cocok dengan pencarian'
              : statusFilter === 'PENDING'
              ? 'Tidak ada barang yang belum diterima'
              : 'Belum ada barang yang sudah diterima'}
          </div>
          {selectedDate !== 'ALL' ? (
            <div className="flex flex-wrap items-center justify-center gap-2">
              <button
                type="button"
                onClick={() => setIsDateModalOpen(true)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-pink-600 text-white text-xs font-bold cursor-pointer"
              >
                <CalendarDays className="w-3.5 h-3.5" />
                <span>Pilih Tanggal Lain</span>
              </button>
              <button
                type="button"
                onClick={() => setSelectedDate('ALL')}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-900 dark:bg-white text-white dark:text-slate-900 text-xs font-bold cursor-pointer"
              >
                Tampilkan Semua Tanggal
              </button>
            </div>
          ) : search.trim().length > 0 ? (
            <button
              type="button"
              onClick={() => setSearch('')}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-900 dark:bg-white text-white dark:text-slate-900 text-xs font-bold cursor-pointer"
            >
              Reset Pencarian
            </button>
          ) : statusFilter === 'PENDING' && stats.doneCount > 0 ? (
            <button
              type="button"
              onClick={() => setStatusFilter('DONE')}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-900 dark:bg-white text-white dark:text-slate-900 text-xs font-bold cursor-pointer"
            >
              Lihat Sudah Diterima ({stats.doneCount})
            </button>
          ) : statusFilter === 'DONE' && stats.pendingCount > 0 ? (
            <button
              type="button"
              onClick={() => setStatusFilter('PENDING')}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-900 dark:bg-white text-white dark:text-slate-900 text-xs font-bold cursor-pointer"
            >
              Lihat Belum Diterima ({stats.pendingCount})
            </button>
          ) : null}
        </div>
      ) : (
        <div className="space-y-3">
          {groupedByDate.map((group) => {
            const {
              groupKey,
              groupItems,
              supplier,
              doneInGroup,
              compact,
              rel,
            } = group;
            const allInDateDone =
              groupItems.length > 0 && doneInGroup === groupItems.length;

            return (
              <section
                key={groupKey}
                className="rounded-2xl bg-white dark:bg-[#171316] border border-slate-200/90 dark:border-white/10 overflow-hidden shadow-xs"
              >
                {/* Compact Date + Single Supplier Section Header */}
                <div className="px-3.5 py-2.5 sm:px-4 bg-slate-50/90 dark:bg-white/[0.03] border-b border-slate-200/70 dark:border-white/10 flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2.5 min-w-0">
                    {/* Calendar Badge */}
                    <div
                      className={`w-9 h-9 rounded-lg flex flex-col items-center justify-center leading-none shrink-0 border ${
                        allInDateDone
                          ? 'bg-emerald-50 dark:bg-emerald-500/10 border-emerald-200 dark:border-emerald-500/30 text-emerald-700 dark:text-emerald-300'
                          : rel.tone === 'today' || rel.tone === 'tomorrow'
                          ? 'bg-amber-50 dark:bg-amber-500/15 border-amber-300 dark:border-amber-500/40 text-amber-800 dark:text-amber-300'
                          : rel.tone === 'overdue'
                          ? 'bg-red-50 dark:bg-red-500/15 border-red-200 dark:border-red-500/30 text-red-700 dark:text-red-300'
                          : 'bg-white dark:bg-[#110E10] border-slate-200 dark:border-white/10 text-slate-800 dark:text-slate-200'
                      }`}
                    >
                      <span className="text-[9px] font-bold uppercase">
                        {compact.monthShort}
                      </span>
                      <span className="text-xs font-black tabular-nums mt-0.5">
                        {compact.dayNum}
                      </span>
                    </div>

                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                        <h3 className="text-xs sm:text-sm font-extrabold text-slate-900 dark:text-white">
                          {supplier}
                        </h3>
                        <span
                          className={`text-[11px] font-bold ${
                            allInDateDone
                              ? 'text-emerald-600 dark:text-emerald-400'
                              : rel.tone === 'today' || rel.tone === 'tomorrow'
                              ? 'text-amber-700 dark:text-amber-300'
                              : rel.tone === 'overdue'
                              ? 'text-red-600 dark:text-red-400'
                              : 'text-pink-600 dark:text-pink-400'
                          }`}
                        >
                          · {allInDateDone ? 'Selesai Diterima' : rel.label}
                        </span>
                      </div>
                      <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                        {compact.fullText}
                      </div>
                    </div>
                  </div>

                  {/* Right: Check All + Counter */}
                  <div className="flex items-center gap-2.5 shrink-0">
                    <span className="text-[11px] font-semibold text-slate-500 dark:text-slate-400 tabular-nums">
                      {doneInGroup}/{groupItems.length} diterima
                    </span>
                    <button
                      type="button"
                      onClick={() =>
                        handleToggleDateGroupDone(groupItems, !allInDateDone)
                      }
                      className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border text-[11px] font-bold transition-colors cursor-pointer ${
                        allInDateDone
                          ? 'border-emerald-300 dark:border-emerald-500/40 bg-emerald-50 dark:bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                          : 'border-slate-200 dark:border-white/10 bg-white dark:bg-[#110E10] text-slate-700 dark:text-slate-200 hover:border-emerald-400'
                      }`}
                    >
                      <Check className="w-3 h-3" />
                      <span>{allInDateDone ? 'Diterima Semua' : 'Terima Semua'}</span>
                    </button>
                  </div>
                </div>

                {/* High-Density Items Table/List */}
                <div className="divide-y divide-slate-100 dark:divide-white/5">
                  {groupItems.map((x) => {
                    const displayName = cleanProductDisplayName(x.name);
                    const displayUnit = formatUnitDisplay(x.unit);
                    const isEditing = editingItemId === x.id;

                    if (isEditing) {
                      return (
                        <div
                          key={x.id}
                          className="p-3 sm:px-4 bg-pink-50/40 dark:bg-pink-950/15 space-y-2"
                        >
                          <div className="grid grid-cols-1 sm:grid-cols-12 gap-2">
                            <div className="sm:col-span-4">
                              <label className="block text-[10px] font-bold text-slate-500 dark:text-slate-400 mb-0.5">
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
                                placeholder="Nama barang"
                                className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-white/15 bg-white dark:bg-[#100D0F] text-xs font-bold text-slate-900 dark:text-white focus:outline-none focus:ring-1 focus:ring-pink-500"
                              />
                            </div>

                            <div className="sm:col-span-3">
                              <label className="block text-[10px] font-bold text-slate-500 dark:text-slate-400 mb-0.5">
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
                                placeholder="Supplier"
                                className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-white/15 bg-white dark:bg-[#100D0F] text-xs font-medium text-slate-900 dark:text-white focus:outline-none focus:ring-1 focus:ring-pink-500"
                              />
                            </div>

                            <div className="sm:col-span-2">
                              <label className="block text-[10px] font-bold text-slate-500 dark:text-slate-400 mb-0.5">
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
                                placeholder="1.800 Pcs"
                                className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-white/15 bg-white dark:bg-[#100D0F] text-xs font-bold font-mono tabular-nums text-emerald-700 dark:text-emerald-400 focus:outline-none focus:ring-1 focus:ring-pink-500"
                              />
                            </div>

                            <div className="sm:col-span-3">
                              <label className="block text-[10px] font-bold text-slate-500 dark:text-slate-400 mb-0.5">
                                Tanggal Kedatangan
                              </label>
                              <div className="flex items-center gap-1.5">
                                <button
                                  type="button"
                                  onClick={() => setIsEditDateModalOpen(true)}
                                  className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-white/15 hover:border-pink-400 bg-white dark:bg-[#100D0F] text-xs font-semibold font-mono tabular-nums text-slate-900 dark:text-white cursor-pointer inline-flex items-center justify-between gap-1.5 focus:outline-none focus:ring-1 focus:ring-pink-500"
                                >
                                  <span>{editDraft.dtDisplay || 'Pilih Tanggal'}</span>
                                  <CalendarDays className="w-3.5 h-3.5 text-pink-500 shrink-0" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleSaveEditItem(x.id)}
                                  className="px-2.5 py-1.5 rounded-lg bg-pink-600 hover:bg-pink-700 text-white text-xs font-bold cursor-pointer shrink-0"
                                  title="Simpan"
                                >
                                  Simpan
                                </button>
                                <button
                                  type="button"
                                  onClick={handleCancelEditItem}
                                  className="p-1.5 rounded-lg border border-slate-300 dark:border-white/15 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-white/5 cursor-pointer shrink-0"
                                  title="Batal"
                                >
                                  <X className="w-3.5 h-3.5" />
                                </button>
                              </div>
                            </div>
                          </div>

                          {editError && (
                            <div className="flex items-center gap-1 text-[11px] font-semibold text-red-600 dark:text-red-400">
                              <AlertTriangle className="w-3 h-3 shrink-0" />
                              <span>{editError}</span>
                            </div>
                          )}
                        </div>
                      );
                    }

                    return (
                      <div
                        key={x.id}
                        className={`px-3.5 py-2.5 sm:px-4 flex items-center justify-between gap-2.5 transition-colors ${
                          x.done
                            ? 'bg-slate-50/50 dark:bg-white/[0.01]'
                            : 'hover:bg-slate-50/70 dark:hover:bg-white/[0.02]'
                        }`}
                      >
                        {/* Left: Check button + Product Name + Inline Supplier */}
                        <div className="flex items-center gap-2.5 min-w-0 flex-1">
                          <button
                            type="button"
                            onClick={() => handleToggleDone(x.id)}
                            aria-label="Tandai diterima"
                            className={`w-5 h-5 rounded-md border flex items-center justify-center transition-colors cursor-pointer shrink-0 ${
                              x.done
                                ? 'bg-emerald-600 border-emerald-600 text-white'
                                : 'border-slate-300 dark:border-white/25 bg-white dark:bg-[#110E10] hover:border-emerald-500'
                            }`}
                          >
                            {x.done && <Check className="w-3.5 h-3.5 stroke-[3]" />}
                          </button>

                          <div
                            onClick={() => handleToggleDone(x.id)}
                            className="min-w-0 flex-1 cursor-pointer select-none"
                          >
                            <span
                              className={`text-xs sm:text-sm font-bold leading-snug break-words ${
                                x.done
                                  ? 'line-through text-slate-400 dark:text-slate-500'
                                  : 'text-slate-900 dark:text-white'
                              }`}
                            >
                              {displayName}
                            </span>
                          </div>
                        </div>

                        {/* Right: Qty + Edit + Delete */}
                        <div className="flex items-center gap-1 sm:gap-1.5 shrink-0">
                          <span
                            className={`font-mono font-extrabold text-xs sm:text-sm tabular-nums whitespace-nowrap mr-1 ${
                              x.done
                                ? 'line-through text-slate-400 dark:text-slate-500'
                                : 'text-emerald-700 dark:text-emerald-400'
                            }`}
                          >
                            {formatQtyNum(x.qty)} {displayUnit}
                          </span>

                          <button
                            type="button"
                            onClick={() => handleStartEditItem(x)}
                            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-white/5 cursor-pointer"
                            title="Edit barang"
                          >
                            <Pencil className="w-3.5 h-3.5" />
                          </button>

                          <button
                            type="button"
                            onClick={() => handleDeleteItem(x.id)}
                            className="p-1.5 rounded-lg text-slate-400 hover:text-red-600 dark:hover:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/30 cursor-pointer"
                            title="Hapus barang"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </section>
            );
          })}
        </div>
      )}
    </div>
  );
}

