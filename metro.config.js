const { getDefaultConfig } = require('expo/metro-config');

const config = getDefaultConfig(__dirname);

const fs = require('fs');
const path = require('path');

const getCacheDir = () => {
  const dirs = [
    process.env.EXPO_METRO_CACHE_DIR,
    process.env.XDG_CACHE_HOME && path.join(process.env.XDG_CACHE_HOME, 'expo', 'metro'),
    process.env.HOME && !process.env.HOME.includes('月') && !process.env.HOME.includes('笙') && path.join(process.env.HOME, '.cache', 'expo', 'metro'),
    path.join(__dirname, '.expo', 'metro-cache'),
  ].filter(Boolean);
  return dirs[0];
};

const cacheDir = getCacheDir();
if (cacheDir) {
  fs.mkdirSync(cacheDir, { recursive: true });
  config.cacheStores = [
    {
      type: 'filesystem',
      root: cacheDir,
    },
  ];
}

module.exports = config;
