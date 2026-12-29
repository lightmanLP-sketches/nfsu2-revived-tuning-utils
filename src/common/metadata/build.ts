// The git commit of an experimental build, injected by the build script. Stable
// builds and tests leave it empty, so the credit line stays unchanged there.
declare const __BUILD_COMMIT__: string | undefined;

export const BUILD_COMMIT = typeof __BUILD_COMMIT__ === 'string' ? __BUILD_COMMIT__ : '';
