/** A .wasm import in the Worker build: the compiled module (see server/lib/preview/png.ts). */
declare module "*.wasm" {
  const module: WebAssembly.Module;
  export default module;
}
