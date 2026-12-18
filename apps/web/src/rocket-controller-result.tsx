import type { RoomView } from "@partyverse/protocol";
import type { Language } from "./locale";

import "./rocket-controller-result.css";

const words = {
  en: { winner: "Your crew won", shared: "Joint first place", landed: "Flight complete", rank: "Place", unit: "m" },
  ru: { winner: "Ваша команда победила", shared: "Разделили первое место", landed: "Полёт завершён", rank: "Место", unit: "м" },
  kk: { winner: "Командаңыз жеңді", shared: "Ортақ бірінші орын", landed: "Ұшу аяқталды", rank: "Орын", unit: "м" },
};

/** The server settles altitude and ties; the controller only formats its crew's result. */
export function RocketControllerResult({ room, team, language }: { room: RoomView; team: string; language: Language }) {
  const state = room.game?.state;
  const score = room.game && Object.entries(room.game.scores).find(([id]) => id === team)?.[1];
  if (typeof score !== "number" || !state || typeof state !== "object" || !("winners" in state) || !Array.isArray(state.winners)) return null;
  const t = words[language];
  const won = state.winners.includes(team);
  const place = 1 + Object.values(room.game?.scores ?? {}).filter(value => value > score).length;
  return <div className="rocket-controller-result" role="status">
    <strong>{won ? (state.winners.length === 1 ? t.winner : t.shared) : t.landed}</strong>
    <span>{state.winners.length > 0 ? `${t.rank} ${place} · ` : ""}{score.toLocaleString(language)} {t.unit}</span>
  </div>;
}
