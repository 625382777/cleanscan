"""App Store Connect bundle registrar, configurator, $1.99 IAP manager, and staggered submitter
for CleanScan: ID, OCR & Sign PDF (com.luckstone.cleanscan).

Usage:
  python store-assets/asc_publish.py --register-bundle-id
  python store-assets/asc_publish.py --status
  python store-assets/asc_publish.py --configure
  python store-assets/asc_publish.py --upload-build-only
  python store-assets/asc_publish.py --attach-build-only
  python store-assets/asc_publish.py --submit-only
"""

import argparse
import hashlib
import http.client
import json
import pathlib
import subprocess
import time
import urllib.error
import urllib.request

import jwt

ISSUER_ID = "dbdf1261-06d5-45bf-83bd-c7d8e3f28147"
KEY_ID = "3UDPNPL2B8"
KEY_PATH = pathlib.Path(r"D:\IOS\AuthKey_3UDPNPL2B8.p8")
BASE_URL = "https://api.appstoreconnect.apple.com"

BUNDLE_ID = "com.luckstone.cleanscan"
BUNDLE_ID_NAME = "CleanScan ID OCR Sign PDF"
PRO_PRODUCT_ID = "com.luckstone.cleanscan.pro"
OPAL_RUSH_VER_ID = "c21135cc-dab4-4064-802b-11e2b35ac687"
ASSET_ROOT = pathlib.Path(__file__).resolve().parent / "app-store"
IPHONE_DIR = ASSET_ROOT / "1_拖进_带灵动岛的iPhone(中等显示屏)"
IPAD_DIR = ASSET_ROOT / "2_拖进_iPad_13英寸显示屏"
IAP_SHOT = ASSET_ROOT / "iap-pro-review.png"

ALLOWED_LOCALES = {"en-US", "zh-Hans", "zh-Hant"}
SUPPORT_URL = "https://625382777.github.io/cleanscan/"
MARKETING_URL = "https://625382777.github.io/cleanscan/"
PRIVACY_URL = "https://625382777.github.io/cleanscan/privacy-policy.html"
COPYRIGHT = "2026 LuckStone Interactive"

EU_TERRITORIES = {
    "AUT", "BEL", "BGR", "CYP", "CZE", "DEU", "DNK", "ESP", "EST",
    "FIN", "FRA", "GRC", "HRV", "HUN", "IRL", "ITA", "LTU", "LUX",
    "LVA", "MLT", "NLD", "POL", "PRT", "ROU", "SVK", "SVN", "SWE",
}

APP_INFO_LOCS = {
    "en-US": {
        "name": "PDF Scanner & OCR - CleanScan",
        "subtitle": "2-Side ID Card A4, Sign & CSV",
        "privacyPolicyUrl": PRIVACY_URL,
    },
    "zh-Hans": {
        "name": "PDF扫描仪与文字识别 - CleanScan",
        "subtitle": "身份证正反拼A4、去阴影与手写签字",
        "privacyPolicyUrl": PRIVACY_URL,
    },
    "zh-Hant": {
        "name": "PDF掃描器與文字辨識 - CleanScan",
        "subtitle": "證件正反拼A4、去陰影與手寫簽署",
        "privacyPolicyUrl": PRIVACY_URL,
    },
}

