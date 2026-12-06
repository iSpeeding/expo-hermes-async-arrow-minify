# Minified Hermes v1 bundles: async method with a default parameter resolves `undefined`

Minimal reproduction for Expo SDK 57 (expo 57.0.34, React Native 0.86.3, Hermes `250829098.0.17`).

`api.js` has an ordinary async method with a default parameter:

```js
export const api = {
  async load(signal, includeHidden = false) {
    return fetchItems(signal, includeHidden);
  },
};
```

When the bundle is minified, Terser (`compress.arrows`, on by default) rewrites the method as
`load:async(n,u=!1)=>t(n,u)`. That is an async arrow with non-simple parameters, the shape Hermes `250829098.x`
miscompiles ([facebook/hermes#1761](https://github.com/facebook/hermes/issues/1761)). The workaround in
`babel-preset-expo` (`fix-hermes-v1-async-arrow-non-simple-params`, [expo/expo#45601](https://github.com/expo/expo/pull/45601))
runs before minification, so it never sees this arrow.

## 1. Minified output

```sh
npm ci
npx expo export --platform ios --no-bytecode --output-dir dist
grep -o 'load:async([^)]*)=>[^}]*' dist/_expo/static/js/ios/*.js
# load:async(n,u=!1)=>t(n,u)
```

## 2. Control: keep methods as methods

Add this `metro.config.js` and export again. The method stays `async load(n,u=!1){…}` and resolves `["a","b"]`:

```js
const { getDefaultConfig } = require('expo/metro-config');
const config = getDefaultConfig(__dirname);
config.transformer.minifierConfig.compress = {
  ...config.transformer.minifierConfig.compress,
  arrows: false,
};
module.exports = config;
```

## 3. On device (iOS, Release)

```sh
# Default Release build (the Xcode script passes --minify false for Hermes): correct
npx expo run:ios --configuration Release
#   api.load() resolved to: ["a","b"]

# Same build with the JS minified before Hermes compiles it: wrong
EXTRA_PACKAGER_ARGS="--minify true" npx expo run:ios --configuration Release
#   api.load() resolved to: undefined
```

### Xcode 27 only

The SDK 57 blank template doesn't adopt the UIScene life cycle, and apps built with the Xcode 27 SDK fail to launch
without it ("UIScene life cycle is required"). This is unrelated to the bug. To run step 3 on Xcode 27, after the
first `expo run:ios` has generated `ios/`:

1. In `ios/<app>/AppDelegate.swift`, delete the `#if os(iOS) || os(tvOS)` block that creates `window` and calls
   `factory.startReactNative`, then add:

   ```swift
   class SceneDelegate: UIResponder, UIWindowSceneDelegate {
     var window: UIWindow?
     func scene(_ scene: UIScene, willConnectTo session: UISceneSession, options connectionOptions: UIScene.ConnectionOptions) {
       guard let windowScene = scene as? UIWindowScene,
             let appDelegate = UIApplication.shared.delegate as? AppDelegate,
             let factory = appDelegate.reactNativeFactory else { return }
       let window = UIWindow(windowScene: windowScene)
       self.window = window
       appDelegate.window = window
       factory.startReactNative(withModuleName: "main", in: window, launchOptions: nil)
     }
   }
   ```

2. In `ios/<app>/Info.plist`, add a `UIApplicationSceneManifest` with `UIApplicationSupportsMultipleScenes` = NO and
   one `UIWindowSceneSessionRoleApplication` configuration whose `UISceneDelegateClassName` is
   `$(PRODUCT_MODULE_NAME).SceneDelegate`.
