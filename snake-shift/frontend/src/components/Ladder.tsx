import { getCellPosition } from "../utils/boardUtils";
import type { LadderData } from "../types/game";


interface LadderProps {
    ladder: LadderData;
}

export default function Ladder({ ladder }: LadderProps) {
    const start = getCellPosition(ladder.start);
    const end = getCellPosition(ladder.end);

    const dx = end.x - start.x;
    const dy = end.y - start.y;

    const length = Math.hypot(dx, dy);

    const nx = (-dy / length) * 1.3;
    const ny = (dx / length) * 1.3;

    const steps = Math.max(3, Math.floor(length / 4));

    return (
        <g className="ladder">
            {[-1, 1].map((side) => (
                <line
                    key={side}
                    x1={start.x + nx * side}
                    y1={start.y + ny * side}
                    x2={end.x + nx * side}
                    y2={end.y + ny * side}
                    stroke="#15803d"
                    strokeWidth="0.9"
                    strokeLinecap="round"
                />
            ))}
            {Array.from({ length: steps }, (_, i) => {
                const t = (i + 1) / (steps + 1);

                const x = start.x + dx * t;
                const y = start.y + dy * t;

                return (
                    <line
                        key={i}
                        x1={x - nx}
                        y1={y - ny}
                        x2={x + nx}
                        y2={y + ny}
                        stroke="#16a34a"
                        strokeWidth="0.8"
                    />
                );
            })}
            <circle
                cx={start.x}
                cy={start.y}
                r="1.8"
                fill="#22c55e"
                stroke="white"
                strokeWidth="0.4"
            />
            <circle
                cx={end.x}
                cy={end.y}
                r="1.8"
                fill="#22c55e"
                stroke="white"
                strokeWidth="0.4"
            />
            <text
                x={start.x}
                y={start.y + 4}
                fontSize="2.5"
                textAnchor="middle"
                fill="#166534"
                stroke="white"
                strokeWidth="0.6"
                paintOrder="stroke"
                fontWeight="bold"
            >
                S:{ladder.start}
            </text>
            <text
                x={end.x}
                y={end.y - 3}
                fontSize="2.5"
                textAnchor="middle"
                fill="#166534"
                stroke="white"
                strokeWidth="0.6"
                paintOrder="stroke"
                fontWeight="bold"
            >
                E:{ladder.end}
            </text>
        </g>
    );
}