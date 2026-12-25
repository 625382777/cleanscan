import { presetName, resolveCardPreset, resolvePaperSpec } from '../data/cardPresets.ts';
import type {
  CardPreset,
  Lang,
  OcrExtractedFields,
  PaperFormatId,
  Pt,
  QuadPoints,
  SampleDocId,
  ScanFilter
} from '../types.ts';

export const DEFAULT_QUAD: QuadPoints = {
  tl: { x: 0.04, y: 0.03 },
  tr: { x: 0.96, y: 0.03 },
  br: { x: 0.96, y: 0.97 },
  bl: { x: 0.04, y: 0.97 }
};

export function cloneQuad(q: QuadPoints): QuadPoints {
  return {
    tl: { ...q.tl },
    tr: { ...q.tr },
    br: { ...q.br },
    bl: { ...q.bl }
  };
}

/** Compute 1:1 physical card dimensions in pixels onto A4 / US Letter sheet. */
export function computeCardSheetGeometry(
  sheetWpx: number,
  sheetHpx: number,
  preset: CardPreset,
  paperId: PaperFormatId
): {
  cardWpx: number;
  cardHpx: number;
  cardX: number;
  frontY: number;
  backY: number;
} {
  const paper = resolvePaperSpec(paperId);
  const rawW = sheetWpx * (preset.widthMm / paper.widthMm);
  const rawH = sheetHpx * (preset.heightMm / paper.heightMm);
  const maxSafeW = sheetWpx * 0.92;
  const maxSafeH = sheetHpx * 0.41;
  const fit = Math.min(1, maxSafeW / rawW, maxSafeH / rawH);
  const cardWpx = Math.round(rawW * fit);
  const cardHpx = Math.round(rawH * fit);
  const cardX = Math.round((sheetWpx - cardWpx) * 0.5);
  const gap = Math.round(sheetHpx * 0.06);
  const groupH = cardHpx * 2 + gap;
  const topY = Math.round((sheetHpx - groupH) * 0.48);
  return {
    cardWpx,
    cardHpx,
    cardX,
    frontY: topY,
    backY: topY + cardHpx + gap
  };
}

/** Solve 3x3 perspective homography H mapping (dx,dy) -> (sx,sy). */
export function solveHomography(src: [Pt, Pt, Pt, Pt], dst: [Pt, Pt, Pt, Pt]): number[] {
  const a: number[][] = [];
  for (let i = 0; i < 4; i++) {
    const x = src[i].x;
    const y = src[i].y;
    const u = dst[i].x;
    const v = dst[i].y;
    a.push([x, y, 1, 0, 0, 0, -u * x, -u * y, u]);
    a.push([0, 0, 0, x, y, 1, -v * x, -v * y, v]);
  }
  const n = 8;
  for (let col = 0; col < n; col++) {
    let pivotRow = col;
    let maxVal = Math.abs(a[col][col]);
    for (let row = col + 1; row < n; row++) {
      const cand = Math.abs(a[row][col]);
      if (cand > maxVal) {
        maxVal = cand;
        pivotRow = row;
      }
    }
    if (pivotRow !== col) {
      const tmp = a[col];
      a[col] = a[pivotRow];
      a[pivotRow] = tmp;
    }
    const diag = Math.abs(a[col][col]) < 1e-10 ? 1e-10 : a[col][col];
    for (let j = col; j <= n; j++) {
      a[col][j] /= diag;
    }
    for (let row = 0; row < n; row++) {
      if (row === col) continue;
      const f = a[row][col];
      if (f === 0) continue;
      for (let j = col; j <= n; j++) {
        a[row][j] -= f * a[col][j];
      }
    }
  }
  return [a[0][8], a[1][8], a[2][8], a[3][8], a[4][8], a[5][8], a[6][8], a[7][8], 1];
}

