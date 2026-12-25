import './styles.css';
import { App } from '@capacitor/app';
import { StatusBar, Style } from '@capacitor/status-bar';
import { CARD_PRESETS, PAPER_FORMATS, presetName, resolveCardPreset, resolvePaperSpec } from './data/cardPresets.ts';
import { STRINGS } from './i18n.ts';
import { encodeImagesToPdfBytes, pdfBytesToDataUrl, utf8TextToDataUrl } from './logic/pdfEncoder.ts';
import {
  applyScanFilter,
  cloneQuad,
  composeTwoSidedIdSheet,
  compositeSignatureOnDocument,
  DEFAULT_QUAD,
  getSampleFallbackOcrText,
  parseSmartOcrFields,
  ocrLinesToCsv,
  renderDemoIdCardSide,
  renderDemoSampleCanvas,
  warpDocumentQuad
} from './logic/scanEngine.ts';
import {
  buyPro,
  checkProEntitlement,
  DEFAULT_PRICE_DISPLAY,
  fetchProProduct,
  isNativeIos,
  listenEntitlementUpdates,
  restorePro
} from './services/iap.ts';
import {
  detectNativeDocQuad,
  exportDataUrlFile,
  exportImageOrSavePhotos,
  launchNativeCameraScan,
  runNativeVisionOcr
} from './services/scanner.ts';
import { buildDefaultState, loadAppState, saveAppState } from './storage.ts';
import type { AppState, Lang, PaperFormatId, SampleDocId, ScanFilter, TabId } from './types.ts';

let state: AppState = buildDefaultState('en', false);
let rawDocCanvas: HTMLCanvasElement = renderDemoSampleCanvas('contract');
let processedDocCanvas: HTMLCanvasElement = rawDocCanvas;
let frontCardCanvas: HTMLCanvasElement = renderDemoIdCardSide('front');
let backCardCanvas: HTMLCanvasElement = renderDemoIdCardSide('back');
let idSheetCanvas: HTMLCanvasElement | null = null;
let sigPadCanvas: HTMLCanvasElement | null = null;
let sigHasStroke = false;
let ocrText = getSampleFallbackOcrText('contract');
let ocrBusy = false;
let proPriceLabel = DEFAULT_PRICE_DISPLAY;
let modalOpen = false;
let modalStatusMsg = '';
let pendingCardSide: 'front' | 'back' = 'front';
let toastTimer: number | undefined;
let draggingHandle: 'tl' | 'tr' | 'br' | 'bl' | null = null;

function t() {
  return STRINGS[state.lang];
}

function showToast(msg: string): void {
  const old = document.querySelector('.toast');
  if (old) old.remove();
  const el = document.createElement('div');
  el.className = 'toast';
  el.textContent = msg;
  document.body.appendChild(el);
  if (toastTimer) window.clearTimeout(toastTimer);
  toastTimer = window.setTimeout(() => el.remove(), 2600);
}

function persist(): void {
  void saveAppState(state);
}

function recomputeProcessedDoc(): void {
  const warped = warpDocumentQuad(rawDocCanvas, state.quad, state.rotationDeg);
  processedDocCanvas = applyScanFilter(warped, state.filter, state.contrast, state.whiten);
}

function cycleLang(): void {
  const order: Lang[] = ['en', 'zh-Hans', 'zh-Hant'];
  const prevDefault = STRINGS[state.lang].idcard.watermarkDefault;
  const next = order[(order.indexOf(state.lang) + 1) % order.length];
  state.lang = next;
  if (state.watermarkText === prevDefault) {
    state.watermarkText = STRINGS[next].idcard.watermarkDefault;
  }
  persist();
  renderApp();
}

function openProModal(): void {
  modalOpen = true;
  modalStatusMsg = '';
  renderModal();
}

function closeProModal(): void {
  modalOpen = false;
  modalStatusMsg = '';
  renderModal();
}

function drawPreviewWithHandles(target: HTMLCanvasElement): void {
  target.width = processedDocCanvas.width;
  target.height = processedDocCanvas.height;
  const ctx = target.getContext('2d')!;
  if (!state.showCropHandles) {
    ctx.drawImage(processedDocCanvas, 0, 0);
    return;
  }
  // When adjusting corner crop handles, draw unwarped source so corners align accurately
  target.width = rawDocCanvas.width;
  target.height = rawDocCanvas.height;
  ctx.drawImage(rawDocCanvas, 0, 0);
  const w = target.width;
  const h = target.height;
  const pts = [state.quad.tl, state.quad.tr, state.quad.br, state.quad.bl].map((p) => ({
    x: p.x * w,
    y: p.y * h
  }));
  ctx.strokeStyle = '#14b8a6';
  ctx.lineWidth = Math.max(4, w / 160);
  ctx.beginPath();
  ctx.moveTo(pts[0].x, pts[0].y);
  ctx.lineTo(pts[1].x, pts[1].y);
  ctx.lineTo(pts[2].x, pts[2].y);
  ctx.lineTo(pts[3].x, pts[3].y);
  ctx.closePath();
  ctx.stroke();

  const r = Math.max(14, w / 42);
  for (const pt of pts) {
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(pt.x, pt.y, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#0f766e';
    ctx.lineWidth = 4;
    ctx.stroke();
  }
}

function canvasToLoadedImage(file: File): Promise<HTMLCanvasElement> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        const scale = Math.min(1, 1400 / Math.max(img.width, img.height));
        const c = document.createElement('canvas');
        c.width = Math.max(1, Math.round(img.width * scale));
        c.height = Math.max(1, Math.round(img.height * scale));
        c.getContext('2d')!.drawImage(img, 0, 0, c.width, c.height);
        resolve(c);
      };
      img.onerror = () => reject(new Error('Invalid image'));
      img.src = String(reader.result);
    };
    reader.onerror = () => reject(new Error('File read failed'));
    reader.readAsDataURL(file);
  });
}

function dataUrlToCanvas(dataUrl: string): Promise<HTMLCanvasElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => {
      const scale = Math.min(1, 1400 / Math.max(img.width, img.height));
      const c = document.createElement('canvas');
      c.width = Math.max(1, Math.round(img.width * scale));
      c.height = Math.max(1, Math.round(img.height * scale));
      c.getContext('2d')!.drawImage(img, 0, 0, c.width, c.height);
      resolve(c);
    };
    img.onerror = () => reject(new Error('Invalid image URL'));
    img.src = dataUrl;
  });
}

