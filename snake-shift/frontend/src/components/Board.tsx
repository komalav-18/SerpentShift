
import { useEffect, useMemo, useRef, useState } from "react";
import type { GameState } from "./Lobby";
import type { Player } from "../types/game";
import { generateCells } from "../utils/boardUtils";
import Snake from "./Snake";
import Ladder from "./Ladder";
import PlayerToken from "./PlayerToken";

interface BoardProps {
    playerId: number;
    socket: WebSocket;
    game: GameState;
}

type BoardLayout = {
    snakes: { head: number; tail: number }[];
    ladders: { start: number; end: number }[];
};

type MoveInfo = {
    player_id: number;
    from: number;
    landed: number;
    to: number;
    dice: number;
    move_type: string;
    reward: number;
    shield_used: boolean;
};

type ExtendedBoard = BoardLayout & {
    round?: number;
    move_number?: number;
    last_move?: MoveInfo | null;
    previous_board?: BoardLayout | null;
};

const DICE_FACES = ["⚀", "⚁", "⚂", "⚃", "⚄", "⚅"];
const MOVE_DELAY = 450;
const sleep = (ms: number) =>
    new Promise<void>((resolve) => setTimeout(resolve, ms));
export default function Board({
    playerId,
    socket,
    game,
}: BoardProps) {
    const cells = useMemo(() => generateCells(), []);
    const board = game.board as ExtendedBoard | null;
    const [displayBoard, setDisplayBoard] =
        useState<BoardLayout>({
            snakes: board?.snakes ?? [],
            ladders: board?.ladders ?? [],
        });
    const [shownPositions, setShownPositions] =
        useState<Record<number, number>>({
            ...game.positions,
        });
    const [pendingRoll, setPendingRoll] = useState(false);
    const [rolling, setRolling] = useState(false);
    const [moving, setMoving] = useState(false);
    const [diceFace, setDiceFace] =
        useState<number | null>(game.last_dice);
    const [message, setMessage] = useState("");
    const [coinFeedback, setCoinFeedback] = useState("");
    const [shiftFeedback, setShiftFeedback] = useState("");
    const lastMoveNumber = useRef(board?.move_number ?? 0);
    const animationVersion = useRef(0);
    const pendingRef = useRef(false);
    const previousCoins = useRef<Record<number, number>>({
        ...game.coins,
    });
    const diceInterval = useRef<
        ReturnType<typeof setInterval> | null
    >(null);
    const feedbackTimer = useRef<
        ReturnType<typeof setTimeout> | null
    >(null);
    useEffect(() => {
        const currentBoard = game.board as ExtendedBoard | null;
        const moveNumber = currentBoard?.move_number ?? 0;
        const move = currentBoard?.last_move;

        if (!move || moveNumber === lastMoveNumber.current) {
            return;
        }

        lastMoveNumber.current = moveNumber;
        const version = ++animationVersion.current;

        const newBoard: BoardLayout = {
            snakes: currentBoard?.snakes ?? [],
            ladders: currentBoard?.ladders ?? [],
        };
        setDisplayBoard(currentBoard?.previous_board ?? newBoard);
        setShiftFeedback("");
        setMoving(true);

        const animate = async () => {
            setShownPositions((current) => ({
                ...current,
                [move.player_id]: move.from,
            }));

            if (move.move_type !== "overshoot") {
                for (
                    let cell = move.from + 1;
                    cell <= move.landed;
                    cell++
                ) {
                    if (animationVersion.current !== version) return;

                    setShownPositions((current) => ({
                        ...current,
                        [move.player_id]: cell,
                    }));

                    await sleep(MOVE_DELAY);
                }
                if (move.landed !== move.to) {
                    await sleep(350);

                    if (animationVersion.current !== version) return;

                    setShownPositions((current) => ({
                        ...current,
                        [move.player_id]: move.to,
                    }));

                    await sleep(650);
                }
            } else {
                await sleep(400);
            }

            if (animationVersion.current !== version) return;

            setShownPositions({ ...game.positions });
            setDisplayBoard(newBoard);

            if (currentBoard?.previous_board) {
                setShiftFeedback(
                    "🔄 Both players rolled! Board shifted."
                );
            }

            setMoving(false);
        };

        void animate();

        return () => {
            animationVersion.current += 1;
        };
    }, [game.board, game.positions]);
    useEffect(() => {
        return () => {
            animationVersion.current += 1;

            if (diceInterval.current) {
                clearInterval(diceInterval.current);
            }

            if (feedbackTimer.current) {
                clearTimeout(feedbackTimer.current);
            }
        };
    }, []);
    useEffect(() => {
        if (!pendingRoll) {
            setDiceFace(game.last_dice);
            return;
        }

        setRolling(true);

        diceInterval.current = setInterval(() => {
            setDiceFace(Math.floor(Math.random() * 6) + 1);
        }, 90);

        return () => {
            if (diceInterval.current) {
                clearInterval(diceInterval.current);
                diceInterval.current = null;
            }
        };
    }, [pendingRoll, game.last_dice]);
    useEffect(() => {
        if (!pendingRoll) return;

        const latestMove = (
            game.board as ExtendedBoard | null
        )?.last_move;

        if (
            latestMove &&
            latestMove.player_id === playerId &&
            game.last_dice === latestMove.dice
        ) {
            setPendingRoll(false);
            pendingRef.current = false;
            setRolling(false);
            setDiceFace(latestMove.dice);
        }
    }, [
        game.board,
        game.last_dice,
        pendingRoll,
        playerId,
    ]);
    useEffect(() => {
        const previous = previousCoins.current;
        const current = game.coins;

        const difference =
            (current[playerId] ?? 0) -
            (previous[playerId] ?? 0);

        previousCoins.current = { ...current };

        if (difference !== 0) {
            setCoinFeedback(
                difference > 0
                    ? `🪙 +${difference} Coins!`
                    : `🪙 ${difference} Coins`
            );

            if (feedbackTimer.current) {
                clearTimeout(feedbackTimer.current);
            }

            feedbackTimer.current = setTimeout(() => {
                setCoinFeedback("");
            }, 3000);
        }
    }, [game.coins, playerId]);
    useEffect(() => {
        const onMessage = (event: MessageEvent) => {
            try {
                const data = JSON.parse(event.data);

                if (data.error) {
                    setMessage(data.error);
                    setPendingRoll(false);
                    pendingRef.current = false;
                    setRolling(false);
                } else if (data.type === "game_state") {
                    setMessage("");
                }
            } catch {
            }
        };

        socket.addEventListener("message", onMessage);

        return () => {
            socket.removeEventListener("message", onMessage);
        };
    }, [socket]);

    const isMyTurn = game.current_turn === playerId;
    const connected = socket.readyState === WebSocket.OPEN;

    const canRoll =
        connected &&
        game.status === "playing" &&
        isMyTurn &&
        !pendingRoll &&
        !moving;

    const myCoins = game.coins[playerId] ?? 0;
    const myShields = game.shields?.[playerId] ?? 0;

    const players: Player[] = [
        {
            id: 1,
            name: "Player 1",
            position: shownPositions[1] ?? 0,
            money: game.coins[1] ?? 0,
            color: "#2563eb",
        },
        {
            id: 2,
            name: "Player 2",
            position: shownPositions[2] ?? 0,
            money: game.coins[2] ?? 0,
            color: "#e11d48",
        },
    ];

    function rollDice() {
        if (!canRoll || pendingRef.current) return;

        pendingRef.current = true;
        setPendingRoll(true);
        setRolling(true);
        setMessage("");

        socket.send(JSON.stringify({ type: "roll_dice" }));
    }

    function buyShield() {
        if (
            !connected ||
            game.status !== "playing" ||
            myCoins < 30 ||
            myShields > 0
        ) {
            return;
        }

        socket.send(JSON.stringify({ type: "buy_shield" }));
    }

    return (
        <>
            <style>{`
        .ss-game {
          width: 100%;
          min-height: 100dvh;
          padding: 12px 18px;
          background: #f1f5f9;
          color: #172033;
          font-family: Arial, sans-serif;
          box-sizing: border-box;
        }

        .ss-game * {
          box-sizing: border-box;
        }

        .ss-header {
          max-width: 1400px;
          margin: 0 auto 12px;
          display: flex;
          justify-content: space-between;
          align-items: center;
          gap: 12px;
        }

        .ss-header h1 {
          font-size: 25px;
          margin: 0;
          color: #172554;
        }

        .ss-subtitle {
          font-size: 12px;
          color: #64748b;
        }

        .ss-round {
          display: flex;
          align-items: center;
          gap: 10px;
          background: white;
          padding: 10px 16px;
          border-radius: 12px;
          font-size: 14px;
          font-weight: 800;
          color: #2563eb;
        }

        .ss-layout {
          width: 100%;
          max-width: 1400px;
          margin: auto;
          display: grid;
          grid-template-columns: minmax(0, 1fr) 300px;
          gap: 18px;
          align-items: start;
        }

        .ss-board-area {
          min-width: 0;
          display: flex;
          justify-content: center;
          align-items: flex-start;
        }

        .ss-board {
          width: min(100%, calc(100dvh - 105px));
          aspect-ratio: 1;
          position: relative;
          display: grid;
          grid-template-columns: repeat(10, minmax(0, 1fr));
          grid-template-rows: repeat(10, minmax(0, 1fr));
          border: 4px solid #1e293b;
          border-radius: 10px;
          overflow: hidden;
          background: white;
        }

        .ss-cell {
          min-width: 0;
          min-height: 0;
          padding: 4px;
          border: 1px solid #94a3b8;
          text-align: left;
          font-size: clamp(11px, 1.1vw, 16px);
          font-weight: 900;
          position: relative;
        }

        /* Alternating green/yellow checkerboard */
        .ss-cell:nth-child(20n + 1),
        .ss-cell:nth-child(20n + 3),
        .ss-cell:nth-child(20n + 5),
        .ss-cell:nth-child(20n + 7),
        .ss-cell:nth-child(20n + 9),
        .ss-cell:nth-child(20n + 12),
        .ss-cell:nth-child(20n + 14),
        .ss-cell:nth-child(20n + 16),
        .ss-cell:nth-child(20n + 18),
        .ss-cell:nth-child(20n + 20) {
          background: #b8f3dc;
        }

        .ss-cell:nth-child(20n + 2),
        .ss-cell:nth-child(20n + 4),
        .ss-cell:nth-child(20n + 6),
        .ss-cell:nth-child(20n + 8),
        .ss-cell:nth-child(20n + 10),
        .ss-cell:nth-child(20n + 11),
        .ss-cell:nth-child(20n + 13),
        .ss-cell:nth-child(20n + 15),
        .ss-cell:nth-child(20n + 17),
        .ss-cell:nth-child(20n + 19) {
          background: #fff0bc;
        }

        /* Highlighted cell numbers */
        .ss-cell span {
          display: inline-block;
          position: relative;
          z-index: 1;
          font-weight: 900;
          color: #0f172a;
          text-shadow: 0 1px 0 white;
        }

        .ss-overlay {
          position: absolute;
          inset: 0;
          width: 100%;
          height: 100%;
          pointer-events: none;
        }

        .ss-sidebar {
          display: flex;
          flex-direction: column;
          gap: 12px;
          min-width: 0;
        }

        .ss-card {
          background: white;
          border-radius: 14px;
          padding: 14px;
          box-shadow: 0 2px 10px rgba(15,23,42,.06);
        }

        .ss-turn {
          text-align: center;
          font-size: 17px;
          font-weight: 800;
        }

        .ss-dice-card {
          display: flex;
          flex-direction: column;
          align-items: center;
          gap: 8px;
        }

        .ss-dice {
          font-size: 65px;
          line-height: 1.1;
          color: #1e293b;
        }

        .ss-dice.rolling {
          animation: ss-shake .18s infinite alternate;
        }

        @keyframes ss-shake {
          from {
            transform: rotate(-12deg) scale(.95);
          }
          to {
            transform: rotate(12deg) scale(1.05);
          }
        }

        .ss-dice-label {
          font-size: 13px;
          color: #64748b;
        }

        .ss-roll {
          width: 100%;
          padding: 14px;
          background: #2563eb;
          color: white;
          border: 0;
          border-radius: 10px;
          font-size: 16px;
          font-weight: 800;
          cursor: pointer;
        }

        .ss-roll:disabled,
        .ss-shield-button:disabled {
          opacity: .45;
          cursor: not-allowed;
        }

        .ss-player-list {
          display: flex;
          flex-direction: column;
          gap: 10px;
        }

        .ss-player {
          border: 2px solid transparent;
        }

        .ss-player-1 {
          border-color: #3b82f6;
        }

        .ss-player-2 {
          border-color: #f43f5e;
        }

        .ss-player-heading,
        .ss-player-stats {
          display: flex;
          justify-content: space-between;
          align-items: center;
          gap: 8px;
        }

        .ss-player-heading {
          margin-bottom: 12px;
          font-size: 14px;
        }

        .ss-player-stats {
          font-size: 14px;
          font-weight: 700;
        }

        .ss-shield-button {
          width: 100%;
          border: 0;
          border-radius: 10px;
          padding: 12px;
          background: #7c3aed;
          color: white;
          font-weight: 700;
          cursor: pointer;
        }

        .ss-hint {
          display: block;
          margin-top: 10px;
          text-align: center;
          color: #64748b;
          font-size: 12px;
          line-height: 1.5;
        }

        .ss-coin-feedback {
          padding: 10px;
          background: #fef3c7;
          color: #92400e;
          border-radius: 10px;
          text-align: center;
          font-weight: 800;
          animation: ss-pop .35s ease-out;
        }

        .ss-shift-feedback {
          padding: 10px;
          background: #dbeafe;
          color: #1d4ed8;
          border-radius: 10px;
          text-align: center;
          font-weight: 800;
          animation: ss-pop .35s ease-out;
        }

        @keyframes ss-pop {
          from {
            opacity: 0;
            transform: scale(.8);
          }
          to {
            opacity: 1;
            transform: scale(1);
          }
        }

        .ss-legend {
          text-align: center;
          color: #475569;
          font-size: 12px;
          line-height: 1.7;
        }

        .ss-error {
          color: #dc2626;
          font-weight: 600;
          font-size: 13px;
        }

        @media (max-width: 1000px) {
          .ss-layout {
            grid-template-columns: minmax(0, 1fr) 240px;
            gap: 10px;
          }

          .ss-game {
            padding: 10px;
          }

          .ss-sidebar {
            gap: 8px;
          }

          .ss-card {
            padding: 10px;
          }

          .ss-dice {
            font-size: 48px;
          }
        }

        @media (max-width: 650px) {
          .ss-layout {
            grid-template-columns: 1fr;
          }

          .ss-board {
            width: 100%;
          }

          .ss-header h1 {
            font-size: 20px;
          }

          .ss-sidebar {
            display: grid;
            grid-template-columns: repeat(
              2, minmax(0, 1fr)
            );
          }

          .ss-dice-card,
          .ss-player-list,
          .ss-legend,
          .ss-error,
          .ss-coin-feedback,
          .ss-shift-feedback {
            grid-column: 1 / -1;
          }

          .ss-player-list {
            display: grid;
            grid-template-columns: repeat(
              2, minmax(0, 1fr)
            );
          }
        }
      `}</style>

            <div className="ss-game">
                <header className="ss-header">
                    <div>
                        <h1>🐍 SerpentShift</h1>
                        <span className="ss-subtitle">
                            Multiplayer Snakes & Ladders
                        </span>
                    </div>

                    <div className="ss-round">
                        🔄 Round {board?.round ?? 1}
                    </div>
                </header>

                <main className="ss-layout">
                    {/* FULL BOARD */}
                    <section className="ss-board-area">
                        <div className="ss-board">
                            {cells.map((number) => (
                                <div
                                    className="ss-cell"
                                    key={number}
                                >
                                    <span>{number}</span>
                                </div>
                            ))}

                            <svg
                                className="ss-overlay"
                                viewBox="0 0 100 100"
                                preserveAspectRatio="none"
                                aria-label="Snakes, ladders and players"
                            >
                                {displayBoard.ladders.map((ladder) => (
                                    <Ladder
                                        key={`${ladder.start}-${ladder.end}`}
                                        ladder={ladder}
                                    />
                                ))}

                                {displayBoard.snakes.map((snake) => (
                                    <Snake
                                        key={`${snake.head}-${snake.tail}`}
                                        snake={snake}
                                    />
                                ))}

                                {players.map((player) => (
                                    <PlayerToken
                                        key={player.id}
                                        player={player}
                                    />
                                ))}
                            </svg>
                        </div>
                    </section>
                    <aside className="ss-sidebar">
                        <div className="ss-card ss-turn">
                            {game.status === "finished"
                                ? `🏆 Player ${game.winner ?? "?"} Wins!`
                                : isMyTurn
                                    ? "🟢 Your Turn"
                                    : `🔴 Player ${game.current_turn}'s Turn`}
                        </div>
                        <div className="ss-card ss-dice-card">
                            <div
                                className={`ss-dice ${rolling ? "rolling" : ""
                                    }`}
                            >
                                {diceFace == null
                                    ? "🎲"
                                    : DICE_FACES[diceFace - 1]}
                            </div>

                            <span className="ss-dice-label">
                                {rolling
                                    ? "Rolling..."
                                    : `Last Roll: ${game.last_dice ?? "–"}`}
                            </span>

                            <button
                                className="ss-roll"
                                onClick={rollDice}
                                disabled={!canRoll}
                            >
                                🎲 {pendingRoll
                                    ? "Rolling..."
                                    : "ROLL DICE"}
                            </button>

                            {moving && (
                                <span className="ss-dice-label">
                                    🚶 Player moving...
                                </span>
                            )}
                        </div>
                        <div className="ss-player-list">
                            {players.map((player) => (
                                <div
                                    key={player.id}
                                    className={`ss-card ss-player ss-player-${player.id}`}
                                >
                                    <div className="ss-player-heading">
                                        <strong>
                                            {player.id === 1 ? "🔵" : "🔴"}
                                            {" "}Player {player.id}
                                        </strong>

                                        <span>
                                            Cell {shownPositions[player.id] ?? 0}
                                        </span>
                                    </div>

                                    <div className="ss-player-stats">
                                        <span>
                                            🪙 {game.coins[player.id] ?? 0} Coins
                                        </span>

                                        <span>
                                            🛡️ {game.shields?.[player.id] ?? 0}
                                        </span>
                                    </div>
                                </div>
                            ))}
                        </div>
                        {coinFeedback && (
                            <div
                                className="ss-coin-feedback"
                                role="status"
                            >
                                {coinFeedback}
                            </div>
                        )}
                        {shiftFeedback && (
                            <div
                                className="ss-shift-feedback"
                                role="status"
                            >
                                {shiftFeedback}
                            </div>
                        )}
                        <div className="ss-card">
                            <button
                                className="ss-shield-button"
                                onClick={buyShield}
                                disabled={
                                    !connected ||
                                    game.status !== "playing" ||
                                    myCoins < 30 ||
                                    myShields > 0
                                }
                            >
                                🛡️ Buy Shield · 30 Coins
                            </button>

                            <small className="ss-hint">
                                🪙 Ladder = +20 Coins
                                <br />
                                🐍 Shield blocks one snake bite
                            </small>
                        </div>

                        {message && (
                            <p className="ss-error" role="alert">
                                {message}
                            </p>
                        )}

                        <div className="ss-legend">
                            🔄 Board shifts after both players roll
                            <br />
                            🐍 H = Head · T = Tail
                            <br />
                            🪜 S = Start · E = End
                        </div>
                    </aside>
                </main>
            </div>
        </>
    );
}