export function warpDocumentQuad(
  source: HTMLCanvasElement,
  quad: QuadPoints,
  rotationDeg: 0 | 90 | 180 | 270
): HTMLCanvasElement {
  const sw = source.width;
  const sh = source.height;
  const pTL = { x: quad.tl.x * sw, y: quad.tl.y * sh };
  const pTR = { x: quad.tr.x * sw, y: quad.tr.y * sh };
  const pBR = { x: quad.br.x * sw, y: quad.br.y * sh };
  const pBL = { x: quad.bl.x * sw, y: quad.bl.y * sh };

  const topW = Math.hypot(pTR.x - pTL.x, pTR.y - pTL.y);
  const botW = Math.hypot(pBR.x - pBL.x, pBR.y - pBL.y);
  const leftH = Math.hypot(pBL.x - pTL.x, pBL.y - pTL.y);
  const rightH = Math.hypot(pBR.x - pTR.x, pBR.y - pTR.y);

  let outW = Math.max(240, Math.round(Math.max(topW, botW)));
  let outH = Math.max(240, Math.round(Math.max(leftH, rightH)));
  const maxSide = 1280;
  if (Math.max(outW, outH) > maxSide) {
    const s = maxSide / Math.max(outW, outH);
    outW = Math.round(outW * s);
    outH = Math.round(outH * s);
  }

  const warped = document.createElement('canvas');
  warped.width = outW;
  warped.height = outH;
  const wCtx = warped.getContext('2d')!;
  const isIdentity =
    Math.abs(quad.tl.x) < 0.005 &&
    Math.abs(quad.tl.y) < 0.005 &&
    Math.abs(quad.tr.x - 1) < 0.005 &&
    Math.abs(quad.tr.y) < 0.005 &&
    Math.abs(quad.br.x - 1) < 0.005 &&
    Math.abs(quad.br.y - 1) < 0.005 &&
    Math.abs(quad.bl.x) < 0.005 &&
    Math.abs(quad.bl.y - 1) < 0.005;

  if (isIdentity) {
    wCtx.drawImage(source, 0, 0, outW, outH);
  } else {
    const sCtx = source.getContext('2d')!;
    const srcImg = sCtx.getImageData(0, 0, sw, sh).data;
    const dstImg = wCtx.createImageData(outW, outH);
    const dst = dstImg.data;
    const hMat = solveHomography(
      [
        { x: 0, y: 0 },
        { x: outW - 1, y: 0 },
        { x: outW - 1, y: outH - 1 },
        { x: 0, y: outH - 1 }
      ],
      [pTL, pTR, pBR, pBL]
    );
    const h0 = hMat[0], h1 = hMat[1], h2 = hMat[2];
    const h3 = hMat[3], h4 = hMat[4], h5 = hMat[5];
    const h6 = hMat[6], h7 = hMat[7];

    for (let y = 0; y < outH; y++) {
      for (let x = 0; x < outW; x++) {
        const denom = h6 * x + h7 * y + 1;
        const sx = (h0 * x + h1 * y + h2) / denom;
        const sy = (h3 * x + h4 * y + h5) / denom;
        const x0 = Math.max(0, Math.min(sw - 2, Math.floor(sx)));
        const y0 = Math.max(0, Math.min(sh - 2, Math.floor(sy)));
        const fx = Math.max(0, Math.min(1, sx - x0));
        const fy = Math.max(0, Math.min(1, sy - y0));
        const idx00 = (y0 * sw + x0) * 4;
        const idx10 = idx00 + 4;
        const idx01 = idx00 + sw * 4;
        const idx11 = idx01 + 4;
        const w00 = (1 - fx) * (1 - fy);
        const w10 = fx * (1 - fy);
        const w01 = (1 - fx) * fy;
        const w11 = fx * fy;
        const di = (y * outW + x) * 4;
        dst[di] = Math.round(srcImg[idx00] * w00 + srcImg[idx10] * w10 + srcImg[idx01] * w01 + srcImg[idx11] * w11);
        dst[di + 1] = Math.round(
          srcImg[idx00 + 1] * w00 + srcImg[idx10 + 1] * w10 + srcImg[idx01 + 1] * w01 + srcImg[idx11 + 1] * w11
        );
        dst[di + 2] = Math.round(
          srcImg[idx00 + 2] * w00 + srcImg[idx10 + 2] * w10 + srcImg[idx01 + 2] * w01 + srcImg[idx11 + 2] * w11
        );
        dst[di + 3] = 255;
      }
    }
    wCtx.putImageData(dstImg, 0, 0);
  }

  if (rotationDeg === 0) return warped;

  const rotCanvas = document.createElement('canvas');
  const swap = rotationDeg === 90 || rotationDeg === 270;
  rotCanvas.width = swap ? outH : outW;
  rotCanvas.height = swap ? outW : outH;
  const rCtx = rotCanvas.getContext('2d')!;
  rCtx.translate(rotCanvas.width * 0.5, rotCanvas.height * 0.5);
  rCtx.rotate((rotationDeg * Math.PI) / 180);
  rCtx.drawImage(warped, -outW * 0.5, -outH * 0.5);
  return rotCanvas;
}

