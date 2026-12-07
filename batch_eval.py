import argparse
import datetime
import json
import re
import subprocess
import tempfile
import time
from pathlib import Path


DEFAULT_INPUT = "positions.txt"
DEFAULT_OUTPUT = "results.json"
DEFAULT_GNUBG = "gnubg"
MAX_MOVES = 5

POSITION_ID_PATTERN = re.compile(r"^[A-Za-z0-9+/]+={0,2}$")
HINT_EQUITY_PATTERN = re.compile(
    r"^\s*(\d+)\.\s+(.+?)\s+Eq\.\s*:\s*"
    r"([+-]?(?:\d+(?:\.\d*)?|\.\d+))"
    r"(?:\s+\(([+-]?(?:\d+(?:\.\d*)?|\.\d+))\))?\s*$"
)
CHANCES_PATTERN = re.compile(
    r"^\s*(\d+(?:\.\d+)?)\s+(\d+(?:\.\d+)?)\s+(\d+(?:\.\d+)?)"
    r"\s+-\s+(\d+(?:\.\d+)?)\s+(\d+(?:\.\d+)?)\s+(\d+(?:\.\d+)?)\s*$"
)
CUBE_DECISION_PATTERN = re.compile(r"^\s*(\d+)\.\s+(.+?)\s*$")


def parse_position_entries(lines):
    entries = []

    for line_number, raw_line in enumerate(lines, start=1):
        entry = raw_line.strip()
        if not entry or entry.startswith("#"):
            continue

        parts = entry.split(":")
        if len(parts) != 2:
            raise ValueError(
                f"Line {line_number}: expected PositionID:MatchID, got {entry!r}"
            )

        position_id, match_id = (part.strip() for part in parts)
        if not POSITION_ID_PATTERN.fullmatch(position_id):
            raise ValueError(f"Line {line_number}: invalid PositionID {position_id!r}")
        if not POSITION_ID_PATTERN.fullmatch(match_id):
            raise ValueError(f"Line {line_number}: invalid MatchID {match_id!r}")

        entries.append((position_id, match_id))

    return entries


def build_commands(position_id, match_id, ply):
    commands = [
        "set cache 65536",
        f"set evaluation chequerplay evaluation plies {ply}",
        f"set evaluation cubedecision evaluation plies {ply}",
    ]
    commands.extend(
        f"set evaluation movefilter {filter_ply} 0 0 {MAX_MOVES} 0.160"
        for filter_ply in range(1, ply + 1)
    )
    commands.extend(
        [
            "new game",
            f"set board {position_id}",
            f"set matchid {match_id}",
            "hint",
            "exit",
        ]
    )
    return commands


def parse_hint_output(raw_output):
    lines = str(raw_output or "").splitlines()
    moves = []
    current_move = None

    for line in lines:
        equity_match = HINT_EQUITY_PATTERN.match(line)
        if equity_match:
            rank = int(equity_match.group(1))
            label_and_move = equity_match.group(2).strip()
            depth_match = re.search(r"\b(\d+)-ply\b", label_and_move, re.IGNORECASE)
            depth = int(depth_match.group(1)) if depth_match else None
            notation = (
                label_and_move[depth_match.end() :].strip()
                if depth_match
                else label_and_move
            )

            current_move = {
                "rank": rank,
                "depth": depth,
                "move": notation,
                "equity": float(equity_match.group(3)),
                "diff": (
                    float(equity_match.group(4))
                    if equity_match.group(4) is not None
                    else 0.0
                ),
                "chances_percent": None,
            }
            if len(moves) < MAX_MOVES:
                moves.append(current_move)
            continue

        chances_match = CHANCES_PATTERN.match(line)
        if chances_match and current_move is not None:
            chance_values = [float(value) for value in chances_match.groups()]
            current_move["chances_percent"] = {
                "win": chance_values[0],
                "win_gammon": chance_values[1],
                "win_backgammon": chance_values[2],
                "lose": chance_values[3],
                "lose_gammon": chance_values[4],
                "lose_backgammon": chance_values[5],
            }
            current_move = None
            continue

        cube_match = CUBE_DECISION_PATTERN.match(line)
        if cube_match and not equity_match:
            decision = cube_match.group(2).strip()
            if any(
                term in decision.lower()
                for term in ("double", "take", "pass", "no double")
            ):
                if len(moves) < MAX_MOVES:
                    moves.append(
                        {
                            "rank": int(cube_match.group(1)),
                            "depth": None,
                            "move": decision,
                            "equity": None,
                            "diff": None,
                            "chances_percent": None,
                        }
                    )

    return moves


def evaluate_position(gnubg, position_id, match_id, ply=4, timeout=300):
    commands = build_commands(position_id, match_id, ply)

    with tempfile.TemporaryDirectory(prefix="gnubg-eval-") as temp_dir:
        command_file = Path(temp_dir) / "commands.txt"
        command_file.write_text("\n".join(commands) + "\n", encoding="utf-8")

        try:
            process = subprocess.run(
                [gnubg, "-t", "-q", "-l", "en", "-c", str(command_file)],
                capture_output=True,
                text=True,
                timeout=timeout,
                check=False,
            )
        except FileNotFoundError as error:
            print(
                f"GNU Backgammon executable not found: {gnubg!r}. "
                "Pass its path with --gnubg."
                f"\nSkipping position {position_id}:{match_id}.",
                flush=True,
            )
            return None
        except subprocess.TimeoutExpired as error:
            print(
                f"GNU Backgammon timed out after {timeout} seconds while "
                f"evaluating {position_id}:{match_id}. "
                f"Skipping position {position_id}:{match_id}.",
                flush=True,
            )
            return None

    output = process.stdout
    if process.stderr:
        output = f"{output}\n{process.stderr}".strip()

    if process.returncode != 0:
        print(
            f"GNU Backgammon exited with status {process.returncode} while "
            f"evaluating {position_id}:{match_id}:\n{output}\n"
            f"Skipping position {position_id}:{match_id}.",
            flush=True,
        )
        return None

    if position_id not in output or match_id not in output:
        print(
            f"GNU Backgammon did not load {position_id}:{match_id}. "
            f"Command output:\n{output}\n"
            f"Skipping position {position_id}:{match_id}.",
            flush=True,
        )
        return None

    hint = parse_hint_output(output)
    return format_blunder(position_id, match_id, hint)


