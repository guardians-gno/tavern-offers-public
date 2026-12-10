// Return an inclusive interval for a single HTTP byte range.
export function videoRange(header, size) {
  const match = /^bytes=(\d*)-(\d*)$/.exec(header);
  if (!size || !match || (!match[1] && !match[2])) return null;
  const start = match[1] ? Number(match[1]) : Math.max(0, size - Number(match[2]));
  const end = match[1] && match[2] ? Math.min(Number(match[2]), size - 1) : size - 1;
  return start <= end ? {start, end} : null;
}