function loadSampleDoc(sampleId: SampleDocId): void {
  state.sampleId = sampleId;
  state.quad = cloneQuad(DEFAULT_QUAD);
  state.rotationDeg = 0;
  rawDocCanvas = renderDemoSampleCanvas(sampleId);
  ocrText = getSampleFallbackOcrText(sampleId);
  recomputeProcessedDoc();
  persist();
  renderApp();
}

async function runCameraCapture(): Promise<void> {
  const res = await launchNativeCameraScan();
  if (!res.supported) {
    const input = document.querySelector<HTMLInputElement>('#file-scan-input');
    input?.click();
    return;
  }
  if (res.cancelled || res.pages.length === 0) return;

  rawDocCanvas = await dataUrlToCanvas(res.pages[0]);
  state.quad = { tl: { x: 0, y: 0 }, tr: { x: 1, y: 0 }, br: { x: 1, y: 1 }, bl: { x: 0, y: 1 } };
  state.rotationDeg = 0;
  recomputeProcessedDoc();
  if (res.pages.length > 1) {
    const nextPages: string[] = [];
    for (const pUrl of res.pages.slice(0, 12)) {
      const pgC = await dataUrlToCanvas(pUrl);
      const filt = applyScanFilter(pgC, state.filter, state.contrast, state.whiten);
      nextPages.push(filt.toDataURL('image/jpeg', 0.88));
    }
    state.batchPages = nextPages;
  }
  const ocrRes = await runNativeVisionOcr(processedDocCanvas.toDataURL('image/jpeg', 0.88));
  if (ocrRes.text) ocrText = ocrRes.text;
  persist();
  renderApp();
}

function addCurrentPageToBatch(): void {
  recomputeProcessedDoc();
  const dataUrl = processedDocCanvas.toDataURL('image/jpeg', 0.88);
  state.batchPages.push(dataUrl);
  persist();
  showToast(`${t().toasts.batchAdded} (${state.batchPages.length})`);
  renderApp();
}

async function exportSingleFreePdf(): Promise<void> {
  recomputeProcessedDoc();
  const jpg = processedDocCanvas.toDataURL('image/jpeg', 0.9);
  const pdfBytes = encodeImagesToPdfBytes(
    [{ jpegDataUrl: jpg, widthPx: processedDocCanvas.width, heightPx: processedDocCanvas.height }],
    state.paperFormat,
    false
  );
  await exportDataUrlFile(pdfBytesToDataUrl(pdfBytes), 'CleanScan_Document.pdf');
  state.exportsCount += 1;
  persist();
  showToast(t().toasts.freePdfReady);
}

async function exportSingleFreeJpg(): Promise<void> {
  recomputeProcessedDoc();
  const jpg = processedDocCanvas.toDataURL('image/jpeg', 0.92);
  const savedToPhotos = await exportImageOrSavePhotos(jpg, 'CleanScan_Scan.jpg');
  state.exportsCount += 1;
  persist();
  showToast(savedToPhotos ? t().toasts.photoSaved : t().toasts.freeJpgReady);
}

async function exportBatchProPdf(): Promise<void> {
  if (!state.isPro) {
    openProModal();
    return;
  }
  recomputeProcessedDoc();
  const pagesData =
    state.batchPages.length >= 2
      ? state.batchPages
      : [processedDocCanvas.toDataURL('image/jpeg', 0.9), processedDocCanvas.toDataURL('image/jpeg', 0.9)];
  const pages = await Promise.all(
    pagesData.map(async (url) => {
      const c = await dataUrlToCanvas(url);
      return { jpegDataUrl: url, widthPx: c.width, heightPx: c.height };
    })
  );
  const pdfBytes = encodeImagesToPdfBytes(pages, state.paperFormat, false);
  await exportDataUrlFile(pdfBytesToDataUrl(pdfBytes), `CleanScan_Batch_${pages.length}p.pdf`);
  state.exportsCount += 1;
  persist();
  showToast(t().toasts.proPdfReady);
}

function buildIdSheet(hiRes: boolean): HTMLCanvasElement {
  return composeTwoSidedIdSheet(
    frontCardCanvas,
    backCardCanvas,
    state.cardPresetId,
    state.paperFormat,
    state.lang,
    state.watermarkOn,
    state.watermarkText,
    state.watermarkOpacity,
    state.watermarkColor,
    hiRes
  );
}

async function exportIdSheetPdf(): Promise<void> {
  if (!state.isPro) {
    openProModal();
    return;
  }
  const hi = buildIdSheet(true);
  const jpg = hi.toDataURL('image/jpeg', 0.92);
  const pdfBytes = encodeImagesToPdfBytes(
    [{ jpegDataUrl: jpg, widthPx: hi.width, heightPx: hi.height }],
    state.paperFormat,
    true
  );
  await exportDataUrlFile(pdfBytesToDataUrl(pdfBytes), `CleanScan_ID_1to1_${state.paperFormat.toUpperCase()}.pdf`);
  state.exportsCount += 1;
  persist();
  showToast(t().toasts.proPdfReady);
}

async function exportIdSheetJpg(): Promise<void> {
  if (!state.isPro) {
    openProModal();
    return;
  }
  const hi = buildIdSheet(true);
  const jpg = hi.toDataURL('image/jpeg', 0.92);
  const saved = await exportImageOrSavePhotos(jpg, 'CleanScan_ID_Sheet.jpg');
  state.exportsCount += 1;
  persist();
  showToast(saved ? t().toasts.photoSaved : t().toasts.freeJpgReady);
}

async function runOcrNow(): Promise<void> {
  if (ocrBusy) return;
  ocrBusy = true;
  renderApp();
  try {
    recomputeProcessedDoc();
    const res = await runNativeVisionOcr(processedDocCanvas.toDataURL('image/jpeg', 0.9));
    if (res.text) {
      ocrText = res.text;
    } else if (!ocrText.trim()) {
      ocrText = getSampleFallbackOcrText(state.sampleId);
    }
    showToast(t().toasts.ocrComplete);
  } finally {
    ocrBusy = false;
    renderApp();
  }
}

async function copyOcrFullText(): Promise<void> {
  if (!state.isPro) {
    openProModal();
    return;
  }
  try {
    await navigator.clipboard.writeText(ocrText);
  } catch {
    const ta = document.querySelector<HTMLTextAreaElement>('#ocr-textarea');
    ta?.select();
  }
  showToast(t().toasts.copiedOk);
}

