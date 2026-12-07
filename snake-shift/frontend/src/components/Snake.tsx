import { getCellPosition } from "../utils/boardUtils";
import type { SnakeData } from "../types/game";

interface SnakeProps {
    snake: SnakeData;
}

export default function Snake({ snake }: SnakeProps) {
    const head = getCellPosition(snake.head);
    const tail = getCellPosition(snake.tail);

    const dx = tail.x - head.x;
    const dy = tail.y - head.y;

    const length = Math.hypot(dx, dy);

    const nx = -dy / length;
    const ny = dx / length;

    const control1 = {
        x: head.x + dx * 0.33 + nx * 8,
        y: head.y + dy * 0.33 + ny * 8,
    };

    const control2 = {
        x: head.x + dx * 0.66 - nx * 8,
        y: head.y + dy * 0.66 - ny * 8,
    };

    const path = `
    M ${head.x} ${head.y}
    C ${control1.x} ${control1.y}
      ${control2.x} ${control2.y}
      ${tail.x} ${tail.y}
  `;

    return (
        <g className="snake">
            <path
                d={path}
                fill="none"
                stroke="#7f1d1d"
                strokeWidth="3.8"
                strokeLinecap="round"
            />

            <path
                d={path}
                fill="none"
                stroke="#ef4444"
                strokeWidth="2.8"
                strokeLinecap="round"
            />
            <circle
                cx={head.x}
                cy={head.y}
                r="2.6"
                fill="#dc2626"
                stroke="#7f1d1d"
                strokeWidth="0.4"
            />

            <circle
                cx={head.x - 0.8}
                cy={head.y - 0.6}
                r="0.45"
                fill="white"
            />

            <circle
                cx={head.x + 0.8}
                cy={head.y - 0.6}
                r="0.45"
                fill="white"
            />

            <circle
                cx={head.x - 0.8}
                cy={head.y - 0.6}
                r="0.2"
                fill="black"
            />

            <circle
                cx={head.x + 0.8}
                cy={head.y - 0.6}
                r="0.2"
                fill="black"
            />
            <text
                x={head.x}
                y={head.y - 4}
                fontSize="2.5"
                textAnchor="middle"
                fill="#991b1b"
                stroke="white"
                strokeWidth="0.6"
                paintOrder="stroke"
                fontWeight="bold"
            >
                H:{snake.head}
            </text>
            <text
                x={tail.x}
                y={tail.y + 4}
                fontSize="2.5"
                textAnchor="middle"
                fill="#991b1b"
                stroke="white"
                strokeWidth="0.6"
                paintOrder="stroke"
                fontWeight="bold"
            >
                T:{snake.tail}
            </text>
        </g>
    );
}