export type Scalar = string | number | boolean | null;

export type IndexOptions = {
  /** All fields must equal these values. Paths are relative to each record. */
  where?: Record<string, Scalar>;
} & ({ kind?: 'value' | 'multi' | 'text' } | { kind: 'number'; groupBy?: string });

interface Matches {
  count(value: Scalar): number;
  keys(value: Scalar): string[];
}

interface Numeric {
  /** Read an indexed number by record key. Missing or excluded records return undefined. */
  get(key: string): number | undefined;
  /** Add the indexed numbers for these keys, counting repeats and skipping missing values. */
  sum(keys: readonly string[]): number;
  /** Return record keys in descending order, breaking ties by key. */
  top(limit: number, group?: Scalar): string[];
  /** Count records with a value at or above the minimum. */
  countAtLeast(minimum: number, group?: Scalar): number;
  /** Return one sum per group. Ungrouped indexes use an undefined group. */
  totals(): [Scalar | undefined, number][];
}

export type IndexView<Options extends IndexOptions> = {
  /** Stop maintaining this index and release its data. */
  dispose(): void;
} & (Options extends { kind: 'number' }
  ? Numeric
  : Options extends { kind: 'text' }
    ? Matches & { countContaining(fragment: string): number }
    : Matches);
