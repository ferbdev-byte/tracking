const { AndroidConfig, withAndroidManifest, withDangerousMod } = require('@expo/config-plugins');
const fs = require('node:fs');
const path = require('node:path');

// B240e (26/12/2026): a 1x1 home-screen widget that looks like icon D (the y2 dragon on the mist tile, the app's name below
// it, as a launcher writes it under an icon) and moves in the loop Claude chat showed the owner (09:12): a gentle breath, a
// blink and a quick second one, the pearl flares, then a still end.
// Android has no moving app icons, so the frames take turns in a ViewFlipper in the widget's layout. The launcher draws it,
// and ViewFlipper flips only while its window is shown and the screen is on (it follows window visibility, SCREEN_OFF and
// USER_PRESENT): it stops when another app covers the home screen or the screen goes off. Nothing runs in this app; the
// provider only makes a tap open the app. No package, no permission, no periodic update.
// Frames: plugins/bls-hub-widget/, made by C:/Orca/_tam/b240/tools/b240e-widget-khung.cjs from assets/android-icon-foreground.png.
const NAME = 'bls_hub_widget';
const PROVIDER = 'BlsHubWidgetProvider';
const FLIP_MS = 83; // 12 frames a second: the 5 s sample (150 frames at 30 fps) in 60 flips, one per 2.5 sample frames
const MOVES = 43; // frames 01..43: sample frames 2.5-107.5 (the breath, two blinks, the pearl's flare)
const STILL = 16; // then frame 00 (icon D) again for sample frames 110-147.5, the still end; the widget starts on 00
const SEQUENCE = [0, ...Array.from({ length: MOVES }, (_, i) => i + 1), ...Array(STILL).fill(0)];
const frame = (n) => `${NAME}_${String(n).padStart(2, '0')}`;
const FRAMES_DIR = path.join(__dirname, 'bls-hub-widget');

function layoutXml() {
  const images = SEQUENCE.map((n) => `    <ImageView android:layout_width="match_parent" android:layout_height="match_parent" android:src="@drawable/${frame(n)}" />`);
  return `<?xml version="1.0" encoding="utf-8"?>
<!-- Made by plugins/withBlsHubWidget.js: the tile (56 dp, frames FLIP_MS apart) and the app's name, like an icon. -->
<LinearLayout xmlns:android="http://schemas.android.com/apk/res/android"
  android:id="@+id/${NAME}"
  android:layout_width="match_parent"
  android:layout_height="match_parent"
  android:gravity="center"
  android:orientation="vertical">
  <ViewFlipper
    android:layout_width="56dp"
    android:layout_height="56dp"
    android:autoStart="true"
    android:flipInterval="${FLIP_MS}"
    android:importantForAccessibility="noHideDescendants">
${images.join('\n')}
  </ViewFlipper>
  <TextView
    android:layout_width="wrap_content"
    android:layout_height="wrap_content"
    android:layout_marginTop="6dp"
    android:ellipsize="end"
    android:maxLines="1"
    android:shadowColor="#99000000"
    android:shadowDy="1"
    android:shadowRadius="3"
    android:text="@string/app_name"
    android:textColor="#FFFFFF"
    android:textSize="12sp" />
</LinearLayout>
`;
}

function widgetInfoXml() {
  return `<?xml version="1.0" encoding="utf-8"?>
<!-- Made by plugins/withBlsHubWidget.js. One cell, never resized, never updated on a timer; the picker shows icon D. -->
<appwidget-provider xmlns:android="http://schemas.android.com/apk/res/android"
  android:initialLayout="@layout/${NAME}"
  android:minWidth="40dp"
  android:minHeight="40dp"
  android:targetCellWidth="1"
  android:targetCellHeight="1"
  android:previewImage="@drawable/${frame(0)}"
  android:resizeMode="none"
  android:updatePeriodMillis="0"
  android:widgetCategory="home_screen" />
`;
}

function providerJava(pkg) {
  return `package ${pkg};

import android.app.PendingIntent;
import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.Context;
import android.content.Intent;
import android.widget.RemoteViews;

/** Made by plugins/withBlsHubWidget.js. The widget's layout moves by itself; this only makes a tap open the app. */
public class ${PROVIDER} extends AppWidgetProvider {
  @Override
  public void onUpdate(Context context, AppWidgetManager manager, int[] ids) {
    RemoteViews views = new RemoteViews(context.getPackageName(), R.layout.${NAME});
    Intent open = context.getPackageManager().getLaunchIntentForPackage(context.getPackageName());
    if (open != null) {
      views.setOnClickPendingIntent(R.id.${NAME}, PendingIntent.getActivity(context, 0, open, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE));
    }
    manager.updateAppWidget(ids, views);
  }
}
`;
}

/** The receiver the system sends APPWIDGET_UPDATE to; added once, so a second prebuild leaves one. */
function addReceiver(manifest, pkg) {
  const app = AndroidConfig.Manifest.getMainApplicationOrThrow(manifest);
  const name = `${pkg}.${PROVIDER}`;
  app.receiver = (app.receiver ?? []).filter((r) => r.$?.['android:name'] !== name);
  app.receiver.push({
    $: { 'android:name': name, 'android:exported': 'false' },
    'intent-filter': [{ action: [{ $: { 'android:name': 'android.appwidget.action.APPWIDGET_UPDATE' } }] }],
    'meta-data': [{ $: { 'android:name': 'android.appwidget.provider', 'android:resource': `@xml/${NAME}_info` } }],
  });
  return manifest;
}

function writeWidgetFiles(androidRoot, pkg) {
  const main = path.join(androidRoot, 'app/src/main');
  const put = (relative, data) => {
    const file = path.join(main, relative);
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, data);
  };
  for (let n = 0; n <= MOVES; n++) put(`res/drawable-nodpi/${frame(n)}.webp`, fs.readFileSync(path.join(FRAMES_DIR, `${frame(n)}.webp`)));
  put(`res/layout/${NAME}.xml`, layoutXml());
  put(`res/xml/${NAME}_info.xml`, widgetInfoXml());
  put(`java/${pkg.split('.').join('/')}/${PROVIDER}.java`, providerJava(pkg));
}

const packageOf = (config) => {
  const pkg = AndroidConfig.Package.getPackage(config);
  if (!pkg) throw new Error('The BLS HUB widget needs android.package in app.config.js.');
  return pkg;
};
module.exports = (config) => {
  config = withAndroidManifest(config, (mod) => {
    addReceiver(mod.modResults, packageOf(mod));
    return mod;
  });
  return withDangerousMod(config, ['android', async (mod) => {
    writeWidgetFiles(mod.modRequest.platformProjectRoot, packageOf(mod));
    return mod;
  }]);
};
Object.assign(module.exports, { NAME, PROVIDER, FLIP_MS, MOVES, STILL, SEQUENCE, FRAMES_DIR, frame, layoutXml, widgetInfoXml, providerJava, addReceiver, writeWidgetFiles });
