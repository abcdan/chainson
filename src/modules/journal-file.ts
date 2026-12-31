import * as fs from 'node:fs';
import { promisify } from 'node:util';
import { step } from './io';

// Keep descriptors across consecutive appends. Positional I/O leaves the seek
// position unchanged. Always check both the directory entry and the contents
// so an external rename cannot strand a successful write on an old inode.
const open = promisify(fs.open);
const close = promisify(fs.close);
const fstat = promisify(fs.fstat);
const read = promisify(fs.read);
const write = promisify(fs.write);

// A failed check must also wait for outstanding reads before reload or close
// can release and reuse either descriptor.
async function both<A, B>(first: Promise<A>, second: Promise<B>): Promise<[A, B]> {
  const [a, b] = await Promise.allSettled([first, second]);
  if (a.status === 'rejected') throw a.reason;
  if (b.status === 'rejected') throw b.reason;
  return [a.value, b.value];
}

export class JournalFile {
  private buffer = Buffer.alloc(0);

  private constructor(
    private readonly file: string,
    private readonly fd: number,
    private readonly identity: fs.Stats,
  ) {}

  static *open(file: string, writable = false) {
    const flags = (writable ? fs.constants.O_RDWR : fs.constants.O_RDONLY) | (fs.constants.O_NOFOLLOW || 0);
    const fd = yield* step(
      () => fs.openSync(file, flags),
      () => open(file, flags),
    );
    try {
      const identity = yield* step(
        () => fs.fstatSync(fd),
        () => fstat(fd),
      );
      if (!identity.isFile()) throw new Error('Expected a regular chainfile');
      return new JournalFile(file, fd, identity);
    } catch (error) {
      yield* step(
        () => fs.closeSync(fd),
        () => close(fd),
      );
      throw error;
    }
  }

  close() {
    return step(
      () => fs.closeSync(this.fd),
      () => close(this.fd),
    );
  }

  static checkPair(lock: JournalFile, owner: string, log: JournalFile, expected: Buffer) {
    const a = lock.check(Buffer.from(owner));
    const b = log.check(expected);
    return step(
      () => [a.sync(), b.sync()],
      () => both(a.async(), b.async()),
    );
  }

  private check(expected: Buffer) {
    if (this.buffer.length < expected.length) this.buffer = Buffer.allocUnsafe(expected.length + 32768);
    const matches = (entry: fs.Stats, count: number) =>
      entry.isFile() &&
      entry.dev === this.identity.dev &&
      entry.ino === this.identity.ino &&
      entry.size === expected.length &&
      count === expected.length &&
      expected.equals(this.buffer.subarray(0, count))
        ? entry
        : undefined;
    return {
      sync: () => matches(fs.lstatSync(this.file), fs.readSync(this.fd, this.buffer, 0, expected.length, 0)),
      async: async () => {
        const [entry, result] = await both(
          fs.promises.lstat(this.file),
          read(this.fd, this.buffer, 0, expected.length, 0),
        );
        return matches(entry, result.bytesRead);
      },
    };
  }

  *writeTail(offset: number, bytes: Buffer) {
    let written = 0;
    while (written < bytes.length) {
      const count = yield* step(
        () => fs.writeSync(this.fd, bytes, written, bytes.length - written, offset + written),
        async () => (await write(this.fd, bytes, written, bytes.length - written, offset + written)).bytesWritten,
      );
      if (!count) throw new Error('Incomplete JSONL write');
      written += count;
    }
  }
}
