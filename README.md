# Minified Hermes v1 bundles: async method with a default parameter resolves `undefined`

Minimal reproduction for Expo SDK 57 (React Native 0.86.3, Hermes `250829098.0.16`).

`api.js` has an ordinary async method with a default parameter:

```js
export const api = {
  async load(signal, includeHidden = false) {
    return fetchItems(signal, includeHidden);
  },
};
```

When the bundle is minified, Terser (`compress.arrows`, on by default) rewrites the method as
`load:async(n,u=!1)=>t(n,u)`. That is an async arrow with non-simple parameters, the shape Hermes v1
miscompiles ([facebook/hermes#1761](https://github.com/facebook/hermes/issues/1761)). The workaround in
`babel-preset-expo` (`fix-hermes-v1-async-arrow-non-simple-params`, [expo/expo#45601](https://github.com/expo/expo/pull/45601))
runs before minification, so it never sees this arrow.

## Steps (iOS)

```sh
npm install

# 1. Default Release build (the Xcode script passes --minify false for Hermes): correct
npx expo run:ios --configuration Release
#    Screen: api.load() resolved to: ["a","b"]

# 2. Same build, but with the JS minified before Hermes compiles it: wrong
EXTRA_PACKAGER_ARGS="--minify true" npx expo run:ios --configuration Release
#    Screen: api.load() resolved to: undefined
```

The same minified output comes from `npx expo export --platform ios --no-bytecode`, which then runs through
the on-device Hermes compiler:

```sh
npx expo export --platform ios --no-bytecode --output-dir dist
grep -o 'load:async([^)]*)=>[^}]*' dist/_expo/static/js/ios/*.js
# load:async(n,u=!1)=>t(n,u)
```
