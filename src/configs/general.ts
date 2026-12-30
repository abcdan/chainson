// Both src/configs and lib/configs resolve to the package being built.
export const general: { version: string } = {
  version: require('../../package.json').version,
};
