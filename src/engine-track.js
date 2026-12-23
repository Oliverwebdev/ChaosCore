// Teil der Engine (src/engine.js): Verfolgung einzelner Probe-Auslösungen aus dem Dashboard.
// Jede bekommt eine eigene Vorgangsnummer. Nur Ereignisse dieses Vorgangs ändern seinen Stand - eine gleichzeitig
// eingelöste Bandage bestätigt nie den Axt-Test.
//   queued → running → sent → confirmed → done   oder   rejected | unclear
// "confirmed" gibt es nur mit Quittung der Spiel-Mod; Tastatur-Effekte (CS2) enden mit done, confirmed: false.
import { randomUUID } from 'node:crypto';

const KEEP = 50;
const RANK = { queued: 1, running: 2, sent: 3, confirmed: 4, done: 5, rejected: 5, unclear: 5 };

export class EngineTrack {
  trackStart(item, data) {
    this.ops ||= new Map();
    const op = { id: randomUUID().slice(0, 12), state: 'queued', confirmed: false, reason: null, ts: Date.now(), ...data };
    this.ops.set(op.id, op);
    while (this.ops.size > KEEP) this.ops.delete(this.ops.keys().next().value);
    item.op = op.id;
    return op;
  }

  track(item, state, extra = {}) {
    const op = item?.op ? this.ops?.get(item.op) : null;
    if (!op || RANK[op.state] >= 5 || RANK[state] < RANK[op.state]) return;
    Object.assign(op, extra, { state, ts: Date.now() });
    if (state === 'confirmed') op.confirmed = true;
  }

  trackView(id) {
    const op = this.ops?.get(String(id));
    if (!op) return null;
    const i = this.queue.findIndex((it) => it.op === op.id);
    return { ...op, position: op.state === 'queued' ? (i >= 0 ? i + 1 : 1) : null };
  }
}