VER_LOCS = {
    "en-US": {
        "keywords": "pdf,scanner,id,card,ocr,sign,signature,a4,watermark,receipt,csv,offline,document,scan",
        "promotionalText": (
            "100% offline PDF scanner with zero ads or subscriptions. Export clean unwatermarked PDFs free, "
            "combine 2-side IDs 1:1 on A4, extract OCR text to CSV, and eSign PDFs."
        ),
        "description": """Scan contracts, receipts, and two-sided ID cards into crisp PDFs in seconds — 100% offline on your iPhone and iPad. Zero accounts, zero ads, and zero cloud uploads.

KEY FEATURES (FREE FOREVER)
• Pure Document Scanner: Auto-detect edges, remove desk and hand shadows with local illumination leveling, apply Magic Enhance, Crisp B&W, Grayscale, or Original filters, and export clean UNWATERMARKED single-page PDFs & JPGs free.
• Live 2-Side ID Composer Preview: Preview front and back cards at exact 1:1 physical millimeter scale onto A4 or US Letter sheets with customizable diagonal security watermarks.
• Offline OCR Preview & eSign Studio: Extract document text on-device via Apple Vision, draw handwritten ink signatures with date stamps, and save 1 local document in the Offline Vault free.

OPTIONAL CLEANSCAN STUDIO PRO ($1.99 ONE-TIME PURCHASE)
Replace expensive $49.99/yr cloud scanner subscriptions with one simple offline unlock:
• 300-DPI 1:1 Two-Sided ID Sheets: Export crisp A4 / US Letter PDF & JPG pairs for ID cards, passports, driver licenses, and business cards with anti-theft watermarks.
• Multi-Page Batch PDF Merging: Capture multiple camera or photo pages and merge them into a single clean PDF document (2 pages or more).
• Offline Vision OCR Copy & Excel Export: Extract English, Simplified Chinese, Traditional Chinese, and Japanese text, copy full text, or export receipt/invoice tables as .CSV and .TXT files.
• Signed PDF Export & Unlimited Vault: Export handwritten signed PDFs with date stamps and store unlimited local documents privately on your device.""",
    },
    "zh-Hans": {
        "keywords": "扫描仪,合同扫描,PDF扫描,身份证拼页,防盗水印,拍照识字,OCR,Excel表格,手写签字,去阴影,离线扫描",
        "promotionalText": "纯离线不传图、零广告无订阅！单页免费导出无水印高清PDF，支持身份证正反1:1拼A4加防盗水印、离线OCR识字导表与PDF手写签字。",
        "description": """在手机本地 100% 离线把合同、发票小票和证件正反面扫描成清晰纯净的 PDF，绝不上传任何敏感文件到云端，免登录零广告。

核心免费功能
• 高清去阴影扫描与无水印导出：支持相机连拍与相册选图，自动识别边界与一键增亮去手机阴影、锐利黑白、灰度滤镜，单页导出高清 PDF 与 JPG 永久免费、绝不强制加 Logo 水印。
• 实时预览全套工具：支持在手机端实时预览证件正反面 1:1 拼入 A4/Letter 版面、离线拍照识字与手写电子签名板效果，免费保存 1 份文档到本机离线库。

可选升级 CleanScan 专业版（$1.99 一次性买断，告别高价年费订阅）
• 300 DPI 证件正反 1:1 A4 拼页导出：把身份证、护照、驾照、营业执照正反面按真实毫米 1:1 排入 A4，并可叠加自定义防盗斜纹水印，一键导出 PDF 与图片。
• 多页合同连续合并导出：支持连拍多页文件，一次性合并生成多页高清 PDF 文档（2 页及以上）。
• 离线 Vision OCR 全文复制与导表：本机离线识别中/英/日文字并提取日期、税额与总金额，一键复制全文或导出 Excel .CSV 表格与 .TXT。
• PDF 手写电子签字与无限文档库：手写签名叠加今日日期并导出签字版 PDF，本机离线无限存储重要扫描件。""",
    },
    "zh-Hant": {
        "keywords": "掃描器,合約掃描,PDF掃描,身分證拼頁,防盜浮水印,拍照識字,OCR,Excel表格,手寫簽署,去陰影,離線掃描",
        "promotionalText": "100% 本機離線不上傳、零廣告免訂閱！單頁免費匯出無浮水印高畫質 PDF，支援證件正反 1:1 拼 A4 加安全浮水印、離線 OCR 匯表與 PDF 簽署。",
        "description": """於手機本機 100% 離線將合約、收據與證件正反面掃描為清晰純淨的 PDF，絕不上傳任何敏感影像至雲端，免註冊零廣告。

免費核心功能
• 高畫質去陰影掃描與無浮水印匯出：支援相機連拍與相簿匯入，智慧去除手機陰影與增白紙面，單頁匯出無浮水印 PDF 與 JPG 永久免費。
• 完整工作台即時預覽：支援預覽證件正反面 1:1 拼入 A4 版面、離線 OCR 擷取與手寫簽名板，免費本機離線保存 1 份掃描檔案。

選購升級 CleanScan 專業版（$1.99 一次性買斷，告別高價訂閱）
• 300 DPI 證件正反 1:1 A4 拼頁匯出：將身分證、護照、駕照、行照正反面依真實公釐 1:1 排入 A4，支援自訂防盜安全斜紋浮水印。
• 多頁合約連續合併匯出：支援拍攝多頁文件並一鍵合併匯出多頁高畫質 PDF（2 頁以上）。
• 離線 Vision OCR 複製與匯表：離線辨識繁/簡/英/日文字並自動抓取日期、稅額與總金額，一鍵複製全文或匯出 Excel .CSV 與 .TXT。
• PDF 手寫電子簽署與無限文件庫：手寫簽名搭配今日日期匯出簽署版 PDF，離線無限安全儲存個人重要檔案。""",
    },
}

IAP_LOCS = {
    "en-US": {
        "name": "CleanScan Studio Pro",
        "description": "2-Side ID A4 PDF, Batch PDF, OCR CSV & eSign PDF",
    },
    "zh-Hans": {
        "name": "CleanScan 专业版",
        "description": "解锁证件拼页防盗水印、多页PDF、离线OCR导表与PDF签字",
    },
    "zh-Hant": {
        "name": "CleanScan 專業版",
        "description": "解鎖證件拼頁浮水印、多頁PDF、離線OCR匯表與PDF簽署",
    },
}

