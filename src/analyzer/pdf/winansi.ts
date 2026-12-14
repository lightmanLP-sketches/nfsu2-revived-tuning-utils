// WinAnsiEncoding covers Latin-1 plus a dozen typographic marks. Every other
// glyph (Cyrillic, CJK, arrows we do not map) returns null, and the caller draws
// the string as a small image instead.
export const WIN = {
  '€': 128,
  '‚': 130,
  '„': 132,
  '…': 133,
  '‘': 145,
  '’': 146,
  '“': 147,
  '”': 148,
  '•': 149,
  '–': 150,
  '—': 151,
  '™': 153,
};
export const winAnsi = (t) => {
  const out = [];
  for (const ch of t.replace(/→/g, '>').replace(/[▲▼]/g, '')) {
    const c = ch.charCodeAt(0);
    if ((c >= 32 && c < 127) || (c >= 160 && c < 256)) out.push(c);
    else if (WIN[ch]) out.push(WIN[ch]);
    else return null;
  }
  return out;
};
