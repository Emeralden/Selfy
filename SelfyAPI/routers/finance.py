from selfy_engine import compute_net_worth

from SelfyAPI.models.character import Character


def get_net_worth(character: Character) -> int:
    return compute_net_worth(
        cash=character.cash,
        assets_value=sum(a.current_value for a in character.assets),
        investments_value=sum(i.current_value for i in character.investments),
        debt_balance=sum(d.remaining_balance for d in character.debts),
    )