import type { CardPreset, Lang, PaperFormatId, PaperSpec } from '../types.ts';

export const CARD_PRESETS: CardPreset[] = [
  {
    id: 'id1_card',
    widthMm: 85.6,
    heightMm: 54.0,
    nameEn: 'ID Card / Driver License (1:1)',
    nameZhHans: '身份证 / 驾驶证 / 银行卡 (1:1)',
    nameZhHant: '身分證 / 駕照 / 銀行卡 (1:1)',
    tagEn: '85.6 × 54 mm',
    tagZhHans: '85.6 × 54 mm',
    tagZhHant: '85.6 × 54 mm'
  },
  {
    id: 'passport_bio',
    widthMm: 125.0,
    heightMm: 88.0,
    nameEn: 'Passport Data Page',
    nameZhHans: '护照资料页 (标准原比例)',
    nameZhHant: '護照資料頁 (標準原比例)',
    tagEn: '125 × 88 mm',
    tagZhHans: '125 × 88 mm',
    tagZhHant: '125 × 88 mm'
  },
  {
    id: 'hk_tw_permit',
    widthMm: 85.6,
    heightMm: 54.0,
    nameEn: 'Travel Permit / Residence Card',
    nameZhHans: '港澳台通行证 / 居住证',
    nameZhHant: '台胞證 / 居留證 / 健保卡',
    tagEn: '85.6 × 54 mm',
    tagZhHans: '85.6 × 54 mm',
    tagZhHant: '85.6 × 54 mm'
  },
  {
    id: 'biz_card',
    widthMm: 90.0,
    heightMm: 54.0,
    nameEn: 'Business Card (Front & Back)',
    nameZhHans: '商务名片正反拼页',
    nameZhHant: '商務名片正反拼頁',
    tagEn: '90 × 54 mm',
    tagZhHans: '90 × 54 mm',
    tagZhHant: '90 × 54 mm'
  },
  {
    id: 'id2_visa',
    widthMm: 105.0,
    heightMm: 74.0,
    nameEn: 'ISO ID-2 / Vehicle License',
    nameZhHans: 'ISO ID-2 / 行驶证正副页',
    nameZhHant: 'ISO ID-2 / 行照正反頁',
    tagEn: '105 × 74 mm',
    tagZhHans: '105 × 74 mm',
    tagZhHant: '105 × 74 mm'
  },
  {
    id: 'half_cert',
    widthMm: 180.0,
    heightMm: 125.0,
    nameEn: 'Certificate / Half-A4 Pair',
    nameZhHans: '营业执照 / 证书半幅排版',
    nameZhHant: '營業執照 / 證書半幅排版',
    tagEn: '180 × 125 mm',
    tagZhHans: '180 × 125 mm',
    tagZhHant: '180 × 125 mm'
  }
];

export const PAPER_FORMATS: PaperSpec[] = [
  {
    id: 'a4',
    widthMm: 210.0,
    heightMm: 297.0,
    pdfWpt: 595.28,
    pdfHpt: 841.89,
    labelEn: 'A4 (210×297 mm)',
    labelZhHans: 'A4 纸 (210×297 mm)',
    labelZhHant: 'A4 紙 (210×297 mm)'
  },
  {
    id: 'letter',
    widthMm: 215.9,
    heightMm: 279.4,
    pdfWpt: 612.0,
    pdfHpt: 792.0,
    labelEn: 'US Letter (8.5×11 in)',
    labelZhHans: 'Letter 美标 (8.5×11 寸)',
    labelZhHant: 'Letter 美規 (8.5×11 吋)'
  }
];

export function resolveCardPreset(id: string): CardPreset {
  return CARD_PRESETS.find((c) => c.id === id) || CARD_PRESETS[0];
}

export function resolvePaperSpec(id: PaperFormatId): PaperSpec {
  return PAPER_FORMATS.find((p) => p.id === id) || PAPER_FORMATS[0];
}

export function presetName(preset: CardPreset, lang: Lang): string {
  if (lang === 'zh-Hans') return preset.nameZhHans;
  if (lang === 'zh-Hant') return preset.nameZhHant;
  return preset.nameEn;
}
