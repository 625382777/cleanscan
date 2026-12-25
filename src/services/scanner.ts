import { registerPlugin } from '@capacitor/core';
import type { QuadPoints } from '../types.ts';
import { isNativeIos } from './iap.ts';

interface VisionScannerNativePlugin {
  scanDocumentCamera(): Promise<{ cancelled: boolean; pages?: string[]; reason?: string }>;
  recognizeText(options: { imageBase64: string }): Promise<{
    text: string;
    lines: string[];
    engine: string;
  }>;
  detectDocumentQuad(options: { imageBase64: string }): Promise<{
    quad: QuadPoints | null;
  }>;
  shareFile(options: { fileBase64: string; fileName: string }): Promise<{
    shared: boolean;
    error?: string;
  }>;
  saveImageToPhotos(options: { imageBase64: string }): Promise<{
    saved: boolean;
    error?: string;
  }>;
}

const VisionScanner = registerPlugin<VisionScannerNativePlugin>('VisionScanner');

export async function launchNativeCameraScan(): Promise<{
  cancelled: boolean;
  pages: string[];
  supported: boolean;
}> {
  if (!isNativeIos()) {
    return { cancelled: true, pages: [], supported: false };
  }
  try {
    const res = await VisionScanner.scanDocumentCamera();
    return {
      cancelled: Boolean(res.cancelled),
      pages: Array.isArray(res.pages) ? res.pages : [],
      supported: res.reason !== 'unsupported'
    };
  } catch {
    return { cancelled: true, pages: [], supported: false };
  }
}

export async function runNativeVisionOcr(imageBase64: string): Promise<{
  text: string;
  engine: 'vision' | 'fallback';
}> {
  if (!isNativeIos()) {
    return { text: '', engine: 'fallback' };
  }
  try {
    const res = await VisionScanner.recognizeText({ imageBase64 });
    const txt = (res.text || '').trim();
    return {
      text: txt,
      engine: res.engine === 'vision' && txt.length > 0 ? 'vision' : 'fallback'
    };
  } catch {
    return { text: '', engine: 'fallback' };
  }
}

export async function detectNativeDocQuad(imageBase64: string): Promise<QuadPoints | null> {
  if (!isNativeIos()) return null;
  try {
    const res = await VisionScanner.detectDocumentQuad({ imageBase64 });
    return res.quad || null;
  } catch {
    return null;
  }
}

export async function exportDataUrlFile(dataUrl: string, fileName: string): Promise<void> {
  if (isNativeIos()) {
    try {
      const res = await VisionScanner.shareFile({ fileBase64: dataUrl, fileName });
      if (res.shared) return;
    } catch {
      // Fallback to anchor download below
    }
  }
  const a = document.createElement('a');
  a.href = dataUrl;
  a.download = fileName;
  document.body.appendChild(a);
  a.click();
  a.remove();
}

export async function exportImageOrSavePhotos(jpegDataUrl: string, fileName: string): Promise<boolean> {
  if (isNativeIos()) {
    try {
      const savedRes = await VisionScanner.saveImageToPhotos({ imageBase64: jpegDataUrl });
      if (savedRes.saved) return true;
    } catch {
      // Fall through to share sheet / download
    }
  }
  await exportDataUrlFile(jpegDataUrl, fileName);
  return false;
}
