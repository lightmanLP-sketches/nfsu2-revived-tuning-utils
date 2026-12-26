// Repository-wide project identity. Author names and roles are defined once in
// project.json; manifests, userscripts, documents and UI credit lines read them
// through this module instead of repeating the names.
import project from '../../../project.json';

export interface ProjectAuthor {
  readonly name: string;
  readonly role: string;
}

export interface ProjectMetadata {
  readonly name: string;
  readonly repository: string;
  readonly authors: readonly ProjectAuthor[];
}

export const PROJECT: ProjectMetadata = project;
export const PROJECT_AUTHORS: readonly ProjectAuthor[] = PROJECT.authors;

function joinWithAmpersand(parts: readonly string[]): string {
  if (parts.length <= 1) return parts[0] ?? '';
  if (parts.length === 2) return `${parts[0]} & ${parts[1]}`;
  return `${parts.slice(0, -1).join(', ')} & ${parts[parts.length - 1]}`;
}

export function escapeHtml(text: string): string {
  return text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

const authorNames = PROJECT_AUTHORS.map((author) => author.name);

/** Plain-text credit line built from the central author list. */
export const CREDITS = joinWithAmpersand(authorNames);
export const CREDITS_HTML = escapeHtml(CREDITS);
/** Bold author names for prose such as the analyzer help. */
export const AUTHORS_HTML = joinWithAmpersand(
  authorNames.map((name) => `<b>${escapeHtml(name)}</b>`)
);
