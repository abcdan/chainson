import { SyncDatabase } from './modules/sync-api';
import { join } from 'path';
import { Options } from './models/options';
import { AsyncDatabase } from './modules/api';
import { run, runSync } from './modules/io';
import { log } from './modules/log';
import { Operations } from './modules/operations';
import { Journal } from './modules/journal';
import { ChainQueue } from './modules/queue';
import { openFile } from './modules/recovery';

function* initialize(location: string, options: Options, blocking = false) {
  const journalMode = options.format === 'jsonl';
  const file = join(location + (journalMode ? '.jsonl' : '.json'));
  try {
    if (
      options.history !== undefined &&
      options.history !== 'change' &&
      (!Number.isSafeInteger(options.history) || options.history <= 0)
    )
      throw new RangeError('Invalid history interval');
    if (options.undoLimit !== undefined && (!Number.isSafeInteger(options.undoLimit) || options.undoLimit < 0))
      throw new RangeError('Invalid undo limit');
    if (options.paths !== undefined && typeof options.paths !== 'boolean') throw new TypeError('Invalid paths option');
    if (options.format !== undefined && options.format !== 'json' && !journalMode)
      throw new TypeError('Invalid storage format');
    if (journalMode && options.autoRestore === 'merge') throw new Error('JSONL requires full snapshot restoration');
    const { data, text, journal } = journalMode
      ? yield* Journal.open(file, options)
      : { ...(yield* openFile(file, options)), journal: undefined };
    if (options.paths !== undefined) data.paths = options.paths;
    log(options, file, 'open');
    return [new ChainQueue(file, text, options, data, blocking, journal), options.undoLimit] as const;
  } catch (error) {
    log(options, file, 'open', error);
    throw error;
  }
}

class Chainson extends Operations {
  /** Legacy API with immediate in-memory mutations and queued persistence. */
  constructor(chainLocation = 'chainfile', output: string | Options = 'NORMAL') {
    super(...runSync(initialize(chainLocation, typeof output === 'string' ? {} : { ...output })));
  }

  public static async open(location = 'chainfile', options: Options = {}) {
    return new AsyncDatabase(new Operations(...(await run(initialize(location, { ...options })))));
  }

  public static openSync(location = 'chainfile', options: Options = {}) {
    const args = runSync(initialize(location, { ...options }, true));
    return new SyncDatabase(new Operations(...args), args[0]);
  }
}

export = Chainson;
