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
  Clock,
  ImagePlus,
  Layers,
  LayoutList,
  Package,
  Pencil,
  Plus,
  RotateCcw,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import { Sheet } from './v2/Sheet';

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
    <div className="stokku-panel p-4 sm:p-5 space-y-3.5 text-left border-[#C93622]/35 dark:border-[#C93622]/40">
      <div className="flex flex-wrap items-center justify-between gap-2.5">
        <div>
          <h3 className="font-display text-[14.5px] font-extrabold text-[#211F1C] dark:text-[#F8F5EF]">
            Periksa Hasil Scan PO ({rows.length} Barang)
          </h3>
          <p className="text-[12px] text-[#7A746B] dark:text-[#9E9890] mt-0.5">
            Ketuk kolom di bawah jika ada teks yang ingin disesuaikan sebelum disimpan.
          </p>
        </div>

        <button
          type="button"
          onClick={handleAddRow}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-[10px] border border-[#DDD5C9] dark:border-[#342F2A] bg-[#FAF7F2] dark:bg-[#24201C] text-[12px] font-bold text-[#211F1C] dark:text-[#F8F5EF] hover:border-[#C93622] transition-colors cursor-pointer whitespace-nowrap shrink-0"
        >
          <Plus className="w-3.5 h-3.5" />
          <span>Tambah Baris</span>
        </button>
      </div>

      {/* 4-Column Editable Table: Nama Barang | Supplier | Qty | Tanggal Kedatangan */}
      <div className="overflow-x-auto -mx-1 px-1">
        <table className="w-full min-w-[540px] border-collapse text-left text-xs">
          <thead>
            <tr className="border-b border-[#EAE4DB] dark:border-[#2C2723] text-[11px] font-bold text-[#7A746B] dark:text-[#9E9890]">
              <th className="py-2 px-1.5 w-[35%]">Nama Barang</th>
              <th className="py-2 px-1.5 w-[29%]">Supplier</th>
              <th className="py-2 px-1.5 w-[17%]">Qty</th>
              <th className="py-2 px-1.5 w-[15%]">Tanggal</th>
              <th className="py-2 px-1 w-[4%] text-center"></th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#F0EBE2] dark:divide-[#292420]">
            {rows.map((r) => {
              const rowWarnings = validateReviewRow(r);
              const needsAttention = r.lowConfidence || rowWarnings.length > 0;
              return (
                <tr
                  key={r.rowId}
                  className={
                    needsAttention
                      ? 'bg-[#FEF8EC]/70 dark:bg-[#2B2114]/40'
                      : 'hover:bg-[#FAF7F2]/70 dark:hover:bg-[#231F1C]/60'
                  }
                >
                  <td className="py-2 px-1 align-top">
                    <input
                      type="text"
                      value={r.name}
                      onChange={(e) =>
                        handleFieldChange(r.rowId, 'name', e.target.value)
                      }
                      placeholder="Nama barang..."
                      className={`w-full px-2.5 py-1.5 rounded-lg border text-xs font-semibold bg-[#FFFEFA] dark:bg-[#161412] text-[#211F1C] dark:text-[#F8F5EF] focus:outline-none focus:ring-1 focus:ring-[#C93622] ${
                        !r.name.trim()
                          ? 'border-[#C93622]'
                          : 'border-[#E5DED4] dark:border-[#342F2A]'
                      }`}
                    />
                    {needsAttention && (
                      <div className="mt-1 flex items-center gap-1 text-[10.5px] font-semibold text-[#B45309] dark:text-[#FBBF24]">
                        <AlertTriangle className="w-3 h-3 shrink-0" />
                        <span>
                          {rowWarnings.length > 0
                            ? rowWarnings.join(' · ')
                            : 'Periksa kembali hasil bacaan'}
                        </span>
                      </div>
                    )}
                  </td>

                  <td className="py-2 px-1 align-top">
                    <input
                      type="text"
                      value={r.sup}
                      onChange={(e) =>
                        handleFieldChange(r.rowId, 'sup', e.target.value)
                      }
                      placeholder="Nama supplier..."
                      className={`w-full px-2.5 py-1.5 rounded-lg border text-xs font-medium bg-[#FFFEFA] dark:bg-[#161412] text-[#211F1C] dark:text-[#F8F5EF] focus:outline-none focus:ring-1 focus:ring-[#C93622] ${
                        !r.sup.trim()
                          ? 'border-[#C93622]'
                          : 'border-[#E5DED4] dark:border-[#342F2A]'
                      }`}
                    />
                  </td>

                  <td className="py-2 px-1 align-top">
                    <input
                      type="text"
                      value={r.qtyText}
                      onChange={(e) =>
                        handleFieldChange(r.rowId, 'qtyText', e.target.value)
                      }
                      placeholder="1.800 Pcs"
                      className={`w-full px-2.5 py-1.5 rounded-lg border text-xs font-bold font-mono tabular-nums bg-[#FFFEFA] dark:bg-[#161412] text-[#28794F] dark:text-[#4ADE80] focus:outline-none focus:ring-1 focus:ring-[#C93622] ${
                        parseEditableQtyAndUnit(r.qtyText).qty <= 0
                          ? 'border-[#C93622]'
                          : 'border-[#E5DED4] dark:border-[#342F2A]'
                      }`}
                    />
                  </td>

                  <td className="py-2 px-1 align-top">
                    <button
                      type="button"
                      onClick={() => setPickingRowId(r.rowId)}
                      className={`w-full px-2.5 py-1.5 rounded-lg border text-xs font-semibold font-mono tabular-nums bg-[#FFFEFA] dark:bg-[#161412] text-[#211F1C] dark:text-[#F8F5EF] cursor-pointer inline-flex items-center justify-between gap-1 focus:outline-none focus:ring-1 focus:ring-[#C93622] ${
                        !parseDdMmYyyyToIso(r.dtDisplay)
                          ? 'border-[#C93622]'
                          : 'border-[#E5DED4] dark:border-[#342F2A] hover:border-[#C93622]'
                      }`}
                    >
                      <span>{r.dtDisplay || 'Pilih Tanggal'}</span>
                      <CalendarDays className="w-3.5 h-3.5 text-[#C93622] dark:text-[#F87171] shrink-0" />
                    </button>
                  </td>

                  <td className="py-2 px-0.5 align-top text-center">
                    <button
                      type="button"
                      onClick={() => handleDeleteRow(r.rowId)}
                      className="p-1.5 rounded-lg text-[#8A837A] hover:text-[#B4301E] dark:hover:text-[#F87171] hover:bg-[#FDF2F0] dark:hover:bg-[#2A1816] cursor-pointer transition-colors"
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

      <div className="flex flex-wrap items-center justify-end gap-2 pt-3 border-t border-[#EAE4DB] dark:border-[#2C2723]">
        <button
          type="button"
          onClick={onCancel}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-[10px] border border-[#DDD5C9] dark:border-[#342F2A] text-[12px] font-bold text-[#6D675F] dark:text-[#B5AFA6] hover:bg-[#FAF7F2] dark:hover:bg-[#24201C] cursor-pointer whitespace-nowrap shrink-0 transition-colors"
        >
          <X className="w-3.5 h-3.5" />
          <span>Batal</span>
        </button>

        <button
          type="button"
          onClick={onConfirmSave}
          disabled={anyInvalid}
          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-[10px] bg-[#C93622] hover:bg-[#B02E1C] text-white text-[12px] font-bold shadow-xs disabled:opacity-50 cursor-pointer whitespace-nowrap shrink-0 transition-colors"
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
          className="inline-flex items-center justify-center gap-2 px-5 py-3 rounded-[11px] bg-[#C93622] hover:bg-[#B02E1C] text-white text-sm font-bold shadow-xs cursor-pointer transition-colors disabled:opacity-60"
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
          className={`rounded-xl border p-3.5 space-y-2 text-center ${
            isError
              ? 'bg-[#FDF2F0] dark:bg-[#2A1816] border-[#F4CFC9] dark:border-[#5C2620]'
              : 'bg-[#FFFEFA] dark:bg-[#1C1917] border-[#E8E2D8] dark:border-[#2D2824]'
          }`}
        >
          {isScanning && (
            <div className="w-full h-1.5 rounded-full bg-[#EAE4DB] dark:bg-[#2D2824] overflow-hidden">
              <div
                className="h-full bg-[#C93622] transition-all duration-200"
                style={{ width: `${ocrProgress}%` }}
              />
            </div>
          )}

          {ocrStatus && (
            <div
              className={`text-xs font-semibold ${
                isError
                  ? 'text-[#B4301E] dark:text-[#FCA5A5]'
                  : 'text-[#3C3833] dark:text-[#E7E2DA]'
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
      className="s3-modal fixed inset-0 z-[120] flex items-center justify-center p-3.5 sm:p-4 bg-[#141210]/60 backdrop-blur-xs"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-[360px] sm:max-w-[390px] bg-[#FFFEFA] dark:bg-[#1C1917] border border-[#E5DED4] dark:border-[#302B27] rounded-2xl overflow-hidden shadow-2xl flex flex-col"
      >
        {/* Warm Editorial Header */}
        <div className="px-4 py-3.5 bg-[#211E1B] dark:bg-[#24201C] text-[#FAF8F4] flex items-center justify-between gap-2 border-b border-[#322D28]">
          <div className="min-w-0 flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-[#C93622] flex items-center justify-center text-white shrink-0">
              <CalendarDays className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <div className="font-display text-xs sm:text-[13.5px] font-extrabold tracking-tight truncate">
                {selectedDate !== 'ALL' && /^\d{4}-\d{2}-\d{2}$/.test(selectedDate)
                  ? formatArrivalDateCompact(selectedDate).fullText
                  : title}
              </div>
              {dateStatsMap && (
                <div className="text-[10.5px] text-[#C8C0B4] font-medium truncate">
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
            className="w-7 h-7 rounded-lg bg-white/10 hover:bg-white/20 flex items-center justify-center text-[#FAF8F4] shrink-0 cursor-pointer transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-3.5 space-y-3">
          {/* Month & Year Navigation Bar */}
          <div className="flex items-center justify-between gap-1 rounded-xl bg-[#F5F2EB] dark:bg-[#24201C] border border-[#EAE4DB] dark:border-[#322D28] px-2 py-1.5">
            <button
              type="button"
              onClick={handlePrevMonth}
              className="p-1.5 rounded-lg hover:bg-[#EAE4DB] dark:hover:bg-[#322D28] text-[#3C3833] dark:text-[#E7E2DA] cursor-pointer transition-colors"
              aria-label="Bulan sebelumnya"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>

            <span className="font-display text-xs sm:text-sm font-extrabold text-[#211F1C] dark:text-[#F8F5EF]">
              {activeMonthObj.name} {selectedYear}
            </span>

            <button
              type="button"
              onClick={handleNextMonth}
              className="p-1.5 rounded-lg hover:bg-[#EAE4DB] dark:hover:bg-[#322D28] text-[#3C3833] dark:text-[#E7E2DA] cursor-pointer transition-colors"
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
                  className={`px-2.5 py-1 rounded-lg text-[11px] font-bold shrink-0 transition-colors cursor-pointer inline-flex items-center gap-1 border ${
                    isSelected
                      ? 'bg-[#211E1B] dark:bg-[#C93622] text-white border-transparent'
                      : hasData
                      ? 'bg-[#FAF7F2] dark:bg-[#26211D] text-[#211F1C] dark:text-[#F8F5EF] border-[#DDD5C9] dark:border-[#3A342F]'
                      : 'bg-transparent text-[#7A746B] dark:text-[#9E9890] border-transparent hover:bg-[#F5F2EB] dark:hover:bg-[#24201C]'
                  }`}
                >
                  <span>{m.short}</span>
                  {hasData && (
                    <span
                      className={`w-1.5 h-1.5 rounded-full ${
                        isSelected ? 'bg-white' : 'bg-[#C93622] dark:bg-[#F87171]'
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
                    ? 'text-[#B4301E] dark:text-[#F87171]'
                    : 'text-[#7A746B] dark:text-[#9E9890]'
                }`}
              >
                {dow}
              </div>
            ))}
          </div>

          {/* 7-Column Calendar Grid */}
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
                      ? 'bg-[#C93622] text-white border-[#C93622] font-extrabold shadow-xs'
                      : hasSavedData
                      ? 'bg-[#FAF7F2] dark:bg-[#26211D] text-[#211F1C] dark:text-[#F8F5EF] border-[#DDD5C9] dark:border-[#3D3630] font-bold hover:border-[#C93622]'
                      : isToday
                      ? 'bg-[#FFFEFA] dark:bg-[#1C1917] text-[#211F1C] dark:text-[#F8F5EF] border-[#211E1B] dark:border-[#EAE4DB] font-bold'
                      : 'bg-transparent text-[#6D675F] dark:text-[#A8A29E] border-transparent hover:bg-[#F5F2EB] dark:hover:bg-[#24201C]'
                  }`}
                >
                  <span
                    className={`text-xs font-mono tabular-nums leading-none ${
                      !isSelected && isWeekend && !hasSavedData
                        ? 'text-[#B4301E] dark:text-[#F87171]'
                        : ''
                    }`}
                  >
                    {day}
                  </span>
                  <span
                    className={`w-1.5 h-1.5 rounded-full mt-1 ${
                      hasSavedData
                        ? isSelected
                          ? 'bg-white opacity-100'
                          : hasPending
                          ? 'bg-[#C93622] dark:bg-[#F87171] opacity-100'
                          : 'bg-[#28794F] dark:bg-[#4ADE80] opacity-100'
                        : 'opacity-0'
                    }`}
                  />
                </button>
              );
            })}
          </div>

          {/* Bottom Legend & Action Buttons */}
          <div className="pt-2.5 border-t border-[#EAE4DB] dark:border-[#2C2723] flex flex-wrap items-center justify-between gap-2">
            {dateStatsMap ? (
              <div className="flex items-center gap-3 text-[10.5px] font-semibold text-[#6D675F] dark:text-[#A8A29E]">
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-2 h-2 rounded-full bg-[#C93622] dark:bg-[#F87171] inline-block" />
                  <span>Belum diterima</span>
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-2 h-2 rounded-full bg-[#28794F] dark:bg-[#4ADE80] inline-block" />
                  <span>Selesai</span>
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
                  className="px-2.5 py-1.5 rounded-lg bg-[#F5F2EB] dark:bg-[#26211D] text-xs font-bold text-[#C93622] dark:text-[#FCA5A5] hover:bg-[#EAE4DB] dark:hover:bg-[#322D28] cursor-pointer transition-colors"
                >
                  Semua Tanggal
                </button>
              )}
              <button
                type="button"
                onClick={onClose}
                className="px-3 py-1.5 rounded-lg border border-[#DDD5C9] dark:border-[#342F2A] text-xs font-bold text-[#3C3833] dark:text-[#E7E2DA] hover:bg-[#FAF7F2] dark:hover:bg-[#24201C] cursor-pointer transition-colors"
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

type ArrivalQuickStatus = 'PENDING' | 'DONE' | 'ALL';
type ArrivalViewMode = 'GROUPS' | 'ITEMS';

interface ShipmentGroup {
  groupKey: string;
  dt: string;
  supplier: string;
  allItems: KedatanganItem[];
  doneCount: number;
  pendingCount: number;
  compact: ReturnType<typeof formatArrivalDateCompact>;
  rel: ReturnType<typeof getArrivalRelativeDiff>;
}

function getSupplierInitials(name: string): string {
  const cleaned = name
    .replace(/^(PT|CV|UD|TB|TOKO|SUPPLIER)\.?\s+/i, '')
    .trim();
  const words = cleaned.split(/\s+/).filter(Boolean);
  if (words.length >= 2) {
    return `${words[0][0]}${words[1][0]}`.toUpperCase();
  }
  return (cleaned.slice(0, 2) || 'SP').toUpperCase();
}

export function KedatanganView({
  items,
  onChangeItems,
  onGoToPengaturan: _onGoToPengaturan,
  resetKey,
}: {
  items: KedatanganItem[];
  onChangeItems: (next: KedatanganItem[]) => void;
  onGoToPengaturan: () => void;
  resetKey?: number;
}) {
  const inlineImgInputRef = useRef<HTMLInputElement | null>(null);
  const dateStripRef = useRef<HTMLDivElement | null>(null);
  const inspectorListRef = useRef<HTMLDivElement | null>(null);

  const [statusFilter, setStatusFilter] =
    useState<ArrivalQuickStatus>('PENDING');
  const [viewMode, setViewMode] = useState<ArrivalViewMode>('GROUPS');
  const [selectedDate, setSelectedDate] = useState<string>('ALL');
  const [selectedSupplier, setSelectedSupplier] = useState<string>('ALL');
  const [selectedGroupKey, setSelectedGroupKey] = useState<string>('');
  const [sheetOpen, setSheetOpen] = useState<boolean>(false);
  const [visibleLimit, setVisibleLimit] = useState<number>(40);

  const [desktop, setDesktop] = useState<boolean>(() =>
    typeof window !== 'undefined'
      ? window.matchMedia('(min-width: 1024px)').matches
      : false
  );

  useEffect(() => {
    const mq = window.matchMedia('(min-width: 1024px)');
    const on = () => setDesktop(mq.matches);
    on();
    mq.addEventListener('change', on);
    return () => mq.removeEventListener('change', on);
  }, []);

  const [isDateModalOpen, setIsDateModalOpen] = useState<boolean>(false);
  const [isQuickAddDateModalOpen, setIsQuickAddDateModalOpen] =
    useState<boolean>(false);
  const [isEditDateModalOpen, setIsEditDateModalOpen] =
    useState<boolean>(false);
  const [search, setSearch] = useState<string>('');

  useEffect(() => {
    setStatusFilter('PENDING');
    setViewMode('GROUPS');
    setSelectedDate('ALL');
    setSelectedSupplier('ALL');
    setSearch('');
    setSheetOpen(false);
    setVisibleLimit(40);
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

  const handleOpenQuickAddForShipment = (sup?: string, dtIso?: string) => {
    setQuickAddDraft({
      name: '',
      sup: sup && sup !== 'Tanpa Supplier' ? sup : '',
      qtyText: '',
      dtDisplay: isoToDdMmYyyy(
        dtIso || (selectedDate !== 'ALL' ? selectedDate : getTodayIso())
      ),
    });
    setQuickAddError('');
    setShowQuickAdd(true);
    setSheetOpen(false);
  };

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
    const supDisplay = cleanSupplierDisplayName(newItem.sup) || 'Tanpa Supplier';
    setSelectedGroupKey(`${dtIso}__${supDisplay.toUpperCase()}`);
    setQuickAddDraft((prev) => ({
      ...prev,
      name: '',
      qtyText: '',
    }));
    setQuickAddError('');
    setShowQuickAdd(false);
  };

  // Summary counts & date/supplier stats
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
      .sort((a, b) => b[1].pending - a[1].pending || a[0].localeCompare(b[0]))
      .map(([name, info]) => ({
        name,
        total: info.total,
        pending: info.pending,
      }));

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

  // All (Date + Supplier) shipments across entire dataset (keeps inspector stable while checking items off)
  const allShipmentGroups = useMemo<ShipmentGroup[]>(() => {
    const map = new Map<
      string,
      { dt: string; supplier: string; allItems: KedatanganItem[] }
    >();
    for (const item of items) {
      const supDisplay = cleanSupplierDisplayName(item.sup) || 'Tanpa Supplier';
      const key = `${item.dt}__${supDisplay.toUpperCase()}`;
      const existing = map.get(key);
      if (existing) {
        existing.allItems.push(item);
      } else {
        map.set(key, {
          dt: item.dt,
          supplier: supDisplay,
          allItems: [item],
        });
      }
    }

    return Array.from(map.entries())
      .sort(([, a], [, b]) => {
        if (a.dt !== b.dt) return a.dt.localeCompare(b.dt);
        return a.supplier.localeCompare(b.supplier);
      })
      .map(([groupKey, { dt, supplier, allItems }]) => {
        const sortedItems = [...allItems].sort((a, b) => {
          if (a.done !== b.done) return a.done ? 1 : -1;
          return cleanProductDisplayName(a.name).localeCompare(
            cleanProductDisplayName(b.name)
          );
        });
        const doneCount = sortedItems.filter((g) => g.done).length;
        return {
          groupKey,
          dt,
          supplier,
          allItems: sortedItems,
          doneCount,
          pendingCount: sortedItems.length - doneCount,
          compact: formatArrivalDateCompact(dt),
          rel: getArrivalRelativeDiff(dt),
        };
      });
  }, [items]);

  const activePendingShipmentsCount = useMemo(
    () => allShipmentGroups.filter((g) => g.pendingCount > 0).length,
    [allShipmentGroups]
  );

  const handlePickDateFromModal = (isoDate: string) => {
    setSelectedDate(isoDate);
    setVisibleLimit(40);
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

  // Filtered flat items (respects date, supplier, status, search)
  const filteredItems = useMemo(() => {
    const q = search.trim().toLowerCase();
    return items
      .filter((x) => {
        if (selectedDate !== 'ALL' && x.dt !== selectedDate) return false;
        const supDisplay = cleanSupplierDisplayName(x.sup) || 'Tanpa Supplier';
        if (selectedSupplier !== 'ALL' && supDisplay !== selectedSupplier)
          return false;
        if (statusFilter === 'PENDING' && x.done) return false;
        if (statusFilter === 'DONE' && !x.done) return false;
        if (!q) return true;
        return (
          cleanProductDisplayName(x.name).toLowerCase().includes(q) ||
          supDisplay.toLowerCase().includes(q) ||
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
  }, [items, selectedDate, selectedSupplier, statusFilter, search]);

  // Filtered shipments for Master list
  const visibleGroups = useMemo(() => {
    const q = search.trim().toLowerCase();
    return allShipmentGroups
      .filter((g) => {
        if (selectedDate !== 'ALL' && g.dt !== selectedDate) return false;
        if (selectedSupplier !== 'ALL' && g.supplier !== selectedSupplier)
          return false;
        if (statusFilter === 'PENDING' && g.pendingCount === 0) return false;
        if (statusFilter === 'DONE' && g.doneCount === 0) return false;
        if (!q) return true;
        if (
          g.supplier.toLowerCase().includes(q) ||
          g.dt.toLowerCase().includes(q) ||
          isoToDdMmYyyy(g.dt).toLowerCase().includes(q)
        ) {
          return true;
        }
        return g.allItems.some((it) =>
          cleanProductDisplayName(it.name).toLowerCase().includes(q)
        );
      })
      .map((g) => {
        const matchedItems = q
          ? g.allItems.filter((it) =>
              cleanProductDisplayName(it.name).toLowerCase().includes(q)
            )
          : g.allItems;
        return {
          ...g,
          matchedItems: matchedItems.length > 0 ? matchedItems : g.allItems,
        };
      });
  }, [allShipmentGroups, selectedDate, selectedSupplier, statusFilter, search]);

  const tabCounts = useMemo(() => {
    let pendingItems = 0;
    let doneItems = 0;
    let totalItems = 0;
    for (const x of items) {
      if (selectedDate !== 'ALL' && x.dt !== selectedDate) continue;
      const supDisplay = cleanSupplierDisplayName(x.sup) || 'Tanpa Supplier';
      if (selectedSupplier !== 'ALL' && supDisplay !== selectedSupplier)
        continue;
      totalItems++;
      if (x.done) doneItems++;
      else pendingItems++;
    }
    return { pendingItems, doneItems, totalItems };
  }, [items, selectedDate, selectedSupplier]);

  const selectedGroup = useMemo<ShipmentGroup | null>(() => {
    if (selectedGroupKey) {
      const exact = allShipmentGroups.find(
        (g) => g.groupKey === selectedGroupKey
      );
      if (exact) return exact;
    }
    return visibleGroups[0] ?? allShipmentGroups[0] ?? null;
  }, [allShipmentGroups, visibleGroups, selectedGroupKey]);

  useEffect(() => {
    if (visibleGroups.length === 0) return;
    if (
      !selectedGroupKey ||
      !allShipmentGroups.some((g) => g.groupKey === selectedGroupKey)
    ) {
      setSelectedGroupKey(visibleGroups[0].groupKey);
    }
  }, [visibleGroups, allShipmentGroups, selectedGroupKey]);

  const handleSelectShipment = (g: ShipmentGroup) => {
    setSelectedGroupKey(g.groupKey);
    setEditingItemId(null);
    setEditError('');
    if (inspectorListRef.current) {
      inspectorListRef.current.scrollTop = 0;
    }
    if (!desktop) {
      setSheetOpen(true);
    }
  };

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
    selectedDate !== 'ALL' ||
    selectedSupplier !== 'ALL' ||
    search.trim().length > 0;

  const handleResetFilters = () => {
    setSelectedDate('ALL');
    setSelectedSupplier('ALL');
    setSearch('');
    setVisibleLimit(40);
  };

  const completionPct =
    stats.total > 0 ? Math.round((stats.doneCount / stats.total) * 100) : 0;

  const paginatedGroups = useMemo(
    () => visibleGroups.slice(0, visibleLimit),
    [visibleGroups, visibleLimit]
  );

  const paginatedFlatItems = useMemo(
    () => filteredItems.slice(0, visibleLimit),
    [filteredItems, visibleLimit]
  );

  const renderItemRow = (x: KedatanganItem, showMetaSubtitle = false) => {
    const displayName = cleanProductDisplayName(x.name);
    const displayUnit = formatUnitDisplay(x.unit);
    const displaySup = cleanSupplierDisplayName(x.sup) || 'Tanpa Supplier';
    const isEditing = editingItemId === x.id;

    if (isEditing) {
      return (
        <div
          key={x.id}
          className="px-4 py-3.5 bg-[#FAF7F2] dark:bg-[#24201C] border-y border-[#EAE4DB] dark:border-[#322D28] space-y-2.5"
        >
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            <div className="sm:col-span-2">
              <label className="block text-[10.5px] font-bold text-[#7A746B] dark:text-[#A8A29E] mb-1">
                Nama Barang
              </label>
              <input
                type="text"
                value={editDraft.name}
                onChange={(e) =>
                  setEditDraft((d) => ({ ...d, name: e.target.value }))
                }
                placeholder="Nama barang..."
                className="w-full px-2.5 py-1.5 rounded-lg border border-[#DDD5C9] dark:border-[#3A342F] bg-[#FFFEFA] dark:bg-[#161412] text-xs font-semibold text-[#211F1C] dark:text-[#F8F5EF] focus:outline-none focus:ring-1 focus:ring-[#C93622]"
              />
            </div>

            <div>
              <label className="block text-[10.5px] font-bold text-[#7A746B] dark:text-[#A8A29E] mb-1">
                Supplier
              </label>
              <input
                type="text"
                value={editDraft.sup}
                onChange={(e) =>
                  setEditDraft((d) => ({ ...d, sup: e.target.value }))
                }
                placeholder="Supplier..."
                className="w-full px-2.5 py-1.5 rounded-lg border border-[#DDD5C9] dark:border-[#3A342F] bg-[#FFFEFA] dark:bg-[#161412] text-xs font-medium text-[#211F1C] dark:text-[#F8F5EF] focus:outline-none focus:ring-1 focus:ring-[#C93622]"
              />
            </div>

            <div>
              <label className="block text-[10.5px] font-bold text-[#7A746B] dark:text-[#A8A29E] mb-1">
                Qty & Satuan
              </label>
              <input
                type="text"
                value={editDraft.qtyText}
                onChange={(e) =>
                  setEditDraft((d) => ({ ...d, qtyText: e.target.value }))
                }
                placeholder="1.800 Pcs"
                className="w-full px-2.5 py-1.5 rounded-lg border border-[#DDD5C9] dark:border-[#3A342F] bg-[#FFFEFA] dark:bg-[#161412] text-xs font-bold font-mono tabular-nums text-[#28794F] dark:text-[#4ADE80] focus:outline-none focus:ring-1 focus:ring-[#C93622]"
              />
            </div>

            <div className="sm:col-span-2">
              <label className="block text-[10.5px] font-bold text-[#7A746B] dark:text-[#A8A29E] mb-1">
                Tanggal Kedatangan
              </label>
              <button
                type="button"
                onClick={() => setIsEditDateModalOpen(true)}
                className="w-full px-2.5 py-1.5 rounded-lg border border-[#DDD5C9] dark:border-[#3A342F] bg-[#FFFEFA] dark:bg-[#161412] text-xs font-semibold font-mono tabular-nums text-[#211F1C] dark:text-[#F8F5EF] hover:border-[#C93622] cursor-pointer inline-flex items-center justify-between gap-2"
              >
                <span>{editDraft.dtDisplay || 'Pilih Tanggal'}</span>
                <CalendarDays className="w-3.5 h-3.5 text-[#C93622] dark:text-[#F87171] shrink-0" />
              </button>
            </div>
          </div>

          {editError && (
            <div className="text-[11px] font-semibold text-[#B4301E] dark:text-[#FCA5A5]">
              {editError}
            </div>
          )}

          <div className="flex items-center justify-end gap-1.5 pt-1">
            <button
              type="button"
              onClick={handleCancelEditItem}
              className="px-3 py-1.5 rounded-lg border border-[#DDD5C9] dark:border-[#3A342F] text-[11.5px] font-bold text-[#6D675F] dark:text-[#B5AFA6] hover:bg-[#F0ECE4] dark:hover:bg-[#2B2622] cursor-pointer"
            >
              Batal
            </button>
            <button
              type="button"
              onClick={() => handleSaveEditItem(x.id)}
              className="inline-flex items-center gap-1 px-3.5 py-1.5 rounded-lg bg-[#C93622] hover:bg-[#B02E1C] text-white text-[11.5px] font-bold cursor-pointer"
            >
              <Check className="w-3.5 h-3.5" />
              <span>Simpan</span>
            </button>
          </div>
        </div>
      );
    }

    const dtCompact = formatArrivalDateCompact(x.dt);
    const dtRel = getArrivalRelativeDiff(x.dt);

    return (
      <div
        key={x.id}
        className={`group flex items-center justify-between gap-3 px-4 py-3 transition-colors ${
          x.done
            ? 'bg-[#FAF8F4]/70 dark:bg-[#191614]'
            : 'hover:bg-[#FAF7F2] dark:hover:bg-[#231F1C]'
        }`}
      >
        <div className="flex items-start gap-3 min-w-0 flex-1">
          <button
            type="button"
            onClick={() => handleToggleDone(x.id)}
            className={`mt-0.5 w-5 h-5 rounded-md border flex items-center justify-center shrink-0 transition-all cursor-pointer ${
              x.done
                ? 'bg-[#28794F] border-[#28794F] text-white'
                : 'border-[#CFC7BB] dark:border-[#49423B] bg-[#FFFEFA] dark:bg-[#161412] hover:border-[#28794F]'
            }`}
            title={x.done ? 'Tandai belum diterima' : 'Tandai sudah diterima'}
          >
            {x.done && <Check className="w-3.5 h-3.5 stroke-[3]" />}
          </button>

          <div
            onClick={() => handleToggleDone(x.id)}
            className="min-w-0 flex-1 cursor-pointer select-none"
          >
            <div
              className={`text-[13px] font-bold leading-snug break-words ${
                x.done
                  ? 'line-through text-[#9A938A] dark:text-[#6E6760]'
                  : 'text-[#211F1C] dark:text-[#F8F5EF]'
              }`}
            >
              {displayName}
            </div>
            {showMetaSubtitle && (
              <div className="mt-0.5 flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-[11px] text-[#7A746B] dark:text-[#9E9890]">
                <span className="font-semibold truncate max-w-[190px]">
                  {displaySup}
                </span>
                <span>·</span>
                <span
                  className={
                    !x.done && dtRel.tone === 'overdue'
                      ? 'font-bold text-[#B4301E] dark:text-[#F87171]'
                      : !x.done &&
                        (dtRel.tone === 'today' || dtRel.tone === 'tomorrow')
                      ? 'font-bold text-[#B45309] dark:text-[#FBBF24]'
                      : ''
                  }
                >
                  {dtCompact.dayNum} {dtCompact.monthShort} ({dtRel.label})
                </span>
              </div>
            )}
          </div>
        </div>

        <div className="flex items-center gap-1 shrink-0">
          <span
            className={`font-mono tabular-nums text-[12.5px] font-extrabold whitespace-nowrap mr-1 ${
              x.done
                ? 'line-through text-[#9A938A] dark:text-[#6E6760]'
                : 'text-[#211F1C] dark:text-[#F8F5EF]'
            }`}
          >
            {formatQtyNum(x.qty)}{' '}
            <span className="font-semibold text-[11.5px] text-[#6D675F] dark:text-[#A8A29E]">
              {displayUnit}
            </span>
          </span>

          <button
            type="button"
            onClick={() => handleStartEditItem(x)}
            className="p-1.5 rounded-lg text-[#8A837A] hover:text-[#211F1C] dark:hover:text-[#F8F5EF] hover:bg-[#EFEAE1] dark:hover:bg-[#2E2925] cursor-pointer transition-colors"
            title="Edit barang"
          >
            <Pencil className="w-3.5 h-3.5" />
          </button>

          <button
            type="button"
            onClick={() => handleDeleteItem(x.id)}
            className="p-1.5 rounded-lg text-[#8A837A] hover:text-[#B4301E] dark:hover:text-[#F87171] hover:bg-[#FDF2F0] dark:hover:bg-[#2A1816] cursor-pointer transition-colors"
            title="Hapus barang"
          >
            <Trash2 className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>
    );
  };

  const renderShipmentInspector = (group: ShipmentGroup | null) => {
    if (!group) {
      return (
        <section className="stokku-panel p-8 text-center space-y-2">
          <Package className="w-7 h-7 mx-auto text-[#A8A096] dark:text-[#6E6760]" />
          <p className="text-[13px] font-bold text-[#211F1C] dark:text-[#F8F5EF]">
            Pilih pengiriman di sebelah kiri
          </p>
          <p className="text-[12px] text-[#7A746B] dark:text-[#9E9890]">
            Daftar barang datang dan tombol terima akan tampil rapi di sini.
          </p>
        </section>
      );
    }

    const total = group.allItems.length;
    const allDone = group.pendingCount === 0 && total > 0;
    const pct = total > 0 ? Math.round((group.doneCount / total) * 100) : 0;
    const isOverdue = !allDone && group.rel.tone === 'overdue';
    const isSoon =
      !allDone && (group.rel.tone === 'today' || group.rel.tone === 'tomorrow');

    const avatarToneCls = allDone
      ? 'bg-[#EEF8F2] dark:bg-[#14261D] text-[#28794F] dark:text-[#4ADE80]'
      : isOverdue
      ? 'bg-[#FDF2F0] dark:bg-[#2A1816] text-[#B4301E] dark:text-[#F87171]'
      : isSoon
      ? 'bg-[#FEF8EC] dark:bg-[#2B2114] text-[#B45309] dark:text-[#FBBF24]'
      : 'bg-[#F3EFE7] dark:bg-[#28231F] text-[#3C3833] dark:text-[#E7E2DA]';

    const statusBadgeCls = allDone
      ? 'bg-[#E6F6EC] dark:bg-[#163324] text-[#1F7A4C] dark:text-[#4ADE80]'
      : isOverdue
      ? 'bg-[#FDECE9] dark:bg-[#351A17] text-[#B4301E] dark:text-[#FCA5A5]'
      : isSoon
      ? 'bg-[#FEF3DB] dark:bg-[#332412] text-[#B45309] dark:text-[#FBBF24]'
      : 'bg-[#F2EDE4] dark:bg-[#2A2520] text-[#5C564E] dark:text-[#C5BFB6]';

    const statusBadgeLabel = allDone ? 'Selesai' : group.rel.label;

    const heroBoxCls = allDone
      ? 'bg-[#EEF8F2]/80 dark:bg-[#14261D]/60 border-[#CBEAD7] dark:border-[#1E4431]'
      : isOverdue
      ? 'bg-[#FDF2F0]/80 dark:bg-[#2A1816]/60 border-[#F4CFC9] dark:border-[#5C2620]'
      : 'bg-[#FAF7F2] dark:bg-[#231F1C] border-[#EAE4DB] dark:border-[#322D28]';

    return (
      <div className="space-y-4">
        {/* CARD 1: RINGKASAN PENGIRIMAN */}
        <section className="stokku-panel p-5">
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <div
                className={`w-11 h-11 rounded-xl flex items-center justify-center font-extrabold text-sm shrink-0 ${avatarToneCls}`}
              >
                {getSupplierInitials(group.supplier)}
              </div>
              <div className="min-w-0">
                <h2 className="font-display font-extrabold text-[15.5px] leading-snug text-[#211F1C] dark:text-[#F8F5EF] break-words">
                  {group.supplier}
                </h2>
                <p className="text-[12px] text-[#7A746B] dark:text-[#9E9890] mt-0.5 truncate">
                  {group.compact.fullText}
                </p>
              </div>
            </div>

            <span
              className={`px-2.5 py-1 rounded-lg text-[11px] font-bold shrink-0 ${statusBadgeCls}`}
            >
              {statusBadgeLabel}
            </span>
          </div>

          <div className={`mt-4 rounded-xl border p-4 ${heroBoxCls}`}>
            <div className="flex items-baseline justify-between gap-2">
              <span className="text-[11.5px] font-semibold text-[#7A746B] dark:text-[#B5AFA6]">
                Progres penerimaan
              </span>
              <span className="font-mono tabular-nums text-[12px] font-extrabold text-[#211F1C] dark:text-[#F8F5EF]">
                {pct}%
              </span>
            </div>

            <div className="mt-1 flex items-baseline gap-1.5">
              <span className="font-mono tabular-nums text-[22px] font-extrabold tracking-tight text-[#211F1C] dark:text-[#F8F5EF]">
                {group.doneCount}/{total}
              </span>
              <span className="text-[12.5px] font-medium text-[#6D675F] dark:text-[#A8A29E]">
                barang sudah diterima
              </span>
            </div>

            <div className="mt-2.5 w-full h-1.5 rounded-full bg-[#E6DFD4] dark:bg-[#322D28] overflow-hidden">
              <div
                className={`h-full rounded-full transition-all duration-300 ${
                  allDone
                    ? 'bg-[#28794F] dark:bg-[#4ADE80]'
                    : isOverdue
                    ? 'bg-[#C93622]'
                    : 'bg-[#211E1B] dark:bg-[#F8F5EF]'
                }`}
                style={{ width: `${pct}%` }}
              />
            </div>
          </div>

          <div className="mt-3.5 flex items-center gap-2">
            {allDone ? (
              <button
                type="button"
                onClick={() => handleToggleDateGroupDone(group.allItems, false)}
                className="flex-1 inline-flex items-center justify-center gap-1.5 px-3.5 py-2.5 rounded-[10px] border border-[#DDD5C9] dark:border-[#3A342F] bg-[#FAF7F2] dark:bg-[#24201C] text-[12px] font-bold text-[#5C564E] dark:text-[#D0C9C0] hover:bg-[#EFEAE1] dark:hover:bg-[#2F2A25] transition-colors cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Tandai Belum Diterima</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={() => handleToggleDateGroupDone(group.allItems, true)}
                className="flex-1 inline-flex items-center justify-center gap-1.5 px-3.5 py-2.5 rounded-[10px] bg-[#28794F] hover:bg-[#216642] text-white text-[12px] font-bold shadow-xs transition-colors cursor-pointer"
              >
                <CheckCircle2 className="w-4 h-4" />
                <span>Terima Semua ({group.pendingCount})</span>
              </button>
            )}

            <button
              type="button"
              onClick={() =>
                handleOpenQuickAddForShipment(group.supplier, group.dt)
              }
              className="inline-flex items-center justify-center gap-1 px-3 py-2.5 rounded-[10px] border border-[#DDD5C9] dark:border-[#3A342F] bg-[#FFFEFA] dark:bg-[#1E1B18] text-[12px] font-bold text-[#211F1C] dark:text-[#F8F5EF] hover:border-[#C93622] transition-colors cursor-pointer shrink-0"
              title="Tambah barang untuk pengiriman ini"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Tambah</span>
            </button>
          </div>
        </section>

        {/* CARD 2: CHECKLIST BARANG DATANG */}
        <section className="stokku-panel overflow-hidden">
          <div className="px-4 py-3.5 border-b border-[#EAE4DB] dark:border-[#2C2723] flex items-center justify-between gap-2">
            <h3 className="font-display font-extrabold text-[14px] text-[#211F1C] dark:text-[#F8F5EF]">
              Checklist barang datang
            </h3>
            <span className="font-mono tabular-nums text-[11.5px] font-semibold text-[#7A746B] dark:text-[#9E9890]">
              {group.pendingCount > 0
                ? `${group.pendingCount} tersisa`
                : 'Lengkap'}
            </span>
          </div>

          <div
            ref={inspectorListRef}
            data-lenis-prevent
            className="divide-y divide-[#F0EBE2] dark:divide-[#292420] lg:max-h-[calc(100vh-370px)] lg:overflow-y-auto"
          >
            {group.allItems.map((x) => renderItemRow(x, false))}
          </div>
        </section>
      </div>
    );
  };

  return (
    <div data-no-countup className="space-y-4">
      <input
        ref={inlineImgInputRef}
        type="file"
        multiple
        accept="image/jpeg,image/png,.jpg,.jpeg,.png"
        className="hidden"
        onChange={handleInlineImageChange}
      />

      {/* Mobile-only compact header (PC uses sticky Stokku topbar) */}
      <div className="flex lg:hidden items-center justify-between gap-2.5 pt-0.5">
        <div className="min-w-0">
          <h1 className="font-display font-extrabold text-xl tracking-tight text-[#211F1C] dark:text-[#F8F5EF]">
            Kedatangan
          </h1>
          <p className="text-xs text-[#77736D] dark:text-[#A8A29E] truncate">
            {stats.pendingCount} menunggu · {stats.doneCount} diterima
          </p>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={() => handleOpenQuickAddForShipment()}
            className="inline-flex items-center gap-1 px-2.5 py-2 rounded-[10px] border border-[#DDD5C9] dark:border-[#342F2A] bg-[#FFFEFA] dark:bg-[#1E1B18] text-[12px] font-bold text-[#211F1C] dark:text-[#F8F5EF] cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Manual</span>
          </button>
          <button
            type="button"
            disabled={isScanning}
            onClick={() => inlineImgInputRef.current?.click()}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-[10px] bg-[#C93622] hover:bg-[#B02E1C] text-white text-[12px] font-bold shadow-xs cursor-pointer disabled:opacity-60"
          >
            <ImagePlus className="w-3.5 h-3.5" />
            <span>{isScanning ? 'Scan...' : 'Scan PO'}</span>
          </button>
        </div>
      </div>

      {/* ================= ROW 1: HORIZONTAL DATE TABS + ACTIONS ================= */}
      <div className="flex flex-wrap items-center justify-between gap-2.5">
        <div
          ref={dateStripRef}
          className="flex items-center gap-1.5 overflow-x-auto pb-1 max-w-full scrollbar-none"
        >
          <button
            type="button"
            onClick={() => {
              setSelectedDate('ALL');
              setVisibleLimit(40);
            }}
            className={`px-3.5 py-1.5 rounded-[10px] text-[12.5px] font-bold transition-all cursor-pointer whitespace-nowrap shrink-0 ${
              selectedDate === 'ALL'
                ? 'bg-[#FFFEFA] dark:bg-[#24201C] text-[#211F1C] dark:text-[#F8F5EF] border border-[#DDD5C9] dark:border-[#3A342F] shadow-[0_1px_3px_rgba(33,30,27,0.06)]'
                : 'text-[#6D675F] dark:text-[#A8A29E] hover:text-[#211F1C] dark:hover:text-white hover:bg-[#ECE7DF]/70 dark:hover:bg-[#24201C]/60 border border-transparent'
            }`}
          >
            Semua tanggal
          </button>

          {stats.sortedDates.map((d) => {
            const active = selectedDate === d.dt;
            const hasPending = d.pending > 0;
            const shortTag =
              d.rel.tone === 'today'
                ? ' · Hari ini'
                : d.rel.tone === 'tomorrow'
                ? ' · Besok'
                : '';
            return (
              <button
                key={d.dt}
                type="button"
                onClick={() => handlePickDateFromModal(d.dt)}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-[10px] text-[12.5px] transition-all cursor-pointer whitespace-nowrap shrink-0 ${
                  active
                    ? 'bg-[#FFFEFA] dark:bg-[#24201C] text-[#211F1C] dark:text-[#F8F5EF] font-bold border border-[#DDD5C9] dark:border-[#3A342F] shadow-[0_1px_3px_rgba(33,30,27,0.06)]'
                    : 'text-[#6D675F] dark:text-[#A8A29E] font-semibold hover:text-[#211F1C] dark:hover:text-white hover:bg-[#ECE7DF]/70 dark:hover:bg-[#24201C]/60 border border-transparent'
                }`}
              >
                <span
                  className={`w-1.5 h-1.5 rounded-full shrink-0 ${
                    hasPending
                      ? d.rel.tone === 'overdue'
                        ? 'bg-[#C93622]'
                        : d.rel.tone === 'today' || d.rel.tone === 'tomorrow'
                        ? 'bg-[#D97706]'
                        : 'bg-[#211E1B] dark:bg-[#E7E2DA]'
                      : 'bg-[#28794F] dark:bg-[#4ADE80]'
                  }`}
                />
                <span>
                  {d.compact.dayNum} {d.compact.monthShort}
                  {shortTag}
                </span>
              </button>
            );
          })}
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => setIsDateModalOpen(true)}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-[10px] border text-[12px] font-bold transition-colors cursor-pointer whitespace-nowrap ${
              selectedDate !== 'ALL'
                ? 'border-[#C93622]/40 bg-[#FDF2F0] dark:bg-[#2A1816] text-[#B4301E] dark:text-[#FCA5A5]'
                : 'border-[#DDD5C9] dark:border-[#342F2A] bg-[#FFFEFA] dark:bg-[#1E1B18] text-[#211F1C] dark:text-[#F8F5EF] hover:border-[#C93622]'
            }`}
          >
            <CalendarDays className="w-3.5 h-3.5 shrink-0" />
            <span>
              {selectedDate === 'ALL'
                ? 'Kalender'
                : `${formatArrivalDateCompact(selectedDate).dayNum} ${
                    formatArrivalDateCompact(selectedDate).monthShort
                  }`}
            </span>
          </button>

          <button
            type="button"
            onClick={() =>
              showQuickAdd
                ? setShowQuickAdd(false)
                : handleOpenQuickAddForShipment()
            }
            className="hidden lg:inline-flex items-center gap-1.5 px-3 py-1.5 rounded-[10px] border border-[#DDD5C9] dark:border-[#342F2A] bg-[#FFFEFA] dark:bg-[#1E1B18] text-[12px] font-bold text-[#211F1C] dark:text-[#F8F5EF] hover:border-[#211E1B] dark:hover:border-[#EAE4DB] transition-colors cursor-pointer whitespace-nowrap"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Input Manual</span>
          </button>

          <button
            type="button"
            disabled={isScanning}
            onClick={() => inlineImgInputRef.current?.click()}
            className="hidden lg:inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-[10px] bg-[#C93622] hover:bg-[#B02E1C] text-white text-[12px] font-bold shadow-xs transition-colors cursor-pointer whitespace-nowrap disabled:opacity-60"
          >
            <ImagePlus className="w-3.5 h-3.5" />
            <span>{isScanning ? 'Membaca PO...' : 'Scan Foto PO'}</span>
          </button>
        </div>
      </div>

      {/* OCR Scanning Progress / Status Banner */}
      {(isScanning || ocrStatus) && (
        <section
          className={`stokku-panel px-4 py-3 space-y-2 ${
            isError
              ? 'border-[#F4CFC9] dark:border-[#5C2620] bg-[#FDF2F0] dark:bg-[#2A1816]'
              : ''
          }`}
        >
          {isScanning && (
            <div className="w-full h-1.5 rounded-full bg-[#EAE4DB] dark:bg-[#2D2824] overflow-hidden">
              <div
                className="h-full bg-[#C93622] transition-all duration-200"
                style={{ width: `${ocrProgress}%` }}
              />
            </div>
          )}
          <div className="flex items-center justify-between gap-2 text-xs font-semibold">
            <span
              className={
                isError
                  ? 'text-[#B4301E] dark:text-[#FCA5A5]'
                  : 'text-[#3C3833] dark:text-[#E7E2DA]'
              }
            >
              {ocrStatus}
            </span>
            {!isScanning && (
              <button
                type="button"
                onClick={() => {
                  setOcrStatus('');
                  setIsError(false);
                }}
                className="p-1 rounded-lg text-[#7A746B] hover:text-[#211F1C] dark:hover:text-white cursor-pointer"
                aria-label="Tutup pemberitahuan"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        </section>
      )}

      {/* Interactive Review Table after OCR Scan */}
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

      {/* Quick Manual Add Panel */}
      {showQuickAdd && (
        <section className="stokku-panel p-4 sm:p-5 space-y-3 border-[#211E1B]/20 dark:border-[#4A433C]">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h3 className="font-display text-[14px] font-extrabold text-[#211F1C] dark:text-[#F8F5EF]">
                Tambah Barang Kedatangan
              </h3>
              <p className="text-[11.5px] text-[#7A746B] dark:text-[#9E9890]">
                Masukkan rincian barang yang dijadwalkan datang dari supplier.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setShowQuickAdd(false)}
              className="p-1.5 rounded-lg text-[#7A746B] hover:text-[#211F1C] dark:hover:text-white hover:bg-[#F5F2EB] dark:hover:bg-[#24201C] cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
            <div>
              <label className="block text-[11px] font-bold text-[#6D675F] dark:text-[#A8A29E] mb-1">
                Nama Barang
              </label>
              <input
                type="text"
                value={quickAddDraft.name}
                onChange={(e) =>
                  setQuickAddDraft((d) => ({ ...d, name: e.target.value }))
                }
                placeholder="Contoh: Bowl 650ml"
                className="w-full px-3 py-2 rounded-[10px] border border-[#DDD5C9] dark:border-[#342F2A] bg-[#FAF7F2] dark:bg-[#161412] text-xs font-semibold text-[#211F1C] dark:text-[#F8F5EF] focus:outline-none focus:ring-1 focus:ring-[#C93622]"
              />
            </div>

            <div>
              <label className="block text-[11px] font-bold text-[#6D675F] dark:text-[#A8A29E] mb-1">
                Supplier
              </label>
              <input
                type="text"
                value={quickAddDraft.sup}
                onChange={(e) =>
                  setQuickAddDraft((d) => ({ ...d, sup: e.target.value }))
                }
                placeholder="Contoh: PT Sukses Jaya"
                className="w-full px-3 py-2 rounded-[10px] border border-[#DDD5C9] dark:border-[#342F2A] bg-[#FAF7F2] dark:bg-[#161412] text-xs font-medium text-[#211F1C] dark:text-[#F8F5EF] focus:outline-none focus:ring-1 focus:ring-[#C93622]"
              />
            </div>

            <div>
              <label className="block text-[11px] font-bold text-[#6D675F] dark:text-[#A8A29E] mb-1">
                Qty & Satuan
              </label>
              <input
                type="text"
                value={quickAddDraft.qtyText}
                onChange={(e) =>
                  setQuickAddDraft((d) => ({ ...d, qtyText: e.target.value }))
                }
                placeholder="Contoh: 1.800 Pcs"
                className="w-full px-3 py-2 rounded-[10px] border border-[#DDD5C9] dark:border-[#342F2A] bg-[#FAF7F2] dark:bg-[#161412] text-xs font-bold font-mono tabular-nums text-[#28794F] dark:text-[#4ADE80] focus:outline-none focus:ring-1 focus:ring-[#C93622]"
              />
            </div>

            <div>
              <label className="block text-[11px] font-bold text-[#6D675F] dark:text-[#A8A29E] mb-1">
                Tanggal Datang
              </label>
              <button
                type="button"
                onClick={() => setIsQuickAddDateModalOpen(true)}
                className="w-full px-3 py-2 rounded-[10px] border border-[#DDD5C9] dark:border-[#342F2A] bg-[#FAF7F2] dark:bg-[#161412] text-xs font-semibold font-mono tabular-nums text-[#211F1C] dark:text-[#F8F5EF] hover:border-[#C93622] cursor-pointer inline-flex items-center justify-between gap-2"
              >
                <span>{quickAddDraft.dtDisplay || 'Pilih Tanggal'}</span>
                <CalendarDays className="w-3.5 h-3.5 text-[#C93622] dark:text-[#F87171] shrink-0" />
              </button>
            </div>
          </div>

          {quickAddError && (
            <div className="text-xs font-semibold text-[#B4301E] dark:text-[#FCA5A5]">
              {quickAddError}
            </div>
          )}

          <div className="flex items-center justify-end gap-2 pt-1">
            <button
              type="button"
              onClick={() => setShowQuickAdd(false)}
              className="px-3.5 py-2 rounded-[10px] border border-[#DDD5C9] dark:border-[#342F2A] text-xs font-bold text-[#6D675F] dark:text-[#B5AFA6] hover:bg-[#FAF7F2] dark:hover:bg-[#24201C] cursor-pointer"
            >
              Batal
            </button>
            <button
              type="button"
              onClick={handleSaveQuickAdd}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-[10px] bg-[#C93622] hover:bg-[#B02E1C] text-white text-xs font-bold shadow-xs cursor-pointer"
            >
              <Check className="w-3.5 h-3.5" />
              <span>Simpan Barang</span>
            </button>
          </div>
        </section>
      )}

      {/* ================= ROW 2: 4-COLUMN UNIFIED KPI STRIP CARD ================= */}
      <section className="stokku-panel overflow-hidden">
        <div className="grid grid-cols-2 lg:grid-cols-4 divide-y lg:divide-y-0 lg:divide-x divide-[#EAE4DB] dark:divide-[#2C2723]">
          {/* KPI 1: Belum diterima */}
          <div className="p-4 sm:p-5 min-w-0">
            <div className="text-[12px] font-semibold text-[#6D675F] dark:text-[#A8A29E]">
              Belum diterima
            </div>
            <div className="mt-2 font-mono tabular-nums text-[20px] xl:text-[22px] font-extrabold leading-snug tracking-tight text-[#211F1C] dark:text-[#F8F5EF]">
              {stats.pendingCount}
            </div>
            <div className="mt-1.5 text-[11.5px] text-[#7A746B] dark:text-[#9E9890] truncate">
              {activePendingShipmentsCount} pengiriman menunggu
            </div>
          </div>

          {/* KPI 2: Hari ini & besok */}
          <div className="p-4 sm:p-5 min-w-0">
            <div className="text-[12px] font-semibold text-[#6D675F] dark:text-[#A8A29E]">
              Hari ini & besok
            </div>
            <div
              className={`mt-2 font-mono tabular-nums text-[20px] xl:text-[22px] font-extrabold leading-snug tracking-tight ${
                stats.todayTomorrowPending > 0
                  ? 'text-[#B45309] dark:text-[#FBBF24]'
                  : 'text-[#211F1C] dark:text-[#F8F5EF]'
              }`}
            >
              {stats.todayTomorrowPending}
            </div>
            <div className="mt-1.5 text-[11.5px] text-[#7A746B] dark:text-[#9E9890] truncate">
              {stats.upcomingPendingDate
                ? `Terdekat: ${stats.upcomingPendingDate.compact.dayNum} ${stats.upcomingPendingDate.compact.monthShort} (${stats.upcomingPendingDate.rel.label})`
                : 'Tidak ada jadwal terdekat'}
            </div>
          </div>

          {/* KPI 3: Lewat jadwal */}
          <div className="p-4 sm:p-5 min-w-0">
            <div className="text-[12px] font-semibold text-[#6D675F] dark:text-[#A8A29E]">
              Lewat jadwal
            </div>
            <div
              className={`mt-2 font-mono tabular-nums text-[20px] xl:text-[22px] font-extrabold leading-snug tracking-tight ${
                stats.overduePending > 0
                  ? 'text-[#B4301E] dark:text-[#F87171]'
                  : 'text-[#211F1C] dark:text-[#F8F5EF]'
              }`}
            >
              {stats.overduePending}
            </div>
            <div className="mt-1.5 text-[11.5px] text-[#7A746B] dark:text-[#9E9890] truncate">
              {stats.overduePending > 0
                ? 'Perlu konfirmasi supplier'
                : 'Semua jadwal terkendali'}
            </div>
          </div>

          {/* KPI 4: Sudah diterima */}
          <div className="p-4 sm:p-5 min-w-0">
            <div className="text-[12px] font-semibold text-[#6D675F] dark:text-[#A8A29E]">
              Sudah diterima
            </div>
            <div className="mt-2 font-mono tabular-nums text-[20px] xl:text-[22px] font-extrabold leading-snug tracking-tight text-[#28794F] dark:text-[#4ADE80]">
              {stats.doneCount}
            </div>
            <div className="mt-1.5 text-[11.5px] text-[#7A746B] dark:text-[#9E9890] truncate">
              {completionPct}% selesai dari {stats.total} barang
            </div>
          </div>
        </div>
      </section>

      {/* ================= ROW 3: MASTER-DETAIL WORKSPACE ================= */}
      {items.length === 0 ? (
        <section className="stokku-panel p-10 sm:p-14 text-center space-y-4">
          <div className="w-12 h-12 rounded-2xl bg-[#F5F2EB] dark:bg-[#24201C] border border-[#EAE4DB] dark:border-[#322D28] flex items-center justify-center mx-auto text-[#7A746B] dark:text-[#A8A29E]">
            <Package className="w-6 h-6" />
          </div>
          <div className="max-w-sm mx-auto space-y-1.5">
            <h2 className="font-display font-extrabold text-[16px] text-[#211F1C] dark:text-[#F8F5EF]">
              Belum ada jadwal kedatangan barang
            </h2>
            <p className="text-[12.5px] text-[#7A746B] dark:text-[#9E9890] leading-relaxed">
              Scan foto tabel Purchase Order atau tambahkan manual agar setiap kiriman supplier terpantau rapi.
            </p>
          </div>
          <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
            <button
              type="button"
              onClick={() => inlineImgInputRef.current?.click()}
              className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-[10px] bg-[#C93622] hover:bg-[#B02E1C] text-white text-xs font-bold shadow-xs cursor-pointer"
            >
              <ImagePlus className="w-4 h-4" />
              <span>Scan Foto PO</span>
            </button>
            <button
              type="button"
              onClick={() => handleOpenQuickAddForShipment()}
              className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-[10px] border border-[#DDD5C9] dark:border-[#342F2A] bg-[#FFFEFA] dark:bg-[#1E1B18] text-xs font-bold text-[#211F1C] dark:text-[#F8F5EF] hover:border-[#211E1B] cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>Input Manual</span>
            </button>
          </div>
        </section>
      ) : (
        <div className="flex flex-col lg:flex-row items-start gap-4 xl:gap-5">
          {/* LEFT COLUMN (MASTER LIST) */}
          <section className="stokku-panel overflow-hidden w-full min-w-0 lg:flex-1">
            {/* Status Filter Tabs & View Switcher */}
            <div className="px-4 sm:px-5 pt-4 pb-3 border-b border-[#EAE4DB] dark:border-[#2C2723] space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-1">
                  {(
                    [
                      ['PENDING', 'Belum diterima', tabCounts.pendingItems],
                      ['DONE', 'Sudah diterima', tabCounts.doneItems],
                      ['ALL', 'Semua', tabCounts.totalItems],
                    ] as const
                  ).map(([key, label, count]) => {
                    const isActive = statusFilter === key;
                    return (
                      <button
                        key={key}
                        type="button"
                        onClick={() => {
                          setStatusFilter(key);
                          setVisibleLimit(40);
                        }}
                        className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-[9px] text-[12.5px] transition-all cursor-pointer whitespace-nowrap ${
                          isActive
                            ? 'bg-[#F0ECE4] dark:bg-[#2B2622] text-[#211F1C] dark:text-[#F8F5EF] font-extrabold'
                            : 'text-[#6D675F] dark:text-[#A8A29E] font-semibold hover:text-[#211F1C] dark:hover:text-white hover:bg-[#FAF7F2] dark:hover:bg-[#231F1C]'
                        }`}
                      >
                        <span>{label}</span>
                        <span className="font-mono tabular-nums text-[11.5px] opacity-75">
                          {count}
                        </span>
                      </button>
                    );
                  })}
                </div>

                {/* Calm View Switcher: Per Pengiriman (Default) vs Daftar Barang */}
                <div className="inline-flex items-center p-0.5 rounded-[9px] bg-[#F3EFE7] dark:bg-[#24201C] border border-[#EAE4DB] dark:border-[#322D28]">
                  <button
                    type="button"
                    onClick={() => {
                      setViewMode('GROUPS');
                      setVisibleLimit(40);
                    }}
                    className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-[7px] text-[11.5px] font-bold transition-colors cursor-pointer ${
                      viewMode === 'GROUPS'
                        ? 'bg-[#FFFEFA] dark:bg-[#1C1917] text-[#211F1C] dark:text-[#F8F5EF] shadow-2xs'
                        : 'text-[#7A746B] dark:text-[#9E9890] hover:text-[#211F1C] dark:hover:text-white'
                    }`}
                  >
                    <Layers className="w-3.5 h-3.5" />
                    <span>Pengiriman</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setViewMode('ITEMS');
                      setVisibleLimit(50);
                    }}
                    className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-[7px] text-[11.5px] font-bold transition-colors cursor-pointer ${
                      viewMode === 'ITEMS'
                        ? 'bg-[#FFFEFA] dark:bg-[#1C1917] text-[#211F1C] dark:text-[#F8F5EF] shadow-2xs'
                        : 'text-[#7A746B] dark:text-[#9E9890] hover:text-[#211F1C] dark:hover:text-white'
                    }`}
                  >
                    <LayoutList className="w-3.5 h-3.5" />
                    <span>Barang</span>
                  </button>
                </div>
              </div>

              {/* Search + Supplier Dropdown Filter */}
              <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
                <div className="relative flex-1 min-w-0">
                  <Search className="w-4 h-4 text-[#8A837A] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="text"
                    value={search}
                    onChange={(e) => {
                      setSearch(e.target.value);
                      setVisibleLimit(40);
                    }}
                    placeholder="Cari nama barang, supplier, atau tanggal..."
                    className="w-full pl-9 pr-8 py-2 rounded-[10px] border border-[#E5DED4] dark:border-[#322D28] bg-[#FAF8F4] dark:bg-[#161412] text-[12.5px] font-medium text-[#211F1C] dark:text-[#F8F5EF] placeholder:text-[#9A938A] focus:outline-none focus:border-[#C93622]"
                  />
                  {search && (
                    <button
                      type="button"
                      onClick={() => setSearch('')}
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[#8A837A] hover:text-[#211F1C] dark:hover:text-white cursor-pointer"
                      aria-label="Hapus pencarian"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>

                {stats.sortedSuppliers.length > 1 && (
                  <select
                    value={selectedSupplier}
                    onChange={(e) => {
                      setSelectedSupplier(e.target.value);
                      setVisibleLimit(40);
                    }}
                    aria-label="Filter supplier"
                    className="sm:max-w-[220px] px-3 py-2 rounded-[10px] border border-[#E5DED4] dark:border-[#322D28] bg-[#FFFEFA] dark:bg-[#1E1B18] text-[12px] font-bold text-[#211F1C] dark:text-[#F8F5EF] outline-none cursor-pointer truncate"
                  >
                    <option value="ALL">
                      Semua supplier ({stats.sortedSuppliers.length})
                    </option>
                    {stats.sortedSuppliers.map((sup) => (
                      <option key={sup.name} value={sup.name}>
                        {sup.name} ({sup.pending > 0 ? `${sup.pending} sisa` : 'selesai'})
                      </option>
                    ))}
                  </select>
                )}

                {hasActiveFilter && (
                  <button
                    type="button"
                    onClick={handleResetFilters}
                    className="inline-flex items-center justify-center gap-1 px-3 py-2 rounded-[10px] bg-[#F5F2EB] dark:bg-[#26211D] text-[11.5px] font-bold text-[#C93622] dark:text-[#FCA5A5] hover:bg-[#EAE4DB] dark:hover:bg-[#322D28] transition-colors cursor-pointer shrink-0"
                  >
                    <X className="w-3.5 h-3.5" />
                    <span>Reset</span>
                  </button>
                )}
              </div>
            </div>

            {/* LIST CONTENT */}
            {viewMode === 'GROUPS' ? (
              visibleGroups.length === 0 ? (
                <div className="px-6 py-12 text-center space-y-2.5">
                  <Clock className="w-6 h-6 mx-auto text-[#A8A096] dark:text-[#6E6760]" />
                  <p className="text-[13px] font-bold text-[#211F1C] dark:text-[#F8F5EF]">
                    Tidak ada pengiriman yang cocok
                  </p>
                  <p className="text-[12px] text-[#7A746B] dark:text-[#9E9890]">
                    {statusFilter === 'PENDING' && tabCounts.doneItems > 0
                      ? 'Semua barang di filter ini sudah diterima.'
                      : 'Coba ubah filter tanggal, supplier, atau kata pencarian.'}
                  </p>
                  <div className="flex items-center justify-center gap-2 pt-1">
                    {statusFilter === 'PENDING' && tabCounts.doneItems > 0 && (
                      <button
                        type="button"
                        onClick={() => setStatusFilter('DONE')}
                        className="px-3.5 py-1.5 rounded-[10px] bg-[#28794F] text-white text-xs font-bold cursor-pointer"
                      >
                        Lihat Sudah Diterima ({tabCounts.doneItems})
                      </button>
                    )}
                    {hasActiveFilter && (
                      <button
                        type="button"
                        onClick={handleResetFilters}
                        className="px-3.5 py-1.5 rounded-[10px] border border-[#DDD5C9] dark:border-[#342F2A] text-xs font-bold text-[#211F1C] dark:text-[#F8F5EF] cursor-pointer"
                      >
                        Tampilkan Semua
                      </button>
                    )}
                  </div>
                </div>
              ) : (
                <div>
                  {paginatedGroups.map((g, idx) => {
                    const prevDt = idx > 0 ? paginatedGroups[idx - 1].dt : null;
                    const showDateDivider =
                      selectedDate === 'ALL' && g.dt !== prevDt;

                    const totalInGroup = g.allItems.length;
                    const allDone = g.pendingCount === 0 && totalInGroup > 0;
                    const pct =
                      totalInGroup > 0
                        ? Math.round((g.doneCount / totalInGroup) * 100)
                        : 0;
                    const isOverdue = !allDone && g.rel.tone === 'overdue';
                    const isSoon =
                      !allDone &&
                      (g.rel.tone === 'today' || g.rel.tone === 'tomorrow');
                    const isSelected =
                      desktop && selectedGroup?.groupKey === g.groupKey;

                    const avatarCls = allDone
                      ? 'bg-[#EEF8F2] dark:bg-[#14261D] text-[#28794F] dark:text-[#4ADE80]'
                      : isOverdue
                      ? 'bg-[#FDF2F0] dark:bg-[#2A1816] text-[#B4301E] dark:text-[#F87171]'
                      : isSoon
                      ? 'bg-[#FEF8EC] dark:bg-[#2B2114] text-[#B45309] dark:text-[#FBBF24]'
                      : 'bg-[#F3EFE7] dark:bg-[#28231F] text-[#3C3833] dark:text-[#E7E2DA]';

                    const previewNames = g.matchedItems
                      .slice(0, 2)
                      .map((it) => cleanProductDisplayName(it.name))
                      .join(', ');
                    const remainingPreview = Math.max(
                      0,
                      g.matchedItems.length - 2
                    );

                    return (
                      <React.Fragment key={g.groupKey}>
                        {showDateDivider && (
                          <div className="px-4 sm:px-5 py-2 bg-[#FAF7F2] dark:bg-[#221E1B] border-y border-[#EAE4DB] dark:border-[#2C2723] flex items-center justify-between gap-2">
                            <span className="text-[11px] font-extrabold tracking-wide uppercase text-[#6D675F] dark:text-[#A8A29E]">
                              {g.compact.fullText}
                            </span>
                            <span
                              className={`text-[11px] font-bold ${
                                g.rel.tone === 'overdue' && !allDone
                                  ? 'text-[#B4301E] dark:text-[#F87171]'
                                  : g.rel.tone === 'today' ||
                                    g.rel.tone === 'tomorrow'
                                  ? 'text-[#B45309] dark:text-[#FBBF24]'
                                  : 'text-[#8A837A] dark:text-[#9E9890]'
                              }`}
                            >
                              {g.rel.label}
                            </span>
                          </div>
                        )}

                        <button
                          type="button"
                          onClick={() => handleSelectShipment(g)}
                          className={`w-full text-left px-4 sm:px-5 py-3.5 border-b border-[#F0EBE2] dark:border-[#292420] flex items-center justify-between gap-3 transition-colors cursor-pointer ${
                            isSelected
                              ? 'bg-[#F6F2EA] dark:bg-[#25211D] border-l-[3px] border-l-[#C93622]'
                              : 'hover:bg-[#FAF7F2] dark:hover:bg-[#231F1C] border-l-[3px] border-l-transparent'
                          }`}
                        >
                          <div className="flex items-center gap-3 min-w-0 flex-1">
                            <div
                              className={`w-9 h-9 rounded-xl flex items-center justify-center font-extrabold text-[11.5px] shrink-0 ${avatarCls}`}
                            >
                              {getSupplierInitials(g.supplier)}
                            </div>

                            <div className="min-w-0 flex-1">
                              <div className="flex items-center gap-2 min-w-0">
                                <span className="font-display font-extrabold text-[13.5px] text-[#211F1C] dark:text-[#F8F5EF] truncate">
                                  {g.supplier}
                                </span>
                                {selectedDate !== 'ALL' && (
                                  <span className="text-[11px] font-semibold text-[#8A837A] shrink-0">
                                    · {g.rel.label}
                                  </span>
                                )}
                              </div>
                              <p className="mt-0.5 text-[11.5px] text-[#7A746B] dark:text-[#9E9890] truncate">
                                {previewNames}
                                {remainingPreview > 0
                                  ? ` +${remainingPreview} lainnya`
                                  : ''}
                              </p>
                            </div>
                          </div>

                          <div className="flex items-center gap-3 shrink-0">
                            <div className="text-right">
                              <div className="flex items-center justify-end gap-1.5">
                                <span
                                  className={`font-mono tabular-nums text-[12px] font-extrabold ${
                                    allDone
                                      ? 'text-[#28794F] dark:text-[#4ADE80]'
                                      : isOverdue
                                      ? 'text-[#B4301E] dark:text-[#F87171]'
                                      : 'text-[#211F1C] dark:text-[#F8F5EF]'
                                  }`}
                                >
                                  {g.doneCount}/{totalInGroup}
                                </span>
                                <span className="text-[11px] font-medium text-[#8A837A] hidden sm:inline">
                                  diterima
                                </span>
                              </div>
                              <div className="mt-1 w-16 h-1.5 rounded-full bg-[#EAE4DB] dark:bg-[#322D28] overflow-hidden ml-auto">
                                <div
                                  className={`h-full rounded-full ${
                                    allDone
                                      ? 'bg-[#28794F] dark:bg-[#4ADE80]'
                                      : isOverdue
                                      ? 'bg-[#C93622]'
                                      : 'bg-[#211E1B] dark:bg-[#E7E2DA]'
                                  }`}
                                  style={{ width: `${pct}%` }}
                                />
                              </div>
                            </div>

                            <ChevronRight className="w-4 h-4 text-[#A8A096] dark:text-[#6E6760] shrink-0" />
                          </div>
                        </button>
                      </React.Fragment>
                    );
                  })}

                  {visibleGroups.length > visibleLimit && (
                    <div className="p-3.5 text-center border-t border-[#EAE4DB] dark:border-[#2C2723]">
                      <button
                        type="button"
                        onClick={() => setVisibleLimit((n) => n + 40)}
                        className="px-4 py-2 rounded-[10px] bg-[#F5F2EB] dark:bg-[#26211D] text-xs font-bold text-[#211F1C] dark:text-[#F8F5EF] hover:bg-[#EAE4DB] dark:hover:bg-[#322D28] transition-colors cursor-pointer"
                      >
                        Tampilkan {Math.min(40, visibleGroups.length - visibleLimit)} pengiriman lagi
                      </button>
                    </div>
                  )}
                </div>
              )
            ) : filteredItems.length === 0 ? (
              <div className="px-6 py-12 text-center space-y-2">
                <Package className="w-6 h-6 mx-auto text-[#A8A096] dark:text-[#6E6760]" />
                <p className="text-[13px] font-bold text-[#211F1C] dark:text-[#F8F5EF]">
                  Tidak ada barang yang cocok
                </p>
                <p className="text-[12px] text-[#7A746B] dark:text-[#9E9890]">
                  Coba ubah filter atau kata kunci pencarian.
                </p>
              </div>
            ) : (
              <div>
                <div className="divide-y divide-[#F0EBE2] dark:divide-[#292420]">
                  {paginatedFlatItems.map((x) => renderItemRow(x, true))}
                </div>
                {filteredItems.length > visibleLimit && (
                  <div className="p-3.5 text-center border-t border-[#EAE4DB] dark:border-[#2C2723]">
                    <button
                      type="button"
                      onClick={() => setVisibleLimit((n) => n + 50)}
                      className="px-4 py-2 rounded-[10px] bg-[#F5F2EB] dark:bg-[#26211D] text-xs font-bold text-[#211F1C] dark:text-[#F8F5EF] hover:bg-[#EAE4DB] dark:hover:bg-[#322D28] transition-colors cursor-pointer"
                    >
                      Tampilkan {Math.min(50, filteredItems.length - visibleLimit)} barang lagi
                    </button>
                  </div>
                )}
              </div>
            )}
          </section>

          {/* RIGHT COLUMN (STICKY SHIPMENT INSPECTOR ON PC) */}
          {viewMode === 'GROUPS' && (
            <aside className="hidden lg:block lg:w-[400px] xl:w-[450px] 2xl:w-[480px] shrink-0 lg:sticky lg:top-[84px]">
              {renderShipmentInspector(selectedGroup)}
            </aside>
          )}
        </div>
      )}

      {/* Mobile & Tablet Detail Bottom Sheet */}
      <Sheet
        open={sheetOpen && !desktop && Boolean(selectedGroup)}
        onClose={() => setSheetOpen(false)}
        eyebrow={selectedGroup ? selectedGroup.compact.fullText : ''}
        title={selectedGroup ? selectedGroup.supplier : ''}
      >
        {renderShipmentInspector(selectedGroup)}
      </Sheet>

      {/* Date Picker Modal for Filter */}
      <ArrivalDatePickerModal
        isOpen={isDateModalOpen}
        onClose={() => setIsDateModalOpen(false)}
        selectedDate={selectedDate}
        onSelectDate={handlePickDateFromModal}
        dateStatsMap={stats.dateStatsMap}
        initialFocusIso={
          selectedDate !== 'ALL'
            ? selectedDate
            : stats.upcomingPendingDate?.dt || getTodayIso()
        }
        allowAllDates={true}
        title="Pilih Tanggal Kedatangan"
      />

      {/* Date Picker Modal for Quick Manual Add */}
      <ArrivalDatePickerModal
        isOpen={isQuickAddDateModalOpen}
        onClose={() => setIsQuickAddDateModalOpen(false)}
        selectedDate={
          parseDdMmYyyyToIso(quickAddDraft.dtDisplay) || getTodayIso()
        }
        onSelectDate={(iso) => {
          if (iso && iso !== 'ALL') {
            setQuickAddDraft((d) => ({ ...d, dtDisplay: isoToDdMmYyyy(iso) }));
          }
        }}
        dateStatsMap={stats.dateStatsMap}
        allowAllDates={false}
        title="Tanggal Kedatangan Barang"
        initialFocusIso={
          parseDdMmYyyyToIso(quickAddDraft.dtDisplay) || getTodayIso()
        }
      />

      {/* Date Picker Modal for Inline Edit */}
      <ArrivalDatePickerModal
        isOpen={isEditDateModalOpen}
        onClose={() => setIsEditDateModalOpen(false)}
        selectedDate={parseDdMmYyyyToIso(editDraft.dtDisplay) || getTodayIso()}
        onSelectDate={(iso) => {
          if (iso && iso !== 'ALL') {
            setEditDraft((d) => ({ ...d, dtDisplay: isoToDdMmYyyy(iso) }));
          }
        }}
        dateStatsMap={stats.dateStatsMap}
        allowAllDates={false}
        title="Ubah Tanggal Kedatangan"
        initialFocusIso={
          parseDdMmYyyyToIso(editDraft.dtDisplay) || getTodayIso()
        }
      />
    </div>
  );
}

