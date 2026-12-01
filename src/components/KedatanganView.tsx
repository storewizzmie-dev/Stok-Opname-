// @ts-nocheck -- imported legacy code written for a looser tsconfig
import React, { useMemo, useRef, useState } from 'react';
import Tesseract from 'tesseract.js';
import {
  CalendarDays,
  CheckCircle2,
  Download,
  ImagePlus,
  Package,
  Search,
  Trash2,
  Truck,
  Upload,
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

export interface ParsedPoDraft {
  po: string;
  sup: string;
  dt: string;
  rawText?: string;
  items: {
    name: string;
    qty: number;
    unit: string;
    note: string;
  }[];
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

  // Fix cases where previous item's wrapped suffix leaked into the start (e.g. "/ Sushi Dry 122 - Bungkus Mie /")
  // Always take the text to the right of the code + dash ("Amn 104 - ...", "Dry 200 - ...", "WIP 012 - ...")
  const codeWithDashMatch = s.match(
    /(?:^|\s)(?:[A-Za-z]{2,6}\s*\d{2,5}|[A-Za-z]{2,5}-\d{2,5})\s*[-–—:]\s*(.+)$/i
  );
  if (codeWithDashMatch && codeWithDashMatch[1].trim().length >= 2) {
    s = codeWithDashMatch[1].trim();
  } else {
    // Also strip leading code prefix without dash if it matches standard ESB code like "Amn 104 " or "Dry 200 "
    s = s
      .replace(/^(?:[A-Za-z]{2,6}\s+\d{2,5})\s*[-–—:]?\s*/i, '')
      .trim();
  }

  // Strip any remaining leading row number or stray leading slash
  s = s
    .replace(/^\d{1,2}\s+(?=[A-Za-z])/, '')
    .replace(/^\/\s*/, '')
    .trim();

  // Fix common OCR character substitutions & restore wrapped tails that were cut off in earlier scans
  s = s.replace(/\bBow!\b/g, 'Bowl');
  for (const [pattern, full] of RESTORED_FULL_PRODUCT_NAMES) {
    if (pattern.test(s)) {
      s = full;
      break;
    }
  }

  return s || String(rawName ?? '').trim();
}

export function cleanSupplierDisplayName(rawSup: string): string {
  return String(rawSup ?? '')
    .replace(/\bP[O0]O?\s*\d{6,}[A-Z0-9/-]*\b/gi, '')
    .replace(/T\)I/g, 'TJI')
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
          // Remove orphaned wrapped-line fragments that have 0 qty or were split before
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
        unit: typeof x.unit === 'string' && x.unit ? x.unit : 'KG',
        note: typeof x.note === 'string' ? x.note : '',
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

function parseOcrNumber(s: string): number {
  let clean = String(s ?? '').replace(/[^\d.,]/g, '');
  if (!clean) return 0;
  if (/,\d{1,2}$/.test(clean)) {
    clean = clean.replace(/\./g, '').replace(',', '.');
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
  // Compound ESB units like "Galon@19L", "Jerigen@5L", "Dus@24Btl", "Pack@1Kg", "Tabung@12Kg"
  if (/^[A-Za-z]{2,14}\s*@\s*\d+[A-Za-z0-9.,/%-]*$/i.test(s)) return true;
  const prefix = upper.split(/[@/(\-]/)[0].trim();
  if (prefix && UNIT_SET.has(prefix) && /\d/.test(upper)) return true;
  return false;
}

function normalizeUnitLabel(raw: string): string {
  const s = String(raw ?? '').trim();
  if (!s) return 'KG';
  if (s.includes('@')) return s.replace(/\s+/g, '');
  const u = s.toUpperCase();
  if (u === 'KGS') return 'KG';
  if (u === 'GRAM') return 'GR';
  if (u === 'PC' || u === 'PES' || u === 'PEG') return 'PCS';
  if (u === 'PAK' || u === 'PAX') return 'PACK';
  if (u === 'LITER' || u === 'L') return 'LTR';
  if (u === 'DOS') return 'DUS';
  if (u === 'KARTON') return 'CTN';
  if (u === 'BOTOL') return 'BTL';
  if (u === 'ROL') return 'ROLL';
  return u;
}

function fixOcrNoteTypos(rawNote: string): string {
  return String(rawNote ?? '')
    .replace(/\b(\d+)\s*KOU\b/gi, '$1 KOLI')
    .replace(/\b(\d+)\s*KOLl\b/g, '$1 KOLI')
    .replace(/\s+/g, ' ')
    .trim();
}

export function parsePOFromOcrText(text: string): ParsedPoDraft {
  const out: ParsedPoDraft = {
    po: '',
    sup: '',
    dt: '',
    rawText: text,
    items: [],
  };
  const t = String(text ?? '').replace(/\r/g, '');
  const lines = t
    .split('\n')
    .map((l) => l.replace(/^[|:;.\s©]+|[|:;\s©]+$/g, '').trim())
    .filter(Boolean);

  // 1. Extract PO Number (e.g. PO202611300004 or P0202611300003)
  const mPO = t.match(/\bP[O0]O?\s*\d{6,}[A-Z0-9/-]*/i);
  if (mPO) {
    out.po = mPO[0]
      .replace(/\s+/g, '')
      .replace(/^p[o0]o?/i, 'PO')
      .toUpperCase();
  }

  // 2. Extract Required Date / Tanggal Kedatangan
  // In ESB Purchase Orders, Required Date is always >= Purchase Date, so sorting all header dates
  // and picking the latest date guarantees Required Date even when sparse OCR shifts line order.
  const dre =
    /(\d{1,2})\s*[\/\-.]\s*([A-Za-z]{3,9}|\d{1,2})\s*[\/\-.]\s*(\d{4})/g;
  const allDates = [...t.matchAll(dre)]
    .map((m) => toISO(m[1], m[2], m[3]))
    .filter(Boolean)
    .sort();
  if (allDates.length) {
    out.dt = allDates[allDates.length - 1];
  }
  if (!out.dt) {
    out.dt = getTodayIso();
  }

  // 3. Extract Supplier (handles both single-line "Supplier : PT ..." and multi-line wrapped supplier names)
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
        !/^(?:Purchase|Goods|P[O0]\d|\d{1,2}\/|Branch|Wizzmie|Required|Due|JI\.|Jl\.|Address|Currency|IDR|Padang|Barat|Rate|Company|079)/i.test(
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

  // 4. Parse Table Items (handles both PSM 11 sparse multi-line tokens and PSM 4/6 single-line rows)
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
  let lastItem: {
    name: string;
    qty: number;
    unit: string;
    note: string;
  } | null = null;

  while (i < lines.length) {
    const l = lines[i];
    if (STOP_TABLE_RE.test(l) || /Grand\s*Total/i.test(l)) break;
    if (HEADER_TOKEN_RE.test(l)) {
      i++;
      continue;
    }

    // Check NOTES line first so it never gets treated as a product name!
    if (/^NOTES?$/i.test(l)) {
      if (
        lines[i + 1] &&
        !HEADER_TOKEN_RE.test(lines[i + 1]) &&
        !STOP_TABLE_RE.test(lines[i + 1])
      ) {
        if (lastItem) {
          lastItem.note = fixOcrNoteTypos(lines[i + 1]);
        }
        i += 2;
        continue;
      }
      i++;
      continue;
    }

    const noteInline = l.match(/^NOTES?\s+[:\-]?\s*(.+)$/i);
    if (noteInline && lastItem) {
      lastItem.note = fixOcrNoteTypos(noteInline[1]);
      i++;
      continue;
    }

    // Check single-line full row: e.g. "1 Dry 001 - Air Galon Galon@19L 5,00 7.000,00 ..."
    const singleLineMatch = l.match(
      /^(?:\d{1,2}\s+)?([A-Za-z0-9][A-Za-z0-9\s\-/().,&+_]{2,65}?)\s+([A-Za-z]{2,14}@[A-Za-z0-9.,/%-]+|KG|KGS|PCS|PC|PES|PEG|PACK|PAK|LTR|BOX|DUS|ROLL|SAK|GR|ZAK|BTL|CTN|UNIT|GALON|JERIGEN|TABUNG|SLOP|BALL|KALENG|PAIL|DRUM|TUBE|CUP|TRAY)\s+([\d.,]+)(?:\s|$)/i
    );
    if (singleLineMatch) {
      const rawMatchedName = singleLineMatch[1].trim();
      // If currentNameParts had a trailing continuation from previous item vs prefix for this item
      const combinedRaw =
        currentNameParts.length > 0 &&
        !/^(?:[A-Za-z]{2,6}\s*\d{2,5})\s*[-–—:]/i.test(rawMatchedName)
          ? [...currentNameParts, rawMatchedName].join(' ')
          : rawMatchedName;
      const item = {
        name: cleanProductDisplayName(combinedRaw),
        unit: normalizeUnitLabel(singleLineMatch[2]),
        qty: parseOcrNumber(singleLineMatch[3]),
        note: '',
      };
      out.items.push(item);
      lastItem = item;
      currentNameParts = [];
      i++;
      continue;
    }

    // Skip standalone row numbers ("1", "2", etc.)
    if (/^\d{1,2}$/.test(l)) {
      i++;
      continue;
    }

    // Check if current line is a standalone Unit token (e.g. "Pcs", "KG", "Galon@19L") followed by Qty number
    if (
      isUnitToken(l) &&
      currentNameParts.length > 0 &&
      lines[i + 1] &&
      /^[\d.,]+$/.test(lines[i + 1])
    ) {
      const qtyVal = parseOcrNumber(lines[i + 1]);
      const fullName = cleanProductDisplayName(currentNameParts.join(' '));
      const item = {
        name: fullName,
        unit: normalizeUnitLabel(l),
        qty: qtyVal,
        note: '',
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

    // Fallback: if we have accumulated a product name (e.g. "Dry 001 - Air Galon"),
    // and current line `l` is a short unit string followed by at least two numeric lines (Qty, Price, ...),
    // treat `l` as the Unit and `lines[i+1]` as the Qty!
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
      const item = {
        name: fullName,
        unit: normalizeUnitLabel(l),
        qty: qtyVal,
        note: '',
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

    // Skip pure decimal numbers (Price, Discount, VAT, Total)
    if (/^[\d.,]+$/.test(l)) {
      i++;
      continue;
    }

    // Accumulate as part of Product Name
    const cleanedPart = l
      .replace(/^\d{1,2}\s+(?=[A-Za-z]{2,})/, '')
      .replace(/^(?:pon|mn)\s+(\d{2,4}\s*-)/i, 'Amn $1')
      .trim();
    if (cleanedPart) {
      const startsWithProductCode =
        /^(?:[A-Za-z]{2,6}\s*\d{2,5}|[A-Za-z]{2,5}-\d{2,5})\s*[-–—:]/i.test(
          cleanedPart
        );
      // In ESB PO tables, every new product row starts with a product code + dash (e.g. "Dry 200 - ...", "Amn 104 - ...").
      // When a long product name wraps onto a 2nd line in the PDF table (e.g. "Jasmine Tea", "Besar", "/ Sushi", "Rice Bowl"),
      // Tesseract often reads that 2nd line AFTER the row's Unit/Qty/Price/Total columns.
      // So if we already have a `lastItem`, `currentNameParts` is empty, and `cleanedPart` does NOT start with a product code,
      // check whether the next line is a new product code, NOTES, or end-of-table — if so, it's the wrapped tail of `lastItem.name`!
      const nextLine = (lines[i + 1] || '').trim();
      const nextIsCodeOrStopOrNotes =
        !nextLine ||
        /^NOTES?\b/i.test(nextLine) ||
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

async function preprocessPoImageForOcr(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      try {
        const origW = img.width || 800;
        const origH = img.height || 500;
        const scale =
          origW < 1400 ? Math.min(3, Math.max(2.2, 2000 / origW)) : 1.5;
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
        for (let i = 0; i < d.length; i += 4) {
          const lum = 0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2];
          const stretched =
            lum > 225
              ? 255
              : lum < 55
              ? 0
              : Math.round(((lum - 55) / 170) * 255);
          d[i] = stretched;
          d[i + 1] = stretched;
          d[i + 2] = stretched;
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

  // Create ONE shared Tesseract worker for the entire batch so mobile browsers
  // don't crash or run out of WebAssembly memory when scanning multiple images.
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
            ? `[Gambar ${currentFileIndex + 1}/${totalFiles}] Membaca informasi PO... ${filePct}%`
            : `Membaca informasi gambar PO... ${filePct}%`,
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
            ? `[Gambar ${idx + 1}/${totalFiles}] Memperjelas gambar PO...`
            : 'Memperjelas gambar PO...',
          basePct
        );

        const asFile = new File([item.blob], item.name || `po-${idx + 1}.jpg`, {
          type: item.blob.type || 'image/jpeg',
        });
        const processedDataUrl = await preprocessPoImageForOcr(asFile);

        // Pass 1: PSM 11 (Sparse Text) — accurately reads multi-line product names and columns
        await worker.setParameters({
          tessedit_pageseg_mode: '11',
        });
        const res11 = await worker.recognize(processedDataUrl);
        const parsed11 = parsePOFromOcrText(res11?.data?.text ?? '');

        if (parsed11.items.length > 0) {
          results.push(parsed11);
          continue;
        }

        // Pass 2 fallback: PSM 6 (Uniform block)
        await worker.setParameters({
          tessedit_pageseg_mode: '6',
        });
        const res6 = await worker.recognize(processedDataUrl);
        const parsed6 = parsePOFromOcrText(res6?.data?.text ?? '');
        if (parsed6.items.length > 0) {
          results.push(parsed6);
        }
      } catch {
        // Ignore single-image failure so remaining images in the batch still get processed
      }
    }

    onProgress?.('Selesai menyalin semua gambar PO!', 100);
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
      dt: getTodayIso(),
      items: [],
    }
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

function formatQtyNum(n: number): string {
  if (!Number.isFinite(n)) return '0';
  return Number.isInteger(n)
    ? n.toLocaleString('id-ID')
    : n.toLocaleString('id-ID');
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
    setOcrStatus(
      validFiles.length > 1
        ? `Menyiapkan ${validFiles.length} gambar PO...`
        : 'Menyiapkan gambar PO...'
    );
    setOcrProgress(5);

    try {
      // CRITICAL: Clone all selected File objects into in-memory Blobs BEFORE resetting inputEl.value = ''
      // so mobile browsers (Chrome Android / iOS Safari) never invalidate File references mid-loop!
      const memoryFiles: { blob: Blob; name: string }[] = [];
      for (const f of validFiles) {
        try {
          const buf = await f.arrayBuffer();
          memoryFiles.push({
            blob: new Blob([buf], { type: f.type || 'image/jpeg' }),
            name: f.name,
          });
        } catch {
          // fallback if arrayBuffer fails on a specific file
          memoryFiles.push({ blob: f.slice(0, f.size, f.type), name: f.name });
        }
      }

      // Now it is 100% safe to reset the file input
      inputEl.value = '';

      const parsedDrafts = await runPoImageOcrBatch(
        memoryFiles,
        (txt, pct) => {
          setOcrStatus(txt);
          setOcrProgress(pct);
        }
      );

      const allCreatedItems: KedatanganItem[] = [];
      for (const parsed of parsedDrafts) {
        for (const it of parsed.items) {
          allCreatedItems.push({
            id: makeKedatanganUid(),
            po: parsed.po,
            sup: parsed.sup,
            dt: parsed.dt || getTodayIso(),
            name: it.name,
            qty: it.qty,
            unit: it.unit || 'KG',
            note: it.note || '',
            done: false,
          });
        }
      }

      if (allCreatedItems.length > 0) {
        onItemsAdded(
          allCreatedItems,
          `Berhasil menyalin ${allCreatedItems.length} barang dari ${parsedDrafts.length} gambar PO ke Menu Kedatangan.`
        );
        setOcrProgress(100);
        setOcrStatus(
          `Selesai! ${allCreatedItems.length} barang dari ${parsedDrafts.length} gambar langsung masuk ke Menu Kedatangan.`
        );
        onOpenKedatanganMenu();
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

  return (
    <div className="w-full max-w-xl mx-auto space-y-3">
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
              ? 'Sedang Menyalin Gambar ke Menu Kedatangan...'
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
  const importJsonRef = useRef<HTMLInputElement | null>(null);

  const [hideDone, setHideDone] = useState<boolean>(false);
  const [search, setSearch] = useState<string>('');
  const [selectedMonth, setSelectedMonth] = useState<string>('ALL');
  const [confirmClearAll, setConfirmClearAll] = useState<boolean>(false);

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

  // If the selected month no longer exists in availableMonths, fall back to 'ALL'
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
          x.name.toLowerCase().includes(q) ||
          x.po.toLowerCase().includes(q) ||
          x.sup.toLowerCase().includes(q) ||
          x.dt.toLowerCase().includes(q) ||
          x.note.toLowerCase().includes(q)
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
    onChangeItems(items.filter((x) => x.id !== id));
  };

  return (
    <div className="space-y-4">
      {/* Top Header, Month Filter & Search Card */}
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
        </div>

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
              Silakan upload gambar PO di menu <strong>Pengaturan</strong> (bisa beberapa gambar sekaligus).
            </p>
          </div>
          <div className="pt-1">
            <button
              type="button"
              onClick={onGoToPengaturan}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-slate-900 dark:bg-white text-white dark:text-slate-900 text-xs sm:text-sm font-extrabold cursor-pointer"
            >
              <Upload className="w-3.5 h-3.5" />
              <span>Upload Gambar dari Menu Pengaturan</span>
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
                      Tanggal Kedatangan: {formatArrivalDateFull(dt)}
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

                {/* Items in this Date */}
                <div className="divide-y divide-slate-200/80 dark:divide-white/10">
                  {groupItems.map((x) => {
                    const displayName = cleanProductDisplayName(x.name);
                    const displaySup = cleanSupplierDisplayName(x.sup);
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

                        {/* Right side: Qty + Unit + Note + Delete */}
                        <div className="flex items-start gap-1.5 sm:gap-3 shrink-0 max-w-[44%] sm:max-w-[45%]">
                          <div className="text-right min-w-0">
                            <div
                              className={`font-extrabold text-[13.5px] sm:text-lg font-mono tabular-nums whitespace-nowrap leading-snug ${
                                x.done
                                  ? 'line-through text-slate-400 dark:text-slate-500'
                                  : 'text-[#15803D] dark:text-[#22C55E]'
                              }`}
                            >
                              Qty {formatQtyNum(x.qty)} {x.unit}
                            </div>
                            {x.note && (
                              <div className="mt-0.5 text-[11px] sm:text-xs font-bold text-slate-500 dark:text-[#96ACC0] leading-tight break-words">
                                ({x.note})
                              </div>
                            )}
                          </div>

                          <button
                            type="button"
                            onClick={() => handleDeleteItem(x.id)}
                            className="p-1 sm:p-1.5 rounded-xl text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/30 cursor-pointer shrink-0"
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
