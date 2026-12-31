import { join } from 'path';
import { checkedHistory, recent } from './history';
import { list, read, stat } from './io';
import { inspect } from './validate-chain';
import { replay } from './records';

export function* findBackup(file: string) {
  let dir;
  try {
    dir = yield* checkedHistory(file, false);
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') return;
    throw error;
  }
  const names = recent(yield* list(dir));
  for (const name of names) {
    const path = join(dir, name);
    if (!(yield* stat(path)).isFile()) continue;
    const candidate = yield* read(path);
    try {
      // 1.2 archived JSON snapshots for its JSONL log.
      const backup = name.endsWith('.jsonl') ? replay(candidate) : inspect(candidate);
      if (backup.verified) return backup.data;
    } catch {
      // Ignore malformed backups, but propagate I/O errors.
    }
  }
  if (names.length) throw new Error('No usable chainfile backup');
}