REVIEW_NOTES = """Hello App Review Team,

Thank you for reviewing CleanScan: ID, OCR & Sign PDF (v1.0.0) by LuckStone Interactive.

1. Purpose & Privacy:
CleanScan is an offline 4-in-1 document scanner, two-sided card A4 composer, Vision OCR text extractor, and handwritten PDF eSign utility (ages 4+). All camera scanning (VNDocumentCameraViewController), OCR (VNRecognizeTextRequest), perspective cropping, image enhancement, and PDF encoding run 100% locally on device with zero cloud servers or sign-in required.

2. Free vs. Paid Utility Testing:
- Launch directly loads a synthetic consulting contract demo (with options for Receipt, Packing List, Camera Scan, or Photo Library).
- Tap filters ("Magic Enhance", "Crisp B&W", "Grayscale", "Original"), Rotate 90°, or Crop Edges, and tap "Export Clean PDF (Free · No Watermark)" to export an unwatermarked single-page PDF free.
- Switch to the "2-Side ID", "OCR", and "Sign & Vault" tabs to preview front/back card layout with watermark, offline OCR extraction, and handwritten signature drawing; saving the 1st Vault document is also free.

3. In-App Purchase Testing Guide (com.luckstone.cleanscan.pro - $1.99 One-Time Non-Consumable):
- Tap the gold "✨ Pro" pill at top-right (or tap "Export 300-DPI 1:1 A4 PDF", "Merge & Export Multi-Page PDF", "Copy Full Text" / "Export Excel .CSV", "Export Signed PDF", or save a 2nd Vault document) to open the StoreKit 2 paywall.
- Complete sandbox purchase ("Unlock Forever · $1.99") or tap "Restore Purchase" to unlock all Pro exports and unlimited offline Vault saves.

Thank you!"""

for _loc, _attrs in APP_INFO_LOCS.items():
    assert len(_attrs["name"]) <= 30 and len(_attrs["subtitle"]) <= 30, f"AppInfo len {_loc}"
for _loc, _attrs in VER_LOCS.items():
    assert len(_attrs["keywords"]) <= 100 and len(_attrs["promotionalText"]) <= 170, f"Ver len {_loc}"
    assert "<" not in _attrs["description"] and ">" not in _attrs["description"], f"Angle bracket in {_loc}"
for _loc, _attrs in IAP_LOCS.items():
    assert len(_attrs["name"]) <= 30 and len(_attrs["description"]) <= 55, f"IAP len {_loc}"


def make_token() -> str:
    now = int(time.time())
    private_key = KEY_PATH.read_text(encoding="utf-8")
    token = jwt.encode(
        {"iss": ISSUER_ID, "iat": now - 60, "exp": now + 900, "aud": "appstoreconnect-v1"},
        private_key,
        algorithm="ES256",
        headers={"kid": KEY_ID, "typ": "JWT"},
    )
    return token.decode("utf-8") if isinstance(token, bytes) else token


def asc_req(method: str, path: str, token: str, body: dict | None = None, allow_codes: tuple[int, ...] = ()) -> tuple[int, dict]:
    url = path if path.startswith("http") else f"{BASE_URL}{path}"
    data = json.dumps(body).encode("utf-8") if body is not None else None
    for attempt in range(3):
        req = urllib.request.Request(
            url,
            data=data,
            method=method,
            headers={"Authorization": f"Bearer {token}", "Content-Type": "application/json"},
        )
        try:
            with urllib.request.urlopen(req, timeout=30) as resp:
                raw = resp.read().decode("utf-8")
                return resp.status, (json.loads(raw) if raw else {})
        except urllib.error.HTTPError as exc:
            err_body = exc.read().decode("utf-8", errors="replace")
            if exc.code in allow_codes:
                try:
                    return exc.code, json.loads(err_body)
                except Exception:
                    return exc.code, {"raw": err_body}
            if exc.code >= 500 and attempt < 2:
                time.sleep(1.5 * (attempt + 1))
                continue
            raise RuntimeError(f"HTTP {exc.code} on {method} {url}: {err_body}") from exc
        except (urllib.error.URLError, TimeoutError, OSError, http.client.HTTPException):
            if attempt < 2:
                time.sleep(1.5 * (attempt + 1))
                continue
            raise
    raise RuntimeError(f"Exhausted retries on {method} {url}")


def register_bundle_id(token: str) -> str:
    _, ex = asc_req("GET", f"/v1/bundleIds?filter[identifier]={BUNDLE_ID}", token)
    if ex.get("data"):
        bid = ex["data"][0]["id"]
        print(f"BUNDLE_ID_ALREADY_EXISTS: {BUNDLE_ID} (id={bid})")
        return bid
    _, res = asc_req(
        "POST",
        "/v1/bundleIds",
        token,
        {
            "data": {
                "type": "bundleIds",
                "attributes": {
                    "identifier": BUNDLE_ID,
                    "name": BUNDLE_ID_NAME,
                    "platform": "IOS",
                },
            }
        },
    )
    bid = res["data"]["id"]
    # Also enable IN_APP_PURCHASE capability explicitly if not default
    asc_req(
        "POST",
        "/v1/bundleIdCapabilities",
        token,
        {
            "data": {
                "type": "bundleIdCapabilities",
                "attributes": {"capabilityType": "IN_APP_PURCHASE"},
                "relationships": {"bundleId": {"data": {"type": "bundleIds", "id": bid}}},
            }
        },
        allow_codes=(409,),
    )
    print(f"REGISTERED_BUNDLE_ID: {BUNDLE_ID} (id={bid})")
    return bid