async function exportOcrCsv(): Promise<void> {
  if (!state.isPro) {
    openProModal();
    return;
  }
  const csv = ocrLinesToCsv(ocrText);
  await exportDataUrlFile(utf8TextToDataUrl(csv, 'text/csv;charset=utf-8'), 'CleanScan_Table.csv');
  state.exportsCount += 1;
  persist();
  showToast(t().toasts.csvReady);
}

async function exportOcrTxt(): Promise<void> {
  if (!state.isPro) {
    openProModal();
    return;
  }
  await exportDataUrlFile(utf8TextToDataUrl(ocrText, 'text/plain;charset=utf-8'), 'CleanScan_Text.txt');
  state.exportsCount += 1;
  persist();
  showToast(t().toasts.txtReady);
}

function drawDemoSignatureStroke(): void {
  if (!sigPadCanvas) return;
  const ctx = sigPadCanvas.getContext('2d')!;
  ctx.clearRect(0, 0, sigPadCanvas.width, sigPadCanvas.height);
  ctx.strokeStyle = state.sigInkColor;
  ctx.lineWidth = 4.2;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.beginPath();
  ctx.moveTo(42, 86);
  ctx.bezierCurveTo(75, 24, 108, 108, 146, 54);
  ctx.bezierCurveTo(175, 18, 198, 96, 244, 62);
  ctx.bezierCurveTo(278, 42, 316, 76, 355, 58);
  ctx.stroke();
  sigHasStroke = true;
  refreshSignedDocPreview();
}

function refreshSignedDocPreview(): void {
  const target = document.querySelector<HTMLCanvasElement>('#sign-doc-preview');
  if (!target) return;
  recomputeProcessedDoc();
  const out =
    sigHasStroke && sigPadCanvas
      ? compositeSignatureOnDocument(
          processedDocCanvas,
          sigPadCanvas,
          state.sigX,
          state.sigY,
          state.sigScale,
          state.sigIncludeDate,
          state.sigInkColor
        )
      : processedDocCanvas;
  target.width = out.width;
  target.height = out.height;
  target.getContext('2d')!.drawImage(out, 0, 0);
}

async function exportSignedPdf(): Promise<void> {
  if (!state.isPro) {
    openProModal();
    return;
  }
  if (!sigHasStroke && sigPadCanvas) {
    drawDemoSignatureStroke();
  }
  recomputeProcessedDoc();
  const out =
    sigHasStroke && sigPadCanvas
      ? compositeSignatureOnDocument(
          processedDocCanvas,
          sigPadCanvas,
          state.sigX,
          state.sigY,
          state.sigScale,
          state.sigIncludeDate,
          state.sigInkColor
        )
      : processedDocCanvas;
  const pdfBytes = encodeImagesToPdfBytes(
    [{ jpegDataUrl: out.toDataURL('image/jpeg', 0.92), widthPx: out.width, heightPx: out.height }],
    state.paperFormat,
    false
  );
  await exportDataUrlFile(pdfBytesToDataUrl(pdfBytes), 'CleanScan_Signed.pdf');
  state.exportsCount += 1;
  persist();
  showToast(t().toasts.proPdfReady);
}

function saveCurrentToVault(): void {
  if (!state.isPro && state.savedDocs.length >= 1) {
    openProModal();
    return;
  }
  recomputeProcessedDoc();
  const firstLine = (ocrText.split(/\r?\n/)[0] || 'Scanned Document').slice(0, 32);
  const thumb = document.createElement('canvas');
  thumb.width = 240;
  thumb.height = Math.round(240 * (processedDocCanvas.height / Math.max(1, processedDocCanvas.width)));
  thumb.getContext('2d')!.drawImage(processedDocCanvas, 0, 0, thumb.width, thumb.height);
  state.savedDocs.unshift({
    id: `doc_${Date.now()}`,
    title: firstLine,
    createdAt: new Date().toISOString().slice(0, 10),
    filter: state.filter,
    pageCount: Math.max(1, state.batchPages.length),
    previewDataUrl: thumb.toDataURL('image/jpeg', 0.72),
    ocrText
  });
  persist();
  showToast(t().toasts.savedToVault);
  renderApp();
}

function bindScanCanvasHandles(canvas: HTMLCanvasElement): void {
  const getNormPt = (ev: PointerEvent) => {
    const rect = canvas.getBoundingClientRect();
    return {
      x: Math.max(0.02, Math.min(0.98, (ev.clientX - rect.left) / Math.max(1, rect.width))),
      y: Math.max(0.02, Math.min(0.98, (ev.clientY - rect.top) / Math.max(1, rect.height)))
    };
  };
  canvas.addEventListener('pointerdown', (ev) => {
    if (!state.showCropHandles) return;
    const p = getNormPt(ev);
    const keys: Array<'tl' | 'tr' | 'br' | 'bl'> = ['tl', 'tr', 'br', 'bl'];
    let best: 'tl' | 'tr' | 'br' | 'bl' = 'tl';
    let bestDist = Infinity;
    for (const k of keys) {
      const q = state.quad[k];
      const d = Math.hypot(q.x - p.x, q.y - p.y);
      if (d < bestDist) {
        bestDist = d;
        best = k;
      }
    }
    draggingHandle = best;
    canvas.setPointerCapture(ev.pointerId);
  });
  canvas.addEventListener('pointermove', (ev) => {
    if (!draggingHandle || !state.showCropHandles) return;
    state.quad[draggingHandle] = getNormPt(ev);
    drawPreviewWithHandles(canvas);
  });
  canvas.addEventListener('pointerup', () => {
    if (!draggingHandle) return;
    draggingHandle = null;
    recomputeProcessedDoc();
    persist();
  });
}

