const os = require('os');
const path = require('path');

module.exports = {
  preset: 'jest-expo',
  setupFiles: ['./jest.setup.ts'],
  testMatch: ['**/*.test.ts', '**/*.test.tsx'],
  moduleFileExtensions: ['ts', 'tsx', 'js', 'jsx'],
  moduleNameMapper: {
    '^@/(.*)$': '<rootDir>/src/$1',
  },
  modulePathIgnorePatterns: ['<rootDir>/.expo/'],
  transformIgnorePatterns: [
    'node_modules/(?!(expo|expo-router|expo-modules-core|@react-native|react-native|@react-navigation|@expo|@testing-library|zustand)/)',
  ],
  // Windows 文件锁规避：将 jest 缓存写入系统临时目录
  cacheDirectory: path.join(os.tmpdir(), 'jest-yuesheng'),
};
