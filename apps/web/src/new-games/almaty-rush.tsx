import { useEffect, useRef, useState } from "react";
import type { GameSceneProps } from "../game-catalog";
import { teamLabel } from "../game-catalog";
import { RaceCourse, RushMark } from "../rush-broadcast";
import { chaseSlot, finishGrid } from "../rush-spectator";
import { RushMinimap } from "../rush-minimap";
import { tyreScrub } from "../rush-driving-feedback";
import { RushAudio } from "../rush-audio";
import { Circuit } from "../rush-scene";
import type { AlmatyRoomState } from "../../../../games/almaty-rush/src/room-game";
import { startRace, type Race } from "../../../../games/almaty-rush/src/race";
import "../rush.css";

const teamIds = ["blue", "red", "yellow", "green"] as const;
const label = {
  ru: { track: "Трасса Алматы", no3d: "3D-графика недоступна", round: "Командный заезд", wait: "Ведущий запускает заезд", lap: "Круг", crew: "Экипаж", standings:"Позиции команд", progress:"Дистанция" },
  kk: { track: "Алматы жарыс жолы", no3d: "3D графика қолжетімсіз", round: "Командалық жарыс", wait: "Жүргізуші жарысты бастайды", lap: "Айналым", crew: "Экипаж", standings:"Команда орындары", progress:"Қашықтық" },
  en: { track: "Almaty race circuit", no3d: "3D rendering is unavailable", round: "Team race", wait: "The host will start the race", lap: "Lap", crew: "Racers", standings:"Team standings", progress:"Distance" },
};

function projection(snapshot: AlmatyRoomState): Race {
  const initial = startRace();
  const blue = snapshot.cars.find((car) => car.team === "blue");
  return {
    ...initial,
    ...(blue ? {
      x: blue.x, lane: blue.lane, distance: blue.distance, velocity: blue.speed,
      hits: blue.hits, charges: blue.charges, turbo: blue.turbo, impact: blue.impact,
      collected: blue.collected, pickupFlash: blue.pickupFlash, lapTimes: blue.lapTimes,
    } : {}),
    seconds: snapshot.elapsedMs / 1000,
    rivals: initial.rivals.map((rival, index) => {
      const car = snapshot.cars.find((candidate) => candidate.team === teamIds[index + 1]);
      return car ? { ...rival, x: car.x, lane: car.lane, distance: car.distance, velocity: car.speed } : rival;
    }),
  };
}

export default function AlmatyRushRoomScene({ room, language }: GameSceneProps) {
  const t = label[language];
  const raw = room.game?.state;
  const snapshot = raw && typeof raw === "object" && "kind" in raw && raw.kind === "almaty-rush"
    ? raw as AlmatyRoomState : null;
  const stream = useRef<{ target: Race; initial: Race; start: number } | null>(null);
  const current = useRef<Race>(startRace());
  const [visual, setVisual] = useState(current.current);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    if (!snapshot) {
      stream.current = null;
      return;
    }
    const next = projection(snapshot);
    // The presentation loop stops when the round closes. Draw the authoritative final pose.
    if (snapshot.complete || next.seconds < current.current.seconds || !stream.current) current.current = next;
    stream.current = { target: next, initial: current.current, start: performance.now() };
    setVisual(current.current);
  }, [snapshot]);

  const active = snapshot !== null && room.phase === "playing";
  useEffect(() => {
    if (!active) return;
    let frame = 0;
    function render(now: number) {
      const next = stream.current;
      if (next && current.current !== next.target) {
        const p = Math.max(0, Math.min(1, (now - next.start) / 100));
        const blend = (from: number, to: number) => from + (to - from) * p;
        const to = next.target, from = next.initial;
        current.current = p === 1 ? to : {
          ...to,
          distance: blend(from.distance, to.distance), x: blend(from.x, to.x),
          sideSpeed: (to.x - from.x) * 10,
          rivals: to.rivals.map((rival, i) => ({
            ...rival, distance: blend(from.rivals[i].distance, rival.distance),
            x: blend(from.rivals[i].x, rival.x), sideSpeed: (rival.x - from.rivals[i].x) * 10,
          })),
        };
        setVisual(current.current);
      }
      frame = requestAnimationFrame(render);
    }
    frame = requestAnimationFrame(render);
    return () => cancelAnimationFrame(frame);
  }, [active]);
  if (!snapshot) return <p>{t.wait}</p>;

  const standings = snapshot.cars.filter((car) => car.crew > 0)
    .sort((a, b) => (a.place ?? 99) - (b.place ?? 99) || b.distance - a.distance);
  // Retired cars can stop inside the same barrier. Draw a single body there.
  const visibleCars = snapshot.complete ? finishGrid(standings, snapshot.lapLength)
    : standings.filter(car => car.status === "racing");
  const leadingLap = Math.max(1, ...standings.map((car) => car.lap));
  const slots = teamIds.map((team) => snapshot.cars.find((car) => car.team === team));
  const focusSlot = chaseSlot(slots, snapshot.complete);
  const heard = slots[focusSlot];
  const heardPose = focusSlot === 0 ? visual : visual.rivals[focusSlot - 1];
  return <section className="rush-room" aria-label={t.round}>
    <div style={{ position: "relative", aspectRatio: "16 / 9", overflow: "hidden", borderRadius: 12 }}>
      <Circuit race={visual} failed={failed} onFailed={setFailed} unavailable={t.no3d} label={t.track}
        focusSlot={focusSlot} focusPickups={slots[focusSlot]?.collected}
        contactStates={slots}
        present={slots.map((car) => !!car && visibleCars.includes(car))}
        boosting={slots.map((car) => !!car && car.turbo > 0)} />
      <div className="rush-overlay">
        <div className="rush-grid-leaders">
          <RushMark />
          <ol aria-label={t.standings} className="rush-leaderboard">{standings.map((car, index) =>
            <li key={car.team} data-driver={teamIds.indexOf(car.team)}><span className="rush-place">{index+1}</span>
              <span className="rush-driver-dot" aria-hidden="true" /><span className="rush-driver-name">{teamLabel(car.team, language)}</span>
              <b>{Math.max(0, Math.floor(car.distance))} {language==="en"?"m":"м"}</b></li>)}</ol>
        </div>
        <RushMinimap layout="venue" language={language} cars={slots.flatMap((car, i) => {
          const pose = i === 0 ? visual : visual.rivals[i-1];
          return car && car.crew > 0 ? [{ team: car.team, distance: pose.distance, x: pose.x }] : [];
        })} />
        <RaceCourse distance={Math.max(0,...standings.map((car)=>car.distance))} label={t.progress} />
        <div className="rush-badges">
          <div className="rush-stage"><span>{t.lap}</span><b>{leadingLap}<small>/{snapshot.lapCount}</small></b></div>
          <div className="rush-field"><span>{t.crew}: <b>{standings.reduce((n,car)=>n+car.crew,0)}</b></span></div>
          <RushAudio distance={heard?.distance ?? 0} scrub={heardPose ? tyreScrub(heardPose) : 0} subject={focusSlot} language={language} speed={heard?.speed ?? 0} turbo={heard?.turbo ?? 0}
            hits={heard?.hits ?? 0} seconds={snapshot.elapsedMs / 1000} racing={active && !snapshot.complete} />
        </div>
      </div>
    </div>
  </section>;
}
