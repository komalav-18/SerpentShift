from sqlalchemy import (
    Column,
    Integer,
    String,
    ForeignKey,
    DateTime,
    JSON,
    UniqueConstraint,
    func,
)
from database import Base


class Room(Base):
    __tablename__ = "rooms"
    id = Column(Integer, primary_key=True)
    room_code = Column(String(6), unique=True, nullable=False)
    status = Column(String(20), default="waiting")
    created_at = Column(DateTime, server_default=func.now())


class Player(Base):
    __tablename__ = "players"
    __table_args__ = (
        UniqueConstraint("room_id", "player_number", name="uq_players_room_number"),
    )
    id = Column(Integer, primary_key=True)
    room_id = Column(Integer, ForeignKey("rooms.id"), nullable=False)
    player_number = Column(Integer, nullable=False)
    position = Column(Integer, default=0)
    coins = Column(Integer, default=0)
    reconnect_token_hash = Column(String(64), unique=True, nullable=True)
    shields = Column(Integer, default=0, nullable=False)


class GameState(Base):
    __tablename__ = "game_states"
    id = Column(Integer, primary_key=True)
    room_id = Column(Integer, ForeignKey("rooms.id"), unique=True, nullable=False)
    current_turn = Column(Integer, default=1)
    last_dice = Column(Integer, nullable=True)
    board_data = Column(JSON, nullable=True)
    updated_at = Column(DateTime, server_default=func.now(), onupdate=func.now())
