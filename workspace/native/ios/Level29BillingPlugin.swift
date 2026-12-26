import Foundation
import Capacitor
import StoreKit

@objc(Level29BillingPlugin)
public class Level29BillingPlugin: CAPPlugin, CAPBridgedPlugin {
    public let identifier = "Level29BillingPlugin"
    public let jsName = "Level29Billing"
    public let pluginMethods: [CAPPluginMethod] = [
        CAPPluginMethod(name: "getProducts", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "purchase", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "getEntitlements", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "restore", returnType: CAPPluginReturnPromise)
    ]
    private let allowed: Set<String> = [
        "com.level29ent.aftertheflood.supporter",
        "com.level29ent.aftertheflood.neon"
    ]
    private var updates: Task<Void, Never>?

    override public func load() {
        updates = Task { [weak self] in
            for await result in Transaction.updates {
                guard let self = self else { return }
                if case .verified(let transaction) = result,
                   self.allowed.contains(transaction.productID) {
                    await transaction.finish()
                    self.notifyListeners("entitlementsChanged", data: [:])
                }
            }
        }
    }

    deinit { updates?.cancel() }

    private func entitlements() async -> [String: Any] {
        var transactions: [[String: Any]] = []
        for await result in Transaction.currentEntitlements {
            if case .verified(let transaction) = result,
               allowed.contains(transaction.productID),
               transaction.productType == .nonConsumable,
               transaction.revocationDate == nil {
                transactions.append([
                    "productId": transaction.productID,
                    "transactionId": String(transaction.id),
                    "status": "purchased",
                    "verified": true
                ])
            }
        }
        return ["verified": true, "transactions": transactions]
    }

    @objc func getProducts(_ call: CAPPluginCall) {
        Task {
            do {
                let products = try await Product.products(for: Array(allowed))
                let rows: [[String: Any]] = products
                    .filter { $0.type == .nonConsumable }
                    .map { ["id": $0.id, "displayPrice": $0.displayPrice] }
                call.resolve(["products": rows])
            } catch { call.reject(error.localizedDescription) }
        }
    }

    @objc func purchase(_ call: CAPPluginCall) {
        guard let id = call.getString("productId"), allowed.contains(id) else {
            call.reject("Unknown product"); return
        }
        Task {
            do {
                guard let product = try await Product.products(for: [id]).first,
                      product.type == .nonConsumable else {
                    call.reject("Product unavailable"); return
                }
                switch try await product.purchase() {
                case .success(let result):
                    switch result {
                    case .verified(let transaction):
                        guard transaction.productID == id, transaction.revocationDate == nil else {
                            call.reject("Transaction could not be verified"); return
                        }
                        await transaction.finish()
                        call.resolve(["status": "purchased"])
                    case .unverified:
                        call.reject("Transaction could not be verified")
                    }
                case .pending: call.resolve(["status": "pending"])
                case .userCancelled: call.resolve(["status": "cancelled"])
                @unknown default: call.reject("Unknown purchase result")
                }
            } catch { call.reject(error.localizedDescription) }
        }
    }

    @objc func getEntitlements(_ call: CAPPluginCall) {
        Task { call.resolve(await entitlements()) }
    }

    @objc func restore(_ call: CAPPluginCall) {
        Task {
            do {
                try await AppStore.sync()
                call.resolve(await entitlements())
            } catch { call.reject(error.localizedDescription) }
        }
    }
}

// Register this controller as the root view controller in Main.storyboard,
// using custom class Level29BridgeViewController and module App.
class Level29BridgeViewController: CAPBridgeViewController {
    override open func capacitorDidLoad() {
        bridge?.registerPluginInstance(Level29BillingPlugin())
    }
}
