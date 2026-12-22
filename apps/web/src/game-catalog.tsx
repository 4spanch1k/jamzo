/// <reference types="vite/client" />
import { lazy, Suspense, useEffect, useRef, useState, type ComponentType } from "react";
import type { AlmatyRoomState } from "../../../games/almaty-rush/src/room-game";
import type { BombPartyState } from "../../../games/bomb-party/src/index";
import type { RoomView } from "@partyverse/protocol";
import type { Language } from "./locale";
import { createCatalogFeedback } from "./catalog-feedback";
import { RushControllerHaptics } from "./rush-controller-haptics";
import { RushSteerButton } from "./rush-steer-button";
import { RocketControllerResult } from "./rocket-controller-result";
import "./game-catalog.css";

const ControllerMinimap = lazy(() => import("./rush-minimap").then(m => ({ default: m.ControllerMinimap })));

const titles: Record<string, string> = {
  "power-battle": "Power Battle",
  "almaty-rush": "Almaty Rush",
  "rocket-rush": "Rocket Rush",
  "bomb-party": "Bomb Party",
  "tower-rush": "Tower Rush",
  "color-war": "Color War",
};

export const gameTitle = (id: string) => titles[id] ?? id;

const copy = {
  ru: { choose: "Игра комнаты", left: "Влево", right: "Вправо", up: "Вперёд", down: "Назад", boost: "Нитро", thrust: "Тяга", drop: "Опустить блок", hold: "Приготовься передать", pass: "Передать", spectator: "Смотри за раундом", waiting: "Ждём игроков", scores: "Результаты", on: "Включить звук", off: "Выключить звук", technical: "Сетевой предпросмотр: 3D-сцена в работе" },
  kk: { choose: "Бөлме ойыны", left: "Солға", right: "Оңға", up: "Алға", down: "Артқа", boost: "Үдету", thrust: "Тарту", drop: "Блокты түсіру", hold: "Беруге дайындал", pass: "Беру", spectator: "Раундты бақыла", waiting: "Ойыншыларды күту", scores: "Нәтижелер", on: "Дыбысты қосу", off: "Дыбысты өшіру", technical: "Желілік алдын ала қарау: 3D көрініс әзірленуде" },
  en: { choose: "Room game", left: "Left", right: "Right", up: "Forward", down: "Back", boost: "Nitro", thrust: "Thrust", drop: "Drop block", hold: "Get ready to pass", pass: "Pass", spectator: "Watch this round", waiting: "Waiting for players", scores: "Results", on: "Enable sound", off: "Mute sound", technical: "Network preview: 3D scene in progress" },
};

const colors = {
  blue: { ru: "Синие", kk: "Көктер", en: "Blue" },
  red: { ru: "Красные", kk: "Қызылдар", en: "Red" },
  yellow: { ru: "Жёлтые", kk: "Сарылар", en: "Yellow" },
  green: { ru: "Зелёные", kk: "Жасылдар", en: "Green" },
};

export const teamLabel = (team: string, lang: Language) => {
  const item = Object.entries(colors).find(([id]) => id === team)?.[1];
  return item?.[lang] ?? team;
};

type GameRoomView = RoomView;
export type GameSceneProps = { room: GameRoomView; language: Language; seconds: number };
const sceneImports = import.meta.glob<{ default: ComponentType<GameSceneProps> }>("./new-games/*.tsx");
const scenes = Object.fromEntries(Object.entries(sceneImports).map(([path, load]) => [
  path.slice("./new-games/".length, -".tsx".length),
  lazy(load),
]));

export function GamePicker({ room, language, select }: { room: GameRoomView; language: Language; select: (id: string) => void }) {
  if (!room.availableGames || room.availableGames.length < 2) return null;
  return (
    <label className="catalog-picker">
      {copy[language].choose}
      <select value={room.gameId} disabled={room.phase === "playing"} onChange={(event) => select(event.currentTarget.value)}>
        {room.availableGames.map(({ id }) => <option key={id} value={id}>{gameTitle(id)}</option>)}
      </select>
    </label>
  );
}

export function CatalogScene(props: GameSceneProps) {
  const Scene = scenes[props.room.gameId];
  if (Scene) return <Suspense fallback={<p aria-live="polite">{copy[props.language].waiting}</p>}><Scene {...props} /></Suspense>;
  const { room, language } = props;
  return <section className="catalog-network-preview">
    <p>{copy[language].technical}</p>
    {room.game && <dl aria-label={copy[language].scores}>
      {Object.entries(room.game.scores).map(([team, score]) => <div key={team}><dt>{teamLabel(team, language)}</dt><dd>{score}</dd></div>)}
    </dl>}
  </section>;
}

