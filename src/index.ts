import { SyncDatabase } from './modules/sync-api';
import { resolve } from 'path';
import { Options } from './models/options';
import { AsyncDatabase } from './modules/api';
import { run, runSync } from './modules/io';
import { log } from './modules/log';
import { Operations } from './modules/operations';
import { Journal } from './modules/journal';
import { ChainQueue } from './modules/queue';

function* initialize(location: string, options: Options, blocking = false) {
  const file = resolve(location + '.jsonl');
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
    if (options.format !== undefined && options.format !== 'jsonl')
      throw new TypeError('Invalid storage format. Chainson 2 uses JSONL only. Remove the format option to migrate.');
    if (options.autoRestore !== undefined && typeof options.autoRestore !== 'boolean')
      throw new TypeError('JSONL requires full snapshot restoration. Use a boolean for autoRestore.');
    const { data, text, journal } = yield* Journal.open(file, options);
    if (options.paths !== undefined) data.paths = options.paths;
    log(options, file, 'open');
    return [new ChainQueue(file, Buffer.from(text), options, data, blocking, journal), options.undoLimit] as const;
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
    const args = await run(initialize(location, { ...options }));
    return new AsyncDatabase(new Operations(...args), args[0]);
  }

  public static openSync(location = 'chainfile', options: Options = {}) {
    const args = runSync(initialize(location, { ...options }, true));
    return new SyncDatabase(new Operations(...args), args[0]);
  }
}

export = Chainson;
