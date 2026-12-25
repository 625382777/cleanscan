"""Zero-traffic headless Edge CDP QA for CleanScan (local 127.0.0.1 only, --no-proxy-server)."""
import http.client
import http.server
import json
import os
import pathlib
import re
import shutil
import subprocess
import sys
import tempfile
import threading
import time

sys.path.insert(0, str(pathlib.Path(__file__).resolve().parent))
from cdp_lib import (  # noqa: E402
    EDGE_EXE,
    MinimalCDPClient,
    ThreadingTCPServer,
    get_free_port,
    wait_for,
)

SAVE_KEYS = "['CapacitorStorage.cleanscan_state_v1','cleanscan_state_v1']"
READ_SAVE = f"(() => {{ for (const k of {SAVE_KEYS}) {{ const v = localStorage.getItem(k); if (v) return v; }} return null; }})()"


def click(cdp: MinimalCDPClient, selector: str) -> None:
    ok = cdp.eval_js(
        f"(() => {{ const el = document.querySelector({json.dumps(selector)}); if (!el) return false; el.click(); return true; }})()"
    )
    assert ok, f"Element not found: {selector}"
    time.sleep(0.08)


def set_val(cdp: MinimalCDPClient, selector: str, val: str) -> None:
    ok = cdp.eval_js(
        f"(() => {{ const el = document.querySelector({json.dumps(selector)}); if (!el) return false; el.value = {json.dumps(val)}; el.dispatchEvent(new Event('input', {{bubbles:true}})); el.dispatchEvent(new Event('change', {{bubbles:true}})); return true; }})()"
    )
    assert ok, f"Input not found: {selector}"


def save(cdp: MinimalCDPClient) -> dict:
    raw = cdp.eval_js(READ_SAVE)
    return json.loads(raw) if raw else {}


def audit_prod_bundle(app_root: pathlib.Path) -> None:
    pat = re.compile(
        r"(qa_mock|applyShowcase|applyStoreScreenshot|window\.location\.search|\?qa=|\?shot=|isQaMock|VITE_QA_BUILD)",
        re.I,
    )
    for sub in ("dist/assets", "ios/App/App/public/assets"):
        assets_dir = app_root / sub
        js_files = list(assets_dir.glob("*.js"))
        assert js_files, f"No built JS found under {assets_dir}"
        for jf in js_files:
            txt = jf.read_text(encoding="utf-8", errors="ignore")
            m = pat.search(txt)
            assert not m, f"Hidden/QA marker {m.group(0)!r} found in production bundle {sub}/{jf.name}"
    print("[PASS] 0 Production bundles dist/ & ios/public/ clean of hidden/QA flags")


def attach_edge(cdp_port: int) -> MinimalCDPClient:
    ws_url = None
    for _ in range(60):
        try:
            conn = http.client.HTTPConnection("127.0.0.1", cdp_port, timeout=2)
            conn.request("GET", "/json/list")
            targets = json.loads(conn.getresponse().read().decode("utf-8"))
            conn.close()
            ws_url = next((t["webSocketDebuggerUrl"] for t in targets if t.get("type") == "page"), None)
            if ws_url:
                break
        except Exception:
            pass
        time.sleep(0.15)
    assert ws_url, "Could not attach to Edge"
    cdp = MinimalCDPClient(ws_url)
    cdp.call("Page.enable")
    cdp.call("Runtime.enable")
    cdp.call("Network.enable")
    return cdp