function bindSignaturePad(pad: HTMLCanvasElement): void {
  const prevImg = sigPadCanvas;
  pad.width = 400;
  pad.height = 136;
  const ctx = pad.getContext('2d')!;
  if (prevImg && sigHasStroke) {
    ctx.drawImage(prevImg, 0, 0, pad.width, pad.height);
  }
  sigPadCanvas = pad;

  let drawing = false;
  const ptOf = (ev: PointerEvent) => {
    const r = pad.getBoundingClientRect();
    return {
      x: ((ev.clientX - r.left) / Math.max(1, r.width)) * pad.width,
      y: ((ev.clientY - r.top) / Math.max(1, r.height)) * pad.height
    };
  };
  pad.addEventListener('pointerdown', (ev) => {
    drawing = true;
    sigHasStroke = true;
    pad.setPointerCapture(ev.pointerId);
    const p = ptOf(ev);
    ctx.strokeStyle = state.sigInkColor;
    ctx.lineWidth = 4;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo(p.x, p.y);
  });
  pad.addEventListener('pointermove', (ev) => {
    if (!drawing) return;
    const p = ptOf(ev);
    ctx.lineTo(p.x, p.y);
    ctx.stroke();
  });
  pad.addEventListener('pointerup', () => {
    if (!drawing) return;
    drawing = false;
    refreshSignedDocPreview();
  });
}

function renderModal(): void {
  const existing = document.querySelector('#modal-root');
  if (existing) existing.remove();
  if (!modalOpen) return;

  const d = t().paywall;
  const wrap = document.createElement('div');
  wrap.id = 'modal-root';
  wrap.className = 'modal-backdrop';
  wrap.innerHTML = `
    <div class="sheet-panel" role="dialog" aria-modal="true">
      <div class="card-hdr">
        <div>
          <h2 class="card-title">${d.title}</h2>
          <p class="card-sub">${d.subtitle}</p>
        </div>
      </div>
      <div class="vs-pill">${d.vsBadge}</div>
      <ul class="pro-feat-list">
        ${d.features.map((f) => `<li>${f}</li>`).join('')}
      </ul>
      ${modalStatusMsg ? `<p class="card-sub" style="color:#b45309;margin-bottom:8px;font-weight:700">${modalStatusMsg}</p>` : ''}
      <button id="btn-buy-pro" class="btn btn-primary btn-block" style="padding:12px;font-size:14px;margin-bottom:8px">
        ${d.btnBuy.replace('$1.99', proPriceLabel)}
      </button>
      <div class="btn-grid-2" style="margin-bottom:0">
        <button id="btn-restore-pro" class="btn">${d.btnRestore}</button>
        <button id="btn-close-modal" class="btn">${d.btnClose}</button>
      </div>
    </div>
  `;
  document.body.appendChild(wrap);

  wrap.querySelector('#btn-close-modal')?.addEventListener('click', closeProModal);
  wrap.addEventListener('click', (ev) => {
    if (ev.target === wrap) closeProModal();
  });
  wrap.querySelector('#btn-buy-pro')?.addEventListener('click', async () => {
    modalStatusMsg = d.purchasing;
    const btn = wrap.querySelector<HTMLButtonElement>('#btn-buy-pro');
    if (btn) btn.textContent = d.purchasing;
    const res = await buyPro();
    if (res.status === 'purchased') {
      state.isPro = true;
      persist();
      closeProModal();
      renderApp();
      showToast(d.unlockedToast);
    } else if (res.status === 'cancelled') {
      modalStatusMsg = '';
      renderModal();
    } else {
      modalStatusMsg = res.error || d.unavailableToast;
      renderModal();
    }
  });
  wrap.querySelector('#btn-restore-pro')?.addEventListener('click', async () => {
    modalStatusMsg = d.restoring;
    renderModal();
    const res = await restorePro();
    if (res.restored) {
      state.isPro = true;
      persist();
      closeProModal();
      renderApp();
      showToast(d.restoredOk);
    } else {
      modalStatusMsg = res.error || d.restoredNone;
      renderModal();
    }
  });
}

