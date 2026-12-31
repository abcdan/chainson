import { IndexOptions, IndexView, Scalar } from '../models/indexes';
import { parse } from './codec';
import { replay } from './records';
import { record } from './validate-chain';
import { Ranked } from './ranked';

type Row = unknown;
type Field = (row: Row) => unknown;
const scalar = (v: unknown): v is Scalar =>
  v === null || typeof v === 'string' || typeof v === 'boolean' || Number.isFinite(v);

function field(path: string): Field {
  const parts = path.split('.');
  if (parts.some((part) => !part)) throw new TypeError('Empty index path segment');
  return (value) => {
    for (const part of parts) {
      if (!record(value) || !Object.prototype.hasOwnProperty.call(value, part)) return undefined;
      value = (value as Record<string, unknown>)[part];
    }
    return value;
  };
}

function selector(path: string, where: IndexOptions['where']): Field {
  const read = field(path);
  if (where === undefined) return read;
  if (!record(where)) throw new TypeError('Expected an object for index conditions');
  const tests = Object.entries(where).map(([name, value]) => {
    if (!scalar(value)) throw new TypeError('Expected scalar index conditions');
    return { get: field(name), value };
  });
  return (row) => {
    for (const test of tests) if (test.get(row) !== test.value) return undefined;
    return read(row);
  };
}

type Postings = Map<Scalar, Set<string>>;

function post(map: Postings, value: Scalar, key: string, add: boolean) {
  let keys = map.get(value);
  if (add) {
    if (!keys) map.set(value, (keys = new Set()));
    keys.add(key);
  } else if (keys) {
    keys.delete(key);
    if (!keys.size) map.delete(value);
  }
}

class Matches {
  private readonly exact: Postings = new Map();
  private readonly pairs: Postings = new Map();
  private readonly texts = new Map<string, string>();

  constructor(
    private readonly read: Field,
    private readonly kind: 'value' | 'multi' | 'text',
  ) {}

  add(key: string, row: Row) {
    this.update(key, this.read(row), true);
  }

  replace(key: string, previous: Row, next: Row) {
    const before = this.read(previous);
    const after = this.read(next);
    if (before === after) return;
    this.update(key, before, false);
    this.update(key, after, true);
  }

  private update(key: string, value: unknown, add: boolean) {
    if (this.kind === 'multi') {
      if (Array.isArray(value)) for (const item of value) if (scalar(item)) post(this.exact, item, key, add);
    } else if (this.kind === 'text') {
      if (typeof value !== 'string') return;
      post(this.exact, value, key, add);
      if (add) this.texts.set(key, value);
      else this.texts.delete(key);
      // A repeated pair in the same string still contributes only one key.
      for (let i = 1; i < value.length; i++) post(this.pairs, value.slice(i - 1, i + 1), key, add);
    } else if (scalar(value)) post(this.exact, value, key, add);
  }

  clear() {
    this.exact.clear();
    this.pairs.clear();
    this.texts.clear();
  }

  count(value: Scalar) {
    return this.exact.get(value)?.size ?? 0;
  }
  keys(value: Scalar) {
    return Array.from(this.exact.get(value) ?? []);
  }

  countContaining(fragment: string) {
    if (typeof fragment !== 'string') throw new TypeError('Expected a string fragment');
    if (!fragment.length) return this.texts.size;
    let candidates: Set<string> | undefined;
    for (let i = 1; i < fragment.length; i++) {
      const pairs = this.pairs.get(fragment.slice(i - 1, i + 1));
      if (!pairs) return 0;
      if (!candidates || pairs.size < candidates.size) candidates = pairs;
    }
    if (fragment.length === 2) return candidates!.size;
    // For longer fragments, verify the full string against the smallest
    // posting list. A single character requires scanning the indexed strings.
    let count = 0;
    for (const key of candidates ?? this.texts.keys()) if (this.texts.get(key)!.includes(fragment)) count++;
    return count;
  }
}

// All indexes on a session share one detached image of committed records.
// Live references returned by full/get can be edited before they are saved.
export class Indexes {
  private source?: Map<string, unknown>;
  private readonly active = new Set<Matches | Ranked>();

  create<O extends IndexOptions>(revision: Buffer, path: string, options?: O): IndexView<O>;
  create(revision: Buffer, path: string, options: IndexOptions = {}) {
    const read = selector(path, options.where);
    const kind = options.kind ?? 'value';
    if (kind !== 'number' && kind !== 'multi' && kind !== 'value' && kind !== 'text')
      throw new TypeError('Unknown index kind');
    if ('groupBy' in options && kind !== 'number') throw new TypeError('Grouping requires a numeric index');
    const index =
      kind === 'number'
        ? new Ranked(read, 'groupBy' in options && options.groupBy !== undefined ? field(options.groupBy) : undefined)
        : new Matches(read, kind);
    this.source ??= replay(revision.toString()).data.chain;
    this.build(index);
    this.active.add(index);
    const check = () => {
      if (!this.active.has(index)) throw new Error('Index is closed');
    };
    const dispose = () => {
      index.clear();
      this.active.delete(index);
      if (!this.active.size) this.source = undefined;
    };
    const view =
      index instanceof Ranked
        ? {
            get: (key: string) => {
              check();
              return index.get(key);
            },
            sum: (keys: readonly string[]) => {
              check();
              return index.sum(keys);
            },
            top: (limit: number, group?: Scalar) => {
              check();
              return index.top(limit, group);
            },
            countAtLeast: (min: number, group?: Scalar) => {
              check();
              return index.countAtLeast(min, group);
            },
            totals: () => {
              check();
              return index.totals();
            },
          }
        : {
            count: (value: Scalar) => {
              check();
              return index.count(value);
            },
            keys: (value: Scalar) => {
              check();
              return index.keys(value);
            },
            ...(kind === 'text'
              ? {
                  countContaining: (text: string) => {
                    check();
                    return index.countContaining(text);
                  },
                }
              : {}),
          };
    return { ...view, dispose };
  }

  private build(index: Matches | Ranked) {
    index.clear();
    for (const [key, row] of this.source!) index.add(key, row);
    if (index instanceof Ranked) index.sort();
  }

  reset(revision: Buffer) {
    if (!this.active.size) return;
    this.source = replay(revision.toString()).data.chain;
    for (const index of this.active) this.build(index);
  }

  commit(revision: Buffer, work: string | readonly string[]) {
    if (!this.source) return;
    if (typeof work === 'string') return this.reset(revision);
    for (const change of work) {
      for (const { key, value } of parse(change).edits) {
        const previous = this.source.get(key);
        for (const index of this.active) index.replace(key, previous, value);
        if (value === undefined) this.source.delete(key);
        else this.source.set(key, value);
      }
    }
  }

  close() {
    this.source = undefined;
    for (const index of this.active) index.clear();
    this.active.clear();
  }
}
