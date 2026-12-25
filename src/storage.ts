import { Preferences } from '@capacitor/preferences';
import { DEFAULT_QUAD, cloneQuad } from './logic/scanEngine.ts';
import type { AppState, Lang } from './types.ts';

const STORAGE_KEY = 'cleanscan_state_v1';

export function detectDeviceLang(): Lang {
  if (typeof navigator === 'undefined') return 'en';
  const raw = (navigator.language || 'en').toLowerCase();
  if (raw.includes('hant') || raw.includes('tw') || raw.includes('hk') || raw.includes('mo')) {
    return 'zh-Hant';
  }
  if (raw.startsWith('zh')) {
    return 'zh-Hans';
  }
  return 'en';
}

export function buildDefaultState(lang: Lang, isPro = false): AppState {
  const defaultWm =
    lang === 'zh-Hans'
      ? '仅供办理相关业务使用 · 他用无效'
      : lang === 'zh-Hant'
      ? '僅供辦理相關業務使用 · 他用無效'
      : 'FOR VERIFICATION ONLY · DO NOT COPY';
  return {
    lang,
    isPro,
    activeTab: 'scan',
    filter: 'magic',
    contrast: 12,
    whiten: 70,
    rotationDeg: 0,
    showCropHandles: false,
    quad: cloneQuad(DEFAULT_QUAD),
    sampleId: 'contract',
    batchPages: [],
    cardPresetId: 'id1_card',
    paperFormat: 'a4',
    watermarkOn: true,
    watermarkText: defaultWm,
    watermarkOpacity: 28,
    watermarkColor: '#dc2626',
    sigInkColor: '#0f172a',
    sigIncludeDate: true,
    sigX: 0.36,
    sigY: 0.8,
    sigScale: 0.28,
    exportsCount: 0,
    savedDocs: []
  };
}

export async function loadAppState(): Promise<AppState> {
  const fallback = buildDefaultState(detectDeviceLang(), false);
  let raw: string | null = null;
  try {
    const res = await Preferences.get({ key: STORAGE_KEY });
    raw = res.value;
  } catch {
    raw = null;
  }
  if (!raw && typeof localStorage !== 'undefined') {
    raw = localStorage.getItem(`CapacitorStorage.${STORAGE_KEY}`) || localStorage.getItem(STORAGE_KEY);
  }
  if (!raw) return fallback;
  try {
    const parsed = JSON.parse(raw) as Partial<AppState>;
    return {
      ...fallback,
      ...parsed,
      quad: parsed.quad ? cloneQuad(parsed.quad) : cloneQuad(DEFAULT_QUAD),
      batchPages: Array.isArray(parsed.batchPages) ? parsed.batchPages : [],
      savedDocs: Array.isArray(parsed.savedDocs) ? parsed.savedDocs : []
    };
  } catch {
    return fallback;
  }
}

export async function saveAppState(state: AppState): Promise<void> {
  const serialized = JSON.stringify(state);
  try {
    await Preferences.set({ key: STORAGE_KEY, value: serialized });
  } catch {
    // Ignore Preferences error in headless web mode
  }
  if (typeof localStorage !== 'undefined') {
    try {
      localStorage.setItem(`CapacitorStorage.${STORAGE_KEY}`, serialized);
      localStorage.setItem(STORAGE_KEY, serialized);
    } catch {
      // Ignore quota exceeded
    }
  }
}
