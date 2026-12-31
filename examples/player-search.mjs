import Chainson from 'chainson';

const db = await Chainson.open('players', { includeSuccess: false });
try {
  if ((await db.full()).size) throw new Error('Run this demo in a fresh directory.');
  await db.setMany({
    p1: { name: 'Mira', level: 8, coins: 40, items: ['torch'] },
    p2: { name: 'Sam', level: 5, coins: 65, items: ['map'] },
    p3: { name: 'Mina', level: 9, coins: 20, items: ['map', 'torch'] },
  });
  if (await db.has('p1.coins')) console.log(await db.get('p1.coins')); // 40

  const players = await db.full();
  console.log(search(players, 'mi', 6, 'torch')); // ['p1', 'p3']
  console.log(leaderboard(players)); // ['p2', 'p1', 'p3']
} finally {
  await db.close();
}

function search(players, text, level, item) {
  const matches = [];
  const query = text.toLowerCase();
  for (const [id, player] of players) {
    if (player.level >= level && player.name.toLowerCase().includes(query) && player.items.includes(item)) {
      matches.push(id);
    }
  }
  return matches;
}

function leaderboard(players) {
  return [...players.entries()]
    .sort((a, b) => b[1].coins - a[1].coins || a[0].localeCompare(b[0]))
    .slice(0, 10)
    .map(([id]) => id);
}