def find_app_and_version(token: str) -> tuple[dict, dict]:
    _, apps = asc_req("GET", f"/v1/apps?filter[bundleId]={BUNDLE_ID}", token)
    if not apps.get("data"):
        raise SystemExit(f"APP_NOT_FOUND: Create App '{BUNDLE_ID}' in App Store Connect first.")
    app = apps["data"][0]
    _, vers = asc_req("GET", f"/v1/apps/{app['id']}/appStoreVersions?filter[platform]=IOS&limit=10", token)
    return app, vers["data"][0]


def upload_screenshots(token: str, vloc_id: str, display_type: str, folder: pathlib.Path) -> None:
    pngs = sorted(folder.glob("*.png"))
    assert len(pngs) == 5, f"Expected 5 PNGs in {folder}"
    _, sets = asc_req("GET", f"/v1/appStoreVersionLocalizations/{vloc_id}/appScreenshotSets?include=appScreenshots", token)
    sset_id = None
    existing_shots = []
    for ss in sets.get("data", []):
        if ss["attributes"].get("screenshotDisplayType") == display_type:
            sset_id = ss["id"]
            ids = {x["id"] for x in ss.get("relationships", {}).get("appScreenshots", {}).get("data", [])}
            existing_shots = [i for i in sets.get("included", []) if i.get("type") == "appScreenshots" and i["id"] in ids]
            break
    if not sset_id:
        _, created = asc_req(
            "POST",
            "/v1/appScreenshotSets",
            token,
            {
                "data": {
                    "type": "appScreenshotSets",
                    "attributes": {"screenshotDisplayType": display_type},
                    "relationships": {"appStoreVersionLocalization": {"data": {"type": "appStoreVersionLocalizations", "id": vloc_id}}},
                }
            },
        )
        sset_id = created["data"]["id"]
    if len([s for s in existing_shots if (s.get("attributes", {}).get("assetDeliveryState") or {}).get("state") == "COMPLETE"]) == 5:
        print(f"Screenshot set {display_type} already complete")
        return
    for s in existing_shots:
        asc_req("DELETE", f"/v1/appScreenshots/{s['id']}", token, allow_codes=(404,))
    for png in pngs:
        raw = png.read_bytes()
        md5_hex = hashlib.md5(raw).hexdigest()
        _, res = asc_req(
            "POST",
            "/v1/appScreenshots",
            token,
            {
                "data": {
                    "type": "appScreenshots",
                    "attributes": {"fileName": png.name, "fileSize": len(raw)},
                    "relationships": {"appScreenshotSet": {"data": {"type": "appScreenshotSets", "id": sset_id}}},
                }
            },
        )
        sid = res["data"]["id"]
        for op in res["data"]["attributes"]["uploadOperations"]:
            chunk = raw[op["offset"] : op["offset"] + op["length"]]
            headers = {h["name"]: h["value"] for h in op["requestHeaders"]}
            with urllib.request.urlopen(urllib.request.Request(op["url"], data=chunk, method=op["method"], headers=headers), timeout=60) as r:
                assert r.status in (200, 201, 204)
        asc_req("PATCH", f"/v1/appScreenshots/{sid}", token, {"data": {"type": "appScreenshots", "id": sid, "attributes": {"uploaded": True, "sourceFileChecksum": md5_hex}}})
        print(f"Uploaded {display_type}: {png.name}")


