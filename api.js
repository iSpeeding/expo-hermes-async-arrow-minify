// An ordinary async *method* with a default parameter. Hermes v1 compiles this correctly.
//
// When the bundle is minified, Terser's `compress.arrows` turns the method into
// `load: async (n, t = !1) => ...` (valid JS, the method uses no `this`). That is the
// async-arrow-with-non-simple-params shape Hermes v1 (250829098.x) miscompiles
// (facebook/hermes#1761). babel-preset-expo's fix-hermes-v1-async-arrow-non-simple-params
// runs before minification, so it never sees the arrow.
export const api = {
  async load(signal, includeHidden = false) {
    return fetchItems(signal, includeHidden);
  },
};

async function fetchItems(signal, includeHidden) {
  return includeHidden ? ['a', 'b', 'hidden'] : ['a', 'b'];
}
