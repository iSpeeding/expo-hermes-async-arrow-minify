// An ordinary async *method* with a default parameter. Hermes compiles this correctly.
//
// When the bundle is minified, Terser's `compress.arrows` turns the method into
// `load:async(n,u=!1)=>t(n,u)` (valid JS, the method uses no `this`). That is an
// async arrow with non-simple params, a shape Hermes 250829098.0.17 miscompiles
// (meta/hermes#1761). babel-preset-expo's fix-hermes-v1-async-arrow-non-simple-params
// runs before minification, so it never sees the arrow.
export const api = {
  async load(signal, includeHidden = false) {
    return fetchItems(signal, includeHidden);
  },
};

async function fetchItems(signal, includeHidden) {
  return includeHidden ? ['a', 'b', 'hidden'] : ['a', 'b'];
}
