export default function Landing({ onStart }) {
  return (
    <div className="landing">
      <div className="landing-badge">⚡ IPL Draft Game</div>

      <h1>
        Can you build the<br />
        greatest IPL team<br />
        <span>ever assembled?</span>
      </h1>

      <p className="landing-sub">
        Draft 11 players across random franchise-season pools.
        The engine tells you how many of 14 games your team wins.
        Chase 14-0.
      </p>

      <button className="btn-primary" onClick={onStart}>
        Start Draft →
      </button>

      <div className="landing-stats">
        <div className="stat-item">
          <div className="stat-num">11</div>
          <div className="stat-label">Picks</div>
        </div>
        <div className="stat-item">
          <div className="stat-num">14</div>
          <div className="stat-label">Games</div>
        </div>
        <div className="stat-item">
          <div className="stat-num">12s</div>
          <div className="stat-label">Per pick</div>
        </div>
      </div>
    </div>
  );
}
