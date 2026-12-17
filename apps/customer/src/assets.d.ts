/** Metro bundles image files as assets; importing one gives its asset id. */
declare module '*.svg' {
  const asset: number;
  export default asset;
}

declare module '*.png' {
  const source: number;
  export default source;
}
