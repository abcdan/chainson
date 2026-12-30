const tag = '$chainson';

function encode(this: any, key: string, value: any) {
  if (value instanceof Map) return { [tag]: 'map', entries: Array.from(value) };
  if (value && Object.prototype.hasOwnProperty.call(value, tag)) {
    return { [tag]: 'object', entries: Object.entries(value) };
  }
  return value;
}

function decode(key: string, value: any) {
  if (!value || !Object.prototype.hasOwnProperty.call(value, tag)) return value;
  if (value[tag] === 'map') return new Map(value.entries);
  if (value[tag] === 'object') return Object.fromEntries(value.entries);
  return value;
}

// Only interpret tags in files explicitly written with this codec.
export function parse(text: string) {
  const raw = JSON.parse(text);
  return raw && raw.encoding === 'maps-v1' ? JSON.parse(text, decode) : raw;
}

export function stringify(data: object) {
  return JSON.stringify({ ...data, encoding: 'maps-v1' }, encode);
}
