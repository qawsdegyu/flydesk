const fs = require('fs');
const path = require('path');
const {
  withAndroidManifest,
  withAppBuildGradle,
  withGradleProperties,
  withMainApplication,
  withDangerousMod,
} = require('expo/config-plugins');

const BLOCKER_PACKAGE = 'com.skydesk.app.blocker';

/**
 * Expo Config Plugin that automatically wires SkyDesk's Native Kotlin AppBlocker:
 * 1. Copies AppBlockerModule.kt, AppBlockerPackage.kt, and AppBlockerService.kt into android/app/src/main/java/...
 * 2. Registers AppBlockerPackage() inside MainApplication.kt
 * 3. Injects permissions, <queries>, and AppBlockerService declaration into AndroidManifest.xml
 */
function withAppBlocker(config) {
  // Step 1: Copy Kotlin source files during expo prebuild
  config = withDangerousMod(config, [
    'android',
    async (modConfig) => {
      const projectRoot = modConfig.modRequest.projectRoot;
      const srcDir = path.join(projectRoot, 'native', 'android', 'com', 'skydesk', 'app', 'blocker');
      const destDir = path.join(
        modConfig.modRequest.platformProjectRoot,
        'app',
        'src',
        'main',
        'java',
        'com',
        'skydesk',
        'app',
        'blocker'
      );

      fs.mkdirSync(destDir, { recursive: true });
      const files = ['AppBlockerModule.kt', 'AppBlockerPackage.kt', 'AppBlockerService.kt'];
      for (const file of files) {
        const from = path.join(srcDir, file);
        const to = path.join(destDir, file);
        if (fs.existsSync(from)) {
          fs.copyFileSync(from, to);
        }
      }
      return modConfig;
    },
  ]);

  // Step 2: Register AppBlockerPackage in MainApplication.kt
  config = withMainApplication(config, (modConfig) => {
    let contents = modConfig.modResults.contents;

    const importLine = `import ${BLOCKER_PACKAGE}.AppBlockerPackage`;
    if (!contents.includes(importLine)) {
      contents = contents.replace(
        /(package\s+[^\n]+\n)/,
        `$1\n${importLine}\n`
      );
    }

    if (!contents.includes('AppBlockerPackage()')) {
      // Kotlin Expo SDK 52+ PackageList(this).packages.apply { ... }
      if (contents.includes('PackageList(this).packages.apply {')) {
        contents = contents.replace(
          'PackageList(this).packages.apply {',
          'PackageList(this).packages.apply {\n              add(AppBlockerPackage())'
        );
      } else if (contents.includes('PackageList(this).packages')) {
        contents = contents.replace(
          'PackageList(this).packages',
          'PackageList(this).packages.apply { add(AppBlockerPackage()) }'
        );
      }
    }

    modConfig.modResults.contents = contents;
    return modConfig;
  });

  // Step 3: Inject AndroidManifest permissions, <queries>, and Foreground Service
  config = withAndroidManifest(config, (modConfig) => {
    const manifest = modConfig.modResults.manifest;

    // Ensure tools namespace for tools:ignore="ProtectedPermissions"
    manifest.$ = manifest.$ || {};
    manifest.$['xmlns:tools'] = 'http://schemas.android.com/tools';

    manifest['uses-permission'] = manifest['uses-permission'] || [];
    const requiredPermissions = [
      { name: 'android.permission.PACKAGE_USAGE_STATS', protected: true },
      { name: 'android.permission.SYSTEM_ALERT_WINDOW' },
      { name: 'android.permission.FOREGROUND_SERVICE' },
      { name: 'android.permission.FOREGROUND_SERVICE_SPECIAL_USE' },
      { name: 'android.permission.REQUEST_IGNORE_BATTERY_OPTIMIZATIONS' },
      { name: 'android.permission.QUERY_ALL_PACKAGES', protected: true },
      { name: 'android.permission.POST_NOTIFICATIONS' },
      { name: 'android.permission.ACCESS_COARSE_LOCATION' },
      { name: 'android.permission.ACCESS_FINE_LOCATION' },
    ];

    for (const perm of requiredPermissions) {
      const existing = manifest['uses-permission'].find(
        (item) => item.$ && item.$['android:name'] === perm.name
      );
      if (!existing) {
        const entry = { $: { 'android:name': perm.name } };
        if (perm.protected) {
          entry.$['tools:ignore'] = 'ProtectedPermissions';
        }
        manifest['uses-permission'].push(entry);
      } else if (perm.protected) {
        existing.$['tools:ignore'] = 'ProtectedPermissions';
      }
    }

    // Add <queries> so launcher apps are visible on Android 11+ (merge into existing <queries> if present)
    manifest.queries = manifest.queries || [];
    const hasLauncherQuery = manifest.queries.some((q) =>
      (q.intent || []).some((i) =>
        (i.action || []).some((a) => a.$ && a.$['android:name'] === 'android.intent.action.MAIN')
      )
    );
    if (!hasLauncherQuery) {
      const launcherIntent = {
        action: [{ $: { 'android:name': 'android.intent.action.MAIN' } }],
        category: [{ $: { 'android:name': 'android.intent.category.LAUNCHER' } }],
      };
      if (manifest.queries.length > 0) {
        manifest.queries[0].intent = manifest.queries[0].intent || [];
        manifest.queries[0].intent.push(launcherIntent);
      } else {
        manifest.queries.push({ intent: [launcherIntent] });
      }
    }

    // Declare AppBlockerService inside <application>
    const application = manifest.application && manifest.application[0];
    if (application) {
      application.$ = application.$ || {};
      application.$['android:supportsRtl'] = 'true';

      application.service = application.service || [];
      const serviceName = `${BLOCKER_PACKAGE}.AppBlockerService`;
      const hasService = application.service.some(
        (s) => s.$ && s.$['android:name'] === serviceName
      );
      if (!hasService) {
        application.service.push({
          $: {
            'android:name': serviceName,
            'android:enabled': 'true',
            'android:exported': 'false',
            'android:foregroundServiceType': 'specialUse',
          },
          property: [
            {
              $: {
                'android:name': 'android.app.PROPERTY_SPECIAL_USE_FGS_SUBTYPE',
                'android:value': 'study_focus_app_blocker',
              },
            },
          ],
        });
      }
    }

    return modConfig;
  });

  // Step 4: Allow Gradle builds cleanly when workspace path contains Unicode/Arabic characters
  config = withGradleProperties(config, (modConfig) => {
    const exists = modConfig.modResults.some(
      (item) => item.type === 'property' && item.key === 'android.overridePathCheck'
    );
    if (!exists) {
      modConfig.modResults.push({
        type: 'property',
        key: 'android.overridePathCheck',
        value: 'true',
      });
    }
    return modConfig;
  });

  // Step 5: Configure optional Release Upload Keystore signing via gradle.properties / env
  config = withAppBuildGradle(config, (modConfig) => {
    let contents = modConfig.modResults.contents;
    if (!contents.includes('SKYDESK_UPLOAD_STORE_FILE')) {
      const releaseBlock = `
        release {
            if (project.hasProperty('SKYDESK_UPLOAD_STORE_FILE')) {
                storeFile file(SKYDESK_UPLOAD_STORE_FILE)
                storePassword SKYDESK_UPLOAD_STORE_PASSWORD
                keyAlias SKYDESK_UPLOAD_KEY_ALIAS
                keyPassword SKYDESK_UPLOAD_KEY_PASSWORD
            }
        }`;
      contents = contents.replace(
        /signingConfigs\s*\{\s*debug\s*\{[\s\S]*?\}\s*\}/,
        (match) => match.slice(0, -1) + releaseBlock + '\n    }'
      );
      contents = contents.replace(
        /(buildTypes\s*\{[\s\S]*?\n\s*release\s*\{[\s\S]*?)signingConfig signingConfigs\.debug/,
        '$1signingConfig (project.hasProperty(\'SKYDESK_UPLOAD_STORE_FILE\') ? signingConfigs.release : signingConfigs.debug)'
      );
    }
    modConfig.modResults.contents = contents;
    return modConfig;
  });

  // Step 6: Preserve Room / WorkManager / AppBlocker / Nitro reflection classes under R8
  config = withDangerousMod(config, [
    'android',
    async (modConfig) => {
      const proguardPath = path.join(
        modConfig.modRequest.platformProjectRoot,
        'app',
        'proguard-rules.pro'
      );
      if (fs.existsSync(proguardPath)) {
        const current = fs.readFileSync(proguardPath, 'utf8');
        if (!current.includes('SkyDesk R8 Keep Rules')) {
          const rules = `
# SkyDesk R8 Keep Rules
-keep class com.skydesk.app.** { *; }
-keep class * extends androidx.room.RoomDatabase { *; }
-keep class * extends androidx.room.RoomDatabase$Callback { *; }
-keep class androidx.room.** { *; }
-keep class androidx.sqlite.** { *; }
-keep class androidx.work.** { *; }
-keep class androidx.startup.** { *; }
-keep class * extends androidx.work.ListenableWorker { public <init>(...); }
-keep class com.margelo.nitro.** { *; }
-keep class expo.modules.** { *; }
-keep class com.google.android.gms.ads.** { *; }
-keep class com.google.android.gms.auth.** { *; }
-dontwarn androidx.work.**
-dontwarn com.google.android.gms.**
`;
          fs.writeFileSync(proguardPath, current.trimEnd() + '\n' + rules, 'utf8');
        }
      }
      return modConfig;
    },
  ]);

  return config;
}

module.exports = withAppBlocker;
