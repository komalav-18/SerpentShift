
import { useEffect, useState } from "react";

import Lobby from "./components/Lobby";
import type {
  JoinData,
  GameState,
} from "./components/Lobby";

import Board from "./components/Board";

import "./App.css";

export type { GameState };

interface GameSession {
  roomCode: string;
  playerId: number;
  socket: WebSocket;
  reconnectToken: string;
}

interface SavedSession {
  roomCode: string;
  reconnectToken: string;
}

const STORAGE_KEY = "serpentshift_session";

function readSavedSession(): SavedSession | null {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);

    if (!raw) return null;

    const parsed = JSON.parse(raw);

    if (
      typeof parsed.roomCode !== "string" ||
      typeof parsed.reconnectToken !== "string"
    ) {
      return null;
    }

    return parsed;
  } catch {
    return null;
  }
}

export default function App() {
  const [session, setSession] =
    useState<GameSession | null>(null);

  const [game, setGame] =
    useState<GameState | null>(null);

  const [connected, setConnected] =
    useState(false);

  const [restoring, setRestoring] =
    useState(true);

  const [error, setError] =
    useState("");

  function handleJoin(
    data: JoinData,
    socket: WebSocket
  ) {
    setSession({
      roomCode: data.room_code,
      playerId: data.player_id,
      socket,
      reconnectToken: data.reconnect_token,
    });

    setGame(data.state);
    setConnected(true);
    setRestoring(false);
    setError("");
  }

  useEffect(() => {
    const saved = readSavedSession();

    if (!saved) {
      setRestoring(false);
      return;
    }

    const url =
      `ws://localhost:8000/ws/${saved.roomCode}` +
      `?reconnect_token=${encodeURIComponent(
        saved.reconnectToken
      )}`;

    const socket = new WebSocket(url);
    let joined = false;
    let disposed = false;

    const handleMessage = (event: MessageEvent) => {
      if (disposed) return;

      const data = JSON.parse(event.data);

      if (data.error) {
        setError(data.error);
        setRestoring(false);

        if (data.error === "Invalid reconnect token") {
          localStorage.removeItem(STORAGE_KEY);
        }

        socket.close();
        return;
      }

      if (data.type === "joined") {
        joined = true;
        handleJoin(data as JoinData, socket);
      }

      if (data.type === "game_state") {
        setGame(data as GameState);
      }
    };

    const handleClose = () => {
      if (disposed) return;

      if (joined) {
        setConnected(false);
        setError("Connection lost. Refresh to reconnect.");
      }

      setRestoring(false);
    };

    socket.addEventListener("message", handleMessage);
    socket.addEventListener("close", handleClose);

    return () => {
      disposed = true;
      socket.removeEventListener(
        "message",
        handleMessage
      );
      socket.removeEventListener(
        "close",
        handleClose
      );
      socket.close();
    };
  }, []);


  useEffect(() => {
    if (!session) return;

    const socket = session.socket;

    const handleMessage = (event: MessageEvent) => {
      const data = JSON.parse(event.data);

      if (data.type === "game_state") {
        setGame(data as GameState);
      }

      if (data.error) {
        setError(data.error);
      }
    };

    const handleClose = () => {
      setConnected(false);
      setError("Connection lost. Refresh to reconnect.");
    };

    socket.addEventListener("message", handleMessage);
    socket.addEventListener("close", handleClose);

    return () => {
      socket.removeEventListener(
        "message",
        handleMessage
      );

      socket.removeEventListener(
        "close",
        handleClose
      );
    };
  }, [session]);

  if (restoring) {
    return (
      <main className="app">
        <h2>Restoring your game...</h2>
      </main>
    );
  }

  if (!session) {
    return (
      <main className="app">
        {error && <p className="lobby-error">{error}</p>}
        <Lobby onJoin={handleJoin} />
      </main>
    );
  }

  return (
    <main className="app">
      <div className="multiplayer-info">
        <h2>🐍 SerpentShift</h2>

        <p>
          Room Code: <strong>{session.roomCode}</strong>
        </p>

        <p>You are Player {session.playerId}</p>

        <p>
          Connected Players: {game?.players.length ?? 0}/2
        </p>

        {!connected && (
          <p className="lobby-error">
            {error || "Disconnected"}
          </p>
        )}

        {connected && game?.status === "waiting" && (
          <p>Waiting for another player to join...</p>
        )}
      </div>

      {connected && game?.status === "playing" && (
        <Board
          playerId={session.playerId}
          socket={session.socket}
          game={game}
        />
      )}

      {connected && game?.status === "finished" && (
        <section style={{ textAlign: "center", padding: 24 }}>
          <h2>🏆 Player {game.winner ?? "?"} wins!</h2>
          <p>Final positions: P1 {game.positions[1] ?? 0} · P2 {game.positions[2] ?? 0}</p>
          <button onClick={() => {
            localStorage.removeItem(STORAGE_KEY);
            session.socket.close();
            window.location.reload();
          }}>New Game / Back to Lobby</button>
        </section>
      )}
    </main>
  );
}
