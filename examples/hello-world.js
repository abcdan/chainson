// Run npm run build before using this example from a checkout.
const Chainson = require('../lib');

async function main() {
  const db = await Chainson.open();
  try {
    await db.set('hello', 'world');
    console.log(`Hello, ${await db.get('hello')}!`);
  } finally {
    await db.close();
  }
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
