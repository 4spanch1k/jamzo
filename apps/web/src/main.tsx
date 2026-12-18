import { useEffect, useRef, useState } from "react";
import { createRoot } from "react-dom/client";
import { QRCodeSVG } from "qrcode.react";
import { PowerBattleController, PowerBattleScene } from "@partyverse/power-battle/screen";
import { io, type Socket } from "socket.io-client";
import type { ClientEvents, Command, Reply, RoomView, ServerEvents } from "@partyverse/protocol";
import { type Language, translate } from "./locale";
import { CatalogController, CatalogScene, GamePicker, gameTitle, teamLabel } from "./game-catalog";
import "./style.css";

const socket: Socket<ServerEvents, ClientEvents> = io({ autoConnect: false });

function route() {
  const [, page, code] = window.location.pathname.split("/");
  return { page: page === "join" || page === "admin" ? page : "host", code: code ?? "" };
}

async function send(command: Command): Promise<Reply> {
  if (!socket.connected) return { ok: false, error: "disconnected" };
  try {
    return await socket.timeout(4000).emitWithAck("command", command);
  } catch {
    return { ok: false, error: "timeout" };
  }
}

function App() {
  const [language, setLanguage] = useState<Language>("ru");
  const [room, setRoom] = useState<RoomView | null>(null);
  const [connected, setConnected] = useState(socket.connected);
  const [playerId, setPlayerId] = useState("");
  const [name, setName] = useState("");
  const [error, setError] = useState("");
  const [now, setNow] = useState(Date.now());
  const [currentRoute, setCurrentRoute] = useState(route);
  const taps = useRef(0);
  const playing = useRef(false);
  const currentGame = useRef("power-battle");
  const t = translate(language);

  useEffect(() => {
    const onConnect = async () => {
      setConnected(true);
      const { page, code } = route();
      const fragment = new URLSearchParams(window.location.hash.slice(1)).get("token");
      if (page === "admin" && code && fragment) {
        sessionStorage.setItem(`host:${code}`, fragment);
        history.replaceState(null, "", window.location.pathname);
      }
      const token = code && (page === "join"
        ? localStorage.getItem(`player:${code}`)
        : sessionStorage.getItem(`host:${code}`));
      if (!token) return;
      const reply = await send({ type: "resume", code, token });
      if (reply.ok) setPlayerId(reply.playerId ?? "");
      else {
        if (page === "join") localStorage.removeItem(`player:${code}`);
        else sessionStorage.removeItem(`host:${code}`);
        setError(reply.error);
      }
    };
    const onDisconnect = () => {
      setConnected(false);
      taps.current = 0;
    };
    const onRoom = (next: RoomView) => {
      setRoom(next);
      playing.current = next.phase === "playing";
      currentGame.current = next.gameId;
    };
    const onGame = (game: NonNullable<RoomView["game"]>) => {
      setRoom((previous) => previous ? { ...previous, game } : previous);
    };
    socket.on("connect", onConnect);
    socket.on("disconnect", onDisconnect);
    socket.on("room", onRoom);
    socket.on("game", onGame);
    socket.connect();
    const timer = window.setInterval(() => {
      setNow(Date.now());
      if (taps.current && socket.connected && playing.current && currentGame.current === "power-battle") {
        const count = Math.min(12, taps.current);
        taps.current -= count;
        void send({ type: "input", input: { taps: count } });
      } else taps.current = 0;
    }, 150);
    return () => {
      clearInterval(timer);
      socket.off("connect", onConnect);
      socket.off("disconnect", onDisconnect);
      socket.off("room", onRoom);
      socket.off("game", onGame);
      socket.disconnect();
    };
  }, []);

  async function act(command: Command) {
    setError("");
    const reply = await send(command);
    if (!reply.ok) {
      setError(reply.error);
      return;
    }
    if (command.type === "create" && reply.code && reply.token) {
      sessionStorage.setItem(`host:${reply.code}`, reply.token);
      history.replaceState(null, "", `/host/${reply.code}`);
      setCurrentRoute(route());
    }
    if (command.type === "join" && reply.code && reply.token) {
      localStorage.setItem(`player:${reply.code}`, reply.token);
      setPlayerId(reply.playerId ?? "");
    }
  }

  function adminLink() {
    if (!room) return "";
    const token = sessionStorage.getItem(`host:${room.code}`);
    return token ? `${location.origin}/admin/${room.code}#token=${token}` : "";
  }

  const isPlayer = currentRoute.page === "join";
  const isAdmin = currentRoute.page === "admin";
  const player = room?.players.find((item) => item.id === playerId);
  const scores = room?.game?.scores ?? { blue: 0, red: 0 };
  const seconds = room?.endsAt ? Math.max(0, Math.ceil((room.endsAt - now) / 1000)) : 0;
  const canTap = connected && room?.phase === "playing" && !!playerId && room.roundPlayers.includes(playerId);

  return (
    <main className={isPlayer ? "controller" : "screen"}>
      <header>
        <strong>PartyVerse</strong>
        <select aria-label="Language" value={language} onChange={(event) => setLanguage(event.target.value as Language)}>
          <option value="ru">Русский</option>
          <option value="kk">Қазақша</option>
          <option value="en">English</option>
        </select>
        <span className={connected ? "status online" : "status"}>{connected ? t.connected : t.offline}</span>
      </header>
      {error && <p role="alert" className="error">{error === "need_two_teams" ? t.need : `${t.error} (${error})`}</p>}
      {!room && isPlayer && (
        <form onSubmit={(event) => {
          event.preventDefault();
          void act({ type: "join", code: currentRoute.code, name });
        }}>
          <h1>{t.join}</h1>
          <p>{t.code} · {currentRoute.code}</p>
          <input value={name} onChange={(event) => setName(event.target.value)} maxLength={24} required placeholder={t.name} aria-label={t.name} />
          <button type="submit" disabled={!connected}>{t.join}</button>
        </form>
      )}
      {!room && !isPlayer && (
        <section className="intro">
          <p className="eyebrow">PARTYVERSE / LIVE</p>
          <h1>{isAdmin ? t.admin : t.host}</h1>
          {!currentRoute.code && <button type="button" disabled={!connected} onClick={() => void act({ type: "create" })}>{t.create}</button>}
          {!isAdmin && !currentRoute.code && <p className="actions"><a href={`/rush?lang=${language}`}>Almaty Rush · {t.practice}</a></p>}
        </section>
      )}
      {room && isPlayer && (room.gameId === "power-battle" ? (
        <PowerBattleController
          team={player?.team === "blue" || player?.team === "red" ? player.team : undefined}
          canTap={canTap}
          label={`${player?.team === "blue" ? t.blue : t.red} · ${room.code}`}
          action={t.tap}
          footer={room.phase === "playing" ? (canTap ? `${seconds}s` : t.spectator) : t.wait}
          onTap={() => { taps.current = Math.min(24, taps.current + 1); }}
        />
      ) : (
        <CatalogController room={room} playerId={playerId} language={language} enabled={!!canTap} send={(input) => {
          void send({ type: "input", input }).then((reply) => {
            if (!reply.ok && reply.error !== "rate_limit" && reply.error !== "round_closed") setError(reply.error);
          });
        }} />
      ))}
      {room && !isPlayer && (
        <>
          <section className="stage">
            <div className="stage-title">
              <div><p className="eyebrow">{gameTitle(room.gameId).toUpperCase()}</p><h1>{t[room.phase]}</h1></div>
              <strong className="clock">{room.phase === "playing" && room.gameId !== "bomb-party" ? `${seconds}s` : room.code}</strong>
            </div>
            {room.gameId === "power-battle"
              ? <PowerBattleScene scores={scores} labels={t} finished={room.phase === "finished"} />
              : <CatalogScene room={room} language={language} seconds={seconds} />}
          </section>
          <section className="details">
            <div><h2>{t.players} · {room.players.filter((p) => p.connected).length}</h2>
              <p>{t.code} · <strong>{room.code}</strong></p>
              {isAdmin && <ul>{room.players.map((p) => <li key={p.id}>{p.name} · {teamLabel(p.team, language)} {p.connected ? "" : "· offline"}</li>)}</ul>}
              <GamePicker room={room} language={language} select={(gameId) => void act({ type: "select-game", gameId })} />
              <div className="actions">
                <button type="button" disabled={!connected || room.phase === "playing"} onClick={() => void act({ type: "start" })}>{t.start}</button>
                <button type="button" disabled={!connected} onClick={() => void act({ type: "reset" })}>{t.reset}</button>
                {!isAdmin && adminLink() && <a href={adminLink()} target="_blank" rel="noreferrer">{t.openAdmin}</a>}
              </div>
            </div>
            {!isAdmin && <div className="qr"><QRCodeSVG value={`${location.origin}/join/${room.code}`} size={144} /><p>{t.scan}</p></div>}
          </section>
        </>
      )}
    </main>
  );
}

const root = document.getElementById("root");
if (root) {
  const app = createRoot(root);
  if (window.location.pathname.replace(/\/$/, "") === "/rush") {
    void import("./rush").then(({ RushPage }) => app.render(<RushPage />));
  } else {
    app.render(<App />);
  }
}
