import sys
import io
import json
import tempfile
import unittest
import datetime
from pathlib import Path
from types import SimpleNamespace
from unittest.mock import patch


sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

import batch_eval


class ParsePositionEntriesTests(unittest.TestCase):
    def test_skips_blank_and_comment_lines(self):
        entries = batch_eval.parse_position_entries(
            [
                "# Positions exported from GNU Backgammon",
                "",
                "4HPwATDgc/ABMA:cAmrAAAAAAAE",
            ]
        )

        self.assertEqual(entries, [("4HPwATDgc/ABMA", "cAmrAAAAAAAE")])

    def test_rejects_input_that_could_inject_cli_commands(self):
        with self.assertRaisesRegex(ValueError, "invalid PositionID"):
            batch_eval.parse_position_entries(
                ["position\nexit:match"]
            )

    def test_allows_whitespace_around_ids(self):
        entries = batch_eval.parse_position_entries(
            [" 4HPwATDgc/ABMA : cAmrAAAAAAAE "]
        )

        self.assertEqual(entries, [("4HPwATDgc/ABMA", "cAmrAAAAAAAE")])


class BuildCommandsTests(unittest.TestCase):
    def test_configures_requested_ply_before_loading_position(self):
        commands = batch_eval.build_commands("position", "match", 4)

        self.assertIn("set evaluation chequerplay evaluation plies 4", commands)
        self.assertIn("set evaluation cubedecision evaluation plies 4", commands)
        self.assertIn("set evaluation movefilter 4 0 0 5 0.160", commands)
        self.assertLess(commands.index("new game"), commands.index("set board position"))
        self.assertEqual(commands[-2:], ["hint", "exit"])


class ParseHintOutputTests(unittest.TestCase):
    def test_parses_cli_move_equity_and_probabilities(self):
        raw = """\
    1. Cubeful 4-ply    8/5 6/5                  Eq.: +0.084
        52.6  14.8   0.8 -  47.4  12.9   0.7
        4-ply cubeful prune [world class]
    2. Cubeful 4-ply    13/7 6/4                 Eq.: +0.080 (-0.004)
        52.1  14.2   0.8 -  47.9  13.0   0.7
"""

        parsed = batch_eval.parse_hint_output(raw)

        self.assertEqual(len(parsed), 2)
        self.assertEqual(parsed[0]["move"], "8/5 6/5")
        self.assertEqual(parsed[0]["depth"], 4)
        self.assertEqual(parsed[0]["equity"], 0.084)
        self.assertEqual(parsed[0]["diff"], 0.0)
        self.assertEqual(parsed[0]["chances_percent"]["win"], 52.6)
        self.assertEqual(parsed[1]["diff"], -0.004)

    def test_preserves_ranked_cube_decisions(self):
        self.assertEqual(
            batch_eval.parse_hint_output("    1. Double, take\n"),
            [
                {
                    "rank": 1,
                    "depth": None,
                    "move": "Double, take",
                    "equity": None,
                    "diff": None,
                    "chances_percent": None,
                }
            ],
        )

    def test_limits_hint_output_to_five_moves(self):
        raw = "\n".join(
            f"    {rank}. Cubeful 4-ply 8/{rank} 7/{rank} Eq.: +0.{rank:03d}"
            for rank in range(1, 7)
        )

        parsed = batch_eval.parse_hint_output(raw)

        self.assertEqual(len(parsed), 5)
        self.assertEqual([move["rank"] for move in parsed], [1, 2, 3, 4, 5])


class EvaluatePositionTests(unittest.TestCase):
    def test_formats_equity_with_explicit_sign(self):
        self.assertEqual(batch_eval.format_sample_decimal(0.084), "+0.084")
        self.assertEqual(batch_eval.format_sample_decimal(-0.004), "-0.004")
        self.assertEqual(batch_eval.format_sample_decimal(0.0), "+0.000")
        self.assertEqual(batch_eval.format_sample_decimal(None), "+0.000")

    def test_format_blunder_limits_moves_to_five(self):
        hint = [
            {
                "rank": rank,
                "depth": 4,
                "move": f"8/{rank}",
                "equity": 0.1,
                "diff": 0.0,
                "chances_percent": None,
            }
            for rank in range(1, 7)
        ]

        blunder = batch_eval.format_blunder("position", "match", hint)

        self.assertEqual(len(blunder["moves"]), 5)

    def test_invokes_text_cli_and_returns_sample_blunder_format(self):
        output = """\
GNU Backgammon Position ID: 4HPwATDgc/ABMA
Match ID: cAmrAAAAAAAE
    1. Cubeful 4-ply 8/5 6/5 Eq.: +0.084
        52.6 14.8 0.8 - 47.4 12.9 0.7
"""
        with patch(
            "batch_eval.subprocess.run",
            return_value=SimpleNamespace(returncode=0, stdout=output, stderr=""),
        ) as run:
            result = batch_eval.evaluate_position(
                "gnubg", "4HPwATDgc/ABMA", "cAmrAAAAAAAE", ply=4
            )

        command = run.call_args.args[0]
        self.assertEqual(command[:5], ["gnubg", "-t", "-q", "-l", "en"])
        self.assertEqual(command[5], "-c")
        self.assertEqual(set(result), {
            "positionID",
            "matchID",
            "level",
            "timesAsked",
            "totalLostEquity",
            "moves",
        })
        self.assertEqual(result["positionID"], "4HPwATDgc/ABMA")
        self.assertEqual(result["matchID"], "cAmrAAAAAAAE")
        self.assertEqual(result["moves"][0]["notation"], "8/5 6/5")
        self.assertEqual(
            result["moves"][0]["chances"],
            "52.6 14.8 0.8 - 47.4 12.9 0.7",
        )
        self.assertEqual(result["moves"][0]["equity"], "+0.084")
        self.assertEqual(result["moves"][0]["lostEquity"], "(0.000)")
        self.assertEqual(result["moves"][0]["lostEquityValue"], 0.0)

    def test_reports_when_position_was_not_loaded(self):
        with patch(
            "batch_eval.subprocess.run",
            return_value=SimpleNamespace(returncode=0, stdout="failed", stderr=""),
        ), patch("sys.stdout", new_callable=io.StringIO) as stdout:
            result = batch_eval.evaluate_position(
                "gnubg", "position", "match", ply=1
            )

        self.assertIsNone(result)
        self.assertIn("did not load", stdout.getvalue())
        self.assertIn("Skipping position position:match", stdout.getvalue())


