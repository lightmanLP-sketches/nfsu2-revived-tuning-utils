// Flattens a feed message into plain CSV cells: no derived values, no comment
// lines, no quoting. Nested objects become dotted names and arrays become
// dotted indexes, so `wheels.spin[2]` is the column `wheels.spin.2`.
  function flattenInto(value, prefix, out) {
    if (Array.isArray(value)) {
      value.forEach((item, index) => {
        flattenInto(item, joinKey(prefix, index), out);
      });
    } else if (value && typeof value === 'object') {
      Object.keys(value).forEach((key) => {
        flattenInto(value[key], joinKey(prefix, key), out);
      });
    } else {
      out[prefix] = value;
    }
    return out;
  }

  function joinKey(prefix, key) {
    return prefix ? prefix + '.' + key : String(key);
  }

  function cellText(value) {
    if (value === undefined || value === null) return '';
    if (typeof value === 'boolean') return value ? 'true' : 'false';
    if (typeof value !== 'string') return String(value);
    // No quoting in this file, so a name with a comma or a line break must
    // not add a column. Only strings can hold one; most have none, so check
    // before copying anything.
    if (value.indexOf(',') < 0 && value.indexOf('\n') < 0 && value.indexOf('\r') < 0) return value;
    let out = '';
    let i = 0;
    while (i < value.length) {
      const c = value.charCodeAt(i);
      if (c === 44 || c === 10 || c === 13) {
        while (out.length && isSpace(out.charCodeAt(out.length - 1))) out = out.slice(0, -1);
        out += ' ';
        i++;
        while (i < value.length) {
          const d = value.charCodeAt(i);
          if (d === 44 || d === 10 || d === 13 || isSpace(d)) i++;
          else break;
        }
      } else {
        out += value[i];
        i++;
      }
    }
    return out;
  }

  function isSpace(c) {
    return c === 32 || c === 9 || c === 10 || c === 11 || c === 12 || c === 13;
  }

  // A key is kept when it is a listed car field or a child of one, so
  // `wheels` keeps `wheels.spin.2` and `events.impacts` keeps the field.
  function isKept(key, carFields) {
    return carFields.some((name) => key === name || key.startsWith(name + '.'));
  }

  function flatten(message) {
    return flattenInto(message, '', {});
  }

  function cellsFrom(flat, columns) {
    return columns.map((column) => cellText(flat[column]));
  }

  // The columns are the flattened keys of the first recorded message, in the
  // order the feed sent them, kept only when they are car fields.
  function columnsOf(message, carFields) {
    const flattened = flattenInto(message, '', {});
    const keys = Object.keys(flattened);
    if (!carFields || !carFields.length) return keys;
    return keys.filter((key) => isKept(key, carFields));
  }

  function rowFrom(message, columns) {
    const flattened = flattenInto(message, '', {});
    return columns.map((column) => cellText(flattened[column]));
  }

  // One header row, then one line per message. Commas separate, CRLF lines.
  function makeCsv(columns, rows) {
    const lines = [columns.join(',')];
    rows.forEach((row) => lines.push(row.join(',')));
    return lines.join('\r\n') + '\r\n';
  }

export { columnsOf, rowFrom, makeCsv, flatten, isKept, cellsFrom, cellText };
