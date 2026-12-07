// Ressourcen-Anzeige: Wie viel kostet ChaosCore den Streaming-PC? Alles läuft auf einem Rechner (Spiel, OBS,
// ChaosCore), darum misst das Programm sich selbst - billig: alle 10 Sekunden Speicher und CPU-Zeit des eigenen
// Prozesses (keine Fremdprozesse, keine Systemaufrufe pro Anfrage).
import os from 'node:os';

export class Resources {
  constructor({ everyMs = 10000 } = {}) {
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
    this.cur = { cpuPct: Math.round(pct * 10) / 10, rssMb: Math.round(m.rss / 1048576), heapMb: Math.round(m.heapUsed / 1048576), at: Date.now() };
    this.peakCpu = Math.max(this.peakCpu, this.cur.cpuPct);
  }

  // level: ok | warn - eine einfache Ampel für die Statusleiste
  publicState(extra = {}) {
    const c = this.cur;
    const warn = c.cpuPct >= 5 || c.rssMb >= 400;
    return { ...c, peakCpu: this.peakCpu, cores: this.cores, level: warn ? 'warn' : 'ok', ...extra };
  }

  close() { clearInterval(this.timer); }
}
