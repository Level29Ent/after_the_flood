# After the Flood — local mobile release preparation

This branch has not been deployed or submitted to a store. Native projects are generated separately; no signed Android or iOS build has been produced here.

## Web and offline
- Run npm test and npm run build.
- The production build includes a manifest and a versioned service worker that caches the complete game, including character models, for offline solo play.
- Serve over HTTPS or localhost. Relative paths support GitHub Pages subdirectories.
- New offline versions activate after all existing game tabs close, avoiding mixed versions.

## Capacitor
Install Capacitor 8 when preparing native builds:
    npm install @capacitor/core@8 @capacitor/android@8 @capacitor/ios@8 @capacitor/app@8 @capacitor/haptics@8
    npm install --save-dev @capacitor/cli@8
    npm run build
    npx cap add android
    npx cap add ios
    npx cap sync
    npm run native:configure

The candidate bundle identifier is com.level29ent.aftertheflood; confirm availability before registering it.
The configuration script removes advertising-ID permissions, adds vibration and billing permissions, installs billing bridges, and creates an iOS privacy manifest.
On iOS, add Level29BillingPlugin.swift and PrivacyInfo.xcprivacy to the App target in Xcode and confirm that the root controller is Level29BridgeViewController. Use iOS 15 or later for StoreKit 2.
Review the generated privacy manifest against App Store Connect disclosures, including optional co-op data.

## Purchases
Register these non-consumable products in both stores:
- com.level29ent.aftertheflood.supporter
- com.level29ent.aftertheflood.neon

Prices come from the native store. The web build cannot purchase or simulate purchases.
The iOS bridge uses StoreKit 2 verified transactions. The Android bridge reads purchases from Google Play Billing and acknowledges completed purchases.
For stronger refund and fraud protection, verify Google Play purchase tokens on a trusted server before release.
Test purchase, cancellation, pending approval, restoration, reinstall, and refunds in StoreKit and Play sandbox environments.

## Before submission
- Host the bundled privacy.html at a public HTTPS URL and enter that URL in both store consoles.
- Confirm commercial distribution rights for the platform-provided character and audio assets listed in ASSETS.md.
- Complete content ratings for zombie violence and review co-op data disclosures.
- Test on physical iOS and Android devices, including notches, landscape, backgrounding, and low-memory performance.
- Do not add advertising SDKs or advertising permissions.