class ProgressTests(unittest.TestCase):
    def test_formats_duration(self):
        self.assertEqual(batch_eval.format_duration(0), "0s")
        self.assertEqual(batch_eval.format_duration(65), "1m 5s")
        self.assertEqual(batch_eval.format_duration(3661), "1h 1m 1s")

    def test_formats_position_percent_and_remaining_time(self):
        message = batch_eval.format_progress(
            2,
            4,
            20,
            now=datetime.datetime(
                2026,
                12,
                7,
                8,
                30,
                0,
                tzinfo=datetime.timezone(datetime.timedelta(hours=7)),
            ),
        )

        self.assertEqual(
            message,
            "Position 2 of 4 (50.0%). "
            "Time remaining: 20s. "
            "Expected finish: 2026-12-07 08:30:20 UTC+07:00.",
        )

    def test_main_counts_positions_and_reports_after_each_evaluation(self):
        with tempfile.TemporaryDirectory() as temp_dir:
            input_path = Path(temp_dir) / "positions.txt"
            output_path = Path(temp_dir) / "results.json"
            input_path.write_text(
                "4HPwATDgc/ABMA:cAmrAAAAAAAE\n"
                "position2:match2\n",
                encoding="utf-8",
            )

            result = {
                "positionID": "position",
                "matchID": "match",
                "level": 0,
                "timesAsked": 0,
                "totalLostEquity": 0,
                "moves": [],
            }
            with patch(
                "batch_eval.evaluate_position",
                side_effect=[result, result],
            ), patch(
                "batch_eval.time.monotonic",
                side_effect=[100.0, 110.0, 120.0],
            ), patch("sys.stdout", new_callable=io.StringIO) as stdout:
                batch_eval.main(
                    [str(input_path), str(output_path)]
                )

        output = stdout.getvalue()
        self.assertIn("Found 2 position(s) to evaluate.", output)
        self.assertIn("Position 1 of 2 (50.0%).", output)
        self.assertIn("Time remaining:", output)
        self.assertIn("Expected finish:", output)
        self.assertIn("Position 2 of 2 (100.0%).", output)
        self.assertNotIn("Evaluated position", output)
        self.assertNotIn("complete", output)

    def test_main_skips_failed_position_and_continues(self):
        with tempfile.TemporaryDirectory() as temp_dir:
            input_path = Path(temp_dir) / "positions.txt"
            output_path = Path(temp_dir) / "results.json"
            input_path.write_text(
                "bad:match1\ngood:match2\n",
                encoding="utf-8",
            )
            result = {
                "positionID": "good",
                "matchID": "match2",
                "level": 0,
                "timesAsked": 0,
                "totalLostEquity": 0,
                "moves": [],
            }
            with patch(
                "batch_eval.evaluate_position",
                side_effect=[RuntimeError("GNU Backgammon did not load bad:match1"), result],
            ), patch("sys.stdout", new_callable=io.StringIO) as stdout:
                batch_eval.main([str(input_path), str(output_path)])

            output = stdout.getvalue()
            saved = json.loads(output_path.read_text(encoding="utf-8"))

        self.assertIn("Skipping position bad:match1", output)
        self.assertIn("Position 1 of 2 (50.0%).", output)
        self.assertIn("Position 2 of 2 (100.0%).", output)
        self.assertIn("Wrote 1 positions", output)
        self.assertEqual(saved, [result])

    def test_main_saves_and_logs_every_ten_evaluations(self):
        with tempfile.TemporaryDirectory() as temp_dir:
            input_path = Path(temp_dir) / "positions.txt"
            output_path = Path(temp_dir) / "results.json"
            input_path.write_text(
                "".join(f"position{index}:match{index}\n" for index in range(1, 21)),
                encoding="utf-8",
            )
            result = {
                "positionID": "position",
                "matchID": "match",
                "level": 0,
                "timesAsked": 0,
                "totalLostEquity": 0,
                "moves": [],
            }
            with patch(
                "batch_eval.evaluate_position",
                return_value=result,
            ), patch(
                "batch_eval.write_results",
                wraps=batch_eval.write_results,
            ) as write_results, patch(
                "sys.stdout",
                new_callable=io.StringIO,
            ) as stdout:
                batch_eval.main([str(input_path), str(output_path)])

            saved = json.loads(output_path.read_text(encoding="utf-8"))

        self.assertEqual(write_results.call_count, 2)
        self.assertIn("Saved 10 positions", stdout.getvalue())
        self.assertIn("after 10 evaluations", stdout.getvalue())
        self.assertIn("Saved 20 positions", stdout.getvalue())
        self.assertIn("after 20 evaluations", stdout.getvalue())
        self.assertEqual(len(saved), 20)


if __name__ == "__main__":
    unittest.main()
