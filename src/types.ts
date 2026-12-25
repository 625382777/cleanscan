export type Lang = 'en' | 'zh-Hans' | 'zh-Hant';
export type TabId = 'scan' | 'idcard' | 'ocr' | 'sign';
export type ScanFilter = 'magic' | 'bw' | 'gray' | 'orig';
export type SampleDocId = 'contract' | 'receipt' | 'certificate';
export type PaperFormatId = 'a4' | 'letter';

export interface Pt {
  x: number;
  y: number;
}

export interface QuadPoints {
  tl: Pt;
  tr: Pt;
  br: Pt;
  bl: Pt;
}

export interface CardPreset {
  id: string;
  widthMm: number;
  heightMm: number;
  nameEn: string;
  nameZhHans: string;
  nameZhHant: string;
  tagEn: string;
  tagZhHans: string;
  tagZhHant: string;
}

export interface PaperSpec {
  id: PaperFormatId;
  widthMm: number;
  heightMm: number;
  pdfWpt: number;
  pdfHpt: number;
  labelEn: string;
  labelZhHans: string;
  labelZhHant: string;
}

export interface SavedScanDoc {
  id: string;
  title: string;
  createdAt: string;
  filter: ScanFilter;
  pageCount: number;
  previewDataUrl: string;
  ocrText: string;
}

export interface OcrExtractedFields {
  date: string;
  total: string;
  tax: string;
  reference: string;
}

export interface AppState {
  lang: Lang;
  isPro: boolean;
  activeTab: TabId;
  filter: ScanFilter;
  contrast: number; // -30 to +45
  whiten: number;   // 0 to 100
  rotationDeg: 0 | 90 | 180 | 270;
  showCropHandles: boolean;
  quad: QuadPoints;
  sampleId: SampleDocId;
  batchPages: string[];
  cardPresetId: string;
  paperFormat: PaperFormatId;
  watermarkOn: boolean;
  watermarkText: string;
  watermarkOpacity: number; // 10 to 60
  watermarkColor: string;
  sigInkColor: string;
  sigIncludeDate: boolean;
  sigX: number; // 0.1 to 0.9
  sigY: number; // 0.1 to 0.9
  sigScale: number; // 0.15 to 0.55
  exportsCount: number;
  savedDocs: SavedScanDoc[];
}
