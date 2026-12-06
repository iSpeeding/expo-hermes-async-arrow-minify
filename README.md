# Minified Hermes bundles: async method with a default parameter resolves `undefined`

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
`load:async(n,u=!1)=>t(n,u)`. That is an async arrow with non-simple parameters, a shape Hermes `250829098.0.17`
miscompiles ([meta/hermes#1761](https://github.com/meta/hermes/issues/1761)). The workaround in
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

Add this `metro.config.js` and export again:

```js
const { getDefaultConfig } = require('expo/metro-config');
const config = getDefaultConfig(__dirname);
config.transformer.minifierConfig.compress = {
  ...config.transformer.minifierConfig.compress,
  arrows: false,
};
module.exports = config;
```

```sh
npx expo export --platform ios --no-bytecode --output-dir dist-arrows-false
grep -o 'async load([^)]*){[^}]*}' dist-arrows-false/_expo/static/js/ios/*.js
# async load(n,u=!1){return t(n,u)}
```

The method stays a method. **Delete `metro.config.js` again before the first two builds in step 3.**

## 3. On device (iOS simulator, Release)

Generate the native project (on Xcode 27, apply the [Xcode 27 changes](#xcode-27-only) next):

```sh
npx expo prebuild --platform ios
```

Then build, install and launch each case. This is the same `xcodebuild` Release build that
`npx expo run:ios --configuration Release` runs:

```sh
cd ios
xcodebuild -workspace hermesasyncarrowminify.xcworkspace -scheme hermesasyncarrowminify \
  -configuration Release -sdk iphonesimulator -destination 'platform=iOS Simulator,name=iPhone 18 Pro' \
  -derivedDataPath build/rel ARCHS=arm64 ONLY_ACTIVE_ARCH=YES build
xcrun simctl install booted build/rel/Build/Products/Release-iphonesimulator/hermesasyncarrowminify.app
xcrun simctl launch booted com.anonymous.hermes-async-arrow-minify
```

| Build | `api.load() resolved to:` |
| --- | --- |
| As above (the Xcode script passes `--minify false` for Hermes) | `["a","b"]` |
| `EXTRA_PACKAGER_ARGS="--minify true" xcodebuild …` | `undefined` |
| `EXTRA_PACKAGER_ARGS="--minify true" xcodebuild …` with the step 2 `metro.config.js` | `["a","b"]` |

`EXTRA_PACKAGER_ARGS` is appended after the script's `--minify false`, so the last flag wins. Use any booted
simulator in `-destination`.

### Xcode 27 only

The SDK 57 blank template doesn't adopt the UIScene life cycle, and apps built with the iOS 27 SDK and run on iOS 27
fail to launch without it ("UIScene life cycle is required"). This is unrelated to the bug. After
`npx expo prebuild --platform ios`, apply these changes before building:

1. In `ios/hermesasyncarrowminify/AppDelegate.swift`, delete the `#if os(iOS) || os(tvOS)` block that creates
   `window` and calls `factory.startReactNative`. Then add this class at file scope (outside `AppDelegate`):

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

2. In `ios/hermesasyncarrowminify/Info.plist`, add:

   ```xml
   <key>UIApplicationSceneManifest</key>
   <dict>
     <key>UIApplicationSupportsMultipleScenes</key>
     <false/>
     <key>UISceneConfigurations</key>
     <dict>
       <key>UIWindowSceneSessionRoleApplication</key>
       <array>
         <dict>
           <key>UISceneConfigurationName</key>
           <string>Default Configuration</string>
           <key>UISceneDelegateClassName</key>
           <string>$(PRODUCT_MODULE_NAME).SceneDelegate</string>
         </dict>
       </array>
     </dict>
   </dict>
   ```
