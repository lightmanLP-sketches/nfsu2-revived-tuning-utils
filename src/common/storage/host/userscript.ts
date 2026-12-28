// Userscript target mountpoint: the shared store is the manager's GM storage.
import { UserscriptBackend, type SettingsBackend, type UserscriptApi } from '../backends';

declare const GM_getValue: UserscriptApi['getValue'];
declare const GM_setValue: UserscriptApi['setValue'];
declare const GM_deleteValue: UserscriptApi['deleteValue'];
declare const GM_listValues: NonNullable<UserscriptApi['listValues']>;
declare const GM_addValueChangeListener: NonNullable<UserscriptApi['onValueChange']>;

export function userscriptHostBackend(): SettingsBackend {
  return new UserscriptBackend({
    getValue: (name) => GM_getValue(name),
    setValue: (name, value) => GM_setValue(name, value),
    deleteValue: (name) => GM_deleteValue(name),
    listValues: typeof GM_listValues === 'function' ? () => GM_listValues() : undefined,
    onValueChange: typeof GM_addValueChangeListener === 'function'
      ? (name, listener) => GM_addValueChangeListener(name, listener)
      : undefined,
  });
}
