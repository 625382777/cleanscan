import Foundation
import StoreKit
import Capacitor
import UIKit
import Vision
import VisionKit
import CoreImage
import Photos
import PDFKit

@objc(StoreKitPlugin)
public class StoreKitPlugin: CAPPlugin, CAPBridgedPlugin {
    public let identifier = "StoreKitPlugin"
    public let jsName = "StoreKit"
    public let pluginMethods: [CAPPluginMethod] = [
        CAPPluginMethod(name: "getProduct", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "purchase", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "restorePurchases", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "getEntitlements", returnType: CAPPluginReturnPromise)
    ]

    private var updatesTask: Task<Void, Never>?

    override public func load() {
        updatesTask = Task.detached(priority: .background) { [weak self] in
            for await result in Transaction.updates {
                if case .verified(let transaction) = result {
                    await transaction.finish()
                    let ids = await Self.collectEntitlements()
                    await MainActor.run { [weak self] in
                        self?.notifyListeners("entitlementUpdated", data: [
                            "entitledProductIds": ids
                        ])
                    }
                }
            }
        }
    }

    deinit {
        updatesTask?.cancel()
    }

    private static func collectEntitlements() async -> [String] {
        var ids = Set<String>()
        for await result in Transaction.currentEntitlements {
            if case .verified(let transaction) = result, transaction.revocationDate == nil {
                ids.insert(transaction.productID)
            }
        }
        return Array(ids).sorted()
    }

    @objc func getProduct(_ call: CAPPluginCall) {
        guard let productId = call.getString("productId"), !productId.isEmpty else {
            call.reject("Missing productId")
            return
        }
        Task {
            do {
                let products = try await Product.products(for: [productId])
                if let product = products.first {
                    call.resolve([
                        "available": true,
                        "id": product.id,
                        "displayName": product.displayName,
                        "description": product.description,
                        "displayPrice": product.displayPrice
                    ])
                } else {
                    call.resolve([
                        "available": false,
                        "id": productId
                    ])
                }
            } catch {
                call.reject("Failed to load product: \(error.localizedDescription)")
            }
        }
    }

    @objc func purchase(_ call: CAPPluginCall) {
        guard let productId = call.getString("productId"), !productId.isEmpty else {
            call.reject("Missing productId")
            return
        }
        Task { @MainActor in
            do {
                let products = try await Product.products(for: [productId])
                guard let product = products.first else {
                    call.reject("Product is not currently available from the App Store.")
                    return
                }
                let result = try await product.purchase()
                switch result {
                case .success(let verification):
                    switch verification {
                    case .verified(let transaction):
                        await transaction.finish()
                        call.resolve([
                            "status": "purchased",
                            "productId": transaction.productID,
                            "transactionId": String(transaction.id)
                        ])
                    case .unverified(_, let error):
                        call.reject("Transaction verification failed: \(error.localizedDescription)")
                    }
                case .userCancelled:
                    call.resolve(["status": "cancelled"])
                case .pending:
                    call.resolve(["status": "pending"])
                @unknown default:
                    call.resolve(["status": "cancelled"])
                }
            } catch {
                call.reject("Purchase failed: \(error.localizedDescription)")
            }
        }
    }

    @objc func restorePurchases(_ call: CAPPluginCall) {
        Task {
            do {
                try await AppStore.sync()
                let ids = await Self.collectEntitlements()
                call.resolve(["entitledProductIds": ids])
            } catch {
                call.reject("Restore failed: \(error.localizedDescription)")
            }
        }
    }

    @objc func getEntitlements(_ call: CAPPluginCall) {
        Task {
            let ids = await Self.collectEntitlements()
            call.resolve(["entitledProductIds": ids])
        }
    }
}

@objc(VisionScannerPlugin)
public class VisionScannerPlugin: CAPPlugin, CAPBridgedPlugin, VNDocumentCameraViewControllerDelegate {
    public let identifier = "VisionScannerPlugin"
    public let jsName = "VisionScanner"
    public let pluginMethods: [CAPPluginMethod] = [
        CAPPluginMethod(name: "scanDocumentCamera", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "recognizeText", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "detectDocumentQuad", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "shareFile", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "saveImageToPhotos", returnType: CAPPluginReturnPromise)
    ]

    private var activeCameraCall: CAPPluginCall?

    private static func decodeBase64Data(_ rawBase64: String) -> Data? {
        var clean = rawBase64
        if let comma = clean.firstIndex(of: ",") {
            clean = String(clean[clean.index(after: comma)...])
        }
        clean = clean.trimmingCharacters(in: .whitespacesAndNewlines)
        return Data(base64Encoded: clean, options: .ignoreUnknownCharacters)
    }