def format_sample_decimal(value):
    if value is None:
        return "+0.000"

    value = float(value)
    if abs(value) < 0.0005:
        value = 0.0
    return f"{value:+.3f}"


def format_chances(chances):
    if not chances:
        return ""

    values = [
        chances["win"],
        chances["win_gammon"],
        chances["win_backgammon"],
        chances["lose"],
        chances["lose_gammon"],
        chances["lose_backgammon"],
    ]
    return " ".join(f"{float(value):.1f}" for value in values[:3]) + " - " + " ".join(
        f"{float(value):.1f}" for value in values[3:]
    )


def format_blunder(position_id, match_id, hint):
    moves = []

    for move in hint[:MAX_MOVES]:
        diff = move.get("diff")
        lost_equity_value = abs(float(diff)) if diff is not None else 0.0
        if abs(lost_equity_value) < 0.0005:
            lost_equity_value = 0.0

        lost_equity = (
            "(0.000)"
            if lost_equity_value == 0.0
            else f"(-{lost_equity_value:.3f})"
        )
        moves.append(
            {
                "notation": move["move"],
                "chances": format_chances(move.get("chances_percent")),
                "equity": format_sample_decimal(move.get("equity")),
                "lostEquity": lost_equity,
                "lostEquityValue": round(lost_equity_value, 3),
            }
        )

    return {
        "positionID": position_id,
        "matchID": match_id,
        "level": 0,
        "timesAsked": 0,
        "totalLostEquity": 0,
        "moves": moves,
    }


def format_duration(seconds):
    seconds = max(0, int(seconds))
    hours, remainder = divmod(seconds, 3600)
    minutes, seconds = divmod(remainder, 60)

    if hours:
        return f"{hours}h {minutes}m {seconds}s"
    if minutes:
        return f"{minutes}m {seconds}s"
    return f"{seconds}s"


def format_progress(completed, total, elapsed_seconds, now=None):
    percent = (completed / total * 100) if total else 100.0
    remaining_positions = max(0, total - completed)
    average_seconds = elapsed_seconds / completed if completed else 0.0
    estimated_remaining = average_seconds * remaining_positions
    current_time = now or datetime.datetime.now().astimezone()
    estimated_finish = current_time + datetime.timedelta(seconds=estimated_remaining)
    return (
        f"Position {completed} of {total} ({percent:.1f}%). "
        f"Time remaining: {format_duration(estimated_remaining)}. "
        f"Expected finish: {estimated_finish.strftime('%Y-%m-%d %H:%M:%S %Z')}."
    )


def write_results(output_path, results):
    output_path.write_text(json.dumps(results, indent=2) + "\n", encoding="utf-8")


def main(argv=None):
    parser = argparse.ArgumentParser(
        description="Evaluate PositionID:MatchID entries with GNU Backgammon's CLI."
    )
    parser.add_argument("input", nargs="?", default=DEFAULT_INPUT)
    parser.add_argument("output", nargs="?", default=DEFAULT_OUTPUT)
    parser.add_argument("--gnubg", default=DEFAULT_GNUBG, help="GNU Backgammon executable")
    parser.add_argument("--ply", type=int, default=4, help="Evaluation depth (default: 4)")
    parser.add_argument(
        "--timeout",
        type=int,
        default=300,
        help="Maximum seconds per position (default: 300)",
    )
    args = parser.parse_args(argv)

    if args.ply < 1:
        parser.error("--ply must be at least 1")
    if args.timeout < 1:
        parser.error("--timeout must be at least 1")

    input_path = Path(args.input)
    output_path = Path(args.output)
    entries = parse_position_entries(
        input_path.read_text(encoding="utf-8").splitlines()
    )

    total_positions = len(entries)
    print(f"Found {total_positions} position(s) to evaluate.")

    results = []
    started_at = time.monotonic()
    for completed, (position_id, match_id) in enumerate(entries, start=1):
        try:
            result = evaluate_position(
                args.gnubg,
                position_id,
                match_id,
                ply=args.ply,
                timeout=args.timeout,
            )
        except RuntimeError as error:
            print(
                f"{error}\nSkipping position {position_id}:{match_id}.",
                flush=True,
            )
            result = None

        if result is not None:
            results.append(result)

        elapsed_seconds = time.monotonic() - started_at
        print(
            format_progress(completed, total_positions, elapsed_seconds),
            flush=True,
        )

        if completed % 10 == 0:
            write_results(output_path, results)
            print(
                f"Saved {len(results)} positions to {output_path} "
                f"after {completed} evaluations.",
                flush=True,
            )

    if total_positions == 0 or total_positions % 10 != 0:
        write_results(output_path, results)
    print(f"Done. Wrote {len(results)} positions to {output_path}.")


if __name__ == "__main__":
    main()
