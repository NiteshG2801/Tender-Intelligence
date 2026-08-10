// `canvas` is an optional native dependency (see package.json) used only for
// rendering PDF pages during OCR. On hosts where it isn't installed/buildable,
// this shorthand ambient declaration keeps the dynamic `import('canvas')`
// call sites type-checkable (as `any`) instead of failing the whole build.
// Where the real package IS installed, TypeScript resolves its bundled types
// instead of this fallback.
declare module 'canvas';
