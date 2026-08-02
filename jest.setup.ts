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

jest.mock('react-native-safe-area-context', () => ({
  SafeAreaProvider: ({ children }: { children: any }) => children,
  SafeAreaView: ({ children, style }: { children: any; style?: any }) => {
    const React = require('react');
    const { View } = require('react-native');
    return React.createElement(View, { style }, children);
  },
  useSafeAreaInsets: () => ({
    top: 0,
    bottom: 0,
    left: 0,
    right: 0,
  }),
  useSafeAreaFrame: () => ({
    x: 0,
    y: 0,
    width: 390,
    height: 844,
  }),
  SafeAreaConsumer: ({ children }: { children: any }) => children({ top: 0, bottom: 0, left: 0, right: 0 }),
}));

// 全局设置 console.warn 为静默（可选）
// global.console.warn = jest.fn();
