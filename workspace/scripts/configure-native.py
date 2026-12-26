#!/usr/bin/env python3
"""Apply local, ad-free configuration to generated Capacitor projects."""
from pathlib import Path
import plistlib
import shutil
import xml.etree.ElementTree as ET

root = Path(__file__).resolve().parents[1]
android = root / "android"
ios = root / "ios" / "App" / "App"
ANDROID = "http://schemas.android.com/apk/res/android"
TOOLS = "http://schemas.android.com/tools"
ET.register_namespace("android", ANDROID)
ET.register_namespace("tools", TOOLS)

if android.exists():
    manifest = android / "app/src/main/AndroidManifest.xml"
    tree = ET.parse(manifest)
    doc = tree.getroot()
    permissions = [
        ("android.permission.INTERNET", False),
        ("android.permission.VIBRATE", False),
        ("com.android.vending.BILLING", False),
        ("com.google.android.gms.permission.AD_ID", True),
        ("android.permission.ACCESS_ADSERVICES_AD_ID", True),
        ("android.permission.ACCESS_ADSERVICES_ATTRIBUTION", True),
        ("android.permission.ACCESS_ADSERVICES_TOPICS", True),
    ]
    for name, remove in permissions:
        for old in list(doc.findall("uses-permission")):
            if old.get(f"{{{ANDROID}}}name") == name:
                doc.remove(old)
        attrs = {f"{{{ANDROID}}}name": name}
        if remove:
            attrs[f"{{{TOOLS}}}node"] = "remove"
        ET.SubElement(doc, "uses-permission", attrs)
    app = doc.find("application")
    app.set(f"{{{ANDROID}}}usesCleartextTraffic", "false")
    app.set(f"{{{ANDROID}}}allowBackup", "false")
    ET.indent(tree, space="    ")
    tree.write(manifest, encoding="utf-8", xml_declaration=True)

    dest = android / "app/src/main/java/com/level29ent/aftertheflood"
    dest.mkdir(parents=True, exist_ok=True)
    shutil.copyfile(root / "native/android/Level29BillingPlugin.java", dest / "Level29BillingPlugin.java")
    main = dest / "MainActivity.java"
    text = main.read_text() if main.exists() else ""
    if "Level29BillingPlugin" not in text:
        if text and ("class MainActivity" not in text or "registerPlugin(" in text):
            raise SystemExit("Register Level29BillingPlugin manually in the existing MainActivity.")
        main.write_text("""package com.level29ent.aftertheflood;

import android.os.Bundle;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {
    @Override
    public void onCreate(Bundle savedInstanceState) {
        registerPlugin(Level29BillingPlugin.class);
        super.onCreate(savedInstanceState);
    }
}
""")
    gradle = android / "app/build.gradle"
    text = gradle.read_text()
    dep = "com.android.billingclient:billing:8.3.0"
    if dep not in text:
        text += "\n// Google Play Billing for optional cosmetic purchases.\ndependencies {\n    implementation '" + dep + "'\n}\n"
        gradle.write_text(text)
    print("Configured Android.")

if ios.exists():
    shutil.copyfile(root / "native/ios/Level29BillingPlugin.swift", ios / "Level29BillingPlugin.swift")
    info = ios / "Info.plist"
    with info.open("rb") as f:
        data = plistlib.load(f)
    data.pop("NSUserTrackingUsageDescription", None)
    data["NSAppTransportSecurity"] = {"NSAllowsArbitraryLoads": False}
    with info.open("wb") as f:
        plistlib.dump(data, f)
    privacy = {
        "NSPrivacyTracking": False,
        "NSPrivacyTrackingDomains": [],
        "NSPrivacyCollectedDataTypes": [
            {
                "NSPrivacyCollectedDataType": "NSPrivacyCollectedDataTypeUserID",
                "NSPrivacyCollectedDataTypeLinked": False,
                "NSPrivacyCollectedDataTypeTracking": False,
                "NSPrivacyCollectedDataTypePurposes": ["NSPrivacyCollectedDataTypePurposeAppFunctionality"],
            },
            {
                "NSPrivacyCollectedDataType": "NSPrivacyCollectedDataTypeGameplayContent",
                "NSPrivacyCollectedDataTypeLinked": False,
                "NSPrivacyCollectedDataTypeTracking": False,
                "NSPrivacyCollectedDataTypePurposes": ["NSPrivacyCollectedDataTypePurposeAppFunctionality"],
            },
        ],
        "NSPrivacyAccessedAPITypes": [
            {
                "NSPrivacyAccessedAPIType": "NSPrivacyAccessedAPICategoryUserDefaults",
                "NSPrivacyAccessedAPITypeReasons": ["CA92.1"],
            }
        ],
    }
    with (ios / "PrivacyInfo.xcprivacy").open("wb") as f:
        plistlib.dump(privacy, f)
    storyboard = ios / "Base.lproj/Main.storyboard"
    if storyboard.exists():
        text = storyboard.read_text()
        text = text.replace('customClass="CAPBridgeViewController" customModule="Capacitor"',
                            'customClass="Level29BridgeViewController" customModule="App" customModuleProvider="target"')
        storyboard.write_text(text)
    print("Configured iOS. Add Level29BillingPlugin.swift and PrivacyInfo.xcprivacy to the Xcode App target.")

if not android.exists() and not ios.exists():
    raise SystemExit("No native projects found. Run npx cap add android and/or npx cap add ios first.")
