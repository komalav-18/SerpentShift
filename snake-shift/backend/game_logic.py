import random


def roll_dice():
    return random.randint(1, 6)


def move_player(current_position, dice):
    target = current_position + dice
    if target > 100:
        return current_position

    return target


def next_turn(current_player):
    return 2 if current_player == 1 else 1
