const { getDefaultConfig } = require("expo/metro-config");
const { withNativeWind } = require("nativewind/metro");

const config = getDefaultConfig(__dirname);
const nativeWindConfig = withNativeWind(config, { input: "./src/global.css" });

// React Native 0.83 restructured some internal module paths that have no web
// equivalent. @expo/log-box imports react-native internals which breaks the web
// bundler. Stub these out with empty modules on web to unblock bundling.
const WEB_EMPTY_MODULES = [
  "react-native/Libraries/Core/Devtools/getDevServer",
  "react-native/Libraries/NativeModules/specs/NativeSourceCode",
];
const WEB_EMPTY_PATTERNS = ["src/private/specs_DEPRECATED/modules/NativeSourceCode"];

const _origResolve = nativeWindConfig.resolver?.resolveRequest;
nativeWindConfig.resolver = nativeWindConfig.resolver ?? {};
nativeWindConfig.resolver.resolveRequest = (context, moduleName, platform) => {
  if (
    platform === "web" &&
    (WEB_EMPTY_MODULES.includes(moduleName) ||
      WEB_EMPTY_PATTERNS.some((p) => moduleName.includes(p)))
  ) {
    return { type: "empty" };
  }
  if (_origResolve) return _origResolve(context, moduleName, platform);
  return context.resolveRequest(context, moduleName, platform);
};

module.exports = nativeWindConfig;