function clampByte(v: number): number {
  return v < 0 ? 0 : v > 255 ? 255 : v | 0;
}

/** Integral-image illumination leveling + crisp scan filters (magic/bw/gray/orig). */
export function applyScanFilter(
  source: HTMLCanvasElement,
  filter: ScanFilter,
  contrast: number,
  whiten: number
): HTMLCanvasElement {
  const w = source.width;
  const h = source.height;
  const out = document.createElement('canvas');
  out.width = w;
  out.height = h;
  const oCtx = out.getContext('2d')!;
  oCtx.drawImage(source, 0, 0);
  const img = oCtx.getImageData(0, 0, w, h);
  const data = img.data;
  const totalPx = w * h;

  const contrastFactor = Math.max(0.4, 1 + contrast / 65);
  if (filter === 'orig') {
    if (contrast !== 0) {
      for (let i = 0; i < data.length; i += 4) {
        data[i] = clampByte((data[i] - 128) * contrastFactor + 128);
        data[i + 1] = clampByte((data[i + 1] - 128) * contrastFactor + 128);
        data[i + 2] = clampByte((data[i + 2] - 128) * contrastFactor + 128);
      }
      oCtx.putImageData(img, 0, 0);
    }
    return out;
  }

  // Build summed area table over padded (w+1)x(h+1) grid for fast local shadow estimation
  const stride = w + 1;
  const sat = new Float64Array(stride * (h + 1));
  const lum = new Uint8Array(totalPx);
  for (let y = 0; y < h; y++) {
    let rowSum = 0;
    const rowOff = y * w;
    const satRow = (y + 1) * stride;
    const prevSatRow = y * stride;
    for (let x = 0; x < w; x++) {
      const pi = (rowOff + x) * 4;
      const l = (data[pi] * 77 + data[pi + 1] * 150 + data[pi + 2] * 29) >> 8;
      lum[rowOff + x] = l;
      rowSum += l;
      sat[satRow + x + 1] = sat[prevSatRow + x + 1] + rowSum;
    }
  }

  const radius = Math.max(10, Math.round(Math.min(w, h) * 0.048));
  const whiteLift = 0.72 + (whiten / 100) * 0.28;
  const bwThreshold = 0.81 - contrast * 0.0022;

  for (let y = 0; y < h; y++) {
    const y0 = Math.max(0, y - radius);
    const y1 = Math.min(h - 1, y + radius);
    const r0 = y0 * stride;
    const r1 = (y1 + 1) * stride;
    for (let x = 0; x < w; x++) {
      const x0 = Math.max(0, x - radius);
      const x1 = Math.min(w - 1, x + radius);
      const count = (y1 - y0 + 1) * (x1 - x0 + 1);
      const localAvg = (sat[r1 + x1 + 1] - sat[r0 + x1 + 1] - sat[r1 + x0] + sat[r0 + x0]) / count;
      const idx = y * w + x;
      const l = lum[idx];
      const pi = idx * 4;
      const r = data[pi];
      const g = data[pi + 1];
      const b = data[pi + 2];

      // Normalized reflectance ratio removes uneven desk/hand shadows cleanly
      const ratio = (l + 18) / (localAvg + 18);

      if (filter === 'bw') {
        const val = ratio < bwThreshold ? 14 : ratio > bwThreshold + 0.05 ? 255 : Math.round(((ratio - bwThreshold) / 0.05) * 241 + 14);
        data[pi] = val;
        data[pi + 1] = val;
        data[pi + 2] = val;
      } else if (filter === 'gray') {
        const norm = Math.min(1, ratio / Math.max(0.82, 0.98 - (whiten / 100) * 0.14));
        const val = clampByte((norm * 255 - 128) * (contrastFactor * 1.15) + 128);
        data[pi] = val;
        data[pi + 1] = val;
        data[pi + 2] = val;
      } else {
        // Magic Enhance: crisp paper whitening + preserved colored stamps & signatures
        const maxCh = Math.max(r, g, b);
        const minCh = Math.min(r, g, b);
        const satCh = maxCh - minCh;
        const paperCut = 0.92 - (whiten / 100) * 0.1;
        if (ratio >= paperCut && satCh < 38) {
          const blend = Math.min(1, (ratio - paperCut) / 0.09) * whiteLift;
          const base = Math.min(255, Math.round(l * (1 - blend) + 254 * blend));
          data[pi] = clampByte(r * (1 - blend) + base * blend);
          data[pi + 1] = clampByte(g * (1 - blend) + base * blend);
          data[pi + 2] = clampByte(b * (1 - blend) + base * blend);
        } else {
          const boost = contrastFactor * 1.2;
          const liftedScale = (248 / Math.max(95, localAvg)) * 0.72 + 0.28;
          const nr = clampByte((r * liftedScale - 125) * boost + 125);
          const ng = clampByte((g * liftedScale - 125) * boost + 125);
          const nb = clampByte((b * liftedScale - 125) * boost + 125);
          // Subtle color vibrancy for red official stamps & blue ink
          const avg = (nr + ng + nb) / 3;
          data[pi] = clampByte(avg + (nr - avg) * 1.25);
          data[pi + 1] = clampByte(avg + (ng - avg) * 1.25);
          data[pi + 2] = clampByte(avg + (nb - avg) * 1.25);
        }
      }
    }
  }
  oCtx.putImageData(img, 0, 0);
  return out;
}

