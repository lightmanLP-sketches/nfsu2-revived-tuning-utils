// The one-line route description printed in the report footer and on images.
import { km } from '../format';

export function createRouteLine(deps) {
  const { route, len, circuit, car } = deps;
  return {
    routeLine: () =>
      route().name +
      ' · ' +
      km(len()) +
      ' km' +
      (circuit() ? ' per lap' : '') +
      (car() !== 'all' ? ' · ' + car() : ''),
  };
}
