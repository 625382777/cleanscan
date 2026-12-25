import assert from 'node:assert/strict';
import { CARD_PRESETS, PAPER_FORMATS, resolveCardPreset, resolvePaperSpec } from '../src/data/cardPresets.ts';
import { STRINGS } from '../src/i18n.ts';
import { encodeImagesToPdfBytes } from '../src/logic/pdfEncoder.ts';
import {
  computeCardSheetGeometry,
  getSampleFallbackOcrText,
  ocrLinesToCsv,
  parseSmartOcrFields
} from '../src/logic/scanEngine.ts';

// 1. Verify 6 card presets & 2 paper formats
assert.ok(CARD_PRESETS.length >= 6, `Expected >=6 card presets, got ${CARD_PRESETS.length}`);
for (const c of CARD_PRESETS) {
  assert.ok(c.widthMm > 40 && c.heightMm > 40, `${c.id} invalid mm`);
  assert.ok(c.nameEn && c.nameZhHans && c.nameZhHant, `${c.id} missing localized names`);
}
for (const p of PAPER_FORMATS) {
  assert.ok(p.widthMm >= 210 && p.heightMm >= 279 && p.pdfWpt > 500 && p.pdfHpt > 700, `${p.id} invalid paper`);
}
console.log(`[PASS] 1 Verified ${CARD_PRESETS.length} card presets & ${PAPER_FORMATS.length} paper specs`);

// 2. Verify 3-language i18n dictionary key parity
function collectKeys(obj: Record<string, unknown>, prefix = ''): string[] {
  const keys: string[] = [];
  for (const k of Object.keys(obj).sort()) {
    const val = obj[k];
    const p = prefix ? `${prefix}.${k}` : k;
    if (val && typeof val === 'object' && !Array.isArray(val)) {
      keys.push(...collectKeys(val as Record<string, unknown>, p));
    } else {
      keys.push(p);
    }
  }
  return keys;
}
const enKeys = collectKeys(STRINGS.en as unknown as Record<string, unknown>);
for (const lang of ['zh-Hans', 'zh-Hant'] as const) {
  assert.deepEqual(
    collectKeys(STRINGS[lang] as unknown as Record<string, unknown>),
    enKeys,
    `i18n key mismatch for ${lang}`
  );
  assert.equal(STRINGS[lang].paywall.features.length, STRINGS.en.paywall.features.length);
}
console.log('[PASS] 2 Verified 3-language i18n dictionary key parity (en / zh-Hans / zh-Hant)');

// 3. Verify PDF 1.4 binary encoder (single-page & multi-page batch with xref + EOF)
const tinyJpegB64 =
  'data:image/jpeg;base64,/9j/4AAQSkZJRgABAQEASABIAAD/2wBDAP//////////////////////////////////////////////////////////////////////////////////////wgALCAABAAEBAREA/8QAFBABAAAAAAAAAAAAAAAAAAAAAP/aAAgBAQABPxA=';
const pdf1 = encodeImagesToPdfBytes([{ jpegDataUrl: tinyJpegB64, widthPx: 100, heightPx: 140 }], 'a4', false);
const s1 = Buffer.from(pdf1).toString('latin1');
assert.ok(s1.startsWith('%PDF-1.4\n'), 'PDF 1.4 header missing');
assert.ok(s1.includes('/Count 1 >>'), 'Single page /Count 1 missing');
assert.ok(s1.includes('\nxref\n') && s1.includes('%%EOF'), 'PDF xref/EOF missing');

const pdf3 = encodeImagesToPdfBytes(
  [
    { jpegDataUrl: tinyJpegB64, widthPx: 100, heightPx: 140 },
    { jpegDataUrl: tinyJpegB64, widthPx: 100, heightPx: 140 },
    { jpegDataUrl: tinyJpegB64, widthPx: 100, heightPx: 140 }
  ],
  'letter',
  false
);
const s3 = Buffer.from(pdf3).toString('latin1');
assert.ok(s3.includes('/Count 3 >>'), 'Batch /Count 3 missing');
assert.ok(s3.includes('/MediaBox [0 0 612.00 792.00]'), 'US Letter MediaBox mismatch');
console.log(`[PASS] 3 Verified multi-page PDF 1.4 binary encoder (1p=${pdf1.length}B, 3p=${pdf3.length}B)`);

// 4. Verify smart OCR field extractor & UTF-8 BOM CSV output
const sampleReceipt = getSampleFallbackOcrText('receipt');
const parsed = parseSmartOcrFields(sampleReceipt);
assert.equal(parsed.date, '2026-12-25', 'Receipt date mismatch');
assert.equal(parsed.total, '$19.17', 'Receipt total mismatch');
assert.equal(parsed.tax, '$1.42', 'Receipt tax mismatch');
assert.equal(parsed.reference, 'RC-20491', 'Receipt ref mismatch');
const csv = ocrLinesToCsv(sampleReceipt);
assert.ok(csv.startsWith('\uFEFFLine,Item / Description,Amount / Value'), 'CSV BOM/header missing');
assert.ok(csv.includes('Total Paid (Visa 4242),$19.17'), 'CSV row parsing failed');
console.log('[PASS] 4 Verified smart OCR field extraction & Excel CSV table formatting');

// 5. Verify exact 1:1 physical card geometry on A4 (85.6 x 54.0 mm on 210 x 297 mm)
const idCard = resolveCardPreset('id1_card');
const a4 = resolvePaperSpec('a4');
const geom = computeCardSheetGeometry(2480, 3508, idCard, 'a4');
const expectedRatio = idCard.widthMm / a4.widthMm;
const actualRatio = geom.cardWpx / 2480;
assert.ok(Math.abs(expectedRatio - actualRatio) < 0.002, `1:1 width ratio off: ${actualRatio} vs ${expectedRatio}`);
assert.ok(geom.frontY > 0 && geom.backY > geom.frontY + geom.cardHpx, 'Front/Back overlap on A4');
assert.ok(geom.backY + geom.cardHpx < 3508, 'Back card overflows A4 bottom');
console.log(`[PASS] 5 Verified 1:1 A4 physical geometry (${geom.cardWpx}x${geom.cardHpx} px @ 300 DPI)`);
console.log('CLEANSCAN_SELFTEST_ALL_PASS');