def configure_iap(token: str, app_id: str, exclude_eu: bool = False) -> str:
    _, existing = asc_req("GET", f"/v1/apps/{app_id}/inAppPurchasesV2?filter[productId]={PRO_PRODUCT_ID}", token)
    if existing.get("data"):
        iap_id = existing["data"][0]["id"]
    else:
        _, created = asc_req(
            "POST",
            "/v2/inAppPurchases",
            token,
            {
                "data": {
                    "type": "inAppPurchases",
                    "attributes": {
                        "name": "CleanScan Studio Pro",
                        "productId": PRO_PRODUCT_ID,
                        "inAppPurchaseType": "NON_CONSUMABLE",
                        "familySharable": True,
                        "reviewNote": "Tap '✨ Pro' at top-right (or Export 300-DPI 1:1 A4 PDF / Merge Multi-Page PDF / OCR CSV / Signed PDF / 2nd Vault save) to open the StoreKit 2 paywall and purchase or restore.",
                    },
                    "relationships": {"app": {"data": {"type": "apps", "id": app_id}}},
                }
            },
        )
        iap_id = created["data"]["id"]
    print(f"IAP id={iap_id}")

    _, locs = asc_req("GET", f"/v2/inAppPurchases/{iap_id}/inAppPurchaseLocalizations", token)
    by_loc = {x["attributes"]["locale"]: x["id"] for x in locs.get("data", [])}
    for locale, attrs in IAP_LOCS.items():
        if locale in by_loc:
            asc_req("PATCH", f"/v1/inAppPurchaseLocalizations/{by_loc[locale]}", token, {"data": {"type": "inAppPurchaseLocalizations", "id": by_loc[locale], "attributes": attrs}})
        else:
            asc_req("POST", "/v1/inAppPurchaseLocalizations", token, {"data": {"type": "inAppPurchaseLocalizations", "attributes": {"locale": locale, **attrs}, "relationships": {"inAppPurchaseV2": {"data": {"type": "inAppPurchases", "id": iap_id}}}}})

    sc, sched = asc_req("GET", f"/v2/inAppPurchases/{iap_id}/iapPriceSchedule?include=manualPrices", token, allow_codes=(404,))
    if not (sc == 200 and sched.get("data") and sched.get("included")):
        url = f"/v2/inAppPurchases/{iap_id}/pricePoints?filter[territory]=USA&limit=200"
        pp = None
        while url and not pp:
            _, page = asc_req("GET", url, token)
            pp = next((p for p in page.get("data", []) if str(p["attributes"].get("customerPrice")) in ("1.99", "1.990")), None)
            url = (page.get("links") or {}).get("next")
        assert pp, "USA $1.99 price point not found"
        asc_req(
            "POST",
            "/v1/inAppPurchasePriceSchedules",
            token,
            {
                "data": {
                    "type": "inAppPurchasePriceSchedules",
                    "relationships": {
                        "inAppPurchase": {"data": {"type": "inAppPurchases", "id": iap_id}},
                        "baseTerritory": {"data": {"type": "territories", "id": "USA"}},
                        "manualPrices": {"data": [{"type": "inAppPurchasePrices", "id": "${p1}"}]},
                    },
                },
                "included": [
                    {
                        "type": "inAppPurchasePrices",
                        "id": "${p1}",
                        "attributes": {"startDate": None},
                        "relationships": {
                            "inAppPurchaseV2": {"data": {"type": "inAppPurchases", "id": iap_id}},
                            "inAppPurchasePricePoint": {"data": {"type": "inAppPurchasePricePoints", "id": pp["id"]}},
                        },
                    }
                ],
            },
        )
        print("Configured IAP $1.99 price schedule")

    _, terrs = asc_req("GET", "/v1/territories?limit=200", token)
    chosen = [t["id"] for t in terrs["data"] if t["id"] != "CHN" and (not exclude_eu or t["id"] not in EU_TERRITORIES)]
    sc_av, _ = asc_req("GET", f"/v2/inAppPurchases/{iap_id}/inAppPurchaseAvailability", token, allow_codes=(404,))
    if sc_av == 404 or exclude_eu:
        asc_req(
            "POST",
            "/v1/inAppPurchaseAvailabilities",
            token,
            {
                "data": {
                    "type": "inAppPurchaseAvailabilities",
                    "attributes": {"availableInNewTerritories": False},
                    "relationships": {
                        "inAppPurchase": {"data": {"type": "inAppPurchases", "id": iap_id}},
                        "availableTerritories": {"data": [{"type": "territories", "id": tid} for tid in chosen]},
                    },
                }
            },
        )
        print(f"Configured IAP territories ({len(chosen)})")

    sc_sh, ex_sh = asc_req("GET", f"/v2/inAppPurchases/{iap_id}/appStoreReviewScreenshot", token, allow_codes=(404,))
    if not (sc_sh == 200 and ex_sh.get("data") and (ex_sh["data"]["attributes"].get("assetDeliveryState") or {}).get("state") == "COMPLETE"):
        raw = IAP_SHOT.read_bytes()
        md5_hex = hashlib.md5(raw).hexdigest()
        _, res = asc_req(
            "POST",
            "/v1/inAppPurchaseAppStoreReviewScreenshots",
            token,
            {"data": {"type": "inAppPurchaseAppStoreReviewScreenshots", "attributes": {"fileName": IAP_SHOT.name, "fileSize": len(raw)}, "relationships": {"inAppPurchaseV2": {"data": {"type": "inAppPurchases", "id": iap_id}}}}},
        )
        sid = res["data"]["id"]
        for op in res["data"]["attributes"]["uploadOperations"]:
            chunk = raw[op["offset"] : op["offset"] + op["length"]]
            headers = {h["name"]: h["value"] for h in op["requestHeaders"]}
            with urllib.request.urlopen(urllib.request.Request(op["url"], data=chunk, method=op["method"], headers=headers), timeout=60) as r:
                assert r.status in (200, 201, 204)
        asc_req("PATCH", f"/v1/inAppPurchaseAppStoreReviewScreenshots/{sid}", token, {"data": {"type": "inAppPurchaseAppStoreReviewScreenshots", "id": sid, "attributes": {"uploaded": True, "sourceFileChecksum": md5_hex}}})
        print("Uploaded IAP review screenshot")
    return iap_id


