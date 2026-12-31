import * as fs from 'fs';

// A file operation supplies both implementations. The runner chooses one for the entire transaction.
export interface Step {
  sync: () => unknown;
  async: () => Promise<unknown>;
}
export type Transaction<T> = Generator<Step, T, any>;

export function* step<T>(sync: () => T, async: () => Promise<T>): Transaction<T> {
  return yield { sync, async };
}

export function runSync<T>(transaction: Transaction<T>): T {
  let state = transaction.next();
  while (!state.done) {
    let value;
    try {
      value = state.value.sync();
    } catch (error) {
      state = transaction.throw(error);
      continue;
    }
    state = transaction.next(value);
  }
  return state.value;
}

export async function run<T>(transaction: Transaction<T>): Promise<T> {
  let state = transaction.next();
  while (!state.done) {
    let value;
    try {
      value = await state.value.async();
    } catch (error) {
      state = transaction.throw(error);
      continue;
    }
    state = transaction.next(value);
  }
  return state.value;
}

const io = fs.promises;
export const readBytes = (file: string) =>
  step(
    () => fs.readFileSync(file),
    () => io.readFile(file),
  );
export const read = (file: string) =>
  step(
    () => fs.readFileSync(file, 'utf8'),
    () => io.readFile(file, 'utf8'),
  );
export const list = (dir: string) =>
  step(
    () => fs.readdirSync(dir),
    () => io.readdir(dir),
  );
export const stat = (file: string) =>
  step(
    () => fs.lstatSync(file),
    () => io.lstat(file),
  );
export function* optionalStat(file: string) {
  try {
    return yield* stat(file);
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error;
    return undefined;
  }
}
export const link = (from: string, to: string) =>
  step(
    () => fs.linkSync(from, to),
    () => io.link(from, to),
  );
export const access = (file: string, mode: number) =>
  step(
    () => fs.accessSync(file, mode),
    () => io.access(file, mode),
  );
export const rename = (from: string, to: string) =>
  step(
    () => fs.renameSync(from, to),
    () => io.rename(from, to),
  );
export const remove = (file: string) =>
  step(
    () => fs.rmSync(file, { force: true }),
    () => io.rm(file, { force: true }),
  );
export function create(file: string, text: string, mode = 0o600) {
  const options = { flag: 'wx', mode };
  return step(
    () => fs.writeFileSync(file, text, options),
    () => io.writeFile(file, text, options),
  );
}
export function mkdir(dir: string) {
  const options = { recursive: true, mode: 0o700 } as const;
  return step(
    () => fs.mkdirSync(dir, options),
    () => io.mkdir(dir, options),
  );
}
