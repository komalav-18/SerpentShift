
import { useState } from "react";
import "./lobby.css";

export interface BoardData {
    snakes: { head: number; tail: number }[];
    ladders: { start: number; end: number }[];
}

export interface GameState {
    type: string;
    room_code: string;
    players: number[];
    status: string;
    current_turn: number;
    last_dice: number | null;
    positions: Record<number, number>;
    coins: Record<number, number>;
    board: BoardData | null;
    shields: Record<number, number>;
    next_shift_at: number | null;
    winner: number | null;
}

export interface JoinData {
    room_code: string;
    player_id: number;
    reconnect_token: string;
    players: number[];
    status: string;
    state: GameState;
}

interface LobbyProps {
    onJoin: (data: JoinData, socket: WebSocket) => void;
}

export default function Lobby({ onJoin }: LobbyProps) {
    const [roomCode, setRoomCode] = useState("");
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState("");

    function connectToRoom(code: string, token?: string) {
        setLoading(true);
        setError("");

        const url = token
            ? `ws://localhost:8000/ws/${code}?reconnect_token=${encodeURIComponent(token)}`
            : `ws://localhost:8000/ws/${code}`;

        const socket = new WebSocket(url);

        socket.onmessage = (event) => {
            const data = JSON.parse(event.data);

            if (data.error) {
                setError(data.error);
                setLoading(false);
                socket.close();
                return;
            }

            if (data.type === "joined") {
                localStorage.setItem(
                    "serpentshift_session",
                    JSON.stringify({
                        roomCode: data.room_code,
                        reconnectToken: data.reconnect_token,
                    })
                );

                onJoin(data as JoinData, socket);
                setLoading(false);
            }
        };

        socket.onerror = () => {
            setError("Cannot connect to Python server.");
            setLoading(false);
        };

        socket.onclose = () => {
            setLoading(false);
        };
    }

    async function createRoom() {
        setLoading(true);
        setError("");

        try {
            const response = await fetch(
                "http://localhost:8000/create-room",
                { method: "POST" }
            );

            if (!response.ok) {
                throw new Error("Room creation failed");
            }

            const data = await response.json();
            connectToRoom(data.room_code);
        } catch {
            setError("Failed to create room.");
            setLoading(false);
        }
    }

    function joinRoom() {
        const code = roomCode.trim().toUpperCase();

        if (!code) {
            setError("Please enter a room code.");
            return;
        }

        const saved = localStorage.getItem("serpentshift_session");

        if (saved) {
            try {
                const session = JSON.parse(saved);

                if (session.roomCode === code) {
                    connectToRoom(code, session.reconnectToken);
                    return;
                }
            } catch {
                localStorage.removeItem("serpentshift_session");
            }
        }

        connectToRoom(code);
    }
    return (
        <div className="lobby">
            <h1>🐍 SerpentShift 🎲</h1>
            <p>Online Multiplayer Snakes & Ladders</p>

            <div className="lobby-box">
                <h2>Play Game</h2>

                <button onClick={createRoom} disabled={loading}>
                    Create Room
                </button>

                <p>OR</p>

                <button onClick={joinRoom} disabled={loading}>
                    Join Room
                </button>

                <input
                    type="text"
                    placeholder="Enter Room Code"
                    value={roomCode}
                    maxLength={6}
                    onChange={(e) =>
                        setRoomCode(e.target.value.toUpperCase())
                    }
                    onKeyDown={(e) => {
                        if (e.key === "Enter" && !loading) joinRoom();
                    }}
                />

                {loading && <p>Connecting...</p>}
                {error && <p className="lobby-error">{error}</p>}
            </div>
        </div>
    );
}
