import asyncio
import random
import secrets
import string

from fastapi import WebSocket
from sqlalchemy import select

from database import SessionLocal
from models import Room, Player, GameState
from reconnect import generate_reconnect_token, hash_reconnect_token
from board_logic import generate_board, apply_board_move

SHIELD_COST = 30


class GameManager:
    def __init__(self):
        self.rooms = {}
        self.locks = {}

    def get_lock(self, code):
        return self.locks.setdefault(code, asyncio.Lock())

    def create_room(self):
        with SessionLocal() as db:
            code = "".join(
                secrets.choice(string.ascii_uppercase + string.digits) for _ in range(6)
            )

            while db.scalar(select(Room).where(Room.room_code == code)):
                code = "".join(
                    secrets.choice(string.ascii_uppercase + string.digits)
                    for _ in range(6)
                )

            room = Room(room_code=code, status="waiting")
            db.add(room)
            db.flush()

            board = generate_board()

            board.update(
                {
                    "round": 1,
                    "move_number": 0,
                    "last_move": None,
                    "previous_board": None,
                }
            )

            db.add(
                GameState(
                    room_id=room.id,
                    current_turn=1,
                    last_dice=None,
                    board_data=board,
                )
            )

            db.commit()
            return code

    def get_state(self, code):
        with SessionLocal() as db:
            room = db.scalar(select(Room).where(Room.room_code == code))

            if room is None:
                raise ValueError("Room not found")

            state = db.scalar(select(GameState).where(GameState.room_id == room.id))

            players = db.scalars(
                select(Player)
                .where(Player.room_id == room.id)
                .order_by(Player.player_number)
            ).all()

            board = state.board_data or {}

            winner = next(
                (p.player_number for p in players if p.position == 100),
                None,
            )

            return {
                "type": "game_state",
                "room_code": code,
                "players": [p.player_number for p in players],
                "status": room.status,
                "current_turn": state.current_turn,
                "last_dice": state.last_dice,
                "positions": {p.player_number: p.position for p in players},
                "coins": {p.player_number: p.coins for p in players},
                "shields": {p.player_number: p.shields for p in players},
                "board": board,
                "next_shift_at": None,
                "round": board.get("round", 1),
                "move_number": board.get("move_number", 0),
                "last_move": board.get("last_move"),
                "winner": winner,
            }

    async def join_room(
        self,
        code,
        websocket: WebSocket,
        reconnect_token=None,
    ):
        async with self.get_lock(code):
            with SessionLocal() as db:
                room = db.scalar(select(Room).where(Room.room_code == code))

                if room is None:
                    return {"error": "Room not found"}

                players = db.scalars(
                    select(Player).where(Player.room_id == room.id)
                ).all()

                token = None

                if reconnect_token:
                    token_hash = hash_reconnect_token(reconnect_token)

                    player = next(
                        (p for p in players if p.reconnect_token_hash == token_hash),
                        None,
                    )

                    if player is None:
                        return {"error": "Invalid reconnect token"}

                else:
                    used = {p.player_number for p in players}

                    available = [n for n in (1, 2) if n not in used]

                    if not available or room.status == "finished":
                        return {"error": "Room is full or finished"}

                    token = generate_reconnect_token()

                    player = Player(
                        room_id=room.id,
                        player_number=available[0],
                        position=0,
                        coins=0,
                        shields=0,
                        reconnect_token_hash=(hash_reconnect_token(token)),
                    )

                    db.add(player)

                    if len(players) + 1 == 2:
                        room.status = "playing"

                    db.commit()

                player_id = player.player_number

            memory = self.rooms.setdefault(
                code,
                {"connections": {}},
            )

            previous = memory["connections"].get(player_id)

            memory["connections"][player_id] = websocket

            if previous is not None and previous is not websocket:
                try:
                    await previous.close(
                        code=4001,
                        reason="Reconnected elsewhere",
                    )
                except Exception:
                    pass

            return {
                "player_id": player_id,
                "room_code": code,
                "reconnect_token": (token or reconnect_token),
                "state": self.get_state(code),
            }

    async def handle_roll(self, code, player_id):
        async with self.get_lock(code):
            with SessionLocal() as db:
                room = db.scalar(select(Room).where(Room.room_code == code))

                if room is None:
                    return {"error": "Room not found"}

                state = db.scalar(select(GameState).where(GameState.room_id == room.id))

                if room.status != "playing":
                    return {"error": "Game is not active"}

                if state.current_turn != player_id:
                    return {"error": "Not your turn"}

                player = db.scalar(
                    select(Player).where(
                        Player.room_id == room.id,
                        Player.player_number == player_id,
                    )
                )

                if player is None:
                    return {"error": "Player not found"}

                board = dict(state.board_data or generate_board())

                old_position = player.position
                dice = random.randint(1, 6)
                target = old_position + dice

                reward = 0
                move_type = "normal"
                shield_used = False

                if target <= 100:
                    final, reward, move_type = apply_board_move(target, board)

                    if move_type == "snake" and player.shields > 0:
                        player.shields -= 1
                        final = target
                        shield_used = True
                        move_type = "shield"

                    player.position = final
                    player.coins = (player.coins or 0) + reward

                else:
                    target = old_position
                    move_type = "overshoot"

                state.last_dice = dice

                board["move_number"] = board.get("move_number", 0) + 1

                board["round"] = board.get("round", 1)
                board["previous_board"] = None

                board["last_move"] = {
                    "player_id": player_id,
                    "from": old_position,
                    "landed": target,
                    "to": player.position,
                    "dice": dice,
                    "move_type": move_type,
                    "reward": reward,
                    "shield_used": shield_used,
                }

                if player.position == 100:
                    room.status = "finished"

                elif player_id == 1:

                    state.current_turn = 2

                else:

                    state.current_turn = 1

                    board["previous_board"] = {
                        "snakes": board["snakes"],
                        "ladders": board["ladders"],
                    }

                    new_board = generate_board()

                    board["snakes"] = new_board["snakes"]
                    board["ladders"] = new_board["ladders"]

                    board["round"] += 1

                state.board_data = board
                db.commit()

            return self.get_state(code)

    async def buy_shield(self, code, player_id):
        async with self.get_lock(code):
            with SessionLocal() as db:
                room = db.scalar(select(Room).where(Room.room_code == code))

                if room is None or room.status != "playing":
                    return {"error": "Game is not active"}

                player = db.scalar(
                    select(Player).where(
                        Player.room_id == room.id,
                        Player.player_number == player_id,
                    )
                )

                if player is None:
                    return {"error": "Player not found"}

                if (player.coins or 0) < SHIELD_COST:
                    return {"error": "Need 30 coins to buy a shield"}

                if player.shields >= 1:
                    return {"error": "You already have a shield"}

                player.coins -= SHIELD_COST
                player.shields += 1

                db.commit()

            return self.get_state(code)

    async def broadcast(self, code, data):
        memory = self.rooms.get(code)

        if memory is None:
            return

        for socket in list(memory["connections"].values()):
            try:
                await socket.send_json(data)
            except Exception:
                pass

    def remove_connection(
        self,
        code,
        player_id,
        websocket,
    ):
        memory = self.rooms.get(code)

        if memory and memory["connections"].get(player_id) is websocket:
            memory["connections"].pop(player_id, None)


manager = GameManager()
