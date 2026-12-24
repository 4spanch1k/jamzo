import { useEffect, useMemo, useRef, useState } from "react";
import type { GameSceneProps } from "../game-catalog";
import { TimingTower, DashTelemetry, RaceNotices, RushPodium } from "../rush-race-desk";
import { RaceCourse, RushMark } from "../rush-broadcast";
import { chaseSlot, finishGrid } from "../rush-spectator";
import { RushMinimap } from "../rush-minimap";
import { heardPose } from "../rush-room-audio";
import { RushAudio } from "../rush-audio";
import { Circuit } from "../rush-scene";
import { interpolateRace } from "../../../../games/almaty-rush/src/presentation";
import type { AlmatyCarView, AlmatyRoomState } from "../../../../games/almaty-rush/src/room-game";
import { startRace, type Race } from "../../../../games/almaty-rush/src/race";
import "../rush.css";
import "../rush-race-desk.css";

const teamIds = ["blue", "red", "yellow", "green"] as const;
const label = {
  ru: { track: "Трасса Алматы", no3d: "3D-графика недоступна", round: "Командный заезд", wait: "Ведущий запускает заезд", lap: "Круг", crew: "Экипаж", standings:"Позиции команд", progress:"Дистанция" },
  kk: { track: "Алматы жарыс жолы", no3d: "3D графика қолжетімсіз", round: "Командалық жарыс", wait: "Жүргізуші жарысты бастайды", lap: "Айналым", crew: "Экипаж", standings:"Команда орындары", progress:"Қашықтық" },
  en: { track: "Almaty race circuit", no3d: "3D rendering is unavailable", round: "Team race", wait: "The host will start the race", lap: "Lap", crew: "Racers", standings:"Team standings", progress:"Distance" },
};

function driverView(car: AlmatyCarView) {
  return {
    distance: car.distance, x: car.x, lane: car.lane, velocity: car.speed,
    lastContact: car.lastContact,
    turbo:car.turbo, hits:car.hits, impact:car.impact, impactSide:car.impactSide, lastBarrier:car.lastBarrier,
    barrierEntrySpeed:car.barrierEntrySpeed, barrierHitAt:car.barrierHitAt,
    lastPad:car.lastPad, pickupFlash:car.pickupFlash, collected:car.collected,
    sideSpeed: car.sideSpeed, bodyYaw: car.bodyYaw, yawRate: car.yawRate,
    steerAngle: car.steerAngle, slipAngle: car.slipAngle, longAccel: car.longAccel,
  };
}

function projection(snapshot: AlmatyRoomState): Race {
  const initial = startRace();
  const blue = snapshot.cars.find((car) => car.team === "blue");
  return {
    ...initial,
    ...(blue ? {
      ...driverView(blue),
      hits: blue.hits, charges: blue.charges, turbo: blue.turbo, impact: blue.impact,
      collected: blue.collected, pickupFlash: blue.pickupFlash, lapTimes: blue.lapTimes,
    } : {}),
    seconds: snapshot.elapsedMs / 1000,
    rivals: initial.rivals.map((rival, index) => {
      const car = snapshot.cars.find((candidate) => candidate.team === teamIds[index + 1]);
      return car ? { ...rival, ...driverView(car) } : rival;
    }),
  };
}

