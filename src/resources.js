// Ressourcen-Anzeige: Wie viel kostet ChaosCore den Streaming-PC? Alles läuft auf einem Rechner (Spiel, OBS,
// ChaosCore), darum misst das Programm sich selbst - billig: alle 10 Sekunden Speicher und CPU-Zeit des eigenen
// Prozesses (keine Fremdprozesse, keine Systemaufrufe pro Anfrage).
import os from 'node:os';

export class Resources {
  // warmupMs: der Start (Module laden, Datenbank, Twitch-Abgleich) kostet kurz viel CPU. Das ist kein Fehler,
  // darum zählt er weder für die Spitze noch für die Ampel. Die Ampel nimmt den Schnitt der letzten 3 Messungen
  // (30 s), damit ein einzelner Abgleich mit Twitch keinen roten Punkt auslöst.
  constructor({ everyMs = 10000, warmupMs = 60000, now = () => Date.now() } = {}) {
    this.now = now;
    this.startedAt = now();
    this.warmupMs = warmupMs;
    this.hist = [];
    this.cores = Math.max(1, os.availableParallelism?.() || os.cpus().length || 1);
    this.last = { t: process.hrtime.bigint(), cpu: process.cpuUsage() };
    this.cur = { cpuPct: 0, rssMb: 0, heapMb: 0, at: Date.now() };
    this.peakCpu = 0;
    this.sample();
    this.timer = setInterval(() => this.sample(), everyMs);
    this.timer.unref?.();
  }

  sample() {
    const t = process.hrtime.bigint(), cpu = process.cpuUsage();
    const wallUs = Number(t - this.last.t) / 1000;
    const usedUs = (cpu.user - this.last.cpu.user) + (cpu.system - this.last.cpu.system);
    this.last = { t, cpu };
    const m = process.memoryUsage();
    // Prozent eines ganzen PCs (alle Kerne = 100 %), wie im Task-Manager
    const pct = wallUs > 0 ? Math.min(100, (usedUs / wallUs / this.cores) * 100) : 0;
    this.record(pct, m);
  }

  record(pct, m = process.memoryUsage()) {
    this.cur = { cpuPct: Math.round(pct * 10) / 10, rssMb: Math.round(m.rss / 1048576), heapMb: Math.round(m.heapUsed / 1048576), at: this.now() };
    if (this.now() - this.startedAt < this.warmupMs) return;
    this.peakCpu = Math.max(this.peakCpu, this.cur.cpuPct);
    this.hist = [...this.hist, this.cur.cpuPct].slice(-3);
  }

  avgCpu() { return this.hist.length ? this.hist.reduce((a, b) => a + b, 0) / this.hist.length : 0; }

  // level: ok | warn - eine einfache Ampel für die Statusleiste
  publicState(extra = {}) {
    const c = this.cur;
    const warmup = this.now() - this.startedAt < this.warmupMs;
    const warn = (this.hist.length >= 3 && this.avgCpu() >= 5) || c.rssMb >= 400;
    return { ...c, peakCpu: this.peakCpu, cores: this.cores, warmup, level: warn ? 'warn' : 'ok', ...extra };
  }

  close() { clearInterval(this.timer); }
}
