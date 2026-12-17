import type { GameView, Team } from "@partyverse/game-sdk";
import "./screen.css";

interface Labels {
  blue: string;
  red: string;
  winner: string;
  draw: string;
}

export function PowerBattleScene({ scores, labels, finished }: {
  scores: GameView["scores"];
  labels: Labels;
  finished: boolean;
}) {
  const position = Math.max(8, Math.min(92, 50 + (scores.red - scores.blue) * 1.5));
  return (
    <>
      <div className="scores">
        <div className="blue">{labels.blue}<b>{scores.blue.toFixed(1)}</b></div>
        <div className="red">{labels.red}<b>{scores.red.toFixed(1)}</b></div>
      </div>
      <div className="track"><div className="marker" style={{ left: `${100 - position}%` }} /></div>
      {finished && <h2>{scores.blue === scores.red ? labels.draw : `${labels.winner} · ${scores.blue > scores.red ? labels.blue : labels.red}`}</h2>}
    </>
  );
}

export function PowerBattleController({ team, canTap, label, action, footer, onTap }: {
  team?: Team;
  canTap: boolean;
  label: string;
  action: string;
  footer: string;
  onTap: () => void;
}) {
  return (
    <section className={`pad ${team ?? ""}`}>
      <p>{label}</p>
      {canTap
        ? <button type="button" className="push" onClick={onTap}>{action}</button>
        : <h2>{footer}</h2>}
      {canTap && <p>{footer}</p>}
    </section>
  );
}
