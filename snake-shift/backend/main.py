from fastapi import FastAPI, WebSocket, WebSocketDisconnect
from fastapi.middleware.cors import CORSMiddleware
from game_manager import manager

app = FastAPI()
app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:5173", "http://localhost:5174"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.get("/")
def home():
    return {"message": "SerpentShift Backend Running"}


@app.post("/create-room")
def create_room():
    return {"room_code": manager.create_room()}


@app.websocket("/ws/{room_code}")
async def websocket_endpoint(websocket: WebSocket, room_code: str):
    await websocket.accept()
    reconnect_token = websocket.query_params.get("reconnect_token")
    result = await manager.join_room(room_code, websocket, reconnect_token)
    if "error" in result:
        await websocket.send_json(result)
        await websocket.close()
        return
    player_id = result["player_id"]
    await websocket.send_json(
        {
            "type": "joined",
            "player_id": player_id,
            "room_code": room_code,
            "reconnect_token": result["reconnect_token"],
            "players": result["state"]["players"],
            "status": result["state"]["status"],
            "state": result["state"],
        }
    )
    await manager.broadcast(room_code, result["state"])
    try:
        while True:
            data = await websocket.receive_json()
            active_socket = (
                manager.rooms.get(room_code, {}).get("connections", {}).get(player_id)
            )
            if active_socket is not websocket:
                await websocket.close()
                break
            if data.get("type") == "roll_dice":
                response = await manager.handle_roll(room_code, player_id)
                if "error" in response:
                    await websocket.send_json(response)
                else:
                    await manager.broadcast(room_code, response)

            elif data.get("type") == "buy_shield":
                response = await manager.buy_shield(room_code, player_id)
                if "error" in response:
                    await websocket.send_json(response)
                else:
                    await manager.broadcast(room_code, response)

    except WebSocketDisconnect:
        pass

    finally:
        manager.remove_connection(room_code, player_id, websocket)
