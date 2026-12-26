# After the Flood — audit and 9/10 roadmap

## Baseline audit (main ffcae53)
- Three.js + Vite third-person survival game: four districts, scavenging, radio restoration, extraction, camp building, stealth, rescues, and optional Supabase co-op.
- Existing nine test suites and production build pass. The committed workspace/dist predates the current source; live GitHub Pages matches a fresh source build.
- No advertising SDK was present. No PWA/offline cache, Capacitor configuration, haptics, privacy policy, or in-app purchase flow existed.
- Desktop menu title wrapped onto three lines and crowded the district footer. Mobile CSS hid the mission tracker, journal/map navigation, and sound control. Touch controls lacked heal, dodge, aim, and pause.
- Settings were not persisted; touch look ignored sensitivity and inversion. Mobile devices used the same high-quality rendering defaults as desktop.
- The save dock rendered above modal dialogs. The app had a 500px minimum height, which clips short landscape screens.
- Crafting could spend credits on an unneeded ration, and unknown craft actions purchased a ration. Daily challenges could be claimed across a UTC reset. Daily streak display reset visually on day 8.
- Backgrounding saved the game but did not pause a solo expedition. Initial co-op connection errors left the connection timer and channel active.
- Missing favicon produced a 404. Loading failures offered no retry action.

## Roadmap
### P0 — Bug fixes
Fix crafting validation, daily rollover and streak display, touch compatibility events, input persistence, background pause, co-op cleanup, modal layering, favicon, and load retry. Rebuild committed output.

### P1 — Gameplay juice and progression
Add impact particles, floating combat feedback, kill chains with earned bonus XP, persistent milestone contracts, rank-up feedback, low-health warning, and free unlockable cosmetic themes.

### P1 — Visuals, audio, branding
Improve menu composition and HUD readability, widen portrait camera view, add distinct synthesized feedback sounds, separate volume control, reduced-motion support, and official Level 29 ENT branding. Add an optional Level 29 Cross-Promo Hub.

### P1 — Mobile readiness
Add complete touch actions, safe-area insets, landscape layout, persistent settings, mobile performance defaults, auto-pause, optional haptics, installable offline PWA, and Capacitor configuration.

### P1 — Fair monetization
Zero ads and no advertising identifier. Optional deterministic cosmetic purchases only through native StoreKit / Google Play Billing, with localized prices, verified entitlements, restore purchases, and no web checkout. Publish an in-game privacy policy.

### Before store submission
Confirm commercial rights to platform-provided character/audio assets; create store products; connect and test native billing bridges on signed devices; complete age rating (the game contains zombie violence), privacy disclosures, and physical-device testing. Consider compressing the 24MB character/animation assets for faster first load.

## Implementation status
The P0 and P1 items above are implemented on this local branch. Native store builds, store product registration, and physical-device testing remain pre-release work; see MOBILE-RELEASE.md.
