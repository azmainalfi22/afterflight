// The daily flight has one rule that is different, a new one every day and the same for everybody. arcade.js asks `this.twist` where it matters.
//   twistOf(day)  the id for that day     TWIST[id]  { id, name, text }: text fits the card at take-off (52 letters)
//   rule(id)  both in one sentence, '' for no twist
export const TWISTS = [
  { id: 'rush', name: 'Boss rush', text: 'A boss in every second wave' },
  { id: 'storm', name: 'Thunder day', text: 'Lightning strikes for you from the start' },
  { id: 'giants', name: 'Giants', text: 'Every drone is twice as big, and tougher' },
  { id: 'rain', name: 'Harvest day', text: 'Three times as many power-ups' },
  { id: 'glass', name: 'One jet', text: 'No reserve jets, but triple points' },
  { id: 'swarm', name: 'Swarm day', text: 'Twice as many drones, half as tough' },
  { id: 'loaded', name: 'Head start', text: 'You take off with five upgrades' },
  { id: 'wings', name: 'Manta season', text: 'A Manta comes with every wave' },
  { id: 'nova', name: 'Nova day', text: 'The Nova drive fills three times as fast' },
];
export const TWIST = Object.fromEntries(TWISTS.map(t => [t.id, t])), twistOf = day => TWISTS[day % TWISTS.length].id;
export const rule = id => TWIST[id] ? `${TWIST[id].name}: ${TWIST[id].text[0].toLowerCase()}${TWIST[id].text.slice(1)}.` : '';