function renderApp(): void {
  const dict = t();
  const root = document.querySelector<HTMLDivElement>('#app')!;
  const activeTab = state.activeTab;

  let bodyHtml = '';
  if (activeTab === 'scan') {
    const filterKeys: ScanFilter[] = ['magic', 'bw', 'gray', 'orig'];
    bodyHtml = `
      <div class="privacy-banner">${dict.scan.privacyPill}</div>
      <div class="card">
        <div class="card-hdr">
          <div>
            <h2 class="card-title">${dict.scan.title}</h2>
            <p class="card-sub">${dict.scan.subtitle}</p>
          </div>
        </div>
        <div class="sample-row">
          <button class="chip-btn ${state.sampleId === 'contract' ? 'active' : ''}" data-sample="contract">${dict.scan.sampleContract}</button>
          <button class="chip-btn ${state.sampleId === 'receipt' ? 'active' : ''}" data-sample="receipt">${dict.scan.sampleReceipt}</button>
          <button class="chip-btn ${state.sampleId === 'certificate' ? 'active' : ''}" data-sample="certificate">${dict.scan.sampleSummary}</button>
        </div>
        <div class="canvas-stage">
          <canvas id="scan-canvas"></canvas>
        </div>
        <div class="btn-grid-2">
          <button id="btn-camera-scan" class="btn btn-primary">${dict.scan.btnCamera}</button>
          <button id="btn-pick-library" class="btn">${dict.scan.btnLibrary}</button>
        </div>
        <div class="btn-grid-4">
          <button id="btn-rotate" class="btn">${dict.scan.btnRotate}</button>
          <button id="btn-crop-handles" class="btn ${state.showCropHandles ? 'btn-dark' : ''}">${dict.scan.btnHandles}</button>
          <button id="btn-add-batch" class="btn">${dict.scan.btnAddBatch}</button>
          <button id="btn-save-vault" class="btn">${dict.scan.btnSaveVault}</button>
        </div>
        <div class="batch-bar">
          <span><strong>${dict.scan.batchCount}:</strong> ${state.batchPages.length} p</span>
          <div style="display:flex;gap:6px">
            <button id="btn-clear-batch" class="chip-btn">${dict.scan.btnClearBatch}</button>
          </div>
        </div>
        <div class="field-k" style="margin:6px 0">${dict.scan.filterLabel}</div>
        <div class="btn-grid-4">
          ${filterKeys
            .map(
              (fk) =>
                `<button class="chip-btn ${state.filter === fk ? 'active' : ''}" data-filter="${fk}">${dict.scan.filters[fk]}</button>`
            )
            .join('')}
        </div>
        <div class="slider-row">
          <span>${dict.scan.contrast}</span>
          <input id="slider-contrast" type="range" min="-25" max="45" value="${state.contrast}" />
          <span>${state.contrast}</span>
        </div>
        <div class="slider-row">
          <span>${dict.scan.whiten}</span>
          <input id="slider-whiten" type="range" min="0" max="100" value="${state.whiten}" />
          <span>${state.whiten}%</span>
        </div>
        <div style="display:flex;flex-direction:column;gap:8px;margin-top:10px">
          <button id="btn-export-free-pdf" class="btn btn-primary btn-block">${dict.scan.btnExportFreePdf}</button>
          <div class="btn-grid-2" style="margin-bottom:0">
            <button id="btn-export-free-jpg" class="btn">${dict.scan.btnExportFreeJpg}</button>
            <button id="btn-export-batch-pdf" class="btn btn-gold">✨ ${dict.scan.btnExportBatchPdf}</button>
          </div>
        </div>
      </div>
      <input id="file-scan-input" type="file" accept="image/*" style="display:none" />
    `;
  } else if (activeTab === 'idcard') {
    bodyHtml = `
      <div class="card">
        <div class="card-hdr">
          <div>
            <h2 class="card-title">${dict.idcard.title}</h2>
            <p class="card-sub">${dict.idcard.subtitle}</p>
          </div>
        </div>
        <div class="canvas-stage">
          <canvas id="idcard-preview"></canvas>
        </div>
        <div class="btn-grid-3" style="display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:6px;margin-bottom:10px">
          <button id="btn-pick-front" class="btn btn-primary">${dict.idcard.btnPickFront}</button>
          <button id="btn-pick-back" class="btn btn-primary">${dict.idcard.btnPickBack}</button>
          <button id="btn-demo-cards" class="btn">${dict.idcard.btnDemoPair}</button>
        </div>
        <div class="field-k" style="margin-bottom:6px">${dict.idcard.presetLabel}</div>
        <div class="preset-scroll">
          ${CARD_PRESETS.map(
            (pr) => `
            <button class="preset-card ${state.cardPresetId === pr.id ? 'active' : ''}" data-card-preset="${pr.id}">
              <div class="preset-name">${presetName(pr, state.lang)}</div>
              <div class="preset-mm">${pr.widthMm} × ${pr.heightMm} mm</div>
            </button>
          `
          ).join('')}
        </div>
        <div class="field-k" style="margin-bottom:6px">${dict.idcard.paperLabel}</div>
        <div class="sample-row">
          ${PAPER_FORMATS.map(
            (pp) =>
              `<button class="chip-btn ${state.paperFormat === pp.id ? 'active' : ''}" data-paper="${pp.id}">${
                state.lang === 'zh-Hans' ? pp.labelZhHans : state.lang === 'zh-Hant' ? pp.labelZhHant : pp.labelEn
              }</button>`
          ).join('')}
        </div>
        <div style="display:flex;align-items:center;justify-content:space-between;margin:8px 0">
          <label style="font-size:13px;font-weight:700;display:flex;align-items:center;gap:6px">
            <input id="toggle-watermark" type="checkbox" ${state.watermarkOn ? 'checked' : ''} />
            ${dict.idcard.watermarkToggle}
          </label>
          <div class="color-dots">
            ${['#dc2626', '#1d4ed8', '#334155']
              .map(
                (col) =>
                  `<button class="color-dot ${state.watermarkColor === col ? 'active' : ''}" data-wm-color="${col}" style="background:${col}" aria-label="${col}"></button>`
              )
              .join('')}
          </div>
        </div>
        <div class="field-k" style="margin-bottom:4px">${dict.idcard.watermarkTextLabel}</div>
        <input id="input-watermark-text" class="text-input" value="${state.watermarkText.replace(/"/g, '&quot;')}" />
        <div class="slider-row">
          <span>${dict.idcard.watermarkOpacity}</span>
          <input id="slider-wm-opacity" type="range" min="10" max="60" value="${state.watermarkOpacity}" />
          <span>${state.watermarkOpacity}%</span>
        </div>
        <div class="btn-grid-2" style="margin-top:10px;margin-bottom:0">
          <button id="btn-export-id-pdf" class="btn btn-gold">✨ ${dict.idcard.btnExportIdPdf}</button>
          <button id="btn-export-id-jpg" class="btn btn-gold">✨ ${dict.idcard.btnExportIdJpg}</button>
        </div>
      </div>
      <input id="file-card-input" type="file" accept="image/*" style="display:none" />
    `;
  } else if (activeTab === 'ocr') {
    const fields = parseSmartOcrFields(ocrText);
    bodyHtml = `
      <div class="card">
        <div class="card-hdr">
          <div>
            <h2 class="card-title">${dict.ocr.title}</h2>
            <p class="card-sub">${dict.ocr.subtitle}</p>
          </div>
        </div>
        <button id="btn-run-ocr" class="btn btn-primary btn-block" style="margin-bottom:10px">
          ${ocrBusy ? dict.ocr.runningOcr : dict.ocr.btnRunOcr}
        </button>
        <div class="field-k">${dict.ocr.fieldsTitle}</div>
        <div class="fields-grid">
          <div class="field-tile">
            <div class="field-k">${dict.ocr.fieldDate}</div>
            <div id="ocr-date" class="field-v">${fields.date || '—'}</div>
          </div>
          <div class="field-tile">
            <div class="field-k">${dict.ocr.fieldTotal}</div>
            <div id="ocr-total" class="field-v">${fields.total || '—'}</div>
          </div>
          <div class="field-tile">
            <div class="field-k">${dict.ocr.fieldTax}</div>
            <div id="ocr-tax" class="field-v">${fields.tax || '—'}</div>
          </div>
          <div class="field-tile">
            <div class="field-k">${dict.ocr.fieldRef}</div>
            <div id="ocr-ref" class="field-v">${fields.reference || '—'}</div>
          </div>
        </div>
        <div class="field-k" style="margin-bottom:4px">${dict.ocr.textAreaLabel}</div>
        <textarea id="ocr-textarea" class="ocr-box">${ocrText.replace(/</g, '&lt;')}</textarea>
        <div style="display:flex;flex-direction:column;gap:8px;margin-top:10px">
          <button id="btn-ocr-copy" class="btn btn-gold btn-block">✨ ${dict.ocr.btnCopyText}</button>
          <div class="btn-grid-2" style="margin-bottom:0">
            <button id="btn-ocr-csv" class="btn btn-gold">✨ ${dict.ocr.btnExportCsv}</button>
            <button id="btn-ocr-txt" class="btn btn-gold">✨ ${dict.ocr.btnExportTxt}</button>
          </div>
        </div>
      </div>
    `;
  } else {
    bodyHtml = `
      <div class="card">
        <div class="card-hdr">
          <div>
            <h2 class="card-title">${dict.sign.title}</h2>
            <p class="card-sub">${dict.sign.subtitle}</p>
          </div>
        </div>
        <div class="canvas-stage" style="min-height:190px">
          <canvas id="sign-doc-preview" style="max-height:280px"></canvas>
        </div>
        <div class="field-k" style="margin-bottom:4px">${dict.sign.padLabel}</div>
        <div class="sig-pad-wrap">
          <canvas id="sig-pad"></canvas>
        </div>
        <div class="btn-grid-2">
          <button id="btn-demo-sig" class="btn">${dict.sign.btnDemoSig}</button>
          <button id="btn-clear-sig" class="btn">${dict.sign.btnClearSig}</button>
        </div>
        <div style="display:flex;align-items:center;justify-content:space-between;margin:8px 0">
          <label style="font-size:12px;font-weight:700;display:flex;align-items:center;gap:6px">
            <input id="toggle-sig-date" type="checkbox" ${state.sigIncludeDate ? 'checked' : ''} />
            ${dict.sign.dateToggle}
          </label>
          <div class="color-dots">
            ${['#0f172a', '#1d4ed8', '#b91c1c']
              .map(
                (col) =>
                  `<button class="color-dot ${state.sigInkColor === col ? 'active' : ''}" data-ink="${col}" style="background:${col}" aria-label="${col}"></button>`
              )
              .join('')}
          </div>
        </div>
        <div class="slider-row">
          <span>${dict.sign.posX}</span>
          <input id="slider-sig-x" type="range" min="15" max="85" value="${Math.round(state.sigX * 100)}" />
          <span>${Math.round(state.sigX * 100)}%</span>
        </div>
        <div class="slider-row">
          <span>${dict.sign.posY}</span>
          <input id="slider-sig-y" type="range" min="15" max="90" value="${Math.round(state.sigY * 100)}" />
          <span>${Math.round(state.sigY * 100)}%</span>
        </div>
        <div class="slider-row">
          <span>${dict.sign.sigSize}</span>
          <input id="slider-sig-scale" type="range" min="16" max="50" value="${Math.round(state.sigScale * 100)}" />
          <span>${Math.round(state.sigScale * 100)}%</span>
        </div>
        <button id="btn-export-signed-pdf" class="btn btn-gold btn-block" style="margin-top:8px">
          ✨ ${dict.sign.btnExportSignedPdf}
        </button>
      </div>
      <div class="card">
        <div class="card-hdr">
          <div>
            <h3 class="card-title">${dict.sign.vaultTitle}</h3>
            <p class="card-sub">${state.isPro ? dict.sign.vaultUnlimited : dict.sign.vaultLimitFree}</p>
          </div>
          <button id="btn-vault-save-tab" class="btn btn-primary">${dict.sign.vaultSaveCurrent}</button>
        </div>
        <div class="vault-list">
          ${
            state.savedDocs.length === 0
              ? `<p class="card-sub">${dict.sign.vaultEmpty}</p>`
              : state.savedDocs
                  .map(
                    (docItem) => `
                  <div class="vault-row">
                    <div class="vault-meta">
                      <div class="vault-title">${docItem.title}</div>
                      <div class="vault-sub">${docItem.createdAt} · ${docItem.pageCount}p · ${docItem.filter.toUpperCase()}</div>
                    </div>
                    <div class="vault-actions">
                      <button class="chip-btn vault-open-btn" data-doc-id="${docItem.id}">${dict.sign.vaultLoad}</button>
                      <button class="chip-btn vault-del-btn" data-doc-id="${docItem.id}">${dict.sign.vaultDelete}</button>
                    </div>
                  </div>
                `
                  )
                  .join('')
          }
        </div>
      </div>
    `;
  }

  root.innerHTML = `
    <div class="app-shell">
      <header class="topbar">
        <div class="brand-wrap">
          <h1 class="brand-title"><span class="brand-dot"></span>${dict.appName}</h1>
          <p class="brand-sub">${dict.brandTag}</p>
        </div>
        <div class="header-actions">
          <button id="btn-lang" class="pill-btn">${dict.langBtn}</button>
          <button id="btn-open-pro" class="pro-pill ${state.isPro ? 'unlocked' : ''}">
            ${state.isPro ? dict.proBadgeUnlocked : dict.proBadgeFree}
          </button>
        </div>
      </header>
      <nav class="tabbar">
        <button id="tab-scan" class="tab-btn ${activeTab === 'scan' ? 'active' : ''}">${dict.tabs.scan}</button>
        <button id="tab-idcard" class="tab-btn ${activeTab === 'idcard' ? 'active' : ''}">${dict.tabs.idcard}</button>
        <button id="tab-ocr" class="tab-btn ${activeTab === 'ocr' ? 'active' : ''}">${dict.tabs.ocr}</button>
        <button id="tab-sign" class="tab-btn ${activeTab === 'sign' ? 'active' : ''}">${dict.tabs.sign}</button>
      </nav>
      <main class="main-area">${bodyHtml}</main>
    </div>
  `;

  // Header & Tabs
  root.querySelector('#btn-lang')?.addEventListener('click', cycleLang);
  root.querySelector('#btn-open-pro')?.addEventListener('click', () => {
    if (!state.isPro) openProModal();
    else showToast(dict.paywall.unlockedToast);
  });
  (['scan', 'idcard', 'ocr', 'sign'] as TabId[]).forEach((tid) => {
    root.querySelector(`#tab-${tid}`)?.addEventListener('click', () => {
      state.activeTab = tid;
      persist();
      renderApp();
    });
  });

  if (activeTab === 'scan') {
    const scanCanvas = root.querySelector<HTMLCanvasElement>('#scan-canvas')!;
    drawPreviewWithHandles(scanCanvas);
    bindScanCanvasHandles(scanCanvas);

    root.querySelectorAll<HTMLButtonElement>('[data-sample]').forEach((btn) => {
      btn.addEventListener('click', () => loadSampleDoc(btn.dataset.sample as SampleDocId));
    });
    root.querySelector('#btn-camera-scan')?.addEventListener('click', () => void runCameraCapture());
    root.querySelector('#btn-pick-library')?.addEventListener('click', () => {
      root.querySelector<HTMLInputElement>('#file-scan-input')?.click();
    });
    root.querySelector<HTMLInputElement>('#file-scan-input')?.addEventListener('change', async (ev) => {
      const file = (ev.target as HTMLInputElement).files?.[0];
      if (!file) return;
      rawDocCanvas = await canvasToLoadedImage(file);
      state.rotationDeg = 0;
      const detected = await detectNativeDocQuad(rawDocCanvas.toDataURL('image/jpeg', 0.85));
      state.quad = detected ? cloneQuad(detected) : cloneQuad(DEFAULT_QUAD);
      recomputeProcessedDoc();
      const res = await runNativeVisionOcr(processedDocCanvas.toDataURL('image/jpeg', 0.88));
      if (res.text) ocrText = res.text;
      persist();
      renderApp();
    });
    root.querySelector('#btn-rotate')?.addEventListener('click', () => {
      state.rotationDeg = ((state.rotationDeg + 90) % 360) as 0 | 90 | 180 | 270;
      recomputeProcessedDoc();
      persist();
      drawPreviewWithHandles(scanCanvas);
    });
    root.querySelector('#btn-crop-handles')?.addEventListener('click', () => {
      state.showCropHandles = !state.showCropHandles;
      if (!state.showCropHandles) recomputeProcessedDoc();
      persist();
      renderApp();
    });
    root.querySelector('#btn-add-batch')?.addEventListener('click', addCurrentPageToBatch);
    root.querySelector('#btn-clear-batch')?.addEventListener('click', () => {
      state.batchPages = [];
      persist();
      showToast(dict.toasts.batchCleared);
      renderApp();
    });
    root.querySelector('#btn-save-vault')?.addEventListener('click', saveCurrentToVault);
    root.querySelectorAll<HTMLButtonElement>('[data-filter]').forEach((btn) => {
      btn.addEventListener('click', () => {
        state.filter = btn.dataset.filter as ScanFilter;
        state.showCropHandles = false;
        recomputeProcessedDoc();
        persist();
        renderApp();
      });
    });
    root.querySelector<HTMLInputElement>('#slider-contrast')?.addEventListener('input', (ev) => {
      state.contrast = Number((ev.target as HTMLInputElement).value);
      recomputeProcessedDoc();
      drawPreviewWithHandles(scanCanvas);
    });
    root.querySelector<HTMLInputElement>('#slider-contrast')?.addEventListener('change', persist);
    root.querySelector<HTMLInputElement>('#slider-whiten')?.addEventListener('input', (ev) => {
      state.whiten = Number((ev.target as HTMLInputElement).value);
      recomputeProcessedDoc();
      drawPreviewWithHandles(scanCanvas);
    });
    root.querySelector<HTMLInputElement>('#slider-whiten')?.addEventListener('change', persist);
    root.querySelector('#btn-export-free-pdf')?.addEventListener('click', () => void exportSingleFreePdf());
    root.querySelector('#btn-export-free-jpg')?.addEventListener('click', () => void exportSingleFreeJpg());
    root.querySelector('#btn-export-batch-pdf')?.addEventListener('click', () => void exportBatchProPdf());
  } else if (activeTab === 'idcard') {
    const idCanvas = root.querySelector<HTMLCanvasElement>('#idcard-preview')!;
    const refreshSheet = () => {
      idSheetCanvas = buildIdSheet(false);
      idCanvas.width = idSheetCanvas.width;
      idCanvas.height = idSheetCanvas.height;
      idCanvas.getContext('2d')!.drawImage(idSheetCanvas, 0, 0);
    };
    refreshSheet();

    root.querySelector('#btn-pick-front')?.addEventListener('click', () => {
      pendingCardSide = 'front';
      root.querySelector<HTMLInputElement>('#file-card-input')?.click();
    });
    root.querySelector('#btn-pick-back')?.addEventListener('click', () => {
      pendingCardSide = 'back';
      root.querySelector<HTMLInputElement>('#file-card-input')?.click();
    });
    root.querySelector('#btn-demo-cards')?.addEventListener('click', () => {
      frontCardCanvas = renderDemoIdCardSide('front');
      backCardCanvas = renderDemoIdCardSide('back');
      refreshSheet();
    });
    root.querySelector<HTMLInputElement>('#file-card-input')?.addEventListener('change', async (ev) => {
      const file = (ev.target as HTMLInputElement).files?.[0];
      if (!file) return;
      const loaded = await canvasToLoadedImage(file);
      const quad = await detectNativeDocQuad(loaded.toDataURL('image/jpeg', 0.85));
      const cleanCard = quad ? warpDocumentQuad(loaded, quad, 0) : loaded;
      if (pendingCardSide === 'front') frontCardCanvas = cleanCard;
      else backCardCanvas = cleanCard;
      refreshSheet();
    });
    root.querySelectorAll<HTMLButtonElement>('[data-card-preset]').forEach((btn) => {
      btn.addEventListener('click', () => {
        state.cardPresetId = btn.dataset.cardPreset || 'id1_card';
        persist();
        renderApp();
      });
    });
    root.querySelectorAll<HTMLButtonElement>('[data-paper]').forEach((btn) => {
      btn.addEventListener('click', () => {
        state.paperFormat = btn.dataset.paper as PaperFormatId;
        persist();
        renderApp();
      });
    });
    root.querySelector<HTMLInputElement>('#toggle-watermark')?.addEventListener('change', (ev) => {
      state.watermarkOn = (ev.target as HTMLInputElement).checked;
      persist();
      refreshSheet();
    });
    root.querySelectorAll<HTMLButtonElement>('[data-wm-color]').forEach((btn) => {
      btn.addEventListener('click', () => {
        state.watermarkColor = btn.dataset.wmColor || '#dc2626';
        persist();
        renderApp();
      });
    });
    root.querySelector<HTMLInputElement>('#input-watermark-text')?.addEventListener('input', (ev) => {
      state.watermarkText = (ev.target as HTMLInputElement).value;
      refreshSheet();
    });
    root.querySelector<HTMLInputElement>('#input-watermark-text')?.addEventListener('change', persist);
    root.querySelector<HTMLInputElement>('#slider-wm-opacity')?.addEventListener('input', (ev) => {
      state.watermarkOpacity = Number((ev.target as HTMLInputElement).value);
      refreshSheet();
    });
    root.querySelector<HTMLInputElement>('#slider-wm-opacity')?.addEventListener('change', persist);
    root.querySelector('#btn-export-id-pdf')?.addEventListener('click', () => void exportIdSheetPdf());
    root.querySelector('#btn-export-id-jpg')?.addEventListener('click', () => void exportIdSheetJpg());
  } else if (activeTab === 'ocr') {
    root.querySelector('#btn-run-ocr')?.addEventListener('click', () => void runOcrNow());
    root.querySelector<HTMLTextAreaElement>('#ocr-textarea')?.addEventListener('input', (ev) => {
      ocrText = (ev.target as HTMLTextAreaElement).value;
      const fields = parseSmartOcrFields(ocrText);
      const setTxt = (id: string, val: string) => {
        const el = root.querySelector(id);
        if (el) el.textContent = val || '—';
      };
      setTxt('#ocr-date', fields.date);
      setTxt('#ocr-total', fields.total);
      setTxt('#ocr-tax', fields.tax);
      setTxt('#ocr-ref', fields.reference);
    });
    root.querySelector('#btn-ocr-copy')?.addEventListener('click', () => void copyOcrFullText());
    root.querySelector('#btn-ocr-csv')?.addEventListener('click', () => void exportOcrCsv());
    root.querySelector('#btn-ocr-txt')?.addEventListener('click', () => void exportOcrTxt());
  } else {
    const pad = root.querySelector<HTMLCanvasElement>('#sig-pad')!;
    bindSignaturePad(pad);
    refreshSignedDocPreview();

    root.querySelector('#btn-demo-sig')?.addEventListener('click', drawDemoSignatureStroke);
    root.querySelector('#btn-clear-sig')?.addEventListener('click', () => {
      pad.getContext('2d')!.clearRect(0, 0, pad.width, pad.height);
      sigHasStroke = false;
      refreshSignedDocPreview();
    });
    root.querySelector<HTMLInputElement>('#toggle-sig-date')?.addEventListener('change', (ev) => {
      state.sigIncludeDate = (ev.target as HTMLInputElement).checked;
      persist();
      refreshSignedDocPreview();
    });
    root.querySelectorAll<HTMLButtonElement>('[data-ink]').forEach((btn) => {
      btn.addEventListener('click', () => {
        state.sigInkColor = btn.dataset.ink || '#0f172a';
        persist();
        renderApp();
      });
    });
    root.querySelector<HTMLInputElement>('#slider-sig-x')?.addEventListener('input', (ev) => {
      state.sigX = Number((ev.target as HTMLInputElement).value) / 100;
      refreshSignedDocPreview();
    });
    root.querySelector<HTMLInputElement>('#slider-sig-x')?.addEventListener('change', persist);
    root.querySelector<HTMLInputElement>('#slider-sig-y')?.addEventListener('input', (ev) => {
      state.sigY = Number((ev.target as HTMLInputElement).value) / 100;
      refreshSignedDocPreview();
    });
    root.querySelector<HTMLInputElement>('#slider-sig-y')?.addEventListener('change', persist);
    root.querySelector<HTMLInputElement>('#slider-sig-scale')?.addEventListener('input', (ev) => {
      state.sigScale = Number((ev.target as HTMLInputElement).value) / 100;
      refreshSignedDocPreview();
    });
    root.querySelector<HTMLInputElement>('#slider-sig-scale')?.addEventListener('change', persist);
    root.querySelector('#btn-export-signed-pdf')?.addEventListener('click', () => void exportSignedPdf());
    root.querySelector('#btn-vault-save-tab')?.addEventListener('click', saveCurrentToVault);

    root.querySelectorAll<HTMLButtonElement>('.vault-open-btn').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const docItem = state.savedDocs.find((d) => d.id === btn.dataset.docId);
        if (!docItem) return;
        state.filter = docItem.filter;
        ocrText = docItem.ocrText;
        rawDocCanvas = await dataUrlToCanvas(docItem.previewDataUrl);
        recomputeProcessedDoc();
        state.activeTab = 'scan';
        persist();
        renderApp();
        showToast(dict.toasts.loadedFromVault);
      });
    });
    root.querySelectorAll<HTMLButtonElement>('.vault-del-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        state.savedDocs = state.savedDocs.filter((d) => d.id !== btn.dataset.docId);
        persist();
        renderApp();
      });
    });
  }

  renderModal();
}

