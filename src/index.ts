import { Options } from './models/options';
import { join } from 'path';
import { Operations } from './modules/operations';
import { ChainQueue } from './modules/queue';
import { loadFromDisk } from './modules/storage';
import { FileValidator } from './modules/validate-file';

class Chainson extends Operations {
  constructor(chainLocation = 'chainfile', output: string | Options = 'NORMAL') {
    const file = join(chainLocation + '.json');
    new FileValidator(file, typeof output === 'string' ? {} : output).prepare();
    super(loadFromDisk(file), new ChainQueue(file));
  }
}

export = Chainson;
