type Links = Map<string, any>;

function segments(links: Links, key: string) {
  // Existing literal dotted keys from older databases retain their meaning.
  if (links.has(key) || !key.includes('.')) return [key];
  const parts = key.split('.');
  if (parts.some((part) => !part)) throw new Error('Empty path segment');
  return parts;
}

function isRecord(value: any): boolean {
  return value !== null && typeof value === 'object' && [Object.prototype, null].includes(Object.getPrototypeOf(value));
}

const owns = (object: object, key: string) => Object.prototype.hasOwnProperty.call(object, key);

export function lookup(links: Links, key: string, paths: boolean) {
  if (links.has(key)) return { value: links.get(key) };
  if (!paths || !key.includes('.')) return;
  const [root, ...parts] = segments(links, key);
  if (!links.has(root)) return;
  let value = links.get(root);
  for (const part of parts) {
    if (!isRecord(value) || !owns(value, part)) return;
    value = value[part];
  }
  return { value };
}

/** Copy the edited path so inherited properties and caller-owned objects are never mutated. */
export function edit(links: Links, key: string, value: any, remove: boolean, paths: boolean) {
  const [root, ...parts] = paths ? segments(links, key) : [key];
  if (!parts.length) {
    if (remove) links.delete(root);
    else links.set(root, value);
    return root;
  }
  const copy = (item: any) => {
    if (!isRecord(item)) throw new TypeError('Expected an object along path ' + key);
    return { ...item };
  };
  const branch = links.has(root) ? copy(links.get(root)) : {};
  let parent = branch;
  for (const part of parts.slice(0, -1)) {
    const child = owns(parent, part) ? copy(parent[part]) : {};
    define(parent, part, child);
    parent = child;
  }
  const leaf = parts[parts.length - 1];
  if (remove) delete parent[leaf];
  else define(parent, leaf, value);
  links.set(root, branch);
  return root;
}

function define(parent: object, key: string, value: any) {
  Object.defineProperty(parent, key, { value, writable: true, enumerable: true, configurable: true });
}
