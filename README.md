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

With the default minifier in this repro, Terser (`compress.arrows`, on by default) rewrites the method as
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

## 3. iOS simulator (Release)

On Xcode 27, follow one of the [scene setup paths](#xcode-27-only) before building. On earlier Xcode versions, generate the
native project with:

```sh
npx expo prebuild --platform ios
```

Boot an arm64 iOS simulator and enter `ios` once. Use the same simulator UDID for the build, install and launch:

```sh
cd ios
xcrun simctl list devices booted
SIMULATOR_UDID='<UUID of the booted iOS simulator>'
xcodebuild -workspace hermesasyncarrowminify.xcworkspace -scheme hermesasyncarrowminify \
  -configuration Release -sdk iphonesimulator -destination "id=$SIMULATOR_UDID" \
  -derivedDataPath build/rel ARCHS=arm64 ONLY_ACTIVE_ARCH=YES build
xcrun simctl install "$SIMULATOR_UDID" build/rel/Build/Products/Release-iphonesimulator/hermesasyncarrowminify.app
xcrun simctl launch --terminate-running-process "$SIMULATOR_UDID" com.anonymous.hermes-async-arrow-minify
```

Start with `EXTRA_PACKAGER_ARGS` unset and the step 2 `metro.config.js` removed. For the second row, prefix
`xcodebuild` with `EXTRA_PACKAGER_ARGS="--minify true"`, then install and launch again. Restore `metro.config.js` in
the repository root for the third row and repeat the second build, install and launch.

| Build | `api.load() resolved to:` |
| --- | --- |
| As above (the Xcode script passes `--minify false` for Hermes) | `["a","b"]` |
| `EXTRA_PACKAGER_ARGS="--minify true" xcodebuild …` | `undefined` |
| `EXTRA_PACKAGER_ARGS="--minify true" xcodebuild …` with the step 2 `metro.config.js` | `["a","b"]` |

The Xcode script appends `EXTRA_PACKAGER_ARGS` after its `--minify false`, so `--minify true` takes precedence.

### Xcode 27 only

Apps built with the iOS 27 SDK need UIKit scene support to launch on iOS 27 ("UIScene life cycle is required"). This is
unrelated to the bug. On Expo 57.0.34, the [supported setup](https://github.com/expo/expo/issues/46664#issuecomment-5683396867) is to run
`npx expo install expo-build-properties`, which adds `"expo-build-properties"` to `plugins` in `app.json`. Replace that
entry with `["expo-build-properties", {"ios": {"enableSceneSupport": true}}]`, then run
`npx expo prebuild --platform ios`.

The three simulator results above used the manual setup below instead. To reproduce that setup, run
`npx expo prebuild --platform ios` and then apply these edits:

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
