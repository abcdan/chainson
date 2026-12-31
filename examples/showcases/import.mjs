import Chainson from 'chainson';

const colors = ['Sea Salt', 'Red Clay', 'Moss', 'Slate', 'Pine', 'Amber', 'Coal', 'Chalk', 'River Blue'];

const db = await Chainson.open('import', {
  format: 'jsonl',
  includeSuccess: false,
});

try {
  const start = (await db.has('cursor')) ? await db.get('cursor') : 0;
  const batch = colors.slice(start, start + 3);
  const cursor = start + batch.length;

  if (batch.length) {
    const edits = new Map([['cursor', cursor]]);
    batch.forEach((name, i) => edits.set('color' + (start + i), name));
    await db.setMany(edits);
  }

  console.log(JSON.stringify({ cursor, total: colors.length }));
} finally {
  await db.close();
}
