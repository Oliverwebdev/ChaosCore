// Eingebaute ChaosCore-Twitch-App (product.json: twitchClientId) und der Wechsel zwischen Apps.
// Läuft als eigener Prozess mit eigenem Datenordner (UCC_DATA_DIR) gegen das nachgebaute Twitch.
import assert from 'node:assert/strict';
import { startMock, VALID_CLIENT_ID } from './mock-twitch.js';

const mock = await startMock({ broadcasterType: 'affiliate' });
Object.assign(process.env, mock.env, { UCC_TWITCH_CLIENT_ID: VALID_CLIENT_ID, UCC_NO_OPEN: '1', UCC_POLL_SCALE: '0.01' });
const { Setup } = await import('../src/setup-core.js');
const { loadConfig } = await import('../src/config.js');
const { Twitch } = await import('../src/twitch.js');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

try {
  const setup = new Setup();
  // Neue Installation: eingebaute App ist voreingestellt, Schritt 2 entfällt
  let s = setup.summary();
  assert.equal(s.twitch.hasClientId, true, 'eingebaute ID steht in der neuen Konfiguration');
  assert.deepEqual(s.twitch.builtin, { available: true, active: true });

  // Anmelden mit der eingebauten App
  await setup.startLogin();
  for (let i = 0; i < 200 && setup.public().state === 'waiting'; i++) await sleep(20);
  assert.equal(setup.public().state, 'ok', JSON.stringify(setup.public()));
  assert.equal(loadConfig().twitch.login, 'testcaster');

  // Dieselbe App nochmal wählen: nichts ändert sich, Login bleibt
  assert.deepEqual(await setup.setClientId({ builtin: true }), { ok: true, changed: false });
  assert.equal(loadConfig().twitch.login, 'testcaster');

  // Belohnungen der eingebauten App anlegen, dann auf eine eigene App wechseln wollen
  const tw = new Twitch(loadConfig());
  await tw.createReward({ title: 'Probe A', cost: 100 });
  await tw.createReward({ title: 'Probe B', cost: 200 });
  mock.st.rewards.push({ id: 'fremd1', title: 'Von Hand', cost: 5, foreign: true });
  await assert.rejects(setup.setClientId({ value: 'b'.repeat(30) }), (e) => e.status === 409 && e.code === 'rewards_owned' && e.count === 2);
  assert.equal(loadConfig().twitch.clientId, VALID_CLIENT_ID, 'ohne Zustimmung bleibt alles, wie es war');
  assert.equal(mock.st.rewards.length, 3);

  // Mit Zustimmung: eigene Belohnungen gelöscht, fremde bleiben, Login ist weg, neue ID steht drin
  const r = await setup.setClientId({ value: 'b'.repeat(30), removeOld: true });
  assert.deepEqual(r, { ok: true, changed: true, removed: 2 });
  assert.deepEqual(mock.st.rewards.map((x) => x.id), ['fremd1'], 'nur die Belohnung von Hand bleibt');
  const c = loadConfig();
  assert.equal(c.twitch.clientId, 'b'.repeat(30));
  assert.equal(c.twitch.login, '');
  s = setup.summary();
  assert.deepEqual(s.twitch.builtin, { available: true, active: false });

  // Zurück zur eingebauten App: ohne gültigen Login gibt es nichts zu fragen
  assert.equal((await setup.setClientId({ builtin: true })).changed, true);
  assert.equal(loadConfig().twitch.clientId, VALID_CLIENT_ID);

  // Ungültige eigene ID und Stream-Key werden abgewiesen
  await assert.rejects(setup.setClientId({ value: 'zu-kurz' }), (e) => e.status === 400);
  await assert.rejects(setup.setClientId({ value: 'live_123456789012345678901234567' }), (e) => e.status === 400 && /STREAM-KEY/.test(e.message));
  console.log('TWITCH-APP-OK');
} finally {
  await mock.stop();
}
