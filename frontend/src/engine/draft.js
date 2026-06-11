import playerSeasons from '../data/player_seasons.json';

const byFranchiseSeason = playerSeasons.reduce((acc, p) => {
  if (!acc[p.franchise_season]) acc[p.franchise_season] = [];
  acc[p.franchise_season].push(p);
  return acc;
}, {});

export const FRANCHISE_SEASONS = Object.keys(byFranchiseSeason);

export const TEAM_COLORS = {
  MI:   { bg: '#004BA0', text: '#ffffff' },
  CSK:  { bg: '#FFCB05', text: '#1a1a1a' },
  RCB:  { bg: '#EC1C24', text: '#ffffff' },
  KKR:  { bg: '#3A225D', text: '#F5A623' },
  SRH:  { bg: '#FF822A', text: '#ffffff' },
  DC:   { bg: '#0078BC', text: '#ffffff' },
  PBKS: { bg: '#ED1B24', text: '#ffffff' },
  RR:   { bg: '#CC2E93', text: '#ffffff' },
  GT:   { bg: '#1B2133', text: '#00B4CC' },
  KXIP: { bg: '#ED1B24', text: '#ffffff' },
  DD:   { bg: '#002776', text: '#ffffff' },
};

// 11 positional slots — each round you must fill one.
// roles: which player roles count as "fills this slot"
// null roles = wildcard
export const DRAFT_SLOTS = [
  { id: 'opener1',  label: 'Opening Batter',    icon: '🏏', roles: ['OPENER', 'ANCHOR'] },
  { id: 'opener2',  label: 'Opening Batter',    icon: '🏏', roles: ['OPENER', 'ANCHOR'] },
  { id: 'mid1',     label: 'Middle Order #3',   icon: '🏏', roles: ['MIDDLE_ORDER', 'ANCHOR', 'FINISHER'] },
  { id: 'mid2',     label: 'Middle Order #4',   icon: '🏏', roles: ['MIDDLE_ORDER', 'FINISHER', 'ANCHOR'] },
  { id: 'fin',      label: 'Finisher',          icon: '⚡', roles: ['FINISHER', 'ALL_ROUNDER'] },
  { id: 'ar',       label: 'All-Rounder',       icon: '🔄', roles: ['ALL_ROUNDER'] },
  { id: 'wk',       label: 'Wicket-Keeper',     icon: '🧤', roles: ['WICKETKEEPER'] },
  { id: 'spin',     label: 'Spinner',           icon: '🌀', roles: ['SPINNER'] },
  { id: 'pace1',    label: 'Pace Bowler',       icon: '💨', roles: ['PACE_BOWLER', 'DEATH_BOWLER'] },
  { id: 'pace2',    label: 'Death Bowler',      icon: '💀', roles: ['DEATH_BOWLER', 'PACE_BOWLER'] },
  { id: 'wild',     label: 'Your Call',         icon: '🎲', roles: null },
];

function shuffle(arr) {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

function sortByRating(players) {
  return [...players].sort((a, b) =>
    Math.max(b.batting_rating, b.bowling_rating) - Math.max(a.batting_rating, a.bowling_rating)
  );
}

export function generateDraft() {
  const shuffledFS = shuffle(FRANCHISE_SEASONS).slice(0, 11);
  const shuffledSlots = shuffle([...DRAFT_SLOTS]);

  return shuffledFS.map((fs, i) => {
    const slot = shuffledSlots[i];
    const allPlayers = [...byFranchiseSeason[fs]];

    // Split: players that fill the slot vs off-position players
    const fitsSlot = slot.roles
      ? allPlayers.filter(p => slot.roles.includes(p.role))
      : allPlayers;
    const offPosition = slot.roles
      ? allPlayers.filter(p => !slot.roles.includes(p.role))
      : [];

    // Sort each group by overall rating desc, then interleave: fits first, off-position after
    // Show up to 7 total (enough fitsSlot + a few off-position temptations)
    const orderedFits = sortByRating(fitsSlot);
    const orderedOff = sortByRating(offPosition);

    // Always show all fits-slot players + enough off-position to reach 7 (min 2 off-position if available)
    const maxOffPos = Math.max(2, 7 - orderedFits.length);
    const players = [...orderedFits, ...orderedOff.slice(0, maxOffPos)].slice(0, 7);

    return {
      franchise_season: fs,
      team: allPlayers[0].team,
      season: allPlayers[0].season,
      slot,
      fitsSlotIds: new Set(orderedFits.map(p => p.id)),
      players,
    };
  });
}

export function getTeamColor(team) {
  return TEAM_COLORS[team] || { bg: '#333', text: '#fff' };
}
