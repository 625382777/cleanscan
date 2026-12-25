import type { Lang } from './types.ts';

export interface Dictionary {
  appName: string;
  brandTag: string;
  langBtn: string;
  proBadgeFree: string;
  proBadgeUnlocked: string;
  tabs: {
    scan: string;
    idcard: string;
    ocr: string;
    sign: string;
  };
  scan: {
    title: string;
    subtitle: string;
    sampleContract: string;
    sampleReceipt: string;
    sampleSummary: string;
    btnCamera: string;
    btnLibrary: string;
    btnRotate: string;
    btnHandles: string;
    btnAddBatch: string;
    btnClearBatch: string;
    batchCount: string;
    filterLabel: string;
    filters: {
      magic: string;
      bw: string;
      gray: string;
      orig: string;
    };
    contrast: string;
    whiten: string;
    btnExportFreePdf: string;
    btnExportFreeJpg: string;
    btnExportBatchPdf: string;
    btnSaveVault: string;
    privacyPill: string;
  };
  idcard: {
    title: string;
    subtitle: string;
    presetLabel: string;
    paperLabel: string;
    frontSide: string;
    backSide: string;
    btnPickFront: string;
    btnPickBack: string;
    btnDemoPair: string;
    watermarkToggle: string;
    watermarkTextLabel: string;
    watermarkDefault: string;
    watermarkOpacity: string;
    btnExportIdPdf: string;
    btnExportIdJpg: string;
  };
  ocr: {
    title: string;
    subtitle: string;
    btnRunOcr: string;
    runningOcr: string;
    fieldsTitle: string;
    fieldDate: string;
    fieldTotal: string;
    fieldTax: string;
    fieldRef: string;
    textAreaLabel: string;
    btnCopyText: string;
    btnExportCsv: string;
    btnExportTxt: string;
  };
  sign: {
    title: string;
    subtitle: string;
    padLabel: string;
    btnClearSig: string;
    btnDemoSig: string;
    inkLabel: string;
    dateToggle: string;
    posX: string;
    posY: string;
    sigSize: string;
    btnExportSignedPdf: string;
    vaultTitle: string;
    vaultEmpty: string;
    vaultSaveCurrent: string;
    vaultLoad: string;
    vaultDelete: string;
    vaultLimitFree: string;
    vaultUnlimited: string;
  };
  paywall: {
    title: string;
    subtitle: string;
    vsBadge: string;
    features: string[];
    btnBuy: string;
    btnRestore: string;
    btnClose: string;
    restoring: string;
    purchasing: string;
    restoredOk: string;
    restoredNone: string;
    unlockedToast: string;
    unavailableToast: string;
  };
  toasts: {
    freePdfReady: string;
    freeJpgReady: string;
    proPdfReady: string;
    csvReady: string;
    txtReady: string;
    copiedOk: string;
    batchAdded: string;
    batchCleared: string;
    ocrComplete: string;
    savedToVault: string;
    loadedFromVault: string;
    photoSaved: string;
    noSigDraw: string;
  };
}

