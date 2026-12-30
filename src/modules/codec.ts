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
  if (value[tag] === 'map') return new Map(value.entries);
  if (value[tag] === 'object') return Object.fromEntries(value.entries);
  return value;
}

// Only interpret tags in files explicitly written with this codec.
export function parse(text: string) {
  const raw = JSON.parse(text);
  // Most files contain no tagged objects. A Unicode escape may hide a tag.
  if (raw?.encoding !== 'maps-v1' || (!text.includes(tag) && !text.includes('\\u'))) return raw;
  return JSON.parse(text, decode);
}

export function stringify(data: object) {
  return JSON.stringify({ ...data, encoding: 'maps-v1' }, encode);
}