def configure_all(token: str) -> tuple[str, str, str]:
    app, ver = find_app_and_version(token)
    app_id, ver_id = app["id"], ver["id"]
    print(f"Configuring App {app_id} | Version {ver_id}")

    asc_req("PATCH", f"/v1/apps/{app_id}", token, {"data": {"type": "apps", "id": app_id, "attributes": {"contentRightsDeclaration": "DOES_NOT_USE_THIRD_PARTY_CONTENT"}}})
    _, ainfos = asc_req("GET", f"/v1/apps/{app_id}/appInfos?include=appInfoLocalizations,ageRatingDeclaration", token)
    ai = next((x for x in ainfos["data"] if x["attributes"].get("appStoreState") != "READY_FOR_SALE"), ainfos["data"][0])
    ai_id = ai["id"]
    asc_req(
        "PATCH",
        f"/v1/appInfos/{ai_id}",
        token,
        {"data": {"type": "appInfos", "id": ai_id, "relationships": {"primaryCategory": {"data": {"type": "appCategories", "id": "PRODUCTIVITY"}}, "secondaryCategory": {"data": {"type": "appCategories", "id": "UTILITIES"}}}}},
    )

    _, ailocs_resp = asc_req("GET", f"/v1/appInfos/{ai_id}/appInfoLocalizations?limit=50", token)
    ailoc_by_loc = {}
    for l in ailocs_resp.get("data", []):
        loc = l["attributes"].get("locale")
        if loc not in ALLOWED_LOCALES:
            asc_req("DELETE", f"/v1/appInfoLocalizations/{l['id']}", token, allow_codes=(404,))
        else:
            ailoc_by_loc[loc] = l["id"]
    for loc, attrs in APP_INFO_LOCS.items():
        if loc in ailoc_by_loc:
            asc_req("PATCH", f"/v1/appInfoLocalizations/{ailoc_by_loc[loc]}", token, {"data": {"type": "appInfoLocalizations", "id": ailoc_by_loc[loc], "attributes": attrs}})
        else:
            asc_req("POST", "/v1/appInfoLocalizations", token, {"data": {"type": "appInfoLocalizations", "attributes": {"locale": loc, **attrs}, "relationships": {"appInfo": {"data": {"type": "appInfos", "id": ai_id}}}}})

    _, age_resp = asc_req("GET", f"/v1/appInfos/{ai_id}/ageRatingDeclaration", token)
    age_id = age_resp["data"]["id"]
    asc_req(
        "PATCH",
        f"/v1/ageRatingDeclarations/{age_id}",
        token,
        {
            "data": {
                "type": "ageRatingDeclarations",
                "id": age_id,
                "attributes": {
                    "advertising": False, "alcoholTobaccoOrDrugUseOrReferences": "NONE", "contests": "NONE",
                    "datingAndRelationships": False, "gambling": False, "gamblingSimulated": "NONE",
                    "gunsOrOtherWeapons": "NONE", "healthOrWellnessTopics": False, "lootBox": False,
                    "medicalOrTreatmentInformation": "NONE", "messagingAndChat": False, "parentalControls": False,
                    "profanityOrCrudeHumor": "NONE", "ageAssurance": False, "sexualContentGraphicAndNudity": "NONE",
                    "sexualContentOrNudity": "NONE", "sharedLocation": False, "socialMedia": False,
                    "socialMediaAgeRestricted": False, "horrorOrFearThemes": "NONE", "matureOrSuggestiveThemes": "NONE",
                    "unrestrictedWebAccess": False, "userGeneratedContent": False, "violenceCartoonOrFantasy": "NONE",
                    "violenceRealisticProlongedGraphicOrSadistic": "NONE", "violenceRealistic": "NONE",
                    "ageRatingOverrideV2": "NONE", "koreaAgeRatingOverride": "NONE",
                },
            }
        },
    )

    asc_req("PATCH", f"/v1/appStoreVersions/{ver_id}", token, {"data": {"type": "appStoreVersions", "id": ver_id, "attributes": {"versionString": "1.0.0", "copyright": COPYRIGHT, "releaseType": "AFTER_APPROVAL"}}})
    _, vlocs_resp = asc_req("GET", f"/v1/appStoreVersions/{ver_id}/appStoreVersionLocalizations?limit=50", token)
    vloc_by_loc = {}
    for l in vlocs_resp.get("data", []):
        loc = l["attributes"].get("locale")
        if loc not in ALLOWED_LOCALES:
            asc_req("DELETE", f"/v1/appStoreVersionLocalizations/{l['id']}", token, allow_codes=(404,))
        else:
            vloc_by_loc[loc] = l["id"]
    for loc, attrs in VER_LOCS.items():
        full_attrs = {**attrs, "supportUrl": SUPPORT_URL, "marketingUrl": MARKETING_URL}
        if loc in vloc_by_loc:
            asc_req("PATCH", f"/v1/appStoreVersionLocalizations/{vloc_by_loc[loc]}", token, {"data": {"type": "appStoreVersionLocalizations", "id": vloc_by_loc[loc], "attributes": full_attrs}})
        else:
            _, created_vl = asc_req("POST", "/v1/appStoreVersionLocalizations", token, {"data": {"type": "appStoreVersionLocalizations", "attributes": {"locale": loc, **full_attrs}, "relationships": {"appStoreVersion": {"data": {"type": "appStoreVersions", "id": ver_id}}}}})
            vloc_by_loc[loc] = created_vl["data"]["id"]

    en_vloc_id = vloc_by_loc["en-US"]
    upload_screenshots(token, en_vloc_id, "APP_IPHONE_61", IPHONE_DIR)
    upload_screenshots(token, en_vloc_id, "APP_IPAD_PRO_3GEN_129", IPAD_DIR)

    # Copy review contact from Opal Rush in-memory (NEVER print contact fields)
    _, opal_rd = asc_req("GET", f"/v1/appStoreVersions/{OPAL_RUSH_VER_ID}/appStoreReviewDetail", token)
    src = opal_rd["data"]["attributes"]
    rd_attrs = {
        "contactFirstName": src["contactFirstName"],
        "contactLastName": src["contactLastName"],
        "contactPhone": src["contactPhone"],
        "contactEmail": src["contactEmail"],
        "demoAccountRequired": False,
        "notes": REVIEW_NOTES,
    }
    sc, ex_rd = asc_req("GET", f"/v1/appStoreVersions/{ver_id}/appStoreReviewDetail", token, allow_codes=(404,))
    if sc == 200 and ex_rd.get("data"):
        asc_req("PATCH", f"/v1/appStoreReviewDetails/{ex_rd['data']['id']}", token, {"data": {"type": "appStoreReviewDetails", "id": ex_rd["data"]["id"], "attributes": rd_attrs}})
    else:
        asc_req("POST", "/v1/appStoreReviewDetails", token, {"data": {"type": "appStoreReviewDetails", "attributes": rd_attrs, "relationships": {"appStoreVersion": {"data": {"type": "appStoreVersions", "id": ver_id}}}}})

    _, pts = asc_req("GET", f"/v1/apps/{app_id}/appPricePoints?filter[territory]=USA&limit=10", token)
    free_pt = next(p for p in pts["data"] if float(p["attributes"]["customerPrice"]) == 0.0)
    asc_req(
        "POST",
        "/v1/appPriceSchedules",
        token,
        {
            "data": {"type": "appPriceSchedules", "relationships": {"app": {"data": {"type": "apps", "id": app_id}}, "baseTerritory": {"data": {"type": "territories", "id": "USA"}}, "manualPrices": {"data": [{"type": "appPrices", "id": "${free}"}]}}},
            "included": [{"type": "appPrices", "id": "${free}", "attributes": {"startDate": None}, "relationships": {"appPricePoint": {"data": {"type": "appPricePoints", "id": free_pt["id"]}}}}],
        },
        allow_codes=(409,),
    )

    _, terrs = asc_req("GET", "/v1/territories?limit=200", token)
    t_ids = [t["id"] for t in terrs["data"]]
    asc_req(
        "POST",
        "/v2/appAvailabilities",
        token,
        {
            "data": {"type": "appAvailabilities", "attributes": {"availableInNewTerritories": False}, "relationships": {"app": {"data": {"type": "apps", "id": app_id}}, "territoryAvailabilities": {"data": [{"type": "territoryAvailabilities", "id": f"${{ta_{t}}}"} for t in t_ids]}}},
            "included": [{"type": "territoryAvailabilities", "id": f"${{ta_{t}}}", "attributes": {"available": t != "CHN", "releaseDate": None, "preOrderEnabled": False}, "relationships": {"territory": {"data": {"type": "territories", "id": t}}}} for t in t_ids],
        },
        allow_codes=(409,),
    )
    iap_id = configure_iap(token, app_id)
    print("CONFIGURE_ALL_COMPLETE")
    return app_id, ver_id, iap_id


