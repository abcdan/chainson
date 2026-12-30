import { join } from 'path';
import { Operations } from './modules/operations';
import { ChainQueue } from './modules/queue';
import { loadFromDisk } from './modules/storage';
import { runValidateChecks } from './modules/validate-file';

class Chainson extends Operations {
  constructor(chainLocation = 'chainfile', output = 'NORMAL') {
    const file = join(chainLocation + '.json');
    runValidateChecks(file);
    super(loadFromDisk(file), new ChainQueue(file));
  }
}

export = Chainson;
