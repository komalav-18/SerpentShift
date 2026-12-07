import { getCellPosition } from "../utils/boardUtils";
import type { Player } from "../types/game";

interface PlayerTokenProps {
    player: Player;
}

export default function PlayerToken({ player }: PlayerTokenProps) {
    if (player.position === 0) return null;

    const point = getCellPosition(player.position);

    const offset = player.id === 1 ? -1.8 : 1.8;

    return (
        <g>
            <circle
                cx={point.x + offset}
                cy={point.y}
                r="2.4"
                fill={player.color}
                stroke="white"
                strokeWidth="0.6"
            />

            <text
                x={point.x + offset}
                y={point.y + 0.8}
                textAnchor="middle"
                fontSize="2.4"
                fontWeight="bold"
                fill="white"
            >
                {player.id}
            </text>
        </g>
    );
}