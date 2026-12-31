type Links = Map<string, any>;
export const missing = Symbol('missing');
export const removed = Symbol('removed');

function segments(key: string) {
  const parts = key.split('.');
  if (parts.some((part) => !part)) throw new Error('Empty path segment');
  return parts;
}

function isRecord(value: any): boolean {
  if (value === null || typeof value !== 'object') return false;
  const proto = Object.getPrototypeOf(value);
  return proto === Object.prototype || proto === null;
}

const owns = (object: object, key: string) => Object.prototype.hasOwnProperty.call(object, key);

/** Cache only path syntax, never a lookup result or a reference to user data. */
export class Reader {
  private readonly paths = new Map<string, string[]>();

  lookup(links: Links, key: string, paths: boolean) {
    const direct = links.get(key);
    if (direct !== undefined || links.has(key)) return direct;
    if (!paths || !key.includes('.')) return missing;
    let parts = this.paths.get(key);
    if (!parts) {
      parts = segments(key);
      if (key.length <= 256 && parts.length <= 16) {
        if (this.paths.size >= 4096) this.paths.clear();
        this.paths.set(key, parts);
      }
    }
    let value = links.get(parts[0]);
    for (let i = 1; i < parts.length; i++) {
      if (!isRecord(value) || !owns(value, parts[i])) return missing;
      value = value[parts[i]];
    }
    return value;
  }
}

/** Stage just the changed roots. A later edit in a batch sees the earlier staged value. */
export function edit(links: Links, patch: Links, key: string, value: any, remove: boolean, paths: boolean) {
  if (typeof key !== 'string') throw new TypeError('Expected a string key');
  if (!paths || !key.includes('.') || links.has(key)) {
    patch.set(key, remove ? removed : value);
    return;
  }
  const parts = segments(key);
  const root = parts[0];
  const copy = (item: any) => {
    if (!isRecord(item)) throw new TypeError('Expected an object along path ' + key);
    return { ...item };
  };
  const source = patch.has(root) ? patch : links;
  const branch = source.has(root) ? copy(source.get(root)) : {};
  let parent = branch;
  for (let i = 1; i < parts.length - 1; i++) {
    const part = parts[i];
    const child = owns(parent, part) ? copy(parent[part]) : {};
    define(parent, part, child);
    parent = child;
  }
  const leaf = parts[parts.length - 1];
  if (remove) delete parent[leaf];
  else define(parent, leaf, value);
  patch.set(root, branch);
}

export function prepareMany(links: Links, values: Map<string, unknown> | Record<string, unknown>, paths: boolean) {
  if (!(values instanceof Map || isRecord(values))) throw new TypeError('Expected an object or Map');
  const patch: Links = new Map();
  for (const [key, value] of values instanceof Map ? values : Object.entries(values)) {
    edit(links, patch, key, value, false, paths);
  }
  return patch;
}

export function apply(links: Links, patch: Links) {
  for (const [key, value] of patch) {
    if (value === removed) links.delete(key);
    else links.set(key, value);
  }
}

function define(parent: object, key: string, value: any) {
  Object.defineProperty(parent, key, { value, writable: true, enumerable: true, configurable: true });
}