    private static func decodeImage(_ rawBase64: String) -> UIImage? {
        guard let data = decodeBase64Data(rawBase64) else { return nil }
        return UIImage(data: data)
    }

    private static func normalizeUp(_ image: UIImage, maxDim: CGFloat = 1800) -> UIImage {
        let size = image.size
        guard size.width > 0 && size.height > 0 else { return image }
        let scale = min(1.0, maxDim / max(size.width, size.height))
        let target = CGSize(width: max(1, round(size.width * scale)), height: max(1, round(size.height * scale)))
        let format = UIGraphicsImageRendererFormat()
        format.scale = 1.0
        format.opaque = true
        return UIGraphicsImageRenderer(size: target, format: format).image { _ in
            image.draw(in: CGRect(origin: .zero, size: target))
        }
    }

    @objc func scanDocumentCamera(_ call: CAPPluginCall) {
        DispatchQueue.main.async { [weak self] in
            guard let self = self else { return }
            guard VNDocumentCameraViewController.isSupported else {
                call.resolve(["cancelled": true, "reason": "unsupported"])
                return
            }
            guard let vc = self.bridge?.viewController else {
                call.resolve(["cancelled": true, "reason": "no_view_controller"])
                return
            }
            if let pending = self.activeCameraCall {
                pending.resolve(["cancelled": true])
            }
            self.activeCameraCall = call
            let cam = VNDocumentCameraViewController()
            cam.delegate = self
            vc.present(cam, animated: true)
        }
    }

    public func documentCameraViewController(_ controller: VNDocumentCameraViewController, didFinishWith scan: VNDocumentCameraScan) {
        let call = self.activeCameraCall
        self.activeCameraCall = nil
        let count = min(scan.pageCount, 12)
        var rawImages: [UIImage] = []
        rawImages.reserveCapacity(count)
        for idx in 0..<count {
            rawImages.append(scan.imageOfPage(at: idx))
        }
        controller.dismiss(animated: true) {
            DispatchQueue.global(qos: .userInitiated).async {
                var pages: [String] = []
                pages.reserveCapacity(rawImages.count)
                for img in rawImages {
                    let norm = Self.normalizeUp(img, maxDim: 1800)
                    if let jpg = norm.jpegData(compressionQuality: 0.86) {
                        pages.append("data:image/jpeg;base64," + jpg.base64EncodedString())
                    }
                }
                call?.resolve([
                    "cancelled": pages.isEmpty,
                    "pages": pages
                ])
            }
        }
    }

    public func documentCameraViewControllerDidCancel(_ controller: VNDocumentCameraViewController) {
        let call = self.activeCameraCall
        self.activeCameraCall = nil
        controller.dismiss(animated: true) {
            call?.resolve(["cancelled": true, "pages": []])
        }
    }

    public func documentCameraViewController(_ controller: VNDocumentCameraViewController, didFailWithError error: Error) {
        let call = self.activeCameraCall
        self.activeCameraCall = nil
        controller.dismiss(animated: true) {
            call?.reject("Document scan failed: \(error.localizedDescription)")
        }
    }

    @objc func recognizeText(_ call: CAPPluginCall) {
        guard let rawB64 = call.getString("imageBase64"), !rawB64.isEmpty,
              let decoded = Self.decodeImage(rawB64) else {
            call.reject("Missing or invalid imageBase64")
            return
        }

        Task.detached(priority: .userInitiated) {
            let norm = Self.normalizeUp(decoded, maxDim: 2000)
            guard let cgImage = norm.cgImage else {
                call.resolve(["text": "", "lines": [], "engine": "fallback"])
                return
            }

            let req = VNRecognizeTextRequest()
            req.recognitionLevel = .accurate
            req.usesLanguageCorrection = true
            req.recognitionLanguages = ["zh-Hans", "zh-Hant", "en-US", "ja-JP"]

            let handler = VNImageRequestHandler(cgImage: cgImage, orientation: .up, options: [:])
            do {
                try handler.perform([req])
            } catch {
                call.resolve(["text": "", "lines": [], "engine": "fallback"])
                return
            }

            let obs = (req.results ?? []).compactMap { item -> (text: String, midY: CGFloat, minX: CGFloat)? in
                guard let top = item.topCandidates(1).first else { return nil }
                let str = top.string.trimmingCharacters(in: .whitespacesAndNewlines)
                guard !str.isEmpty else { return nil }
                let bb = item.boundingBox
                return (str, bb.midY, bb.minX)
            }

            // Strictly transitive top-to-bottom sort first, then group by Y line and sort left-to-right.
            let ySorted = obs.sorted { $0.midY > $1.midY }
            var rows: [[(text: String, midY: CGFloat, minX: CGFloat)]] = []
            for item in ySorted {
                if let lastRow = rows.last, let anchor = lastRow.first, abs(item.midY - anchor.midY) <= 0.018 {
                    rows[rows.count - 1].append(item)
                } else {
                    rows.append([item])
                }
            }

            var lines: [String] = []
            for row in rows {
                let ordered = row.sorted { $0.minX < $1.minX }
                let joined = ordered.map { $0.text }.joined(separator: "  ")
                if !joined.isEmpty {
                    lines.append(joined)
                }
            }

            call.resolve([
                "text": lines.joined(separator: "\n"),
                "lines": lines,
                "engine": "vision"
            ])
        }
    }

