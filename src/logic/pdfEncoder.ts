import { resolvePaperSpec } from '../data/cardPresets.ts';
import type { PaperFormatId } from '../types.ts';

export interface PdfImagePage {
  jpegDataUrl: string;
  widthPx: number;
  heightPx: number;
}

function decodeBase64ToBytes(dataUrlOrB64: string): Uint8Array {
  const commaIdx = dataUrlOrB64.indexOf(',');
  const b64 = (commaIdx >= 0 ? dataUrlOrB64.slice(commaIdx + 1) : dataUrlOrB64).trim();
  const binStr = atob(b64);
  const out = new Uint8Array(binStr.length);
  for (let i = 0; i < binStr.length; i++) {
    out[i] = binStr.charCodeAt(i);
  }
  return out;
}

function asciiBytes(s: string): Uint8Array {
  const out = new Uint8Array(s.length);
  for (let i = 0; i < s.length; i++) {
    out[i] = s.charCodeAt(i) & 0xff;
  }
  return out;
}

export function encodeImagesToPdfBytes(
  pages: PdfImagePage[],
  paperId: PaperFormatId = 'a4',
  fullBleed = false
): Uint8Array {
  if (!pages.length) {
    throw new Error('Cannot encode empty PDF page list');
  }
  const paper = resolvePaperSpec(paperId);
  const pageW = paper.pdfWpt;
  const pageH = paper.pdfHpt;
  const margin = fullBleed ? 0 : 18;

  const chunks: Uint8Array[] = [];
  let byteLen = 0;
  const push = (arr: Uint8Array): void => {
    chunks.push(arr);
    byteLen += arr.length;
  };
  const pushStr = (s: string): void => push(asciiBytes(s));

  pushStr('%PDF-1.4\n%\xE2\xE3\xCF\xD3\n');

  const n = pages.length;
  const totalObjects = 2 + n * 3;
  const offsets = new Array<number>(totalObjects + 1).fill(0);

  // 1: Catalog
  offsets[1] = byteLen;
  pushStr('1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n');

  // 2: Pages
  const kidsRefs = Array.from({ length: n }, (_, i) => `${3 + i * 3} 0 R`).join(' ');
  offsets[2] = byteLen;
  pushStr(`2 0 obj\n<< /Type /Pages /Kids [ ${kidsRefs} ] /Count ${n} >>\nendobj\n`);

  for (let i = 0; i < n; i++) {
    const pg = pages[i];
    const jpegBytes = decodeBase64ToBytes(pg.jpegDataUrl);
    const pw = Math.max(1, Math.round(pg.widthPx));
    const ph = Math.max(1, Math.round(pg.heightPx));
    const availW = Math.max(10, pageW - margin * 2);
    const availH = Math.max(10, pageH - margin * 2);
    const scale = Math.min(availW / pw, availH / ph);
    const drawW = pw * scale;
    const drawH = ph * scale;
    const drawX = (pageW - drawW) * 0.5;
    const drawY = (pageH - drawH) * 0.5;

    const pageObjId = 3 + i * 3;
    const contentObjId = 4 + i * 3;
    const imgObjId = 5 + i * 3;

    offsets[pageObjId] = byteLen;
    pushStr(
      `${pageObjId} 0 obj\n` +
        `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${pageW.toFixed(2)} ${pageH.toFixed(2)}] ` +
        `/Resources << /XObject << /Im0 ${imgObjId} 0 R >> >> /Contents ${contentObjId} 0 R >>\n` +
        `endobj\n`
    );

    const streamCmd = `q\n${drawW.toFixed(2)} 0 0 ${drawH.toFixed(2)} ${drawX.toFixed(2)} ${drawY.toFixed(2)} cm\n/Im0 Do\nQ\n`;
    offsets[contentObjId] = byteLen;
    pushStr(
      `${contentObjId} 0 obj\n<< /Length ${streamCmd.length} >>\nstream\n${streamCmd}endstream\nendobj\n`
    );

    offsets[imgObjId] = byteLen;
    pushStr(
      `${imgObjId} 0 obj\n` +
        `<< /Type /XObject /Subtype /Image /Width ${pw} /Height ${ph} ` +
        `/ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${jpegBytes.length} >>\n` +
        `stream\n`
    );
    push(jpegBytes);
    pushStr('\nendstream\nendobj\n');
  }

  const xrefOffset = byteLen;
  pushStr(`xref\n0 ${totalObjects + 1}\n0000000000 65535 f \n`);
  for (let obj = 1; obj <= totalObjects; obj++) {
    const offStr = String(offsets[obj]).padStart(10, '0');
    pushStr(`${offStr} 00000 n \n`);
  }
  pushStr(`trailer\n<< /Size ${totalObjects + 1} /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF\n`);

  const out = new Uint8Array(byteLen);
  let pos = 0;
  for (const ch of chunks) {
    out.set(ch, pos);
    pos += ch.length;
  }
  return out;
}

export function bytesToBase64(bytes: Uint8Array): string {
  let bin = '';
  const step = 0x4000;
  for (let i = 0; i < bytes.length; i += step) {
    const slice = bytes.subarray(i, i + step);
    bin += String.fromCharCode(...slice);
  }
  return btoa(bin);
}

export function pdfBytesToDataUrl(bytes: Uint8Array): string {
  return `data:application/pdf;base64,${bytesToBase64(bytes)}`;
}

export function utf8TextToDataUrl(text: string, mime = 'text/plain;charset=utf-8'): string {
  const bytes = new TextEncoder().encode(text);
  return `data:${mime};base64,${bytesToBase64(bytes)}`;
}