export default function AlmatyRushRoomScene({ room, language }: GameSceneProps) {
  const t = label[language];
  const raw = room.game?.state;
  const snapshot = raw && typeof raw === "object" && "kind" in raw && raw.kind === "almaty-rush"
    ? raw as AlmatyRoomState : null;
  const stream = useRef<{ target: Race; initial: Race; start: number } | null>(null);
  const [visual, setVisual] = useState(() => startRace());
  const current = useRef<Race>(visual);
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
        current.current = interpolateRace(next.initial, next.target, p);
        setVisual(current.current);
      }
      frame = requestAnimationFrame(render);
    }
    frame = requestAnimationFrame(render);
    return () => cancelAnimationFrame(frame);
  }, [active]);
  // The venue interpolates the map, sound and camera every display frame.
  // Standings, badges and timing instruments only change on a server packet.
  const packet = useMemo(() => {
    if (!snapshot) return null;
    const standings = snapshot.cars.filter((car) => car.crew > 0)
      .sort((a, b) => (a.place ?? 99) - (b.place ?? 99) || b.distance - a.distance);
    // Retired cars can stop inside the same barrier. Draw a single body there.
    const visibleCars = snapshot.complete ? finishGrid(standings, snapshot.lapLength)
      : standings.filter(car => car.status === "racing");
    const leadingLap = Math.max(1, ...standings.map((car) => car.lap));
    const slots = teamIds.map((team) => snapshot.cars.find((car) => car.team === team));
    const focusSlot = chaseSlot(slots, snapshot.complete);
    const heard = slots[focusSlot];
    const timing=standings.map(car=>({id:teamIds.indexOf(car.team),distance:car.distance,finishTime:car.finishTime,turbo:car.turbo}));
    const contact=heard?.lastContact;
    const countdown=snapshot.countdown;
    return {
      slots, focusSlot, countdown,
      present: slots.map(car => !!car && visibleCars.includes(car)),
      boosting: slots.map(car => !!car && car.turbo > 0),
      hud: <>
        {snapshot.complete?<RushPodium cars={timing} language={language}/>:<RaceNotices language={language} seconds={snapshot.elapsedMs/1000} lap={leadingLap} laps={snapshot.lapCount}
          position={timing.findIndex(c=>c.id===focusSlot)+1} subject={focusSlot} contact={contact} countdown={countdown} active={active&&!countdown}/>}
        {heard&&!snapshot.complete&&<div className="rush-venue-instruments"><DashTelemetry language={language} seconds={snapshot.elapsedMs/1000} velocity={heard.speed}
          hits={heard.hits} impact={heard.impact} charges={heard.charges} turbo={heard.turbo} subject={focusSlot} enabled={active&&!countdown}/></div>}
        <div className="rush-grid-leaders">
          <RushMark />
          <TimingTower cars={timing} focus={focusSlot} language={language} venue seconds={snapshot.elapsedMs/1000} active={active && !countdown && !snapshot.complete} />
        </div>
      </>,
      progress: <RaceCourse distance={Math.max(0,...standings.map((car)=>car.distance))} label={t.progress} />,
      badges: <>
          <div className="rush-stage"><span>{t.lap}</span><b>{leadingLap}<small>/{snapshot.lapCount}</small></b></div>
          <div className="rush-field"><span>{t.crew}: <b>{standings.reduce((n,car)=>n+car.crew,0)}</b></span></div>
      </>,
    };
  }, [snapshot, language, active, t]);
  if (!snapshot || !packet) return <p>{t.wait}</p>;
  const { slots, focusSlot, countdown } = packet;
  return <section className="rush-room" data-finished={snapshot.complete||undefined} aria-label={t.round}>
    <div style={{ position: "relative", aspectRatio: "16 / 9", overflow: "hidden", borderRadius: 12 }}>
      <Circuit race={visual} failed={failed} onFailed={setFailed} unavailable={t.no3d} label={t.track}
        focusSlot={focusSlot} focusPickups={slots[focusSlot]?.collected}
        present={packet.present}
        boosting={packet.boosting} />
      <div className="rush-overlay">
        {packet.hud}
        <RushMinimap layout="venue" language={language} cars={slots.flatMap((car, i) => {
          const pose = i === 0 ? visual : visual.rivals[i-1];
          return car && car.crew > 0 ? [{ team: car.team, distance: pose.distance, x: pose.x }] : [];
        })} />
        {packet.progress}
        <div className="rush-badges">
          {packet.badges}
          <RushAudio language={language} frame={{mode:"event",cars:slots.flatMap((car,i)=>{
            if(!car||!car.crew)return [];
            const pose=i===0?visual:visual.rivals[i-1];
            if(!pose)return [];
            return [{team:car.team, ...heardPose(pose,visual.seconds), lap:car.lap,
              countdown, finished:snapshot.complete||car.status==="finished", racing:active&&!snapshot.complete&&!countdown&&car.status==="racing", subject:i, won:car.place===1&&car.finishTime!==null, focus:i===focusSlot}];
          })}} />
        </div>
      </div>
    </div>
  </section>;
}
