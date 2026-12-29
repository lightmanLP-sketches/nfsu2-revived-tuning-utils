// The languages of tools with files of their own (the extensions, the pages on the web).
import type { LoadMessages } from './Translator';

export const messageFiles = (urlOf: (path: string) => string): LoadMessages => async (language) => {
  const response = await fetch(urlOf(`locales/${language}.json`));
  if (!response.ok) throw new Error(`no messages for ${language}`);
  return response.json();
};
