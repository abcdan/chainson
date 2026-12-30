const tag = '$chainson';

function encode(_key: string, value: any) {
  if (value instanceof Map) return { [tag]: 'map', entries: Array.from(value) };
  if (value && Object.prototype.hasOwnProperty.call(value, tag)) {
    return { [tag]: 'object', entries: Object.entries(value) };
  }
  return value;
}

function decode(_key: string, value: any) {
  if (!value || !Object.prototype.hasOwnProperty.call(value, tag)) return value;
  const kind = value[tag];
  const entries = value.entries;
  if (
    (kind !== 'map' && kind !== 'object') ||
    !Array.isArray(entries) ||
    !entries.every(
      (entry: unknown) =>
        Array.isArray(entry) && entry.length === 2 && (kind === 'map' || typeof entry[0] === 'string'),
    )
  ) {
    throw new Error('Malformed Chainson value');
  }
  const result = new Map<any, any>(entries);
  if (result.size !== entries.length) throw new Error('Duplicate key in Chainson value');
  return kind === 'map' ? result : Object.fromEntries(result);
}

// Only interpret tags in files explicitly written with this codec.
export function parse(text: string, raw = JSON.parse(text)) {
  // Most files contain no tagged objects. A Unicode escape may hide a tag.
  if (raw?.encoding !== 'maps-v1' || (!text.includes(tag) && !text.includes('\\u'))) return raw;
  return JSON.parse(text, decode);
}

export function stringify(data: object) {
  let hasMap = false;
  const text = JSON.stringify({ ...data, encoding: 'maps-v1' }, (key, value) => {
    if (value instanceof Map) hasMap = true;
    return encode(key, value);
  });
  // Plain JSON must remain readable by clients predating the Map codec,
  // even when a user has stored a literal $chainson property.
  if (!hasMap && text.includes(tag)) return JSON.stringify({ ...data, encoding: undefined });
  // Distinct keys can serialize to the same value (e.g. NaN and null).
  // Reject an unreadable snapshot before it reaches the write queue.
  if (text.includes(tag)) JSON.parse(text, decode);
  return text;
}
