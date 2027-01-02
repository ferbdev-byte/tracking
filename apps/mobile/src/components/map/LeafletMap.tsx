import React, { useMemo } from 'react';
import { StyleSheet, View } from 'react-native';
import { WebView } from 'react-native-webview';
import { theme, UI_KIEU } from '../../theme';
import { buildMapHtml, MapOptions, parseMapMessage } from '../../utils/leafletHtml';

// D: the page's layer switch is a pill with its chosen side in the action colour, as the app's other controls
const CSS = UI_KIEU === 'd' ? `.sw{border-radius:22px}.sw button{padding:10px 16px}.sw button.on{background:${theme.colors.navy};color:${theme.colors.onNavy}}` : '';

/** Leaflet in a WebView (APK 1.0.6). Re-renders the page only when the data changes. */
export default function LeafletMap({ options, onOpen, onPick, style }: {
  options: MapOptions; onOpen?: (id: string) => void; onPick?: (p: { lat: number; lng: number }) => void; style?: any;
}) {
  const html = useMemo(() => buildMapHtml(options, CSS), [JSON.stringify(options)]);
  return (
    <View style={[s.wrap, style]}>
      <WebView
        originWhitelist={['*']}
        source={{ html, baseUrl: 'https://fieldpulse.local/' }}
        onMessage={e => {
          const m = parseMapMessage(e.nativeEvent.data);
          if (m?.type === 'open') onOpen?.(m.id);
          if (m?.type === 'pick') onPick?.({ lat: m.lat, lng: m.lng });
        }}
        javaScriptEnabled
        domStorageEnabled
        setSupportMultipleWindows={false}
        style={s.web}
        accessibilityLabel={options.pickMode ? 'Bản đồ, chạm để chọn điểm' : 'Bản đồ đội'}
      />
    </View>
  );
}

const s = StyleSheet.create({
  wrap: { overflow: 'hidden', borderRadius: theme.radius.card, backgroundColor: theme.colors.surfaceSunken },
  web: { flex: 1, backgroundColor: 'transparent' },
});
