import { useState } from 'react';
import Landing from './components/Landing.jsx';
import Draft from './components/Draft.jsx';
import Results from './components/Results.jsx';
import { generateDraft } from './engine/draft.js';

export default function App() {
  const [screen, setScreen] = useState('landing');
  const [pools, setPools] = useState(null);
  const [picks, setPicks] = useState([]);

  function handleStart() {
    setPools(generateDraft());
    setPicks([]);
    setScreen('draft');
  }

  function handlePick(player) {
    setPicks(prev => [...prev, player]);
  }

  function handleComplete(finalPicks) {
    setPicks(finalPicks);
    setScreen('results');
  }

  function handlePlayAgain() {
    setPools(generateDraft());
    setPicks([]);
    setScreen('draft');
  }

  if (screen === 'landing') return <Landing onStart={handleStart} />;

  if (screen === 'draft') return (
    <Draft
      pools={pools}
      picks={picks}
      onPick={handlePick}
      onComplete={handleComplete}
    />
  );

  if (screen === 'results') return (
    <Results
      picks={picks}
      onPlayAgain={handlePlayAgain}
    />
  );
}
