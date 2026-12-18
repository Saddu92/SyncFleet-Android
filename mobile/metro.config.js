const { getDefaultConfig } = require("expo/metro-config");

const config = getDefaultConfig(__dirname);

// SQLite WebAssembly support

if (!config.resolver.assetExts.includes("wasm")) {
  config.resolver.assetExts.push("wasm");
}

// SharedArrayBuffer support

config.server.enhanceMiddleware = (middleware) => {
  return (req, res, next) => {
    res.setHeader(
      "Cross-Origin-Embedder-Policy",
      "credentialless"
    );

    res.setHeader(
      "Cross-Origin-Opener-Policy",
      "same-origin"
    );

    middleware(req, res, next);
  };
};

module.exports = config;