def dispatch_cloud_build() -> None:
    proc = subprocess.run(["git", "credential", "fill"], input="protocol=https\nhost=github.com\n\n", text=True, capture_output=True, check=True)
    gh_token = dict(l.split("=", 1) for l in proc.stdout.splitlines() if "=" in l)["password"].strip()
    data = json.dumps({"ref": "main", "inputs": {"upload_to_app_store": True}}).encode("utf-8")
    req = urllib.request.Request(
        "https://api.github.com/repos/625382777/cleanscan/actions/workflows/mobile-release.yml/dispatches",
        data=data,
        method="POST",
        headers={"Authorization": f"Bearer {gh_token}", "Accept": "application/vnd.github+json", "Content-Type": "application/json", "User-Agent": "LuckStone-Release/1.0"},
    )
    with urllib.request.urlopen(req, timeout=25) as r:
        print("DISPATCH_UPLOAD_HTTP:", r.status)


def attach_build_only(token: str) -> str:
    app, ver = find_app_and_version(token)
    app_id, ver_id = app["id"], ver["id"]
    _, builds = asc_req("GET", f"/v1/builds?filter[app]={app_id}&sort=-uploadedDate&limit=5", token)
    valid_build = next((b for b in builds.get("data", []) if b["attributes"].get("processingState") == "VALID"), None)
    assert valid_build, "No VALID build found on ASC yet"
    if valid_build["attributes"].get("usesNonExemptEncryption") is None:
        asc_req("PATCH", f"/v1/builds/{valid_build['id']}", token, {"data": {"type": "builds", "id": valid_build["id"], "attributes": {"usesNonExemptEncryption": False}}})
    asc_req("PATCH", f"/v1/appStoreVersions/{ver_id}/relationships/build", token, {"data": {"type": "builds", "id": valid_build["id"]}})
    print(f"ATTACHED_VALID_BUILD: version={valid_build['attributes'].get('version')} id={valid_build['id']} state={ver['attributes'].get('appStoreState')}")
    return valid_build["id"]


