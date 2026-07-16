// 注意：@testing-library/jest-native/extend-expect 需要在测试文件中单独 import，
// 因为 setupFiles 阶段 expect 全局变量尚未注入。

// 抑制 Expo 和原生模块在测试环境中的警告
jest.mock('expo-font', () => ({
  isLoaded: () => true,
  loadAsync: () => Promise.resolve(),
}));

jest.mock('expo-asset', () => ({
  Asset: { fromModule: () => ({ uri: '' }) },
}));

jest.mock('expo-secure-store', () => ({
  getItemAsync: () => Promise.resolve(null),
  setItemAsync: () => Promise.resolve(),
  deleteItemAsync: () => Promise.resolve(),
}));

jest.mock('expo-sqlite', () => ({
  openDatabaseSync: () => ({
    execAsync: () => Promise.resolve(),
    getAllAsync: () => Promise.resolve([]),
    getFirstAsync: () => Promise.resolve(null),
    runAsync: () => Promise.resolve({ lastInsertRowId: 1, changes: 1 }),
  }),
}));

// 全局设置 console.warn 为静默（可选）
// global.console.warn = jest.fn();
