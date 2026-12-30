import { log } from './modules/log';
import { Options } from './models/options';
import { join } from 'path';
import { Operations } from './modules/operations';
import { ChainQueue } from './modules/queue';
import { openSync } from './modules/recovery';
import { FileValidator } from './modules/validate-file';

class Chainson extends Operations {
  constructor(chainLocation = 'chainfile', output: string | Options = 'NORMAL') {
    const file = join(chainLocation + '.json');
    const options = typeof output === 'string' ? {} : output;
    if (typeof options.history === 'number' && (!Number.isSafeInteger(options.history) || options.history <= 0))
      throw new RangeError('Invalid history interval');
    if (options.undoLimit !== undefined && (!Number.isSafeInteger(options.undoLimit) || options.undoLimit < 0))
      throw new RangeError('Invalid undo limit');
    let result;
    try {
      new FileValidator(file, options).prepare();
      result = openSync(file, options);
      log(options, file, 'open');
    } catch (error) {
      log(options, file, 'open', error);
      throw error;
    }
    const { data, text } = result;
    super(data, new ChainQueue(file, text, options, data), options.undoLimit);
  }
}

export = Chainson;
