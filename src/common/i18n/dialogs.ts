// The browser's own questions, in the reader's language.
import { say } from './Translator';

export const dialogs = {
  alert: (text: string): void => window.alert(say(text)),
  confirm: (question: string): boolean => window.confirm(say(question)),
  prompt: (question: string, suggested?: string): string | null => window.prompt(say(question), suggested),
};
