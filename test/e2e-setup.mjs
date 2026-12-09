// Ende-zu-Ende im Browser: Einrichtung eines brandneuen Nutzers mit der eingebauten Twitch-App.
// Prüft den Weg, den ein Streamer wirklich klickt: Schritt 1 (Spielauswahl + Zustimmung) darf nie
// übersprungen werden, auch wenn Schritt 2 (Twitch-App) dank eingebauter Client-ID entfällt.
// Ausgabe: SETUP-E2E-OK, SETUP-E2E-SKIP (ohne Playwright/Browser) oder eine Fehlermeldung.
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { startMock, VALID_CLIENT_ID } from './mock-twitch.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
let chromium;
try { ({ chromium } = createRequire(import.meta.url)('playwright')); } catch { console.log('SETUP-E2E-SKIP'); process.exit(0); }
let browser;
try { browser = await chromium.launch(); } catch { console.log('SETUP-E2E-SKIP'); process.exit(0); }

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const fail = async (msg) => { console.log(`FEHLER: ${msg}`); await browser.close().catch(() => {}); srv?.kill(); process.exit(1); };
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ucc-e2e-setup-'));
const data = path.join(dir, 'data');
fs.mkdirSync(path.join(dir, 'Zomboid'), { recursive: true });
fs.mkdirSync(data, { recursive: true });
const port = 20000 + Math.floor(Math.random() * 20000);
fs.writeFileSync(path.join(data, 'config.json'), JSON.stringify({ server: { port } }));
const mock = await startMock({ pendingPolls: 1 });
const env = { ...process.env, ...mock.env, HOME: dir, USERPROFILE: dir, UCC_DATA_DIR: data, UCC_NO_OPEN: '1', NO_COLOR: '1', UCC_BRIDGE: 'mock', UCC_TWITCH_CLIENT_ID: VALID_CLIENT_ID };
const srv = spawn(process.execPath, ['--disable-warning=ExperimentalWarning', path.join(ROOT, 'src/server.js')], { env, cwd: ROOT, stdio: 'ignore' });
const base = `http://127.0.0.1:${port}`;
for (let i = 0; i < 100; i++) { try { if ((await fetch(`${base}/api/i18n`)).ok) break; } catch { /* startet noch */ } await sleep(100); }
const token = JSON.parse(fs.readFileSync(path.join(data, 'config.json'), 'utf8')).server.adminToken;

const page = await browser.newPage();
const errs = [];
page.on('pageerror', (e) => errs.push(e.message));
await page.goto(`${base}/setup#token=${token}`);
await page.waitForSelector('#s1:not([hidden])', { timeout: 8000 }).catch(() => fail('Ein neuer Nutzer landet nicht bei Schritt 1 (Willkommen)'));
if (!(await page.isVisible('#consentBox'))) await fail('Zustimmung wird nicht gezeigt');
if (!(await page.isDisabled('#go1'))) await fail('Weiter ohne Zustimmung möglich');
if (!(await page.isDisabled('#steps li:nth-child(3) button'))) await fail('Schritt 3 ohne Zustimmung anklickbar');
// Nur Project Zomboid streamen
for (const cb of await page.$$('#gameChoice input')) { const v = await cb.getAttribute('value'); if ((v === 'pz') !== (await cb.isChecked())) await cb.click(); }
await page.click('#consentCheck');
await page.click('#go1');
await page.waitForSelector('#s3:not([hidden])', { timeout: 5000 }).catch(() => fail('Nach Schritt 1 geht es nicht zur Anmeldung (eingebaute App)'));
if (!(await page.isChecked('#lvlStandard'))) await fail('Neue Nutzer starten nicht mit Standard-Rechten');
if (!(await page.textContent('#l-idle')).includes('Clips')) await fail('Erweiterte Rechte werden nicht erklärt');
await page.click('#startLogin');
await page.waitForSelector('#l-ok:not([hidden])', { timeout: 10000 }).catch(() => fail('Anmeldung mit der eingebauten App klappt nicht'));
if (!/Standard/.test(await page.textContent('#okLevel'))) await fail('Gewählte Rechte-Stufe wird nicht angezeigt');
await page.click('#next3');
await page.waitForSelector('#s4:not([hidden])');
if (await page.isVisible('#s4cs2')) await fail('Zomboid-Streamer wird nach CS2-Ordnern gefragt');
await page.click('#saveGame');
await page.waitForSelector('#s5:not([hidden])');
await page.waitForFunction(() => document.querySelectorAll('#rwBody tr').length > 0);
const titles = await page.$$eval('#rwBody tr b', (bs) => bs.map((b) => b.textContent));
if (titles.some((t) => /Knife|WASD|Crosshair/i.test(t))) await fail(`CS2-Belohnungen für einen Zomboid-Streamer: ${titles.join(', ')}`);
await page.click('#applyRw');
await page.waitForSelector('#s6:not([hidden])', { timeout: 10000 }).catch(() => fail('Belohnungen ließen sich nicht anlegen'));
await page.waitForFunction(() => !document.querySelector('#finChecks')?.textContent.includes('Prüfe'));
const checks = await page.textContent('#finChecks');
if (/Zustimmung zur Eigenverantwortung fehlt/.test(checks)) await fail('Zustimmung fehlt am Ende trotzdem');
if (/Port \d+ ist belegt/.test(checks)) await fail('Port-Hinweis über ChaosCore selbst');
await page.click('#finish');
await page.waitForURL(/\/dashboard/, { timeout: 15000 }).catch(async () => fail(`Start scheitert: ${await page.textContent('#finMsg')}`));
if (errs.length) await fail(`Skriptfehler: ${errs.join(' | ')}`);
await browser.close();
srv.kill();
await mock.stop();
console.log('SETUP-E2E-OK');
process.exit(0);
