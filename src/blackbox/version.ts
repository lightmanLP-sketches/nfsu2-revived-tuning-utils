// The version the recorder shows comes from its package manifest, so a release
// bump has one source.
import packageInfo from './package.json';

export const BLACKBOX_VERSION: string = packageInfo.version;
