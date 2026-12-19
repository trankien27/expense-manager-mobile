const fs = require('fs');
const path = require('path');
const { withAndroidManifest, withAppBuildGradle, withDangerousMod, withMainApplication } = require('expo/config-plugins');

function copyRecursive(srcDir, destDir) {
  if (!fs.existsSync(srcDir)) return;
  fs.mkdirSync(destDir, { recursive: true });
  for (const entry of fs.readdirSync(srcDir, { withFileTypes: true })) {
    const src = path.join(srcDir, entry.name);
    const dest = path.join(destDir, entry.name);
    if (entry.isDirectory()) {
      copyRecursive(src, dest);
    } else {
      fs.copyFileSync(src, dest);
    }
  }
}

module.exports = function withAndroidWidget(config) {
  config = withDangerousMod(config, [
    'android',
    async mod => {
      const root = mod.modRequest.projectRoot;
      const widgetSrc = path.join(root, 'android-widget');
      const androidMain = path.join(mod.modRequest.platformProjectRoot, 'app', 'src', 'main');
      copyRecursive(
        path.join(widgetSrc, 'java'),
        path.join(androidMain, 'java', 'com', 'trankien', 'expensemanager', 'widget')
      );
      copyRecursive(path.join(widgetSrc, 'res'), path.join(androidMain, 'res'));
      return mod;
    },
  ]);

  config = withAndroidManifest(config, mod => {
    const app = mod.modResults.manifest.application?.[0];
    if (!app) return mod;
    app.receiver = app.receiver ?? [];
    const exists = app.receiver.some(
      item => item.$?.['android:name'] === '.widget.ChiTieuWidgetProvider'
    );
    if (!exists) {
      app.receiver.push({
        $: {
          'android:name': '.widget.ChiTieuWidgetProvider',
          'android:exported': 'true',
          'android:label': 'Chi tiêu · Tổng quan',
        },
        'intent-filter': [
          {
            action: [{ $: { 'android:name': 'android.appwidget.action.APPWIDGET_UPDATE' } }],
          },
        ],
        'meta-data': [
          {
            $: {
              'android:name': 'android.appwidget.provider',
              'android:resource': '@xml/chi_tieu_widget_info',
            },
          },
        ],
      });
    }
    return mod;
  });

  config = withMainApplication(config, mod => {
    let contents = mod.modResults.contents;
    if (!contents.includes('import com.trankien.expensemanager.widget.WidgetBridgePackage')) {
      contents = contents.replace(
        'import com.facebook.react.PackageList',
        'import com.facebook.react.PackageList\nimport com.trankien.expensemanager.widget.WidgetBridgePackage'
      );
    }
    if (!contents.includes('add(WidgetBridgePackage())')) {
      contents = contents.replace(
        'PackageList(this).packages.apply {',
        'PackageList(this).packages.apply {\n          add(WidgetBridgePackage())'
      );
    }
    mod.modResults.contents = contents;
    return mod;
  });

  config = withAppBuildGradle(config, mod => {
    const dep = 'implementation("com.google.mlkit:text-recognition:16.0.1")';
    if (!mod.modResults.contents.includes('com.google.mlkit:text-recognition')) {
      mod.modResults.contents = mod.modResults.contents.replace(
        /dependencies\s*\{/,
        `dependencies {\n    ${dep}`
      );
    }
    return mod;
  });

  return config;
};
