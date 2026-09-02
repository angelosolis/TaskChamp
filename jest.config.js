module.exports = {
  preset: 'react-native',
  setupFiles: ['./__tests__/setup.js'],
  transformIgnorePatterns: [
    'node_modules/(?!(react-native|@react-native|react-native-paper|@expo|expo|expo-[a-z0-9-]+|@react-navigation|react-native-calendars|react-native-gesture-handler|react-native-reanimated|react-native-screens|react-native-safe-area-context|@react-native-async-storage|react-native-draggable-flatlist|react-native-worklets|react-native-url-polyfill|@supabase|@callstack)/)',
  ],
  moduleFileExtensions: ['ts', 'tsx', 'js', 'jsx', 'json'],
  testMatch: ['**/__tests__/**/*.test.(ts|tsx|js)'],
};
