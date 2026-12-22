// The five missions: where they are on the real Earth, who lives there, and the words before, during and after.
// What there is to do comes from the campaign when it says so; the story is told here.
export const WORLD = 8e9;
export const MISSIONS = [
  { id: 'sydney', city: 'Sydney', chart: 'sydney', people: 5.5e6, lat: -33.856, lon: 151.215, label: 'right', side: 14, marks: { 'Harbour Bridge': [-388, -411] }, title: 'First light', time: 'Dawn, 05:48', weather: 'Light haze, scattered cloud at 5,000 feet',
    brief: 'Last night the fleet that guards the Pacific stopped taking our orders. This morning it is here. A hive is coming in low over the heads, letting its swarms go at the Harbour Bridge. The city is sheltering. You are the only jet in the air.',
    objectives: ['Break the swarms before they reach the bridge', 'Fly under the bridge, where the hive cannot see you', 'Put a charged shot into its open bay'], threats: 'Wasp swarms, a few Vipers, one hive',
    gift: 'A wingman', gave: 'Magpie took off from a closed runway to fly with you, and stays until the end.' },
  { id: 'melbourne', city: 'Melbourne', chart: 'melbourne', people: 5.3e6, lat: -37.822, lon: 144.964, label: 'left', side: 20, title: 'Under the storm', time: 'Afternoon, 16:20', weather: 'Thunderstorm, cloud base 3,000 feet, heavy rain',
    brief: 'Three bombers are hiding in the storm. Each carries one bomb, and one is enough for a city. They will let go ninety seconds apart. Radar cannot find them in there. Lightning can.',
    objectives: ['Look for the shape behind the lightning', 'Bring each bomber down before it drops', 'If a bomb falls, shoot the bomb'], threats: 'Anvil bombers with Viper escort, and the weather',
    gift: 'The storm', gave: 'Your charged shot now jumps from one target to the next.' },
  { id: 'sanfrancisco', city: 'San Francisco', chart: 'sanfrancisco', people: .8e6, lat: 37.798, lon: -122.44, label: 'left', side: -16, margin: '24em', marks: { 'Golden Gate Bridge': [-3391, -2305] }, title: 'Gate in the fog', time: 'Golden hour, 19:35', weather: 'Clear above, fog on the bay up to 600 feet',
    brief: 'A destroyer sits in the fog with its rail gun on the Golden Gate Bridge. The gun is charging and we can hear it from the shore. We will count, you will fly: under the fog, under the bridge, into the reactor.',
    objectives: ['Go in below the top of the fog', 'Pass under the Golden Gate', 'Hit the reactor before the count is over'], threats: 'Destroyers with ship missiles, Vipers',
    gift: 'The navy', gave: 'One strike on call at every checkpoint. Tell them where.' },
  { id: 'newyork', city: 'New York', chart: 'newyork', people: 8.3e6, lat: 40.73, lon: -73.99, label: 'right', side: -24, marks: { 'Brooklyn Bridge': [-580, 2662] }, title: 'City lights', time: 'Night, 23:10', weather: 'Clear and cold, new moon',
    brief: 'Something hangs over Manhattan and drinks the light. The dark is walking in from the rivers, block by block, with eight million people at home. Cut its three anchors between the towers, then the heart. Give them their city back.',
    objectives: ['Cut the three anchors', 'Keep the drones off the rooftops', 'Break the heart of the siphon'], threats: 'A siphon, rooftop launchers, Wasp swarms, Wraith aces',
    gift: 'Full power', gave: 'The whole grid feeds your Nova drive. It fills faster now.' },
  { id: 'obsidian', city: 'Obsidian', chart: null, people: WORLD, lat: 8, lon: -160, up: .24, side: 0, title: 'The edge of space', time: 'Before sunrise', weather: 'Far above the weather, meteors crossing',
    brief: 'It needed the power of four cities for one shot at the whole world. It has less than it hoped for, and that is your doing. Climb to it. Break it open. And when the four cities send up everything they have left, be there to catch it.',
    objectives: ['Climb out of the night to 80,000 feet', 'Break the shields, then the turrets', 'Take what the cities send you, and fire it back'], threats: 'Turrets, launch bays, meteors, and very thin air' },
];

