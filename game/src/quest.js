// quest.js - the seed's one quest, its true clue and the gear that gates it.
// Each seed sets exactly one of three quests. The clue is always true: it
// names the region and the landmark where the quest is settled, so a player
// who reads it never has to guess. The key gear is the one item the approach
// to the quest target demands (ice, chasm or dark), the rest help on the way.

export const QUEST_KINDS = ['relic', 'curse', 'beast'];

export const QUEST_TEXT = {
  relic: {
    name: 'Recover the Sun Relic',
    short: 'RELIC',
    goal: 'Find the Sun Relic in its shrine and carry it back to Base Camp.',
    targetLabel: 'Sun Relic',
    targetGlyph: '!',
    winLine: 'THE SUN RELIC IS HOME - the mountain lets you go.',
    loseLine: 'The Sun Relic still sleeps in its shrine, unfound.',
  },
  curse: {
    name: 'Break the Curse of the White Wind',
    short: 'CURSE',
    goal: 'Reach the storm altar and break the curse, then return to Base Camp.',
    targetLabel: 'Storm Altar',
    targetGlyph: '!',
    winLine: 'THE CURSE IS BROKEN - the white wind falls silent.',
    loseLine: 'The white wind still howls over the pass, unbroken.',
  },
  beast: {
    name: 'Drive Out the Beast of the Pass',
    short: 'BEAST',
    goal: 'Slay the Beast of the Pass in its den, then return to Base Camp.',
    targetLabel: 'Beast of the Pass',
    targetGlyph: 'B',
    winLine: 'THE BEAST IS DRIVEN OUT - the pass is safe to cross.',
    loseLine: 'The Beast still rules its den, and the pass stays closed.',
  },
};

// The nine regions of the pass, in reading order (1-9). The target region is
// always one of the far three, so the quest is a real crossing, not a stroll.
export const REGIONS = [
  { id: 1, name: 'Base Camp', note: 'where every climb begins' },
  { id: 2, name: 'Pine Steps', note: 'switchbacks under old pines' },
  { id: 3, name: 'White Wind Col', note: 'knee-deep snow, always' },
  { id: 4, name: 'Rope Bridge Cut', note: 'a chasm with one thin crossing' },
  { id: 5, name: 'Stonefield', note: 'slick ice between the boulders' },
  { id: 6, name: 'The Dark Hollow', note: 'light dies a few steps in' },
  { id: 7, name: 'Shrine of Echoes', note: 'a small shrine, older than the trail' },
  { id: 8, name: 'The High Tarn', note: 'black water under a grey sky' },
  { id: 9, name: 'The Summit Scar', note: 'the top of the pass, wind-scoured' },
];

// The gear of the pass. Each item opens one kind of danger; none is optional
// decoration, each changes a decision about where you can go.
export const GEAR = {
  crampons: { name: 'Crampons', glyph: 'C', help: 'lets you cross slick ice (=)' },
  rope: { name: 'Rope', glyph: 'R', help: 'lets you cross the chasm (%)' },
  lantern: { name: 'Lantern', glyph: 'L', help: 'lights the Dark Hollow; spitters cannot hide' },
  cloak: { name: 'Warm Cloak', glyph: 'K', help: 'deep snow (~) costs 1 stamina, not 2' },
};

// Where each gear lies, by region id. Fixed by design, placed by seed.
export const GEAR_HOME = { crampons: 2, rope: 4, lantern: 6, cloak: 3 };

// Which gear gates the approach to each quest's target.
export const QUEST_KEY_GEAR = { relic: 'crampons', curse: 'rope', beast: 'lantern' };

export function questFor(seed) {
  const kind = QUEST_KINDS[seed % QUEST_KINDS.length];
  const text = QUEST_TEXT[kind];
  // The target sits in one of the far regions; the seed picks which.
  const targetRegion = 7 + ((seed >> 2) % 3);
  const region = REGIONS[targetRegion - 1];
  const keyGear = QUEST_KEY_GEAR[kind];
  const clue =
    `TRUE CLUE - ${text.targetLabel} lies in Region ${targetRegion}, ${region.name}, ` +
    `${region.note}. Bring ${GEAR[keyGear].name} (${GEAR[keyGear].help}).`;
  return {
    kind,
    name: text.name,
    short: text.short,
    goal: text.goal,
    targetLabel: text.targetLabel,
    targetGlyph: text.targetGlyph,
    winLine: text.winLine,
    loseLine: text.loseLine,
    targetRegion,
    targetRegionName: region.name,
    keyGear,
    clue,
  };
}
