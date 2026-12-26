// The analyzer's displayed version comes from its own package manifest.
import packageInfo from './package.json';

export const ANALYZER_VERSION: string = packageInfo.version;
