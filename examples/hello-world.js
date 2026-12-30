// Run npm run build before using this example from a checkout.
const Chainson = require('../lib');

async function main() {
  const db = await Chainson.open();
  await db.set('hello', 'world');
  console.log(`Hello, ${await db.get('hello')}!`);
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
