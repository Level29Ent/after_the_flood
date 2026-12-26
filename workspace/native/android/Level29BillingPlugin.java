package com.level29ent.aftertheflood;

import android.app.Activity;
import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.android.billingclient.api.*;
import java.util.*;

@CapacitorPlugin(name = "Level29Billing")
public class Level29BillingPlugin extends Plugin implements PurchasesUpdatedListener {
    private static final Set<String> ALLOWED = new HashSet<>(Arrays.asList(
        "com.level29ent.aftertheflood.supporter",
        "com.level29ent.aftertheflood.neon"
    ));
    private BillingClient client;
    private PluginCall pendingPurchase;
    private final Map<String, ProductDetails> products = new HashMap<>();

    private interface Ready { void run(); }

    @Override public void load() {
        client = BillingClient.newBuilder(getContext())
            .setListener(this)
            .enablePendingPurchases(PendingPurchasesParams.newBuilder().enableOneTimeProducts().build())
            .enableAutoServiceReconnection()
            .build();
    }

    private void connect(PluginCall call, Ready ready) {
        if (client.isReady()) { ready.run(); return; }
        client.startConnection(new BillingClientStateListener() {
            private boolean completed = false;
            @Override public void onBillingSetupFinished(BillingResult result) {
                if (completed) return;
                completed = true;
                if (result.getResponseCode() == BillingClient.BillingResponseCode.OK) ready.run();
                else call.reject("Google Play Billing unavailable: " + result.getDebugMessage());
            }
            @Override public void onBillingServiceDisconnected() {
                if (!completed) { completed = true; call.reject("Google Play Billing disconnected"); }
            }
        });
    }

    @PluginMethod public void getProducts(PluginCall call) {
        connect(call, () -> {
            List<QueryProductDetailsParams.Product> list = new ArrayList<>();
            for (String id : ALLOWED) {
                list.add(QueryProductDetailsParams.Product.newBuilder()
                    .setProductId(id).setProductType(BillingClient.ProductType.INAPP).build());
            }
            QueryProductDetailsParams params = QueryProductDetailsParams.newBuilder().setProductList(list).build();
            client.queryProductDetailsAsync(params, (result, details) -> {
                if (result.getResponseCode() != BillingClient.BillingResponseCode.OK) {
                    call.reject(result.getDebugMessage()); return;
                }
                JSArray rows = new JSArray();
                products.clear();
                for (ProductDetails p : details.getProductDetailsList()) {
                    ProductDetails.OneTimePurchaseOfferDetails offer = p.getOneTimePurchaseOfferDetails();
                    if (offer == null || !ALLOWED.contains(p.getProductId())) continue;
                    products.put(p.getProductId(), p);
                    JSObject row = new JSObject();
                    row.put("id", p.getProductId());
                    row.put("displayPrice", offer.getFormattedPrice());
                    rows.put(row);
                }
                JSObject out = new JSObject(); out.put("products", rows); call.resolve(out);
            });
        });
    }

    @PluginMethod public void purchase(PluginCall call) {
        String id = call.getString("productId");
        if (id == null || !ALLOWED.contains(id)) { call.reject("Unknown product"); return; }
        connect(call, () -> {
            ProductDetails p = products.get(id);
            if (p == null) { call.reject("Refresh the store and try again"); return; }
            if (pendingPurchase != null) { call.reject("A purchase is already in progress"); return; }
            Activity activity = getActivity();
            if (activity == null) { call.reject("Store activity unavailable"); return; }
            pendingPurchase = call;
            activity.runOnUiThread(() -> {
                BillingFlowParams.ProductDetailsParams item = BillingFlowParams.ProductDetailsParams.newBuilder()
                    .setProductDetails(p).build();
                BillingFlowParams params = BillingFlowParams.newBuilder()
                    .setProductDetailsParamsList(Collections.singletonList(item)).build();
                BillingResult result = client.launchBillingFlow(activity, params);
                if (result.getResponseCode() != BillingClient.BillingResponseCode.OK) finishPurchase(null, result);
            });
        });
    }

    private void finishPurchase(String status, BillingResult result) {
        PluginCall call = pendingPurchase;
        pendingPurchase = null;
        if (call == null) return;
        if (status != null) {
            JSObject out = new JSObject(); out.put("status", status); call.resolve(out);
        } else call.reject(result == null ? "Purchase failed" : "Purchase failed: " + result.getDebugMessage());
    }

    @Override public void onPurchasesUpdated(BillingResult result, List<Purchase> purchases) {
        int code = result.getResponseCode();
        if (code == BillingClient.BillingResponseCode.USER_CANCELED) {
            finishPurchase("cancelled", result); return;
        }
        if (code != BillingClient.BillingResponseCode.OK || purchases == null) {
            finishPurchase(null, result); return;
        }
        String status = null;
        for (Purchase p : purchases) {
            if (p.getPurchaseState() == Purchase.PurchaseState.PENDING) status = "pending";
            else if (p.getPurchaseState() == Purchase.PurchaseState.PURCHASED) {
                status = "purchased";
                acknowledge(p);
            }
        }
        finishPurchase(status, result);
        notifyListeners("entitlementsChanged", new JSObject());
    }

    private void acknowledge(Purchase p) {
        if (!p.isAcknowledged()) {
            client.acknowledgePurchase(AcknowledgePurchaseParams.newBuilder()
                .setPurchaseToken(p.getPurchaseToken()).build(), result -> {});
        }
    }

    @PluginMethod public void getEntitlements(PluginCall call) {
        connect(call, () -> client.queryPurchasesAsync(
            QueryPurchasesParams.newBuilder().setProductType(BillingClient.ProductType.INAPP).build(),
            (result, purchases) -> {
                if (result.getResponseCode() != BillingClient.BillingResponseCode.OK) {
                    call.reject(result.getDebugMessage()); return;
                }
                JSArray rows = new JSArray();
                for (Purchase p : purchases) {
                    if (p.getPurchaseState() != Purchase.PurchaseState.PURCHASED) continue;
                    if (!getContext().getPackageName().equals(p.getPackageName())) continue;
                    for (String id : p.getProducts()) {
                        if (!ALLOWED.contains(id)) continue;
                        acknowledge(p);
                        JSObject row = new JSObject();
                        row.put("productId", id);
                        row.put("transactionId", p.getPurchaseToken());
                        row.put("status", "purchased");
                        row.put("verified", true);
                        rows.put(row);
                    }
                }
                JSObject out = new JSObject(); out.put("verified", true); out.put("transactions", rows); call.resolve(out);
            }));
    }

    @PluginMethod public void restore(PluginCall call) { getEntitlements(call); }

    @Override protected void handleOnDestroy() {
        if (client != null) client.endConnection();
    }
}
