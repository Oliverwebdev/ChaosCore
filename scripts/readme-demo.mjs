// Nimmt das Demo-GIF für die README auf: docs/images/demo.gif
// Läuft komplett lokal gegen die Twitch-Attrappe aus den Tests und den Zomboid-Simulator (kein echtes Spiel, kein
// echtes Twitch). Der Hintergrund ist ein nachgestelltes Bild (docs/images/demo-backdrop.jpg), kein Spielmaterial.
// Braucht Playwright (Chromium) und ffmpeg:   node scripts/readme-demo.mjs [Ausgabedatei]
import { spawn, spawnSync } from 'node:child_process';
import { createRequire } from 'node:module';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const OUT = path.resolve(process.argv[2] || path.join(ROOT, 'docs/images/demo.gif'));
const require = createRequire(import.meta.url);
let chromium;
try { ({ chromium } = require('playwright')); } catch { console.error('Playwright fehlt (npm i --no-save playwright).'); process.exit(1); }
if (spawnSync('ffmpeg', ['-version']).status !== 0) { console.error('ffmpeg fehlt.'); process.exit(1); }

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const { startMock, VALID_CLIENT_ID } = await import('../test/mock-twitch.js');
const mock = await startMock();
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'chaoscore-demo-'));
const home = path.join(tmp, 'home');
fs.mkdirSync(path.join(home, '.steam/steam/steamapps/common/Counter-Strike Global Offensive/game/csgo/cfg'), { recursive: true });
const env = { ...process.env, ...mock.env, HOME: home, UCC_DATA_DIR: path.join(tmp, 'data'), UCC_NO_OPEN: '1', NO_COLOR: '1', UCC_BRIDGE: 'mock' };
const node = (script, input = '') => new Promise((res) => {
  const p = spawn(process.execPath, ['--disable-warning=ExperimentalWarning', path.join(ROOT, script)], { env, cwd: ROOT });
  let out = ''; p.stdout.on('data', (d) => { out += d; }); p.stderr.on('data', (d) => { out += d; });
  p.on('exit', (code) => res({ code, out })); p.stdin.end(input);
});

let srv = null;
let browser = null;
try {
  const setup = await node('scripts/setup.js', ['j', 'n', VALID_CLIENT_ID, '', '', '', 'n', 'j', 'n'].join('\n') + '\n');
  if (setup.code !== 0) throw new Error(`Einrichtung fehlgeschlagen:\n${setup.out.slice(-800)}`);
  srv = spawn(process.execPath, ['--disable-warning=ExperimentalWarning', path.join(ROOT, 'src/server.js')], { env, cwd: ROOT, stdio: 'ignore' });
  const cfg = JSON.parse(fs.readFileSync(path.join(tmp, 'data/config.json'), 'utf8'));
  const base = `http://127.0.0.1:${cfg.server.port}`;
  const H = { 'x-admin-token': cfg.server.adminToken, 'Content-Type': 'application/json' };
  const api = async (p, body) => (await fetch(`${base}/api/${p}`, { method: body ? 'POST' : 'GET', headers: H, body: body ? JSON.stringify(body) : undefined })).json();
  for (let i = 0; i < 100; i++) { try { await api('status'); break; } catch { await sleep(200); } }

  // Zomboid mit Simulator, ruhiger Anfang
  await api('games', { games: ['cs2', 'pz'] });
  await api('game/profile', { id: 'pz' });
  await api('sim', { on: true, reset: true, scene: 'calm' });

  browser = await chromium.launch();
  const vidDir = path.join(tmp, 'video');
  const ctx = await browser.newContext({ viewport: { width: 1920, height: 1080 }, recordVideo: { dir: vidDir, size: { width: 1920, height: 1080 } } });
  const page = await ctx.newPage();
  const t0 = Date.now();
  await page.goto(`${base}/overlay`);
  const bg = fs.readFileSync(path.join(ROOT, 'docs/images/demo-backdrop.jpg')).toString('base64');
  await page.addStyleTag({ content: `html,body{background:#0b0d0c url(data:image/jpeg;base64,${bg}) center/cover no-repeat !important}` });
  await sleep(2500);
  const start = (Date.now() - t0) / 1000;
  const viewer = (id, user) => api('simulate', { id, user, ignoreCooldown: true });

  // Ablauf: Hilfe, Chaos, großer Bits-Moment, kritische Lage, Rettung
  await viewer('pz_bandage', 'Lena'); await sleep(4000);
  await viewer('pz_behind', 'Tom'); await api('sim', { on: true, scene: 'fight' }); await sleep(5000);
  await api('simulate', { kind: 'bits', bits: 3000, user: 'Mia', message: 'Cheer3000 Hubschrauber', ignoreCooldown: true }); await sleep(4500);
  await api('sim', { on: true, scene: 'critical' }); await sleep(4000);
  await viewer('pz_surgeon', 'Kai'); await sleep(2500);
  await api('sim', { on: true, scene: 'bandaged' }); await sleep(4000);
  const end = (Date.now() - t0) / 1000 - 0.2;
  await ctx.close();

  const video = path.join(vidDir, fs.readdirSync(vidDir)[0]);
  const ff = spawnSync('ffmpeg', ['-loglevel', 'error', '-y', '-ss', String(start - 0.3), '-to', String(end), '-i', video, '-vf',
    'fps=7,scale=1120:-1:flags=lanczos,split[a][b];[a]palettegen=max_colors=96:stats_mode=diff[p];[b][p]paletteuse=dither=none:diff_mode=rectangle', OUT]);
  if (ff.status !== 0) throw new Error(`ffmpeg: ${ff.stderr}`);
  console.log(`${path.relative(ROOT, OUT)}: ${(fs.statSync(OUT).size / 1e6).toFixed(1)} MB`);
} finally {
  await browser?.close().catch(() => {});
  srv?.kill();
  await mock.stop?.();
  fs.rmSync(tmp, { recursive: true, force: true });
}