export function CatalogController({ room, playerId, language, enabled, send }: {
  room: GameRoomView; playerId: string; language: Language; enabled: boolean; send: (input: unknown) => void;
}) {
  const t = copy[language];
  const player = room.players.find(({ id }) => id === playerId);
  const feedback = useRef<ReturnType<typeof createCatalogFeedback> | null>(null);
  const [sound, setSound] = useState(false);
  useEffect(() => () => feedback.current?.dispose(), []);
  function play(input: unknown) {
    const type = input && typeof input === "object" && "type" in input ? input.type : null;
    feedback.current?.play(type === "boost" || type === "drop" || type === "pass" ? type : "tap", room.gameId !== "almaty-rush");
    send(input);
  }
  const ownScore = player && Object.entries(room.game?.scores ?? {}).find(([team]) => team === player.team)?.[1];
  const rocketResult = room.gameId === "rocket-rush" && room.phase === "finished" && player && room.roundPlayers.includes(player.id);
  const almaty = room.gameId === "almaty-rush" ? room.game?.state as AlmatyRoomState | undefined : undefined;
  const rushStarting = (almaty?.countdown ?? 0) > 0;
  const bomb = room.gameId === "bomb-party" ? room.game?.state as BombPartyState | undefined : undefined;
  const survivors = bomb && new Set(bomb.players.filter((p) => p.alive).map((p) => p.id));
  const spectating = !enabled || (!!survivors && !survivors.has(playerId));
  const button = (label: string, input: unknown, disabled = false) => (
    <button type="button" disabled={!enabled || disabled} onClick={() => play(input)}>{label}</button>
  );
  const hold = useRef<number | null>(null);
  useEffect(() => {
    if (!enabled && hold.current !== null) {
      window.clearInterval(hold.current);
      hold.current = null;
    }
    return () => {
      if (hold.current !== null) window.clearInterval(hold.current);
      hold.current = null;
    };
  }, [enabled]);
  function stopMove() {
    if (hold.current === null) return;
    window.clearInterval(hold.current);
    hold.current = null;
    send({ type: "move", x: 0, y: 0 });
  }
  function moveButton(label: string, x: number, y: number) {
    const action = { type: "move", x, y };
    return <button type="button" disabled={!enabled}
      onPointerDown={(event) => {
        if (hold.current !== null || !event.isPrimary) return;
        event.currentTarget.setPointerCapture(event.pointerId);
        play(action);
        hold.current = window.setInterval(() => send(action), 100);
      }}
      onPointerUp={stopMove} onPointerCancel={stopMove} onLostPointerCapture={stopMove} onBlur={stopMove}
      onClick={(event) => { if (event.detail === 0) play(action); }}
    >{label}</button>;
  }
  return <section className="catalog-controller" aria-label={gameTitle(room.gameId)}>
    <h1>{gameTitle(room.gameId)}</h1>
    <button className="catalog-sound" type="button" aria-pressed={sound} onClick={() => {
      feedback.current ??= createCatalogFeedback();
      feedback.current.setEnabled(!sound);
      setSound(!sound);
    }}>{sound ? t.off : t.on}</button>
    {room.gameId === "almaty-rush" && <RushControllerHaptics language={language} ms={almaty?.elapsedMs ?? 0}
      car={enabled && player && room.phase === "playing" ? almaty?.cars.find(car => car.team === player.team && car.status === "racing") : undefined} />}
    {player && <p>{teamLabel(player.team, language)} · {room.code}{ownScore == null ? "" : ` · ${ownScore}`}</p>}
    {rocketResult ? <RocketControllerResult room={room} team={player.team} language={language} /> : spectating && <p role="status">{room.phase === "lobby" ? t.waiting : t.spectator}</p>}
    {rushStarting && <p role="status" aria-live="polite">{almaty?.countdown}</p>}
    {room.gameId === "almaty-rush" && <div className="catalog-keys">
      <RushSteerButton label={t.left} disabled={!enabled || rushStarting} press={() => play({ type: "steer", direction: -1 })} />
      {button(t.boost, { type: "boost" }, rushStarting)}
      <RushSteerButton label={t.right} disabled={!enabled || rushStarting} press={() => play({ type: "steer", direction: 1 })} />
    </div>}
    {almaty?.kind === "almaty-rush" && <Suspense fallback={null}>
      <ControllerMinimap state={almaty} own={player?.team} language={language} />
    </Suspense>}
    {room.gameId === "rocket-rush" && button(t.thrust, { type: "thrust" })}
    {room.gameId === "tower-rush" && button(t.drop, { type: "drop" })}
    {bomb?.holderId === playerId
      ? <div className="catalog-keys">{room.players.filter((p) => p.id !== playerId && p.connected && survivors?.has(p.id)).map((p) => <button key={p.id} type="button" disabled={!enabled} onClick={() => play({ type: "pass", targetId: p.id })}>{t.pass}: {p.name}</button>)}</div>
      : room.gameId === "bomb-party" && !spectating && <p role="status">{t.hold}</p>}
    {room.gameId === "color-war" && <div className="catalog-keys catalog-directions">
      {moveButton(t.up, 0, -1)}
      {moveButton(t.left, -1, 0)}
      {moveButton(t.down, 0, 1)}
      {moveButton(t.right, 1, 0)}
    </div>}
  </section>;
}
