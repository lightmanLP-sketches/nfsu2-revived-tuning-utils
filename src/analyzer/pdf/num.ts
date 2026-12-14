// Every number that reaches a PDF operator goes through n2: two decimals keep
// the streams small and the output byte-stable between runs.
export const n2 = (v) => Math.round(v * 100) / 100;
