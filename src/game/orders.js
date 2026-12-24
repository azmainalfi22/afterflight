// Orders: three small things to try in every arcade flight. Done, it pays at once, and the next one on the list takes its place after the flight.
// key: what is counted (Arcade.tally). all: adds up over flights; otherwise it has to be done in one.
import { store } from '../ui/store.js';

export const ORDERS = [
  ['kills', 20, 'Shoot down 20 in one flight', 250], ['wave', 4, 'Reach wave 4', 250], ['cores', 2, 'Pick up 2 power-ups in one flight', 250],
  ['chain', 8, 'Build a chain up to ×8', 300], ['perfect', 1, 'Make a perfect dodge', 300], ['boss', 1, 'Beat a boss', 400, 1],
  ['nova', 1, 'Use the Nova drive', 250], ['bonus', 20, 'Hit 20 in bonus rounds', 400, 1], ['score', 25000, 'Score 25,000 points', 400], ['bombers', 2, 'Shoot down 2 bombers', 400, 1],
  ['drones', 60, 'Shoot down 60 drones in one flight', 450], ['clean', 1, 'Clear a wave without a scratch', 400], ['wave', 8, 'Reach wave 8', 500],
  ['fighters', 12, 'Shoot down 12 fighters', 500, 1], ['fast', 1, 'Clear a wave in under 15 seconds', 400], ['perfect', 3, 'Make 3 perfect dodges in one flight', 500],
  ['meteors', 8, 'Shoot 8 meteors in one flight', 500], ['slips', 10, 'Slip past 10 pearls', 500, 1], ['score', 75000, 'Score 75,000 points', 700], ['cores', 6, 'Pick up 6 power-ups in one flight', 500],
  ['boss', 2, 'Beat 2 bosses in one flight', 800], ['clean', 4, 'Clear 4 waves without a scratch in one flight', 700], ['wave', 12, 'Reach wave 12', 800], ['merged', 1, 'Merge two upgrades into one', 800],
  ['kills', 150, 'Shoot down 150 in one flight', 800], ['nova', 4, 'Use the Nova drive 4 times in one flight', 600], ['wraiths', 5, 'Beat 5 Wraiths', 800, 1], ['mantas', 6, 'Shoot down 6 mantas', 800, 1],
  ['score', 200000, 'Score 200,000 points', 1200], ['perfect', 8, 'Make 8 perfect dodges in one flight', 1000], ['wave', 20, 'Reach wave 20', 1500], ['shows', 1, 'Hit all 40 in a bonus round', 1500],
  ['streets', 1, 'Fly low between two towers', 400, 1], ['bridges', 1, 'Fly under a bridge, like the one in Sydney', 600, 1], ['stunts', 8, 'Do 8 low passes in one flight', 700],
].map(([key, n, text, pay, all]) => ({ key, n, text, pay, all: !!all }));
// The order they come in. What is saved are places in the list above, so new ones go to its end, and here to where they belong.
export const TURN = [...Array(32).keys()]; for (const [at, i] of [[15, 34], [10, 33], [6, 32]]) TURN.splice(at, 0, i);

const mine = () => { const A = store.progress.arcade; if (!A.orders?.on) A.orders = { v: 2, next: 3, on: [0, 1, 2].map(i => ({ i, n: 0 })) }; const M = A.orders; if (!M.v) { M.next = TURN.indexOf(M.next % 32); M.first = [32, 33, 34]; for (const o of M.on) o.i %= 32; M.v = 2; } return M; };          // who has flown before gets the new ones first
// What the pages show: { text, n, of, pay, done }.
export const orders = tally => mine().on.map(o => { const O = ORDERS[o.i % ORDERS.length], n = Math.min(O.n, (O.all ? o.n : 0) + (tally?.[O.key] || 0)); return { text: O.text, n: o.done ? O.n : n, of: O.n, pay: O.pay, done: !!o.done }; });
// During a flight: pays what has just been done and returns it, or null.
export function check(tally) { for (const o of mine().on) { const O = ORDERS[o.i % ORDERS.length]; if (o.done || (O.all ? o.n : 0) + (tally[O.key] || 0) < O.n) continue; o.done = true; store.earn(O.pay, O.pay); return O; } return null; }
// After it: what adds up is kept, and new ones come in for those that are done.
export function settle(tally) { const M = mine(); for (const o of M.on) { const O = ORDERS[o.i % ORDERS.length]; if (o.done) { do o.i = M.first?.length ? M.first.shift() : TURN[M.next++ % TURN.length]; while (M.on.some(q => q !== o && q.i === o.i)); o.n = 0; delete o.done; } else if (O.all) o.n += tally[O.key] || 0; } store.save(); }
