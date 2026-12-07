import secrets

rng = secrets.SystemRandom()


def generate_board():
    snakes = []
    ladders = []
    used = {1, 100}

    while len(snakes) < 3:
        head = rng.randint(20, 99)
        tail = rng.randint(2, head - 10)

        if head in used or tail in used:
            continue

        snakes.append({"head": head, "tail": tail})

        used.update((head, tail))

    while len(ladders) < 3:
        start = rng.randint(2, 80)
        end = rng.randint(start + 10, 99)

        if start in used or end in used:
            continue

        ladders.append({"start": start, "end": end})

        used.update((start, end))

    return {"snakes": snakes, "ladders": ladders}


def apply_board_move(position, board):
    for ladder in board["ladders"]:
        if position == ladder["start"]:
            return ladder["end"], 20, "ladder"

    for snake in board["snakes"]:
        if position == snake["head"]:
            return snake["tail"], 0, "snake"

    return position, 0, "normal"