export const STRINGS: Record<Lang, Dictionary> = {
  en: {
    appName: 'CleanScan',
    brandTag: '100% Offline · Zero Ads · No Upload',
    langBtn: 'EN / 中文',
    proBadgeFree: '✨ Pro',
    proBadgeUnlocked: '★ Pro Active',
    tabs: {
      scan: 'Scan',
      idcard: '2-Side ID',
      ocr: 'OCR',
      sign: 'Sign & Vault'
    },
    scan: {
      title: 'Clean Document Studio',
      subtitle: 'Auto shadow removal · Clean unwatermarked PDF',
      sampleContract: 'Contract',
      sampleReceipt: 'Receipt',
      sampleSummary: 'Packing List',
      btnCamera: 'Camera Scan',
      btnLibrary: 'Photo Library',
      btnRotate: 'Rotate 90°',
      btnHandles: 'Crop Edges',
      btnAddBatch: '+ Batch',
      btnClearBatch: 'Clear',
      batchCount: 'Batch Queue',
      filterLabel: 'Enhancement Filter',
      filters: {
        magic: 'Magic Enhance',
        bw: 'Crisp B&W',
        gray: 'Grayscale',
        orig: 'Original'
      },
      contrast: 'Contrast',
      whiten: 'Paper Whiten',
      btnExportFreePdf: 'Export Clean PDF (Free · No Watermark)',
      btnExportFreeJpg: 'Save JPG',
      btnExportBatchPdf: 'Merge & Export Multi-Page PDF',
      btnSaveVault: 'Save Doc',
      privacyPill: 'Zero Server Upload · 100% On-Device Apple Vision'
    },
    idcard: {
      title: '2-Side ID & Anti-Theft Sheet',
      subtitle: 'Exact 1:1 card ratio onto A4 / Letter + security mark',
      presetLabel: 'Card / Document Size',
      paperLabel: 'Print Paper',
      frontSide: 'Front Side',
      backSide: 'Back Side',
      btnPickFront: 'Front Photo',
      btnPickBack: 'Back Photo',
      btnDemoPair: 'Demo Card',
      watermarkToggle: 'Diagonal Security Watermark',
      watermarkTextLabel: 'Watermark Wording',
      watermarkDefault: 'FOR VERIFICATION ONLY · DO NOT COPY',
      watermarkOpacity: 'Opacity',
      btnExportIdPdf: 'Export 300-DPI 1:1 A4 PDF',
      btnExportIdJpg: 'Save Sheet JPG'
    },
    ocr: {
      title: 'Offline Vision OCR & Table Export',
      subtitle: 'Extract bilingual EN/CN/JP text & receipt totals on-device',
      btnRunOcr: 'Extract Text Now',
      runningOcr: 'Scanning…',
      fieldsTitle: 'Smart Extracted Fields',
      fieldDate: 'Date',
      fieldTotal: 'Total',
      fieldTax: 'Tax',
      fieldRef: 'Ref ID',
      textAreaLabel: 'Recognized Text',
      btnCopyText: 'Copy Full Text',
      btnExportCsv: 'Export Excel .CSV',
      btnExportTxt: 'Export .TXT'
    },
    sign: {
      title: 'eSign PDF & Offline Vault',
      subtitle: 'Handwrite ink signature + date stamp & store offline docs',
      padLabel: 'Draw Signature Below',
      btnClearSig: 'Clear Pad',
      btnDemoSig: 'Sample Sign',
      inkLabel: 'Ink Color',
      dateToggle: 'Stamp Today Date',
      posX: 'Horizontal X',
      posY: 'Vertical Y',
      sigSize: 'Signature Size',
      btnExportSignedPdf: 'Export Signed PDF',
      vaultTitle: 'Offline Document Vault',
      vaultEmpty: 'No saved scans yet. Save a cleaned scan to keep offline.',
      vaultSaveCurrent: 'Save Current Scan',
      vaultLoad: 'Open',
      vaultDelete: 'Delete',
      vaultLimitFree: 'Free plan: 1 saved document (Pro unlocks unlimited)',
      vaultUnlimited: 'Pro Active · Unlimited Offline Vault'
    },
    paywall: {
      title: 'CleanScan Studio Pro',
      subtitle: 'Own forever offline. Never upload sensitive IDs or pay $49/yr subscriptions.',
      vsBadge: 'Compare: $49.99/yr Cloud Plans vs. $1.99 One-Time',
      features: [
        '300-DPI 1:1 Two-Sided ID A4/Letter PDF + Anti-Theft Watermark',
        'Multi-Page Batch Scanning & Merged PDF Export (2+ Pages)',
        'Offline Vision OCR Full Text Copy, .CSV Excel & .TXT Export',
        'Handwritten PDF eSign & Unlimited Offline Document Vault'
      ],
      btnBuy: 'Unlock Forever · $1.99',
      btnRestore: 'Restore Purchase',
      btnClose: 'Not Now',
      restoring: 'Checking App Store…',
      purchasing: 'Connecting App Store…',
      restoredOk: 'CleanScan Pro restored!',
      restoredNone: 'No previous Pro purchase found.',
      unlockedToast: 'CleanScan Pro unlocked permanently!',
      unavailableToast: 'Purchases are available in the iOS App Store build.'
    },
    toasts: {
      freePdfReady: 'Clean PDF exported (zero watermark)!',
      freeJpgReady: 'Scan JPG exported!',
      proPdfReady: 'Pro PDF exported!',
      csvReady: 'Excel .CSV exported!',
      txtReady: 'Text .TXT exported!',
      copiedOk: 'Full recognized text copied!',
      batchAdded: 'Added page to batch queue',
      batchCleared: 'Batch queue cleared',
      ocrComplete: 'Offline OCR complete',
      savedToVault: 'Saved offline to Vault',
      loadedFromVault: 'Document opened from Vault',
      photoSaved: 'Saved to Photos Library',
      noSigDraw: 'Draw your signature above first (or tap Sample Sign).'
    }
  },
  'zh-Hans': {
    appName: 'CleanScan 纯净扫描',
    brandTag: '100% 本地离线 · 零广告 · 绝不传图',
    langBtn: '简 / 繁 / EN',
    proBadgeFree: '✨ 专业版',
    proBadgeUnlocked: '★ 已解锁专业版',
    tabs: {
      scan: '高清扫描',
      idcard: '证件拼页',
      ocr: '识字导表',
      sign: '签字档案'
    },
    scan: {
      title: '高清去阴影扫描台',
      subtitle: '自动去手机阴影 · 免费导出无水印单页 PDF',
      sampleContract: '合同样张',
      sampleReceipt: '消费小票',
      sampleSummary: '清单表格',
      btnCamera: '相机连拍',
      btnLibrary: '相册选图',
      btnRotate: '旋转 90°',
      btnHandles: '四角裁边',
      btnAddBatch: '+ 加入多页',
      btnClearBatch: '清空',
      batchCount: '多页队列',
      filterLabel: '扫描增强滤镜',
      filters: {
        magic: '增亮去影',
        bw: '锐利黑白',
        gray: '柔和灰度',
        orig: '原图'
      },
      contrast: '对比度',
      whiten: '纸面漂白',
      btnExportFreePdf: '导出无水印单页 PDF（永久免费）',
      btnExportFreeJpg: '存单页 JPG',
      btnExportBatchPdf: '合并导出多页 PDF 文档',
      btnSaveVault: '存档案',
      privacyPill: '绝不上传云端 · 纯本机 Apple Vision 离线处理'
    },
    idcard: {
      title: '证件正反 1:1 拼页 & 防盗水印',
      subtitle: '身份证/护照正反面按真实毫米 1:1 拼入 A4 + 防盗斜纹水印',
      presetLabel: '证件真实规格',
      paperLabel: '打印纸张',
      frontSide: '正面',
      backSide: '反面',
      btnPickFront: '选正面图',
      btnPickBack: '选反面图',
      btnDemoPair: '演示卡样',
      watermarkToggle: '开启斜向防盗安全水印',
      watermarkTextLabel: '自定义水印文字',
      watermarkDefault: '仅供办理相关业务使用 · 他用无效',
      watermarkOpacity: '水印浓度',
      btnExportIdPdf: '导出 300 DPI 1:1 拼页 PDF',
      btnExportIdJpg: '存拼页图片'
    },
    ocr: {
      title: '离线拍照识字 & 小票导表',
      subtitle: 'Apple Vision 本机识别中/英/日文字 · 自动提取金额导出 Excel CSV',
      btnRunOcr: '立即离线提取文字',
      runningOcr: '识别中…',
      fieldsTitle: '智能识别关键字段',
      fieldDate: '日期',
      fieldTotal: '总金额',
      fieldTax: '税额',
      fieldRef: '单号',
      textAreaLabel: '识别正文结果',
      btnCopyText: '一键复制全文',
      btnExportCsv: '导出 Excel 表格 (.CSV)',
      btnExportTxt: '导出文本 .TXT'
    },
    sign: {
      title: 'PDF 手写签字 & 离线文档库',
      subtitle: '手写电子签名叠加日期 · 本地安全留档不泄密',
      padLabel: '在下方手写您的签名',
      btnClearSig: '重签',
      btnDemoSig: '示例签名',
      inkLabel: '笔迹颜色',
      dateToggle: '自动附带今日日期',
      posX: '左右位置',
      posY: '上下位置',
      sigSize: '签名大小',
      btnExportSignedPdf: '合成导出签字版 PDF',
      vaultTitle: '本机离线文档库',
      vaultEmpty: '暂未保存文档，可把扫描件存为本地离线档案。',
      vaultSaveCurrent: '保存当前文档',
      vaultLoad: '打开',
      vaultDelete: '删除',
      vaultLimitFree: '免费版可存 1 份档案（专业版无限存储）',
      vaultUnlimited: '专业版已解锁 · 无限本机安全存储'
    },
    paywall: {
      title: 'CleanScan 纯净扫描专业版',
      subtitle: '拒绝每年两三百元连续订阅与云端传图风险，$1.99 一次性永久买断。',
      vsBadge: '对比：竞品订阅 $49.99/年  vs  CleanScan $1.99 永久买断',
      features: [
        '300 DPI 证件正反 1:1 A4 拼页导出 + 自定义防盗安全水印',
        '多页合同连续合并导出高清 PDF 文档（2页及以上）',
        '离线中英日 OCR 全文复制 + 一键导出 Excel .CSV 报销表 / .TXT',
        'PDF 手写电子签字合成 + 无限本机离线加密档案库'
      ],
      btnBuy: '永久买断全部功能 · $1.99',
      btnRestore: '恢复购买',
      btnClose: '暂不开通',
      restoring: '正在查询 App Store…',
      purchasing: '正在连接 App Store…',
      restoredOk: '已成功恢复专业版权益！',
      restoredNone: '未检测到历史购买记录。',
      unlockedToast: 'CleanScan 专业版已永久解锁！',
      unavailableToast: '内购仅可在 iOS App Store 应用中使用。'
    },
    toasts: {
      freePdfReady: '无水印高清单页 PDF 已导出！',
      freeJpgReady: '高清扫描图片已导出！',
      proPdfReady: '专业版 PDF 已生成导出！',
      csvReady: 'Excel 表格 (.CSV) 已导出！',
      txtReady: '纯文本 .TXT 已导出！',
      copiedOk: '识别全文已复制到剪贴板！',
      batchAdded: '已加入多页扫描队列',
      batchCleared: '多页队列已清空',
      ocrComplete: '本机离线文字识别完成',
      savedToVault: '已保存至本机离线文档库',
      loadedFromVault: '已载入本地文档',
      photoSaved: '已保存到系统相册',
      noSigDraw: '请先在签名板手写一笔（或点示例签名）。'
    }
  },
  'zh-Hant': {
    appName: 'CleanScan 純淨掃描',
    brandTag: '100% 離線本機 · 零廣告 · 絕不上傳',
    langBtn: '繁 / EN / 簡',
    proBadgeFree: '✨ 專業版',
    proBadgeUnlocked: '★ 已解鎖專業版',
    tabs: {
      scan: '高畫質掃描',
      idcard: '證件拼頁',
      ocr: '辨識匯表',
      sign: '簽署檔案'
    },
    scan: {
      title: '純淨去陰影掃描台',
      subtitle: '自動去除拍照陰影 · 免費匯出無浮水印單頁 PDF',
      sampleContract: '合約樣張',
      sampleReceipt: '消費收據',
      sampleSummary: '清單表格',
      btnCamera: '相機連拍',
      btnLibrary: '相簿選圖',
      btnRotate: '旋轉 90°',
      btnHandles: '四角裁邊',
      btnAddBatch: '+ 加入多頁',
      btnClearBatch: '清空',
      batchCount: '多頁佇列',
      filterLabel: '掃描增強濾鏡',
      filters: {
        magic: '增亮去影',
        bw: '銳利黑白',
        gray: '柔和灰階',
        orig: '原圖'
      },
      contrast: '對比度',
      whiten: '紙面增白',
      btnExportFreePdf: '匯出無浮水印單頁 PDF（永久免費）',
      btnExportFreeJpg: '存單頁 JPG',
      btnExportBatchPdf: '合併匯出多頁 PDF 文件',
      btnSaveVault: '存檔案',
      privacyPill: '絕不上傳雲端 · 本機 Apple Vision 離線運算'
    },
    idcard: {
      title: '證件正反 1:1 拼頁 & 防盜浮水印',
      subtitle: '身分證/護照正反面按真實公釐 1:1 拼入 A4 + 安全斜紋浮水印',
      presetLabel: '證件真實規格',
      paperLabel: '列印紙張',
      frontSide: '正面',
      backSide: '反面',
      btnPickFront: '選正面圖',
      btnPickBack: '選反面圖',
      btnDemoPair: '示範卡樣',
      watermarkToggle: '開啟斜向防盜安全浮水印',
      watermarkTextLabel: '自訂浮水印文字',
      watermarkDefault: '僅供辦理相關業務使用 · 他用無效',
      watermarkOpacity: '浮水印濃度',
      btnExportIdPdf: '匯出 300 DPI 1:1 拼頁 PDF',
      btnExportIdJpg: '存拼頁圖片'
    },
    ocr: {
      title: '離線拍照辨識 & 收據匯表',
      subtitle: 'Apple Vision 本機辨識繁/簡/英/日文 · 自動擷取金額匯出 Excel CSV',
      btnRunOcr: '立即離線擷取文字',
      runningOcr: '辨識中…',
      fieldsTitle: '智慧擷取關鍵欄位',
      fieldDate: '日期',
      fieldTotal: '總金額',
      fieldTax: '稅額',
      fieldRef: '單號',
      textAreaLabel: '辨識內文結果',
      btnCopyText: '一鍵複製全文',
      btnExportCsv: '匯出 Excel 表格 (.CSV)',
      btnExportTxt: '匯出純文字 .TXT'
    },
    sign: {
      title: 'PDF 手寫簽署 & 離線文件庫',
      subtitle: '手寫電子簽名疊加日期 · 本機離線留存不外洩',
      padLabel: '於下方手寫您的簽名',
      btnClearSig: '重簽',
      btnDemoSig: '範例簽名',
      inkLabel: '筆跡顏色',
      dateToggle: '自動附帶今日日期',
      posX: '左右位置',
      posY: '上下位置',
      sigSize: '簽名大小',
      btnExportSignedPdf: '合成匯出簽署版 PDF',
      vaultTitle: '本機離線文件庫',
      vaultEmpty: '尚無已存文件，可將掃描件存為本機離線檔案。',
      vaultSaveCurrent: '儲存目前文件',
      vaultLoad: '開啟',
      vaultDelete: '刪除',
      vaultLimitFree: '免費版可存 1 份檔案（專業版無限儲存）',
      vaultUnlimited: '專業版已解鎖 · 無限本機安全儲存'
    },
    paywall: {
      title: 'CleanScan 純淨掃描專業版',
      subtitle: '告別高價年費訂閱與雲端外洩疑慮，$1.99 一次性永久買斷。',
      vsBadge: '對比：競品訂閱 $49.99/年  vs  CleanScan $1.99 永久買斷',
      features: [
        '300 DPI 證件正反 1:1 A4 拼頁匯出 + 自訂防盜浮水印',
        '多頁合約連續合併匯出高畫質 PDF 文件（2頁以上）',
        '離線中英日 OCR 全文複製 + 匯出 Excel .CSV 報帳表 / .TXT',
        'PDF 手寫電子簽署合成 + 無限本機離線安全檔案庫'
      ],
      btnBuy: '永久買斷全部功能 · $1.99',
      btnRestore: '恢復購買',
      btnClose: '稍後再說',
      restoring: '正在查詢 App Store…',
      purchasing: '正在連線 App Store…',
      restoredOk: '已成功恢復專業版權益！',
      restoredNone: '未偵測到先前的購買紀錄。',
      unlockedToast: 'CleanScan 專業版已永久解鎖！',
      unavailableToast: '應用程式內購買僅適用於 iOS App Store 版本。'
    },
    toasts: {
      freePdfReady: '無浮水印單頁 PDF 已匯出！',
      freeJpgReady: '高畫質掃描圖片已匯出！',
      proPdfReady: '專業版 PDF 已產生匯出！',
      csvReady: 'Excel 表格 (.CSV) 已匯出！',
      txtReady: '純文字 .TXT 已匯出！',
      copiedOk: '辨識全文已複製到剪貼簿！',
      batchAdded: '已加入多頁掃描佇列',
      batchCleared: '多頁佇列已清空',
      ocrComplete: '本機離線文字辨識完成',
      savedToVault: '已儲存至本機離線文件庫',
      loadedFromVault: '已載入本機文件',
      photoSaved: '已儲存至系統相簿',
      noSigDraw: '請先在簽名板手寫一筆（或點範例簽名）。'
    }
  }
};
