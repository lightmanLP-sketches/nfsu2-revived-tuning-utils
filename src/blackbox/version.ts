// The version the recorder shows: the extension manifest's own number, so a release
// changes it in one place. Every target bundles this file.
import manifest from './manifest.json';

export const BLACKBOX_VERSION: string = manifest.version;
