// Where the five missions are on the real Earth, and what the pilot is told before each. The campaign can override any text.
export const MISSIONS = [
  { id: 'sydney', city: 'Sydney', chart: 'sydney', lat: -33.856, lon: 151.215, label: 'right', side: 14, title: 'First light', time: 'Dawn, 05:48', weather: 'Light haze, scattered cloud at 5,000 feet',
    brief: 'Drones have been circling the harbour since four this morning. The bridge is closed and the ferries are tied up at the quay. Clear the air before the city wakes.',
    objectives: ['Shoot down the patrol over the harbour', 'Keep the bridge standing', 'Leave past the heads and set course for the Spine'], threats: 'Wasp drones, a few Viper fighters' },
  { id: 'melbourne', city: 'Melbourne', chart: 'melbourne', lat: -37.822, lon: 144.964, label: 'left', side: 20, title: 'Under the storm', time: 'Afternoon, 16:20', weather: 'Thunderstorm, cloud base 3,000 feet, heavy rain',
    brief: 'The fleet is using the storm as a roof. Its bombers climb out of the cloud, drop, and climb back in. Radar barely sees them in there, so you will have to go in after them.',
    objectives: ['Find the bombers inside the cloud', 'Stop them before the river', 'Get out in one piece'], threats: 'Anvil bombers with Viper escort, lightning' },
  { id: 'sanfrancisco', city: 'San Francisco', chart: 'sanfrancisco', lat: 37.798, lon: -122.44, label: 'left', side: -16, title: 'Gate in the fog', time: 'Golden hour, 19:35', weather: 'Clear above, fog bank on the bay up to 600 feet',
    brief: 'Two destroyers slipped in under the fog and are holding the bay. Their masts are the only thing showing. Go low through the gate and they will not see you until it is too late.',
    objectives: ['Cross the bridge line below the fog top', 'Sink both destroyers', 'Clear the fighters that come to help'], threats: 'Destroyers with ship missiles, Vipers' },
  { id: 'newyork', city: 'New York', chart: 'newyork', lat: 40.73, lon: -73.99, label: 'right', side: -24, title: 'City lights', time: 'Night, 23:10', weather: 'Clear and cold, new moon',
    brief: 'Launchers have been set up on the rooftops and the river banks. The lights are still on because eight million people are still at home. Pick your shots.',
    objectives: ['Knock out the launchers one by one', 'Outfly what they send up', 'Climb away when the uplink goes down'], threats: 'Ground launchers, Vipers, Wasp swarms' },
  { id: 'obsidian', city: 'Obsidian', chart: null, lat: 8, lon: -160, up: .24, side: 0, title: 'The edge of space', time: 'Any hour', weather: 'Far above the weather, meteors crossing',
    brief: 'Every order the fleet follows comes from one place, a fortress flying 25 kilometres above the Pacific. The SB-3D can just reach it. Nothing else we have can.',
    objectives: ['Break the shield emitters', 'Silence the turrets', 'Hit the core'], threats: 'Turrets, launch bays, and very thin air' },
];
// Text and order from the campaign, places from here.
export async function loadMissions() { try { const m = await import('../game/campaign.js'), a = m.MISSIONS || m.LEVELS; if (Array.isArray(a)) for (const x of a) { const i = MISSIONS.findIndex(y => y.id === x.id || y.id === x.city); if (i >= 0) { const { lat, lon, chart, city, ...rest } = x; for (const k of ['title', 'time', 'weather', 'brief', 'objectives', 'threats', 'short']) if (rest[k]) MISSIONS[i][k] = rest[k]; } } } catch { /* the campaign is not there yet: keep our own words */ } return MISSIONS; }
