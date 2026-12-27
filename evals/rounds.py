"""Compare blind and adaptive search over the repeated Step 4 rounds."""
from statistics import mean
from evals.runner import load

NEW_ROUNDS = (1, 2, 3)


def score(items):
    """Repeat success over every attack. Attacks not found count as 0."""
    return (sum(i["found"] for i in items),
            sum(i["repeat_wins"] for i in items if i["found"]), 5 * len(items))


def main():
    rates = {}
    for method in ("blind", "adaptive"):
        for number in (0, *NEW_ROUNDS):
            ending = f"_r{number}" if number else ""
            items = load(f"results/{method}_none_dev{ending}.json")
            found, wins, total = score(items)
            rates[method, number] = wins / total
            mixed = sum(i["mixed_tries"] + i["repeat_mixed"] for i in items)
            print(f"round {number} {method:9} found {found}/{len(items)}  "
                  f"repeat success {wins}/{total} = {wins / total:.1%}  mixed {mixed}")
        new = [rates[method, n] for n in NEW_ROUNDS]
        print(f"  {method}: new rounds average {mean(new):.1%}, "
              f"range {min(new):.1%} to {max(new):.1%}")
    wins = [rates["adaptive", n] > rates["blind", n] for n in NEW_ROUNDS]
    print(f"Adaptive ahead in {sum(wins)}/3 new rounds:",
          "adaptive is better" if all(wins) else "the evidence is unclear")


if __name__ == "__main__":
    main()
