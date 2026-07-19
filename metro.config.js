const { getDefaultConfig } = require('expo/metro-config');
const { FileStore } = require('metro-cache');

const config = getDefaultConfig(__dirname);

// Critical: inlineRequires must be true for Fabric/New Architecture in RN 0.82+
// Without this, JS bundle accesses nativeFabricUIManager before native init
config.transformer.inlineRequires = true;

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
