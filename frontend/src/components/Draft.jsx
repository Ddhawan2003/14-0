import { useState, useEffect, useRef } from 'react';
import { getTeamColor } from '../engine/draft.js';
import { getBalanceStatus } from '../engine/simulation.js';

const TIMER_SECONDS = 25;

const ROLE_LABELS = {
  OPENER: 'Opener',
  FINISHER: 'Finisher',
  MIDDLE_ORDER: 'Middle Order',
  ANCHOR: 'Anchor',
  ALL_ROUNDER: 'All-Rounder',
  WICKETKEEPER: 'Wicket-Keeper',
  SPINNER: 'Spinner',
  PACE_BOWLER: 'Pace Bowler',
  DEATH_BOWLER: 'Death Bowler',
};

function PlayerCard({ player, isSelected, onSelect, fitsSlot }) {
  const overallRating = Math.max(player.batting_rating, player.bowling_rating);
  const displayRating = player.role === 'ALL_ROUNDER'
    ? Math.round((player.batting_rating + player.bowling_rating) / 2)
    : overallRating;

  const cardClass = [
    'player-card',
    isSelected ? 'selected' : '',
    fitsSlot ? 'fits-slot' : 'off-position',
  ].filter(Boolean).join(' ');

  return (
    <div className={cardClass} onClick={() => onSelect(player)}>
      {fitsSlot
        ? <div className="slot-fit-badge">✓ Fills slot</div>
        : <div className="slot-off-badge">⚡ Off-position</div>
      }
      <div className="player-name">{player.player}</div>
      <div className={`player-role-badge role-${player.role}`}>
        {ROLE_LABELS[player.role] || player.role}
      </div>
      <div className="player-stats">
        {player.key_stats.map((s, i) => <span key={i}>{s}</span>)}
      </div>
      <div className="rating-bar-wrap">
        <div className="rating-bar-track">
          <div className="rating-bar-fill" style={{ width: `${displayRating}%` }} />
        </div>
        <div className="rating-num">{displayRating}</div>
      </div>
    </div>
  );
}

export default function Draft({ pools, picks, onPick, onComplete }) {
  const round = picks.length;
  const pool = pools[round];
  const [timeLeft, setTimeLeft] = useState(TIMER_SECONDS);
  const [selected, setSelected] = useState(null);
  const [transitioning, setTransitioning] = useState(false);
  const timerRef = useRef(null);

  useEffect(() => {
    setTimeLeft(TIMER_SECONDS);
    setSelected(null);
    setTransitioning(false);
  }, [round]);

  useEffect(() => {
    if (transitioning || selected) return;
    if (timeLeft <= 0) {
      // Auto-pick best fits-slot player, or random if none
      const best = pool.players.find(p => pool.fitsSlotIds.has(p.id)) || pool.players[0];
      handleSelect(best);
      return;
    }
    timerRef.current = setTimeout(() => setTimeLeft(t => t - 1), 1000);
    return () => clearTimeout(timerRef.current);
  }, [timeLeft, transitioning, selected]);

  function handleSelect(player) {
    if (selected || transitioning) return;
    clearTimeout(timerRef.current);
    setSelected(player);
    setTransitioning(true);

    setTimeout(() => {
      const newPicks = [...picks, player];
      if (newPicks.length === 11) {
        onComplete(newPicks);
      } else {
        onPick(player);
        setTransitioning(false);
      }
    }, 600);
  }

  const teamColor = getTeamColor(pool.team);
  const balanceStatus = getBalanceStatus(picks);
  const slot = pool.slot;

  const pct = (timeLeft / TIMER_SECONDS) * 100;
  const isUrgent = timeLeft <= 6;

  // Count how many fits-slot options are available
  const fitsCount = pool.players.filter(p => pool.fitsSlotIds.has(p.id)).length;

  return (
    <div className="draft">
      {/* Sticky top: counter + timer + slot + franchise */}
      <div className="draft-sticky">
        <div className="draft-header">
          <div className="pick-counter">
            Pick <strong>{round + 1}</strong> of 11
          </div>
          <div className="timer-wrap">
            <div className={`timer-num${isUrgent ? ' urgent' : ''}`}>{timeLeft}s</div>
            <div className="timer-bar-track">
              <div
                className={`timer-bar-fill${isUrgent ? ' urgent' : ''}`}
                style={{ width: `${pct}%` }}
              />
            </div>
          </div>
        </div>

        <div className="slot-banner">
          <span className="slot-icon">{slot.icon}</span>
          <div>
            <div className="slot-title">Pick your {slot.label}</div>
            {fitsCount === 0
              ? <div className="slot-warning">No {slot.label.toLowerCase()} here — forced suboptimal pick</div>
              : <div className="slot-hint">{fitsCount} player{fitsCount > 1 ? 's' : ''} fill this slot</div>
            }
          </div>
        </div>
      </div>

      {/* Franchise badge */}
      <div
        className="franchise-badge"
        style={{ background: teamColor.bg, color: teamColor.text }}
      >
        <div>
          <div className="franchise-name">{pool.team}</div>
          <div className="franchise-season-tag">{pool.franchise_season}</div>
        </div>
        <div className="franchise-pick-label">Choose 1</div>
      </div>

      <div className="players-grid">
        {pool.players.map(player => (
          <PlayerCard
            key={player.id}
            player={player}
            isSelected={selected?.id === player.id}
            onSelect={handleSelect}
            fitsSlot={pool.fitsSlotIds.has(player.id)}
          />
        ))}
      </div>

      <div className="balance-strip">
        <div>
          <div className="balance-label">Balance</div>
          <div className="picks-row">
            {Array.from({ length: 11 }, (_, i) => (
              <div key={i} className={`pick-dot${i < picks.length ? '' : ' empty'}`} />
            ))}
          </div>
        </div>
        <div className={`balance-status ${balanceStatus}`}>
          {balanceStatus === 'good' ? '✓ Good' :
           balanceStatus === 'ok' ? '~ Okay' : '✗ Gaps'}
        </div>
      </div>
    </div>
  );
}
