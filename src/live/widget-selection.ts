// Which live parts a widget or the overlay should render for the current settings.
export const FULL_WIDGET_DEFAULT_SHOW = ['delta', 'cue', 'dial', 'pedals', 'race'];

export function widgetShowList(
  full: boolean,
  parts: string[],
  known: string[],
  settings: Record<string, unknown>,
): string[] {
  const defaultShow = new Set(full ? FULL_WIDGET_DEFAULT_SHOW : parts);
  const show = full
    ? known.filter((id) => {
        const wanted = settings['show_' + id];
        return wanted !== undefined ? Boolean(wanted) : defaultShow.has(id);
      })
    : parts.filter((id) => known.includes(id));
  return show.length ? show : (full ? [] : (parts.length ? parts : ['dial']));
}
