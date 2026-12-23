// The five missions: where they are on the real Earth, who lives there, and the words before, during and after.
// What there is to do comes from the campaign when it says so; the story is told here.
export const WORLD = 8e9;
export const MISSIONS = [
  { id: 'sydney', city: 'Sydney', chart: 'sydney', people: 5.5e6, lat: -33.856, lon: 151.215, label: 'right', side: 14, marks: { 'Harbour Bridge': [-388, -411] }, chapter: 'World Defense', title: 'First light', time: 'Dawn, 05:48', weather: 'Light haze, scattered cloud at 5,000 feet',
    brief: 'Last night the fleet that guards the Pacific stopped taking our orders. This morning it is here. A hive is coming in low over the heads, letting its swarms go at the Harbour Bridge. The city is sheltering. You are the only jet in the air.',
    objectives: ['Break the swarms before they reach the bridge', 'Fly under the bridge, where the hive cannot see you', 'Put a charged shot into its open bay'], threats: 'Wasp swarms, a few Vipers, one hive',
    gift: 'A wingman', gave: 'Magpie took off from a closed runway to fly with you, and stays until the end.' },
  { id: 'melbourne', city: 'Melbourne', chart: 'melbourne', people: 5.3e6, lat: -37.822, lon: 144.964, label: 'left', side: 20, chapter: 'World Defense', title: 'Under the storm', time: 'Afternoon, 16:20', weather: 'Thunderstorm, cloud base 3,000 feet, heavy rain',
    brief: 'Three bombers are hiding in the storm. Each carries one bomb, and one is enough for a city. They will let go ninety seconds apart. Radar cannot find them in there. Lightning can.',
    objectives: ['Look for the shape behind the lightning', 'Bring each bomber down before it drops', 'If a bomb falls, shoot the bomb'], threats: 'Anvil bombers with Viper escort, and the weather',
    gift: 'The storm', gave: 'Your charged shot now jumps from one target to the next.' },
  { id: 'sanfrancisco', city: 'San Francisco', chart: 'sanfrancisco', people: .8e6, lat: 37.798, lon: -122.44, label: 'left', side: -16, margin: '24em', marks: { 'Golden Gate Bridge': [-3391, -2305] }, chapter: 'Air Dominance', title: 'Gate in the fog', time: 'Golden hour, 19:35', weather: 'Clear above, fog on the bay up to 600 feet',
    brief: 'A destroyer sits in the fog with its rail gun on the Golden Gate Bridge. The gun is charging and we can hear it from the shore. We will count, you will fly: under the fog, under the bridge, into the reactor.',
    objectives: ['Go in below the top of the fog', 'Pass under the Golden Gate', 'Hit the reactor before the count is over'], threats: 'Destroyers with ship missiles, Vipers',
    gift: 'The navy', gave: 'One strike on call at every checkpoint. Tell them where.' },
  { id: 'newyork', city: 'New York', chart: 'newyork', people: 8.3e6, lat: 40.73, lon: -73.99, label: 'right', side: -24, marks: { 'Brooklyn Bridge': [-580, 2662] }, chapter: 'Air Dominance', title: 'City lights', time: 'Night, 23:10', weather: 'Clear and cold, new moon',
    brief: 'Something hangs over Manhattan and drinks the light. The dark is walking in from the rivers, block by block, with eight million people at home. Cut its three anchors between the towers, then the heart. Give them their city back.',
    objectives: ['Cut the three anchors', 'Keep the drones off the rooftops', 'Break the heart of the siphon'], threats: 'A siphon, rooftop launchers, Wasp swarms, Wraith aces',
    gift: 'Full power', gave: 'The whole grid feeds your Nova drive. It fills faster now.' },
  { id: 'obsidian', city: 'Obsidian', chart: null, people: WORLD, lat: 8, lon: -160, up: .24, side: 0, chapter: 'Final Frontier', title: 'The edge of space', time: 'Before sunrise', weather: 'Far above the weather, meteors crossing',
    brief: 'It needed the power of four cities for one shot at the whole world. It has less than it hoped for, and that is your doing. Climb to it. Break it open. And when the four cities send up everything they have left, be there to catch it.',
    objectives: ['Climb out of the night to 80,000 feet', 'Break the shields, then the turrets', 'Take what the cities send you, and fire it back'], threats: 'Turrets, launch bays, meteors, and very thin air' },
];

// After the last shot: one voice per city. The second line is for a city that took heavy damage.
export const VOICES = {
  sydney: ['The sun is up over the harbour. We can see you from here.', 'We are a bit broken and very much here. Good morning, Comet.'], melbourne: ['It stopped raining. Everyone is outside, just standing there.', 'Half our lights are out. Nobody has gone to bed.'],
  sanfrancisco: ['The bridge is full of people. Nobody is going anywhere. It is wonderful.', 'She lost some cable, not her nerve. The bridge says thank you.'], newyork: ['Every window is lit. All of them. On purpose.', 'We are sitting in the dark, eight million of us, cheering.'],
};

export const cityState = v => v === undefined ? '' : v >= .66 ? 'lit' : v >= .3 ? 'damaged' : 'dark';
export const people = n => n >= 1e9 ? `${+(n / 1e9).toFixed(1)} billion` : n >= 1e6 ? `${(n / 1e6).toFixed(1)} million` : (Math.round(n / 1000) * 1000).toLocaleString('en');
export async function loadMissions() { try { const m = await import('../game/campaign.js'), a = m.MISSIONS; if (Array.isArray(a)) for (const x of a) { const y = MISSIONS.find(q => q.id === x.id); if (y && x.story !== false) for (const k of ['brief', 'objectives', 'threats', 'stars']) if (x[k]) y[k] = x[k]; } } catch { /* without the campaign the menus still work */ } return MISSIONS; }
