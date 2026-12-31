// A repeatable set of game saves. Keep keys, values and result ordering identical.
export const key = (n) => 'player' + n;
const names = ['mia', 'sam', 'kira', 'lima', 'mira', 'kim', 'kai', 'ida', 'fin', 'river', 'jo'];
export const regions = ['east', 'west', 'south', 'north', 'islands'];
export function player(id) {
  return {
    id,
    name: names[id % names.length] + '-' + id,
    region: regions[(id * 3) % regions.length],
    active: id % 3 !== 0,
    stats: { level: (id * 37) % 100, coins: (id * 7919) % 100003 },
    inventory: ['map', id % 7 ? 'rod' : 'compass', 'torch'],
  };
}

export const definitions = {
  buildInventory: (db) => db.indexSync('inventory', { kind: 'multi' }),
  buildNames: (db) => db.indexSync('name', { kind: 'text' }),
  buildLevels: (db) => db.indexSync('stats.level', { kind: 'number', groupBy: 'region', where: { active: true } }),
  buildCoins: (db) => db.indexSync('stats.coins', { kind: 'number', groupBy: 'region' }),
  buildAllLevels: (db) => db.indexSync('stats.level', { kind: 'number' }),
};