async function boot(): Promise<void> {
  state = await loadAppState();
  rawDocCanvas = renderDemoSampleCanvas(state.sampleId);
  ocrText = getSampleFallbackOcrText(state.sampleId);
  recomputeProcessedDoc();

  if (import.meta.env.VITE_QA_BUILD === '1' && typeof window !== 'undefined') {
    const params = new URLSearchParams(window.location.search);
    const qLang = params.get('lang');
    if (qLang === 'en' || qLang === 'zh-Hans' || qLang === 'zh-Hant') {
      state.lang = qLang;
      state.watermarkText = STRINGS[qLang].idcard.watermarkDefault;
    }
    if (params.get('pro') === '1') {
      state.isPro = true;
    }
    const shot = params.get('shot');
    if (shot === 'idcard') {
      state.activeTab = 'idcard';
    } else if (shot === 'ocr') {
      state.sampleId = 'receipt';
      rawDocCanvas = renderDemoSampleCanvas('receipt');
      ocrText = getSampleFallbackOcrText('receipt');
      recomputeProcessedDoc();
      state.activeTab = 'ocr';
    } else if (shot === 'sign') {
      state.activeTab = 'sign';
    } else if (shot === 'batch') {
      state.activeTab = 'scan';
      state.batchPages = ['data:image/jpeg;base64,a', 'data:image/jpeg;base64,b', 'data:image/jpeg;base64,c'];
    } else if (shot === 'pro') {
      modalOpen = true;
    }
  }

  if (isNativeIos()) {
    try {
      await StatusBar.setStyle({ style: Style.Dark });
    } catch {
      // Ignore StatusBar error
    }
    void App.addListener('appStateChange', async ({ isActive }) => {
      if (isActive) {
        const entitled = await checkProEntitlement();
        if (entitled && !state.isPro) {
          state.isPro = true;
          persist();
          renderApp();
        }
      }
    });
    const [prod, entitled] = await Promise.all([fetchProProduct(), checkProEntitlement()]);
    if (prod.displayPrice) proPriceLabel = prod.displayPrice;
    if (entitled) state.isPro = true;
    listenEntitlementUpdates((hasPro) => {
      if (state.isPro !== hasPro) {
        state.isPro = hasPro;
        persist();
        renderApp();
      }
    });
  }

  renderApp();
}

void boot();
