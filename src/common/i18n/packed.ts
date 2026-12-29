// The languages of tools without files of their own (userscript, widgets, the one-file analyzer):
// each one a compressed list, in the order of the list of English messages.
import type { LoadMessages } from './Translator';

/** 'messages' and a language code each → base64 of a deflated JSON list */
export type PackedLocales = Readonly<Record<string, string>>;

async function unpack<Item>(packed: string): Promise<Item[]> {
  const bytes = Uint8Array.from(atob(packed), (letter) => letter.charCodeAt(0));
  const stream = new Blob([bytes]).stream().pipeThrough(new DecompressionStream('deflate-raw'));
  return JSON.parse(await new Response(stream).text());
}

export const packedMessages = (packed: PackedLocales): LoadMessages => async (language) => {
  if (!packed[language]) throw new Error(`no messages for ${language}`);
  const [english, translations] = await Promise.all([unpack<string>(packed.messages), unpack<string | 0>(packed[language])]);
  const pairs = english.flatMap((message, index) => (translations[index] ? [[message, translations[index]] as const] : []));
  return Object.fromEntries(pairs) as Record<string, string>;
};
