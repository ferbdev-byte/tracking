const { withGradleProperties } = require('@expo/config-plugins');

// B275 (02/01/2027): the 1.0.8 APK packs four ABIs (182.6 MB; x86 and x86_64 are emulators only). APK_ABIS (eas.json profile env)
// narrows `reactNativeArchitectures`, which the React Native Gradle plugin also feeds to ndk.abiFilters, so every native
// library of every module is filtered. Unset: prebuild's four ABIs stay, exactly as before.
const ALLOWED = ['arm64-v8a', 'armeabi-v7a', 'x86', 'x86_64'];

function parseAbis(value) {
  const list = String(value || '').split(',').map((s) => s.trim()).filter(Boolean);
  if (!list.length) return null;
  const bad = list.filter((a) => !ALLOWED.includes(a));
  if (bad.length) throw new Error(`APK_ABIS has an unknown ABI: ${bad.join(', ')} (allowed: ${ALLOWED.join(', ')})`);
  return [...new Set(list)].join(',');
}

function setArchitectures(properties, abis) {
  const row = properties.find((p) => p.type === 'property' && p.key === 'reactNativeArchitectures');
  if (row) row.value = abis;
  else properties.push({ type: 'property', key: 'reactNativeArchitectures', value: abis });
  return properties;
}

module.exports = (config) => {
  const abis = parseAbis(process.env.APK_ABIS);
  if (!abis) return config;
  return withGradleProperties(config, (c) => { setArchitectures(c.modResults, abis); return c; });
};
module.exports.parseAbis = parseAbis;
module.exports.setArchitectures = setArchitectures;
