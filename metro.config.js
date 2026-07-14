const { getDefaultConfig } = require('expo/metro-config');
const { FileStore } = require('metro-cache');

const config = getDefaultConfig(__dirname);

const fs = require('fs');
const path = require('path');

const cacheDir = path.join(__dirname, '.expo', 'metro-cache');
fs.mkdirSync(cacheDir, { recursive: true });

config.cacheStores = [
  new FileStore({
    root: cacheDir,
  }),
];

module.exports = config;