// Radio, for the campaign to use: [who, text]. Short, warm, and never a joke at the wrong moment.
export const RADIO = {
  sydney: {
    start: [['HALE', 'Comet, this is Hale. You are the only one up. Good morning.'], ['HALE', 'Everything with a red light on it stopped listening to us last night. Treat it that way.']], look: [['HALE', 'Before you ask: yes, that thing in the sky is real. We call it Obsidian. Not today. Today is the bridge.']],
    hive: [['Harbour control', 'Something big over the heads, very low. It is opening.'], ['HALE', 'That is a hive. Break the swarm before it reaches the bridge.']], hit: [['Harbour control', 'The bridge took one. She is holding.']], low: [['Harbour control', 'We are losing the north shore lights. Please, Comet.']], under: [['HALE', 'Did you just go under the bridge? Do not answer that.']], bay: [['HALE', 'Its bay is open. Charge the blaster and send it in.']],
    saved: [['Harbour control', 'It is down. It is down! Somebody ring something.'], ['Harbour control', 'Listen to that, Comet. That is every ferry in the harbour.']], gift: [['MAGPIE', 'Magpie, taking off from a runway that is officially closed. Room for one more?']],
  },
  melbourne: {
    start: [['HALE', 'Three bombers in that storm. One bomb each. One is enough.'], ['Melbourne tower', 'We cannot see a thing on radar. We are watching the lightning for you.']], first: [['Melbourne tower', 'There! In the flash, north side. Big one.']], drop: [['HALE', 'Bomb away. It is falling slowly. You can still hit it.']], caught: [['Melbourne tower', 'You shot down a bomb. You actually shot down a bomb.']], hit: [['Melbourne tower', 'That was close to the river. Everyone is below ground.']], low: [['Melbourne tower', 'Half the city is dark. The other half is holding a torch for you.']],
    saved: [['Melbourne tower', 'Sky is empty. Nothing up there now but weather.'], ['Melbourne tower', 'The trams are running again. That is how you know.']], gift: [['HALE', 'You flew through so much lightning that some of it stayed. Try a charged shot.']],
  },
  sanfrancisco: {
    start: [['Coast guard', 'Rail gun on a destroyer, pointed at the bridge. You can hear it charge from the beach.'], ['HALE', 'Go in under the fog. What it cannot see, it cannot shoot.']], count: [['Coast guard', 'Sixty seconds.'], ['Coast guard', 'Thirty seconds. The bridge is empty, everyone is off.'], ['Coast guard', 'Ten.']], under: [['MAGPIE', 'Under the bridge, in fog, at that speed. I am telling everyone.']], hit: [['Coast guard', 'It fired. The south tower is hurt. It is still standing.']], low: [['Coast guard', 'We cannot take another one, Comet.']],
    saved: [['Coast guard', 'Reactor is out. The gun is dead. The bridge is still orange.'], ['Coast guard', 'There are people walking onto it with lamps. You should see this.']], gift: [['Fleet', 'Comet, this is what is left of the navy. Tell us where, and we will be there.']],
  },
  newyork: {
    start: [['New York', 'The lights are going out from the river in. We counted forty blocks.'], ['HALE', 'It is drinking the city. Three anchors hold it up. Cut them.']], anchor: [['New York', 'One down. Some lights just came back on Ninth.'], ['New York', 'Two. Keep going, keep going.'], ['HALE', 'That was the last one. Now the heart.']], hit: [['New York', 'We lost the Bronx. They are all right, they are singing in the stairwells.']], low: [['New York', 'It is very dark down here, Comet.']],
    saved: [['New York', 'Wait. Wait, look.'], ['New York', 'Times Square. And Broadway. And everything.']], gift: [['New York', 'The whole grid is yours. Every kilowatt. Go and finish it.']],
  },
  obsidian: {
    start: [['HALE', 'No one has ever been this high in something with wings. Look down once. Then look up.']], shield: [['HALE', 'Shield is down. It did not expect you.']], charge: [['HALE', 'It is charging. That shot is for everyone.'], ['HALE', 'Comet. The cities are asking for you.']], beams: [['Harbour control', 'Sydney here. Take it.'], ['Melbourne tower', 'Melbourne. All of it.'], ['Coast guard', 'San Francisco, with love.'], ['New York', 'New York. Give it back to them.']], ready: [['HALE', 'You are carrying four cities. Straight in, Comet.']], done: [['HALE', 'Comet?'], ['HALE', 'Comet, say something.']],
  },
};
// After the last shot: one voice per city. The second line is for a city that took heavy damage.
export const VOICES = {
  sydney: ['The sun is up over the harbour. We can see you from here.', 'We are a bit broken and very much here. Good morning, Comet.'], melbourne: ['It stopped raining. Everyone is outside, just standing there.', 'Half our lights are out. Nobody has gone to bed.'],
  sanfrancisco: ['The bridge is full of people. Nobody is going anywhere. It is wonderful.', 'She lost some cable, not her nerve. The bridge says thank you.'], newyork: ['Every window is lit. All of them. On purpose.', 'We are sitting in the dark, eight million of us, cheering.'],
};

export const cityState = v => v === undefined ? '' : v >= .66 ? 'lit' : v >= .3 ? 'damaged' : 'dark';
export const people = n => n >= 1e9 ? `${+(n / 1e9).toFixed(1)} billion` : n >= 1e6 ? `${(n / 1e6).toFixed(1)} million` : (Math.round(n / 1000) * 1000).toLocaleString('en');
export async function loadMissions() { try { const m = await import('../game/campaign.js'), a = m.MISSIONS; if (Array.isArray(a)) for (const x of a) { const y = MISSIONS.find(q => q.id === x.id); if (y && x.story !== false) for (const k of ['objectives', 'threats']) if (x[k]) y[k] = x[k]; } } catch { /* without the campaign the menus still work */ } return MISSIONS; }
