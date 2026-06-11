import { useState, useEffect } from 'react';
import { calculateTeamStrength, simulateSeason, controversyHook } from '../engine/simulation.js';
import { getTeamColor } from '../engine/draft.js';

export default function Results({ picks, onPlayAgain }) {
  const [visibleDots, setVisibleDots] = useState(0);
  const [barsVisible, setBarsVisible] = useState(false);
  const [copied, setCopied] = useState(false);

  const { strength, batting, bowling, balance } = calculateTeamStrength(picks);
  const { wins, losses, results, record } = simulateSeason(strength);
  const hook = controversyHook(picks, bowling, wins);

  // Animate match dots
  useEffect(() => {
    const timers = results.map((_, i) =>
      setTimeout(() => setVisibleDots(i + 1), 200 + i * 120)
    );
    setTimeout(() => setBarsVisible(true), 200 + results.length * 120 + 300);
    return () => timers.forEach(t => clearTimeout(t));
  }, []);

  function handleShare() {
    const teamLines = picks.map(p => `${p.franchise_season} — ${p.player}`).join('\n');
    const text = `🏆 IPL 14-0\nMy team went ${record} in a season\n\n${teamLines}\n\nTeam Strength: ${Math.round(strength)}/100\n\nCan you beat ${record}? iplgame.com`;
    if (navigator.share) {
      navigator.share({ text });
    } else {
      navigator.clipboard.writeText(text).then(() => {
        setCopied(true);
        setTimeout(() => setCopied(false), 2000);
      });
    }
  }

  const recordColor = wins >= 12 ? '#F5A623' : wins >= 9 ? '#4caf50' : wins >= 6 ? '#ff9800' : '#f44336';

  return (
    <div className="results">
      <div className="results-title">Your IPL Dynasty</div>

      <div className="results-record">
        <span className="wins" style={{ color: recordColor }}>{wins}</span>
        <span className="dash">-</span>
        <span className="losses">{losses}</span>
      </div>

      <div className="results-headline">
        14 matches &mdash; {wins === 14 ? 'PERFECT SEASON 🏆' : wins === 0 ? 'Rough week.' : `You win ${wins}.`}
      </div>

      <div className="match-strip">
        {results.map((r, i) => (
          <div
            key={i}
            className={`match-dot ${r}${i < visibleDots ? ' visible' : ''}`}
          >
            {r}
          </div>
        ))}
      </div>

      <div className="stat-bars">
        {[
          { label: 'Batting', val: batting },
          { label: 'Bowling', val: bowling },
          { label: 'Balance', val: balance },
        ].map(({ label, val }) => (
          <div className="stat-row" key={label}>
            <div className="stat-row-label">{label}</div>
            <div className="stat-row-track">
              <div
                className="stat-row-fill"
                style={{ width: barsVisible ? `${val}%` : '0%' }}
              />
            </div>
            <div className="stat-row-val">{val}</div>
          </div>
        ))}
      </div>

      <div className="team-strength">
        Team Strength &nbsp;
        <strong style={{ color: recordColor }}>{Math.round(strength)}</strong>
        <span style={{ color: 'rgba(255,255,255,0.35)' }}>/100</span>
      </div>

      <div className="controversy">&ldquo;{hook}&rdquo;</div>

      <div className="team-list">
        <div className="team-list-title">Your XI</div>
        {picks.map(p => {
          const tc = getTeamColor(p.team);
          return (
            <div className="team-player-row" key={p.id}>
              <div className="team-dot" style={{ background: tc.bg }} />
              <div className="team-player-name">{p.player}</div>
              <div className="team-player-fs">{p.franchise_season}</div>
              <div className="team-player-rating">
                {Math.max(p.batting_rating, p.bowling_rating)}
              </div>
            </div>
          );
        })}
      </div>

      <div className="results-actions">
        <button className="btn-share" onClick={handleShare}>
          {copied ? '✓ Copied!' : '↗ Share Card'}
        </button>
        <button className="btn-secondary" onClick={onPlayAgain}>
          ↺ Play Again
        </button>
      </div>
    </div>
  );
}
