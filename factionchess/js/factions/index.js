// Register a faction here and it appears in the game. See ADDING-A-FACTION.md.
import knights from './knights.js';
import clockwork from './clockwork.js';
import shadow from './shadow.js';
import pirates from './pirates.js';
import draugr from './draugr.js';
import pharaohs from './pharaohs.js';
import aztecs from './aztecs.js';
import fungal from './fungal.js';
import carnival from './carnival.js';
import seraphs from './seraphs.js';
import { parse } from '../fights.js';
export const FACTIONS = [knights, clockwork, shadow, pirates, draugr, pharaohs, aztecs, fungal, carnival, seraphs];
for (const f of FACTIONS) { // every faction must bring all 72 fights: 6 attackers x 6 defenders x (swift, duel)
  const seen = new Map();
  for (const a of 'PNBRQK') for (const d of 'PNBRQK') for (const [v, t] of (f.fights[a]?.[d] || []).entries()) {
    const id = `${f.name}, ${a} takes ${d}, ${v ? 'duel' : 'swift'}`; let b; try { b = parse(t, f.moves); } catch (e) { throw new Error(`${id}: ${e.message}`); }
    if (!b[b.length - 1].kill) throw new Error(id + ' has no killing blow'); if (seen.has(id)) throw new Error('duplicate ' + id); seen.set(id, t);
  }
  if (seen.size !== 72) throw new Error(`${f.name} has ${seen.size} fights, needs 72`);
  for (const k in f.pieces) f.pieces[k].key = k;
}