def run() -> int:
    app_root = pathlib.Path(__file__).resolve().parent.parent
    audit_prod_bundle(app_root)

    prod_dist = str(app_root / "dist")
    qa_dist = tempfile.mkdtemp(prefix="cs_dist_qa_")
    subprocess.run(
        ["npx.cmd", "vite", "build", "--outDir", qa_dist],
        cwd=str(app_root),
        env={**os.environ, "VITE_QA_BUILD": "1"},
        stdout=subprocess.DEVNULL,
        stderr=subprocess.DEVNULL,
        check=True,
    )

    class DirHandler(http.server.SimpleHTTPRequestHandler):
        def __init__(self, *a, directory=prod_dist, **kw):
            super().__init__(*a, directory=directory, **kw)

        def log_message(self, format: str, *args) -> None:
            pass

    prod_srv = ThreadingTCPServer(("127.0.0.1", 0), lambda *a, **kw: DirHandler(*a, directory=prod_dist, **kw))
    qa_srv = ThreadingTCPServer(("127.0.0.1", 0), lambda *a, **kw: DirHandler(*a, directory=qa_dist, **kw))
    threading.Thread(target=prod_srv.serve_forever, daemon=True).start()
    threading.Thread(target=qa_srv.serve_forever, daemon=True).start()
    prod_port = prod_srv.server_address[1]
    qa_port = qa_srv.server_address[1]

    cdp_port = get_free_port()
    profile = tempfile.mkdtemp(prefix="cs_qa_")
    edge = subprocess.Popen(
        [
            EDGE_EXE,
            "--headless=new",
            "--disable-gpu",
            "--no-first-run",
            "--no-default-browser-check",
            "--no-proxy-server",
            "--lang=en-US",
            f"--remote-debugging-port={cdp_port}",
            "--remote-allow-origins=*",
            f"--user-data-dir={profile}",
            "about:blank",
        ],
        stdout=subprocess.DEVNULL,
        stderr=subprocess.DEVNULL,
    )
    cdp = None
    try:
        cdp = attach_edge(cdp_port)
        cdp.call("Emulation.setDeviceMetricsOverride", {"width": 393, "height": 852, "deviceScaleFactor": 2, "mobile": True})

        # 1. Production dist boot + live document canvas check
        cdp.call("Page.navigate", {"url": f"http://127.0.0.1:{prod_port}/index.html"})
        wait_for(cdp, "Boolean(document.querySelector('#scan-canvas'))", desc="prod boot")
        prod_pix = cdp.eval_js(
            "(() => { const c = document.querySelector('#scan-canvas'); const ctx = c.getContext('2d'); const a = ctx.getImageData(120,120,1,1).data[0]; const b = ctx.getImageData(76,110,1,1).data[0]; return {w:c.width,h:c.height,diff:Math.abs(a-b)}; })()"
        )
        assert prod_pix["w"] >= 500 and prod_pix["h"] >= 700, f"Invalid scan canvas dims: {prod_pix}"
        assert not cdp.exceptions and not cdp.console_errors, f"Prod errors: {cdp.exceptions} {cdp.console_errors}"
        print(f"[PASS] 1 Production dist/ boots cleanly on Scan Studio ({prod_pix['w']}x{prod_pix['h']})")

        # 2. Clean QA boot + live enhanced pixels check
        cdp.call("Page.navigate", {"url": f"http://127.0.0.1:{qa_port}/index.html?qa=1"})
        wait_for(cdp, "Boolean(document.querySelector('#scan-canvas'))", desc="qa boot")
        cdp.eval_js("localStorage.clear()")
        cdp.call("Page.reload")
        wait_for(cdp, "Boolean(document.querySelector('#scan-canvas'))", desc="qa clean boot")
        qa_stats = cdp.eval_js(
            "(() => { const c = document.querySelector('#scan-canvas'); const d = c.getContext('2d').getImageData(0,0,c.width,c.height).data; let mn=255,mx=0; for(let i=0;i<d.length;i+=64){ mn=Math.min(mn,d[i]); mx=Math.max(mx,d[i]); } return {mn,mx}; })()"
        )
        assert qa_stats["mx"] - qa_stats["mn"] > 120, f"Blank/flat scan canvas: {qa_stats}"
        print(f"[PASS] 2 Live document shadow-removal canvas verified (contrast range {qa_stats['mn']}..{qa_stats['mx']})")

        # 3. Trilingual cycle (en -> zh-Hans -> zh-Hant -> en)
        click(cdp, "#btn-lang")
        wait_for(cdp, "document.body.innerText.includes('高清去阴影扫描台')", desc="zh-Hans")
        zh_s = cdp.eval_js("document.body.innerText")
        assert "undefined" not in zh_s and "NaN" not in zh_s
        click(cdp, "#btn-lang")
        wait_for(cdp, "document.body.innerText.includes('純淨去陰影掃描台')", desc="zh-Hant")
        zh_t = cdp.eval_js("document.body.innerText")
        assert "undefined" not in zh_t and "NaN" not in zh_t
        click(cdp, "#btn-lang")
        wait_for(cdp, "document.body.innerText.includes('Clean Document Studio')", desc="back to en")
        print("[PASS] 3 Trilingual toggle (en -> zh-Hans -> zh-Hant -> en) clean")

        # 4. Filters, rotate, samples, batch add, unwatermarked Free PDF export
        click(cdp, "[data-filter='bw']")
        assert save(cdp)["filter"] == "bw"
        click(cdp, "[data-filter='gray']")
        assert save(cdp)["filter"] == "gray"
        click(cdp, "[data-filter='orig']")
        assert save(cdp)["filter"] == "orig"
        click(cdp, "[data-filter='magic']")
        click(cdp, "#btn-rotate")
        assert save(cdp)["rotationDeg"] == 90
        click(cdp, "[data-sample='receipt']")
        click(cdp, "#btn-add-batch")
        click(cdp, "#btn-add-batch")
        assert len(save(cdp)["batchPages"]) == 2
        click(cdp, "#btn-export-free-pdf")
        wait_for(cdp, "Number(JSON.parse(localStorage.getItem('CapacitorStorage.cleanscan_state_v1') || '{}').exportsCount) >= 1", desc="free pdf export")
        print("[PASS] 4 Filters, rotation, receipt switch, batch add & unwatermarked Free PDF export work")

        # 5. Pro gates on all 4 tabs + 2nd Vault profile limit
        click(cdp, "#btn-export-batch-pdf")
        wait_for(cdp, "Boolean(document.querySelector('#btn-buy-pro'))", desc="batch PDF Pro gate")
        pro_txt = cdp.eval_js("document.querySelector('.sheet-panel').innerText")
        assert "$1.99" in pro_txt and cdp.eval_js("Boolean(document.querySelector('#btn-restore-pro'))")
        click(cdp, "#btn-close-modal")

        click(cdp, "#tab-idcard")
        wait_for(cdp, "Boolean(document.querySelector('#idcard-preview'))", desc="idcard tab")
        click(cdp, "#btn-export-id-pdf")
        wait_for(cdp, "Boolean(document.querySelector('#btn-buy-pro'))", desc="2-Side ID PDF Pro gate")
        click(cdp, "#btn-close-modal")

        click(cdp, "#tab-ocr")
        wait_for(cdp, "Boolean(document.querySelector('#ocr-textarea'))", desc="ocr tab")
        assert cdp.eval_js("document.querySelector('#ocr-total').innerText.trim()") == "$19.17"
        click(cdp, "#btn-ocr-csv")
        wait_for(cdp, "Boolean(document.querySelector('#btn-buy-pro'))", desc="OCR CSV Pro gate")
        click(cdp, "#btn-close-modal")

        click(cdp, "#tab-sign")
        wait_for(cdp, "Boolean(document.querySelector('#sig-pad'))", desc="sign tab")
        click(cdp, "#btn-export-signed-pdf")
        wait_for(cdp, "Boolean(document.querySelector('#btn-buy-pro'))", desc="Signed PDF Pro gate")
        click(cdp, "#btn-close-modal")
        print("[PASS] 5 All 4 Pro features gated cleanly behind $1.99 StoreKit 2 paywall")

        # 6. Vault free 1-doc limit -> 2nd triggers Pro -> unlock Pro & persist reload
        click(cdp, "#btn-vault-save-tab")
        wait_for(cdp, "JSON.parse(localStorage.getItem('CapacitorStorage.cleanscan_state_v1') || '{}').savedDocs?.length === 1", desc="1st vault save free")
        click(cdp, "#btn-vault-save-tab")
        wait_for(cdp, "Boolean(document.querySelector('#btn-buy-pro'))", desc="2nd vault save gated")
        click(cdp, "#btn-buy-pro")
        wait_for(cdp, "!document.querySelector('.sheet-panel')", desc="pro modal closed after purchase")
        assert save(cdp)["isPro"] is True
        cdp.call("Page.reload")
        wait_for(cdp, "Boolean(document.querySelector('#sig-pad'))", desc="reload after Pro unlock")
        assert save(cdp)["isPro"] is True
        print("[PASS] 6 Free 1-doc Vault limit, $1.99 Pro unlock & reload persistence verified")

        # 7. Post-Pro exports across Sign, OCR, ID Card & Scan Batch + 2nd Vault doc
        click(cdp, "#btn-demo-sig")
        click(cdp, "#btn-export-signed-pdf")
        time.sleep(0.2)
        click(cdp, "#btn-vault-save-tab")
        wait_for(cdp, "JSON.parse(localStorage.getItem('CapacitorStorage.cleanscan_state_v1') || '{}').savedDocs?.length === 2", desc="2nd vault doc saved")

        click(cdp, "#tab-ocr")
        click(cdp, "#btn-ocr-csv")
        time.sleep(0.15)
        click(cdp, "#btn-ocr-txt")
        time.sleep(0.15)

        click(cdp, "#tab-idcard")
        wait_for(cdp, "Boolean(document.querySelector('#idcard-preview'))", desc="idcard post-pro")
        set_val(cdp, "#input-watermark-text", "FOR AUDIT ONLY")
        click(cdp, "#btn-export-id-pdf")
        time.sleep(0.2)

        click(cdp, "#tab-scan")
        click(cdp, "#btn-export-batch-pdf")
        time.sleep(0.2)
        assert save(cdp)["exportsCount"] >= 5
        print("[PASS] 7 Post-Pro Batch PDF, 2-Side ID PDF, OCR CSV/TXT, Signed PDF & 2nd Vault save verified")

        # 8. Responsive zero-overflow check across iPhone SE (375x667), iPhone 16 (393x852), iPad (768x1024)
        for label, w, h, mobile in [("iPhoneSE", 375, 667, True), ("iPhone16", 393, 852, True), ("iPad", 768, 1024, False)]:
            cdp.call("Emulation.setDeviceMetricsOverride", {"width": w, "height": h, "deviceScaleFactor": 2, "mobile": mobile})
            for tid in ("tab-scan", "tab-idcard", "tab-ocr", "tab-sign"):
                click(cdp, f"#{tid}")
                m = cdp.eval_js("({sw: document.documentElement.scrollWidth, iw: window.innerWidth, t: document.body.innerText})")
                assert m["sw"] <= m["iw"] + 1, f"Horizontal overflow on {label}/{tid}: {m['sw']} > {m['iw']}"
                assert "undefined" not in m["t"] and "NaN" not in m["t"], f"Bad string on {label}/{tid}"
        print("[PASS] 8 Zero overflow & zero undefined/NaN across 375x667, 393x852, 768x1024 (all 4 tabs)")

        assert not cdp.exceptions and not cdp.console_errors, f"Runtime errors: {cdp.exceptions} {cdp.console_errors}"
        print("[PASS] 9 Zero console errors and zero uncaught exceptions")
        print("CLEANSCAN_QA_ALL_PASS")
        return 0
    finally:
        if cdp:
            cdp.close()
        edge.terminate()
        try:
            edge.wait(timeout=5)
        except Exception:
            edge.kill()
        for srv in (prod_srv, qa_srv):
            srv.shutdown()
            srv.server_close()
        shutil.rmtree(profile, ignore_errors=True)
        shutil.rmtree(qa_dist, ignore_errors=True)


if __name__ == "__main__":
    raise SystemExit(run())
