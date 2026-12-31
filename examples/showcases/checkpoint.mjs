import Chainson from 'chainson';

const [place, amount] = process.argv.slice(2);
const save = await Chainson.open('save', {
  includeSuccess: false,
  undoLimit: 3,
});

try {
  if (place === 'undo') {
    await save.undo();
  } else if (place) {
    const coins = Number(amount);
    if (!Number.isSafeInteger(coins) || coins < 0) {
      throw new Error('Enter a nonnegative coin count');
    }
    await save.setMany({
      'slot.place': place,
      'slot.coins': coins,
    });
  }

  const slot = (await save.has('slot')) ? await save.get('slot') : null;
  console.log(JSON.stringify(slot));
} finally {
  await save.close();
}
