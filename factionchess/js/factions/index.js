// Register a faction here and it appears in the game. See ADDING-A-FACTION.md.
import knights from './knights.js';
import clockwork from './clockwork.js';
import { parse } from '../fights.js';
export const FACTIONS = [knights, clockwork];
for (const f of FACTIONS) { // every faction must bring all 72 fights: 6 attackers x 6 defenders x (swift, duel)
  let n = 0;
  for (const a of 'PNBRQK') for (const d of 'PNBRQK') for (const t of f.fights[a]?.[d] || []) { const b = parse(t, f.moves); if (!b[b.length - 1].kill) throw new Error(`${f.name} ${a}x${d} has no killing blow`); n++; }
  if (n !== 72) throw new Error(`${f.name} has ${n} fights, needs 72`);
  for (const k in f.pieces) f.pieces[k].key = k;
}
