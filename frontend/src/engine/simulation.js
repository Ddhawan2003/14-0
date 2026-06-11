const POSITIONAL_WEIGHTS = {
  OPENER: 1.20,
  FINISHER: 1.15,
  WICKETKEEPER: 1.05,
  MIDDLE_ORDER: 1.00,
  ALL_ROUNDER: 1.00,
  ANCHOR: 0.95,
  PACE_BOWLER: 0.80,
  DEATH_BOWLER: 0.80,
  SPINNER: 0.80,
};

function calcBalanceScore(players) {
  let score = 100;
  const roles = players.map(p => p.role);

  const openers = roles.filter(r => r === 'OPENER').length;
  const finishers = roles.filter(r => r === 'FINISHER').length;
  const spinners = roles.filter(r => r === 'SPINNER').length;
  const pace = roles.filter(r => r === 'PACE_BOWLER' || r === 'DEATH_BOWLER').length;
  const wk = roles.filter(r => r === 'WICKETKEEPER').length;
  const allrounders = roles.filter(r => r === 'ALL_ROUNDER').length;

  if (openers < 1) score -= 15;
  if (finishers < 1) score -= 12;
  if (spinners < 1) score -= 10;
  if (pace < 2) score -= 8;
  if (wk < 1) score -= 8;
  if (allrounders >= 2) score += 8;

  // depth batting: players at 8-11 with bat rating > 30
  const batters = [...players].sort((a, b) => b.batting_rating - a.batting_rating);
  const depthBatters = batters.slice(7).filter(p => p.batting_rating > 30).length;
  if (depthBatters >= 3) score += 5;

  return Math.max(0, Math.min(100, score));
}

export function calculateTeamStrength(players) {
  // Batting: all 11, positional weighted
  const battingTotal = players.reduce((sum, p) => {
    const w = POSITIONAL_WEIGHTS[p.role] || 1.0;
    return sum + p.batting_rating * w;
  }, 0);
  const teamBatting = battingTotal / players.length;

  // Bowling: top 5 only (T20 rule)
  const bowlers = players
    .filter(p => p.bowling_rating > 20)
    .sort((a, b) => b.bowling_rating - a.bowling_rating)
    .slice(0, 5);
  const teamBowling = bowlers.length > 0
    ? bowlers.reduce((sum, p) => sum + p.bowling_rating, 0) / bowlers.length
    : 0;

  const balance = calcBalanceScore(players);

  let strength = teamBatting * 0.40 + teamBowling * 0.40 + balance * 0.20;

  // Star factor (Kohli effect)
  const topRating = Math.max(...players.map(p => Math.max(p.batting_rating, p.bowling_rating)));
  if (topRating > 90) {
    const starBonus = ((topRating - 90) / 10) * 0.05;
    strength *= (1 + starBonus);
  }

  return {
    strength: Math.min(100, strength),
    batting: Math.round(teamBatting),
    bowling: Math.round(teamBowling),
    balance: Math.round(balance),
  };
}

function winProb(strength) {
  return 1 / (1 + Math.exp(-0.07 * (strength - 50)));
}

export function simulateSeason(strength) {
  // ±5 strength variance for replayability
  const variance = (Math.random() - 0.5) * 10;
  const adjustedP = winProb(strength + variance);

  const results = [];
  for (let i = 0; i < 14; i++) {
    results.push(Math.random() < adjustedP ? 'W' : 'L');
  }
  const wins = results.filter(r => r === 'W').length;
  return { wins, losses: 14 - wins, results, record: `${wins}-${14 - wins}` };
}

export function controversyHook(players, bowlingStrength, wins) {
  const names = players.map(p => p.player);
  const teams = players.map(p => p.team);
  const allSameTeam = new Set(teams).size === 1;
  const hasKohli = names.some(n => n.includes('Kohli'));
  const hasGayle = names.some(n => n.includes('Gayle'));
  const lowRatingPlayers = players.filter(p =>
    Math.max(p.batting_rating, p.bowling_rating) < 40
  );

  if (wins === 14) return 'UNBEATEN. Share this before someone calls you a fraud.';
  if (wins <= 5) return 'A brave selection. A brave loss.';
  if (wins === 7) return 'Half and half. The cricket gods are neutral on you.';
  if (hasKohli) return 'Kohli at his peak. No excuse for anything less than 14-0.';
  if (bowlingStrength < 40) return '11 batters walked into a cricket match...';
  if (allSameTeam) return `The ${teams[0]} supremacist lineup.`;
  if (lowRatingPlayers.length > 0) return `Bold strategy: ${lowRatingPlayers[0].player} barely made their team.`;
  if (hasGayle && wins >= 11) return "Gayle. Just Gayle.";
  return `${wins} wins. The argument starts now.`;
}

export function getBalanceWarning(picks) {
  const roles = picks.map(p => p.role);
  const round = picks.length;

  if (round >= 3 && !roles.some(r => r === 'SPINNER')) return "You're missing a spinner";
  if (round >= 7 && roles.filter(r => r === 'OPENER').length === 0) return "Your top-order is weak";
  if (round >= 6 && roles.filter(r => r === 'PACE_BOWLER' || r === 'DEATH_BOWLER').length === 0) return "No pace bowler yet";
  if (round >= 9 && roles.filter(r => r === 'WICKETKEEPER').length === 0) return "Pick a wicketkeeper soon";
  return null;
}

export function getBalanceStatus(picks) {
  if (picks.length === 0) return 'empty';
  const score = calcBalanceScore(picks);
  if (score >= 85) return 'good';
  if (score >= 65) return 'ok';
  return 'poor';
}
