import Chainson from 'chainson';

const prefs = Chainson.openSync('settings', {
  includeSuccess: false,
});
try {
  const theme = process.argv[2];

  if (theme) {
    if (!['light', 'dark'].includes(theme)) {
      throw new Error('Choose dark or light');
    }
    prefs.setSync('display.theme', theme);
  }

  const saved = prefs.hasSync('display.theme') ? prefs.getSync('display.theme') : 'light';

  console.log(JSON.stringify({ theme: saved }));
} finally {
  prefs.closeSync();
}