    @objc func detectDocumentQuad(_ call: CAPPluginCall) {
        guard let rawB64 = call.getString("imageBase64"), !rawB64.isEmpty,
              let decoded = Self.decodeImage(rawB64) else {
            call.reject("Missing or invalid imageBase64")
            return
        }

        Task.detached(priority: .userInitiated) {
            let norm = Self.normalizeUp(decoded, maxDim: 1600)
            guard let cgImage = norm.cgImage else {
                call.resolve(["quad": NSNull()])
                return
            }

            let req = VNDetectDocumentSegmentationRequest()
            let handler = VNImageRequestHandler(cgImage: cgImage, orientation: .up, options: [:])
            do {
                try handler.perform([req])
            } catch {
                call.resolve(["quad": NSNull()])
                return
            }

            guard let doc = req.results?.first else {
                call.resolve(["quad": NSNull()])
                return
            }

            func clampPt(_ p: CGPoint) -> [String: Double] {
                let x = min(1.0, max(0.0, Double(p.x)))
                let y = min(1.0, max(0.0, 1.0 - Double(p.y)))
                return ["x": x, "y": y]
            }

            call.resolve([
                "quad": [
                    "tl": clampPt(doc.topLeft),
                    "tr": clampPt(doc.topRight),
                    "br": clampPt(doc.bottomRight),
                    "bl": clampPt(doc.bottomLeft)
                ]
            ])
        }
    }

    @objc func shareFile(_ call: CAPPluginCall) {
        guard let rawB64 = call.getString("fileBase64"), !rawB64.isEmpty,
              let data = Self.decodeBase64Data(rawB64) else {
            call.reject("Missing or invalid fileBase64")
            return
        }
        let rawName = call.getString("fileName") ?? "CleanScan_Document.pdf"
        let safeName = URL(fileURLWithPath: rawName).lastPathComponent
        let cleanName = safeName.isEmpty ? "CleanScan_Document.pdf" : safeName
        let tempUrl = FileManager.default.temporaryDirectory.appendingPathComponent(cleanName)
        do {
            try data.write(to: tempUrl, options: .atomic)
        } catch {
            call.reject("Failed to prepare export file: \(error.localizedDescription)")
            return
        }

        DispatchQueue.main.async { [weak self] in
            guard let vc = self?.bridge?.viewController else {
                call.resolve(["shared": false, "error": "no_view_controller"])
                return
            }
            let activityVC = UIActivityViewController(activityItems: [tempUrl], applicationActivities: nil)
            if let pop = activityVC.popoverPresentationController {
                pop.sourceView = vc.view
                pop.sourceRect = CGRect(x: vc.view.bounds.midX, y: vc.view.bounds.midY, width: 1, height: 1)
                pop.permittedArrowDirections = []
            }
            vc.present(activityVC, animated: true) {
                call.resolve(["shared": true])
            }
        }
    }

    @objc func saveImageToPhotos(_ call: CAPPluginCall) {
        guard let rawB64 = call.getString("imageBase64"), !rawB64.isEmpty,
              let img = Self.decodeImage(rawB64) else {
            call.resolve(["saved": false, "error": "Invalid image data"])
            return
        }

        Task {
            let status = await PHPhotoLibrary.requestAuthorization(for: .addOnly)
            guard status == .authorized || status == .limited else {
                call.resolve(["saved": false, "error": "Photo Library permission denied"])
                return
            }
            do {
                try await PHPhotoLibrary.shared().performChanges {
                    PHAssetChangeRequest.creationRequestForAsset(from: img)
                }
                call.resolve(["saved": true])
            } catch {
                call.resolve(["saved": false, "error": error.localizedDescription])
            }
        }
    }
}