/** Generate clean realistic synthetic documents for live offline demo & tests (no real PII). */
export function renderDemoSampleCanvas(sampleId: SampleDocId): HTMLCanvasElement {
  const w = 900;
  const h = 1260;
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d')!;

  // Warm paper background with subtle desk texture outside slight border
  ctx.fillStyle = '#e5dfd5';
  ctx.fillRect(0, 0, w, h);

  ctx.fillStyle = '#fbfaf6';
  ctx.fillRect(28, 32, w - 56, h - 64);

  if (sampleId === 'contract') {
    ctx.fillStyle = '#0f172a';
    ctx.font = 'bold 34px "Segoe UI", system-ui, sans-serif';
    ctx.fillText('CONSULTING SERVICES AGREEMENT', 74, 118);

    ctx.fillStyle = '#334155';
    ctx.font = '20px "Segoe UI", system-ui, sans-serif';
    ctx.fillText('Contract Ref: LS-2026-0841    Date: 2026-12-25', 74, 162);

    ctx.strokeStyle = '#94a3b8';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(74, 184);
    ctx.lineTo(w - 74, 184);
    ctx.stroke();

    const paras = [
      '1. Scope of Delivery: Contractor shall deliver offline mobile utilities',
      'designed exclusively for on-device document processing and formatting.',
      '',
      '2. Privacy Commitment: All scanned PDFs, card layouts, and OCR text',
      'remain strictly local on User hardware with zero cloud telemetry.',
      '',
      '3. Settlement Terms: Fixed lump-sum deliverable fee of USD $1,990.00',
      'payable net 15 days upon written acceptance of signed milestone PDF.',
      '',
      '4. Confidentiality: Neither party shall disclose proprietary formats',
      'or local signing keys to third-party networks.'
    ];
    ctx.fillStyle = '#1e293b';
    ctx.font = '23px "Segoe UI", system-ui, sans-serif';
    paras.forEach((line, idx) => {
      ctx.fillText(line, 74, 245 + idx * 44);
    });

    // Red office approval stamp (tests Magic Enhance color retention)
    ctx.save();
    ctx.translate(650, 860);
    ctx.rotate(-0.18);
    ctx.strokeStyle = '#b91c1c';
    ctx.lineWidth = 4;
    ctx.strokeRect(-132, -42, 264, 84);
    ctx.fillStyle = '#b91c1c';
    ctx.font = 'bold 24px "Segoe UI", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('APPROVED · VERIFIED', 0, -4);
    ctx.font = '18px monospace';
    ctx.fillText('2026-12-25', 0, 26);
    ctx.restore();

    ctx.fillStyle = '#0f172a';
    ctx.font = 'bold 22px "Segoe UI", sans-serif';
    ctx.fillText('Authorized Signature:', 74, 960);
    ctx.strokeStyle = '#cbd5e1';
    ctx.beginPath();
    ctx.moveTo(74, 1085);
    ctx.lineTo(440, 1085);
    ctx.stroke();
    ctx.fillStyle = '#64748b';
    ctx.font = '18px "Segoe UI", sans-serif';
    ctx.fillText('LuckStone Interactive · Office Copy', 74, 1122);
  } else if (sampleId === 'receipt') {
    ctx.fillStyle = '#111827';
    ctx.font = 'bold 36px "Courier New", monospace';
    ctx.textAlign = 'center';
    ctx.fillText('PACIFIC ROASTERY CAFE', w / 2, 130);
    ctx.font = '22px "Courier New", monospace';
    ctx.fillText('Receipt #RC-20491  |  2026-12-25', w / 2, 174);
    ctx.textAlign = 'left';

    const items = [
      ['1x Pour Over Single Origin', '$6.50'],
      ['1x Almond Croissant', '$4.75'],
      ['1x Matcha Oat Latte', '$6.50'],
      ['--------------------------------------', ''],
      ['Subtotal', '$17.75'],
      ['Sales Tax (8.0%)', '$1.42'],
      ['Total Paid (Visa 4242)', '$19.17']
    ];
    items.forEach(([l, r], idx) => {
      const y = 260 + idx * 62;
      ctx.font = idx === items.length - 1 ? 'bold 28px "Courier New", monospace' : '24px "Courier New", monospace';
      ctx.fillText(l, 90, y);
      if (r) {
        ctx.textAlign = 'right';
        ctx.fillText(r, w - 90, y);
        ctx.textAlign = 'left';
      }
    });
    ctx.font = '20px "Courier New", monospace';
    ctx.fillStyle = '#475569';
    ctx.fillText('Keep for business travel expense reimbursement.', 90, 770);
  } else {
    ctx.strokeStyle = '#0f766e';
    ctx.lineWidth = 8;
    ctx.strokeRect(64, 68, w - 128, h - 136);
    ctx.fillStyle = '#0f172a';
    ctx.textAlign = 'center';
    ctx.font = 'bold 38px Georgia, serif';
    ctx.fillText('PACKING & INSPECTION SUMMARY', w / 2, 175);
    ctx.font = '22px "Segoe UI", sans-serif';
    ctx.fillStyle = '#334155';
    ctx.fillText('Batch ID: LCK-7720   Date: 2026-12-25   Inspector: Unit 04', w / 2, 232);

    ctx.textAlign = 'left';
    const rows = [
      ['Item Code', 'Cartons', 'Gross Wt', 'Status'],
      ['SKU-A102', '48 CTN', '640.0 KG', 'PASS'],
      ['SKU-B209', '32 CTN', '412.5 KG', 'PASS'],
      ['SKU-C410', '20 CTN', '298.0 KG', 'PASS']
    ];
    rows.forEach((cols, ri) => {
      const y = 330 + ri * 70;
      ctx.fillStyle = ri === 0 ? '#0f172a' : '#1e293b';
      ctx.font = ri === 0 ? 'bold 23px "Segoe UI", sans-serif' : '22px monospace';
      ctx.fillText(cols[0], 110, y);
      ctx.fillText(cols[1], 320, y);
      ctx.fillText(cols[2], 510, y);
      ctx.fillStyle = ri === 0 ? '#0f172a' : '#047857';
      ctx.fillText(cols[3], 700, y);
    });
  }

  // Realistic soft hand/phone shadow overlay to show shadow-removal benefit cleanly
  const grad = ctx.createLinearGradient(w * 0.35, h * 0.35, w, h);
  grad.addColorStop(0, 'rgba(30, 41, 59, 0)');
  grad.addColorStop(0.55, 'rgba(30, 41, 59, 0.22)');
  grad.addColorStop(1, 'rgba(15, 23, 42, 0.36)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, w, h);
  return c;
}

export function getSampleFallbackOcrText(sampleId: SampleDocId): string {
  if (sampleId === 'receipt') {
    return [
      'PACIFIC ROASTERY CAFE',
      'Receipt #RC-20491  |  2026-12-25',
      '1x Pour Over Single Origin  $6.50',
      '1x Almond Croissant  $4.75',
      '1x Matcha Oat Latte  $6.50',
      'Subtotal  $17.75',
      'Sales Tax (8.0%)  $1.42',
      'Total Paid (Visa 4242)  $19.17'
    ].join('\n');
  }
  if (sampleId === 'certificate') {
    return [
      'PACKING & INSPECTION SUMMARY',
      'Batch ID: LCK-7720  Date: 2026-12-25',
      'SKU-A102  48 CTN  640.0 KG  PASS',
      'SKU-B209  32 CTN  412.5 KG  PASS',
      'SKU-C410  20 CTN  298.0 KG  PASS'
    ].join('\n');
  }
  return [
    'CONSULTING SERVICES AGREEMENT',
    'Contract Ref: LS-2026-0841  Date: 2026-12-25',
    '1. Scope of Delivery: Offline on-device document scanner & formatting.',
    '2. Privacy Commitment: All PDFs and OCR remain 100% offline.',
    '3. Settlement Terms: Total Fee USD $1,990.00 net 15 days.'
  ].join('\n');
}

/** Generate clean synthetic Visitor Pass Front / Back canvas for 2-Side ID demo. */
export function renderDemoIdCardSide(side: 'front' | 'back'): HTMLCanvasElement {
  const w = 1011;
  const h = 638;
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d')!;

  const bg = ctx.createLinearGradient(0, 0, w, h);
  bg.addColorStop(0, '#f8fafc');
  bg.addColorStop(1, '#e2e8f0');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, w, h);

  ctx.strokeStyle = '#94a3b8';
  ctx.lineWidth = 6;
  ctx.strokeRect(12, 12, w - 24, h - 24);

  if (side === 'front') {
    ctx.fillStyle = '#0f172a';
    ctx.fillRect(12, 12, w - 24, 114);
    ctx.fillStyle = '#2dd4bf';
    ctx.font = 'bold 34px "Segoe UI", sans-serif';
    ctx.fillText('LUCKSTONE STUDIO · VISITOR PASS', 52, 82);

    // Avatar box
    ctx.fillStyle = '#cbd5e1';
    ctx.fillRect(54, 168, 220, 290);
    ctx.fillStyle = '#334155';
    ctx.beginPath();
    ctx.arc(164, 265, 52, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.ellipse(164, 395, 78, 56, 0, Math.PI, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#0f172a';
    ctx.font = 'bold 38px "Segoe UI", sans-serif';
    ctx.fillText('ALEX CHEN', 318, 232);
    ctx.fillStyle = '#334155';
    ctx.font = '26px "Segoe UI", sans-serif';
    ctx.fillText('Role: Product Engineer', 318, 292);
    ctx.fillText('Pass No: LS-VP-0428', 318, 344);
    ctx.fillText('Access: Building A & Lab 02', 318, 396);
    ctx.fillText('Valid Thru: 2027-12-31', 318, 448);

    ctx.fillStyle = '#0d9488';
    ctx.font = 'bold 24px monospace';
    ctx.fillText('OFFLINE SAMPLE CARD (FRONT)', 54, 575);
  } else {
    // Back side magnetic strip + barcode + rules
    ctx.fillStyle = '#1e293b';
    ctx.fillRect(12, 64, w - 24, 92);

    ctx.fillStyle = '#0f172a';
    ctx.font = 'bold 28px "Segoe UI", sans-serif';
    ctx.fillText('IDENTIFICATION & ACCESS TERMS', 54, 226);
    ctx.fillStyle = '#334155';
    ctx.font = '23px "Segoe UI", sans-serif';
    ctx.fillText('• Sample demonstration card for 1:1 two-sided A4 layout preview.', 54, 282);
    ctx.fillText('• Security watermark can be tiled diagonally before PDF export.', 54, 328);
    ctx.fillText('• Verify ID: LS-2026-BACK-0428', 54, 374);

    // Faux barcode
    ctx.fillStyle = '#0f172a';
    for (let x = 54; x < 640; x += 14) {
      const bw = (x * 7) % 9 === 0 ? 8 : 4;
      ctx.fillRect(x, 438, bw, 96);
    }
    ctx.fillStyle = '#0d9488';
    ctx.font = 'bold 24px monospace';
    ctx.fillText('OFFLINE SAMPLE CARD (BACK)', 54, 580);
  }
  return c;
}

export function composeTwoSidedIdSheet(
  frontCanvas: HTMLCanvasElement,
  backCanvas: HTMLCanvasElement,
  presetId: string,
  paperId: PaperFormatId,
  lang: Lang,
  watermarkOn: boolean,
  watermarkText: string,
  watermarkOpacity: number,
  watermarkColor: string,
  hiRes = false
): HTMLCanvasElement {
  const paper = resolvePaperSpec(paperId);
  const preset = resolveCardPreset(presetId);
  const sheetW = hiRes ? 2480 : 1240;
  const sheetH = Math.round(sheetW * (paper.heightMm / paper.widthMm));
  const out = document.createElement('canvas');
  out.width = sheetW;
  out.height = sheetH;
  const ctx = out.getContext('2d')!;

  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, sheetW, sheetH);

  const geom = computeCardSheetGeometry(sheetW, sheetH, preset, paperId);

  // Subtle header caption at top margin
  ctx.fillStyle = '#64748b';
  ctx.font = `${Math.round(sheetW * 0.014)}px "Segoe UI", system-ui, sans-serif`;
  ctx.textAlign = 'center';
  ctx.fillText(
    `${presetName(preset, lang)}  •  1:1 (${preset.widthMm}×${preset.heightMm} mm)  •  ${paperId.toUpperCase()}`,
    sheetW * 0.5,
    Math.round(geom.frontY * 0.55)
  );
  ctx.textAlign = 'left';

  const drawCard = (img: HTMLCanvasElement, y: number): void => {
    ctx.drawImage(img, geom.cardX, y, geom.cardWpx, geom.cardHpx);
    ctx.strokeStyle = '#94a3b8';
    ctx.lineWidth = Math.max(1, sheetW / 700);
    ctx.setLineDash([Math.round(sheetW * 0.008), Math.round(sheetW * 0.006)]);
    ctx.strokeRect(geom.cardX, y, geom.cardWpx, geom.cardHpx);
    ctx.setLineDash([]);
  };

  drawCard(frontCanvas, geom.frontY);
  drawCard(backCanvas, geom.backY);

  if (watermarkOn && watermarkText.trim()) {
    const cleanWm = watermarkText.trim().slice(0, 64);
    ctx.save();
    ctx.globalAlpha = Math.max(0.08, Math.min(0.65, watermarkOpacity / 100));
    ctx.fillStyle = watermarkColor || '#dc2626';
    const fontSize = Math.round(sheetW * 0.025);
    ctx.font = `bold ${fontSize}px "Segoe UI", system-ui, sans-serif`;
    const stepX = Math.round(sheetW * 0.42);
    const stepY = Math.round(sheetW * 0.14);

    // Clip repeating diagonal security watermarks tightly to both card zones
    ctx.beginPath();
    ctx.rect(geom.cardX, geom.frontY, geom.cardWpx, geom.cardHpx);
    ctx.rect(geom.cardX, geom.backY, geom.cardWpx, geom.cardHpx);
    ctx.clip();

    ctx.translate(sheetW * 0.5, sheetH * 0.5);
    ctx.rotate(-0.46);
    for (let wy = -sheetH; wy <= sheetH; wy += stepY) {
      for (let wx = -sheetW; wx <= sheetW; wx += stepX) {
        ctx.fillText(cleanWm, wx, wy);
      }
    }
    ctx.restore();
  }

  return out;
}

export function compositeSignatureOnDocument(
  docCanvas: HTMLCanvasElement,
  sigCanvas: HTMLCanvasElement,
  sigX: number,
  sigY: number,
  sigScale: number,
  includeDate: boolean,
  inkColor: string
): HTMLCanvasElement {
  const out = document.createElement('canvas');
  out.width = docCanvas.width;
  out.height = docCanvas.height;
  const ctx = out.getContext('2d')!;
  ctx.drawImage(docCanvas, 0, 0);

  const drawW = Math.max(60, Math.round(out.width * sigScale));
  const aspect = sigCanvas.height / Math.max(1, sigCanvas.width);
  const drawH = Math.round(drawW * aspect);
  const x = Math.round(out.width * sigX - drawW * 0.5);
  const y = Math.round(out.height * sigY - drawH * 0.5);
  ctx.drawImage(sigCanvas, x, y, drawW, drawH);

  if (includeDate) {
    const today = new Date().toISOString().slice(0, 10);
    ctx.fillStyle = inkColor || '#0f172a';
    ctx.font = `bold ${Math.max(14, Math.round(out.width * 0.021))}px monospace`;
    ctx.fillText(today, x + Math.round(drawW * 0.08), y + drawH + Math.round(out.width * 0.024));
  }
  return out;
}

/** Pure TS receipt/contract field extractor (safe in Node selftest & iOS WebView). */
export function parseSmartOcrFields(text: string): OcrExtractedFields {
  const lines = text
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);

  let date = '';
  for (const ln of lines) {
    const mIso = ln.match(/\b(20\d{2}[-/.]\d{1,2}[-/.]\d{1,2}|\d{1,2}[-/]\d{1,2}[-/]20\d{2})\b/);
    if (mIso) {
      date = mIso[1];
      break;
    }
    const mZh = ln.match(/(20\d{2}\s*年\s*\d{1,2}\s*月\s*\d{1,2}\s*日?)/);
    if (mZh) {
      date = mZh[1].replace(/\s+/g, '');
      break;
    }
  }

  let tax = '';
  let total = '';
  let maxCurrencyVal = -1;
  let maxCurrencyStr = '';

  for (const ln of lines) {
    const moneyMatches = [...ln.matchAll(/([$¥€£]?\s*\d{1,3}(?:,\d{3})*(?:\.\d{2}))/g)];
    if (moneyMatches.length > 0) {
      const lastToken = moneyMatches[moneyMatches.length - 1][1].replace(/\s+/g, '');
      const numVal = Number(lastToken.replace(/[^0-9.]/g, ''));
      if (Number.isFinite(numVal) && numVal > maxCurrencyVal) {
        maxCurrencyVal = numVal;
        maxCurrencyStr = lastToken;
      }
      if (!tax && /(tax|vat|gst|税额|税金|消費稅|消費税)/i.test(ln)) {
        tax = lastToken;
      }
      if (/(total|amount due|grand total|total paid|合计|实付|总计|總計|應付)/i.test(ln) && !/subtotal|小计/i.test(ln)) {
        total = lastToken;
      }
    }
  }
  if (!total && maxCurrencyStr) {
    total = maxCurrencyStr;
  }

  let reference = '';
  for (const ln of lines) {
    const mRef = ln.match(/(?:#|Ref:|Batch ID:|No\.?\s*:?)\s*([A-Z0-9-]{4,24})/i);
    if (mRef) {
      reference = mRef[1];
      break;
    }
  }

  return { date, total, tax, reference };
}

function csvEscape(val: string): string {
  const clean = val.replace(/\r?\n/g, ' ').trim();
  if (/[",]/.test(clean)) {
    return `"${clean.replace(/"/g, '""')}"`;
  }
  return clean;
}

/** Convert extracted OCR text into UTF-8 BOM CSV compatible with Excel / Numbers. */
export function ocrLinesToCsv(text: string): string {
  const lines = text
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);
  const rows: string[] = ['Line,Item / Description,Amount / Value'];
  lines.forEach((ln, idx) => {
    const twoCol = ln.split(/\s{2,}/).filter(Boolean);
    if (twoCol.length >= 2) {
      const desc = twoCol.slice(0, -1).join(' ');
      const val = twoCol[twoCol.length - 1];
      rows.push(`${idx + 1},${csvEscape(desc)},${csvEscape(val)}`);
    } else {
      const tailAmount = ln.match(/^(.*?)\s+([$¥€£]?\d+(?:,\d{3})*(?:\.\d{2}))$/);
      if (tailAmount) {
        rows.push(`${idx + 1},${csvEscape(tailAmount[1])},${csvEscape(tailAmount[2])}`);
      } else {
        rows.push(`${idx + 1},${csvEscape(ln)},`);
      }
    }
  });
  return '\uFEFF' + rows.join('\n');
}
