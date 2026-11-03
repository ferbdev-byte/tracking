// babel-preset-expo inlines EXPO_PUBLIC_* through expo/virtual/env, an ESM file jest cannot load.
module.exports = { moduleNameMapper: { '^expo/virtual/env$': '<rootDir>/tests/stubs/expo-env.js' } };
