export interface SnakeData {
    head: number;
    tail: number;
}

export interface LadderData {
    start: number;
    end: number;
}

export interface BoardData {
    snakes: SnakeData[];
    ladders: LadderData[];
}

export interface Point {
    x: number;
    y: number;
}

export interface Player {
    id: number;
    name: string;
    position: number;
    money: number;
    color: string;
}