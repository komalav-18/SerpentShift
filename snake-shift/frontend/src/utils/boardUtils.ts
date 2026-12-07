import type { BoardData, Point } from "../types/game";

export const BOARD_SIZE = 100;
export const SHIFT_SECONDS = 15;

export function randomNumber(
    min: number,
    max: number
): number {
    return Math.floor(Math.random() * (max - min + 1)) + min;
}

// Generate the zigzag numbering
export function generateCells(): number[] {
    const cells: number[] = [];

    for (let row = 9; row >= 0; row--) {
        const rowCells: number[] = [];

        for (let col = 1; col <= 10; col++) {
            rowCells.push(row * 10 + col);
        }

        if (row % 2 !== 0) {
            rowCells.reverse();
        }

        cells.push(...rowCells);
    }

    return cells;
}

// Convert a cell number to SVG coordinates
export function getCellPosition(number: number): Point {
    const row = Math.floor((number - 1) / 10);
    const col = (number - 1) % 10;

    const x = row % 2 === 0 ? col : 9 - col;

    return {
        x: x * 10 + 5,
        y: (9 - row) * 10 + 5,
    };
}

// Create random snakes and ladders
export function generateBoard(): BoardData {
    const snakes: BoardData["snakes"] = [];
    const ladders: BoardData["ladders"] = [];

    const used = new Set<number>([1, 100]);

    // Generate three snakes
    while (snakes.length < 3) {
        const head = randomNumber(20, 99);
        const tail = randomNumber(2, head - 10);

        if (used.has(head) || used.has(tail)) {
            continue;
        }

        snakes.push({ head, tail });

        used.add(head);
        used.add(tail);
    }

    // Generate three ladders
    while (ladders.length < 3) {
        const start = randomNumber(2, 80);
        const end = randomNumber(start + 10, 99);

        if (used.has(start) || used.has(end)) {
            continue;
        }

        ladders.push({ start, end });

        used.add(start);
        used.add(end);
    }

    return { snakes, ladders };
}