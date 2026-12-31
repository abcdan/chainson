import { Scalar } from '../models/indexes';

type Entry = { key: string; value: number };
const compare = (a: Entry, b: Entry) => b.value - a.value || (a.key < b.key ? -1 : a.key > b.key ? 1 : 0);

// Sorted arrays favor repeated reads of a small local collection. Finding a
// position is logarithmic. Inserting or removing a row can shift the tail.
class Bucket {
  readonly rows: Entry[] = [];
  private sum = 0;
  private exact = true;

  private position(entry: Entry) {
    let lo = 0,
      hi = this.rows.length;
    while (lo < hi) {
      const mid = (lo + hi) >>> 1;
      if (compare(this.rows[mid], entry) < 0) lo = mid + 1;
      else hi = mid;
    }
    return lo;
  }

  update(entry: Entry, add: boolean, building: boolean) {
    if (building) this.rows.push(entry);
    else if (add) this.rows.splice(this.position(entry), 0, entry);
    else this.rows.splice(this.position(entry), 1);
    this.sum += add ? entry.value : -entry.value;
    this.exact &&= Number.isSafeInteger(entry.value) && Number.isSafeInteger(this.sum);
  }

  total() {
    // Recompute for fractional or overflowing sums rather than subtracting
    // rounded values on every edit.
    return this.exact ? this.sum : this.rows.reduce((sum, row) => sum + row.value, 0);
  }

  countAtLeast(minimum: number) {
    let lo = 0,
      hi = this.rows.length;
    while (lo < hi) {
      const mid = (lo + hi) >>> 1;
      if (this.rows[mid].value >= minimum) lo = mid + 1;
      else hi = mid;
    }
    return lo;
  }
}

type Field = (value: unknown) => unknown;
export class Ranked {
  private all = new Bucket();
  private readonly groups = new Map<Scalar, Bucket>();
  private readonly values = new Map<string, number>();
  constructor(
    private readonly read: Field,
    private readonly group?: Field,
  ) {}

  add(key: string, row: unknown) {
    this.update(key, this.read(row), this.group?.(row), true, true);
  }

  replace(key: string, previous: unknown, next: unknown) {
    const before = this.read(previous);
    const after = this.read(next);
    const oldGroup = this.group?.(previous);
    const newGroup = this.group?.(next);
    if (before === after && oldGroup === newGroup) return;
    this.update(key, before, oldGroup, false, false);
    this.update(key, after, newGroup, true, false);
  }

  private update(key: string, value: unknown, name: unknown, add: boolean, building: boolean) {
    if (typeof value !== 'number' || !Number.isFinite(value)) return;
    const entry = { key, value };
    if (this.group) {
      if (name !== null && typeof name !== 'string' && typeof name !== 'boolean' && typeof name !== 'number') return;
      let bucket = this.groups.get(name);
      if (!bucket) this.groups.set(name, (bucket = new Bucket()));
      bucket.update(entry, add, building);
      if (!bucket.rows.length) this.groups.delete(name);
    }
    if (add) this.values.set(key, value);
    else this.values.delete(key);
    this.all.update(entry, add, building);
  }

  sort() {
    this.all.rows.sort(compare);
    for (const group of this.groups.values()) group.rows.sort(compare);
  }

  clear() {
    this.all = new Bucket();
    this.groups.clear();
    this.values.clear();
  }

  get(key: string) {
    return this.values.get(key);
  }

  sum(keys: readonly string[]) {
    if (!Array.isArray(keys)) throw new TypeError('Expected an array of record keys');
    let total = 0;
    for (let i = 0; i < keys.length; i++) total += this.values.get(keys[i]) ?? 0;
    return total;
  }

  private bucket(group?: Scalar) {
    return group === undefined ? this.all : this.groups.get(group);
  }

  top(limit: number, group?: Scalar) {
    if (!Number.isSafeInteger(limit) || limit < 0) throw new RangeError('Expected a non-negative integer limit');
    return (
      this.bucket(group)
        ?.rows.slice(0, limit)
        .map((entry) => entry.key) ?? []
    );
  }

  countAtLeast(minimum: number, group?: Scalar) {
    if (!Number.isFinite(minimum)) throw new RangeError('Expected a finite minimum');
    return this.bucket(group)?.countAtLeast(minimum) ?? 0;
  }

  totals(): [Scalar | undefined, number][] {
    if (!this.group) return [[undefined, this.all.total()]];
    return Array.from(this.groups, ([key, bucket]) => [key, bucket.total()]);
  }
}