def submit_only(token: str) -> None:
    app, ver = find_app_and_version(token)
    app_id, ver_id = app["id"], ver["id"]
    attach_build_only(token)

    _, iaps = asc_req("GET", f"/v1/apps/{app_id}/inAppPurchasesV2?filter[productId]={PRO_PRODUCT_ID}", token)
    iap_id = iaps["data"][0]["id"]
    _, iap_vers = asc_req("GET", f"/v2/inAppPurchases/{iap_id}/versions", token)
    iap_ver_id = iap_vers["data"][0]["id"]

    _, subs = asc_req("GET", f"/v1/apps/{app_id}/reviewSubmissions?filter[state]=READY_FOR_REVIEW,UNRESOLVED_ISSUES", token)
    draft = subs["data"][0] if subs.get("data") else None
    sub_id = (
        draft["id"]
        if draft
        else asc_req("POST", "/v1/reviewSubmissions", token, {"data": {"type": "reviewSubmissions", "attributes": {"platform": "IOS"}, "relationships": {"app": {"data": {"type": "apps", "id": app_id}}}}})[1]["data"]["id"]
    )
    _, ex_items = asc_req("GET", f"/v1/reviewSubmissions/{sub_id}/items?include=appStoreVersion,inAppPurchaseVersion", token)
    attached = set()
    for it in ex_items.get("data", []):
        for rk in ("appStoreVersion", "inAppPurchaseVersion"):
            rd = (it.get("relationships", {}).get(rk) or {}).get("data")
            if rd:
                attached.add(rd["id"])
    if ver_id not in attached:
        asc_req("POST", "/v1/reviewSubmissionItems", token, {"data": {"type": "reviewSubmissionItems", "relationships": {"reviewSubmission": {"data": {"type": "reviewSubmissions", "id": sub_id}}, "appStoreVersion": {"data": {"type": "appStoreVersions", "id": ver_id}}}}})
    if iap_ver_id not in attached:
        asc_req("POST", "/v1/reviewSubmissionItems", token, {"data": {"type": "reviewSubmissionItems", "relationships": {"reviewSubmission": {"data": {"type": "reviewSubmissions", "id": sub_id}}, "inAppPurchaseVersion": {"data": {"type": "inAppPurchaseVersions", "id": iap_ver_id}}}}})
    try:
        asc_req("PATCH", f"/v1/reviewSubmissions/{sub_id}", token, {"data": {"type": "reviewSubmissions", "id": sub_id, "attributes": {"submitted": True}}})
    except RuntimeError as exc:
        if "EU" in str(exc) or "TRADER" in str(exc):
            configure_iap(token, app_id, exclude_eu=True)
            asc_req("PATCH", f"/v1/reviewSubmissions/{sub_id}", token, {"data": {"type": "reviewSubmissions", "id": sub_id, "attributes": {"submitted": True}}})
        else:
            raise
    print(f"SUBMITTED_CLEANSCAN_V1_AND_IAP: {sub_id}")


def print_status(token: str) -> None:
    app, ver = find_app_and_version(token)
    print(f"App: {app['attributes'].get('name')} | id={app['id']} | Version {ver['attributes'].get('versionString')} state={ver['attributes'].get('appStoreState')}")
    _, builds = asc_req("GET", f"/v1/builds?filter[app]={app['id']}&sort=-uploadedDate&limit=3", token)
    for b in builds.get("data", []):
        print(f"  Build {b['attributes'].get('version')} id={b['id']} processingState={b['attributes'].get('processingState')}")
    _, iaps = asc_req("GET", f"/v1/apps/{app['id']}/inAppPurchasesV2?limit=5", token)
    for iap in iaps.get("data", []):
        print(f"  IAP {iap['attributes'].get('productId')} id={iap['id']} state={iap['attributes'].get('state')}")


def main() -> int:
    parser = argparse.ArgumentParser()
    parser.add_argument("--register-bundle-id", action="store_true")
    parser.add_argument("--status", action="store_true")
    parser.add_argument("--configure", action="store_true")
    parser.add_argument("--upload-build-only", action="store_true")
    parser.add_argument("--attach-build-only", action="store_true")
    parser.add_argument("--submit-only", action="store_true")
    args = parser.parse_args()
    token = make_token()
    if args.register_bundle_id:
        register_bundle_id(token)
    elif args.configure:
        configure_all(token)
    elif args.upload_build_only:
        dispatch_cloud_build()
    elif args.attach_build_only:
        attach_build_only(token)
    elif args.submit_only:
        submit_only(token)
    else:
        print_status(token)
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
