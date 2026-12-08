"""Régressions de l'audit final : aucune requête réseau réelle ni credential réel."""

import contextlib
import io
import json
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch

from triage import cli, llm, net
from triage.dedupe import deduplicate
from triage.sarif import load_reports, parse_sarif
from .helpers import fake_secrets, make_finding
from .test_llm import CONFIG, answer, assessment


class FinalValidationTest(unittest.TestCase):
    def test_metadata_secrets_absent_from_http_and_reports(self):
        secret = fake_secrets()["github"]
        sarif = {"version": "2.1.0", "runs": [{
            "tool": {"driver": {"name": "scanner-" + secret}},
            "results": [{"ruleId": "rule-" + secret, "message": {"text": "test"},
                         "locations": [{"physicalLocation": {
                             "artifactLocation": {"uri": "api/" + secret + ".cs"},
                             "region": {"startLine": 1}}}]}]}]}
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            (root / "input").mkdir()
            (root / "input/report.sarif").write_text(json.dumps(sarif))
            sent = []

            def request(method, url, headers, body, timeout):
                sent.append(json.dumps(body))
                items = json.loads(body["contents"][0]["parts"][0]["text"].split("\n", 1)[1])["findings"]
                text = answer(*(assessment(item["id"]) for item in items))
                return {"candidates": [{"content": {"parts": [{"text": text}]}}]}

            with patch("triage.llm.request_json", request), contextlib.redirect_stdout(io.StringIO()):
                code = cli.main(["--input", str(root / "input"), "--output", str(root / "out")],
                                env={"GEMINI_API_KEY": "synthetic-test-key"})
            self.assertEqual(code, 0)
            self.assertTrue(sent)
            outputs = "".join(p.read_text() for p in (root / "out").iterdir())
            self.assertNotIn(secret, "".join(sent) + outputs)
            self.assertIn("MASQUÉ", outputs)

    def test_secret_rule_and_package_metadata_are_masked(self):
        secret = fake_secrets()["github"]
        for tool, rule, message in [
            ("gitleaks", secret, "test"),
            ("Trivy", "CVE-2024-21907", "Package: " + secret + "\nInstalled Version: 12.0.1\nFixed Version: 13.0.1"),
        ]:
            data = {"runs": [{"tool": {"driver": {"name": tool}},
                              "results": [{"ruleId": rule, "message": {"text": message}}]}]}
            self.assertNotIn(secret, repr(parse_sarif(data)))

    def test_invalid_sarif_warning_does_not_leak_filename(self):
        secret = fake_secrets()["github"]
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            (root / (secret + ".sarif")).write_text("invalid")
            findings, warnings = load_reports(root)
        self.assertFalse(findings)
        self.assertTrue(warnings)
        self.assertNotIn(secret, "".join(warnings))

    def test_deep_llm_json_falls_back_after_two_attempts(self):
        finding = make_finding()
        with patch("triage.llm.call_gemini", return_value="[" * 2000 + "]" * 2000) as call:
            status = llm.triage([finding], CONFIG, sleep=lambda _: None)
        self.assertEqual(call.call_count, 2)
        self.assertFalse(status["used"])
        self.assertFalse(finding.llm_triaged)
        self.assertEqual(finding.severity, "high")

    def test_timeout_transport_retries_then_falls_back(self):
        finding = make_finding()
        with patch.object(net._OPENER, "open", side_effect=TimeoutError("private details")) as call:
            status = llm.triage([finding], CONFIG, sleep=lambda _: None)
        self.assertEqual(call.call_count, 2)
        self.assertFalse(status["used"])
        self.assertIn("TimeoutError", status["error"])
        self.assertNotIn("private details", status["error"])

    def test_deep_http_json_is_converted_to_safe_error(self):
        with patch.object(net._OPENER, "open", side_effect=RecursionError("private details")):
            with self.assertRaises(net.HttpError) as caught:
                net.request_json("POST", "https://example.invalid", {})
        self.assertNotIn("private details", str(caught.exception))

    def test_nonfinite_probabilities_never_reach_scoring(self):
        for invalid in (float("nan"), float("inf"), -float("inf")):
            self.assertEqual(llm.parse_response(answer(assessment("a", fp=invalid)), {"a"}), {})

    def test_unreadable_reports_do_not_produce_green_comment(self):
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            (root / "broken.sarif").write_text("[]")
            with contextlib.redirect_stdout(io.StringIO()):
                code = cli.main(["--input", str(root), "--output", str(root / "out"), "--llm", "none"], env={})
            markdown = (root / "out/triage.md").read_text()
            self.assertEqual(code, 0)
            self.assertIn("Analyse incomplète", markdown)
            self.assertNotIn("✅ **Aucun finding**", markdown)

    def test_multiscanner_sql_dedup_does_not_merge_different_lines(self):
        results = []
        for tool, line in (("CodeQL", 42), ("Semgrep", 42), ("Semgrep", 44)):
            results.extend(parse_sarif({"runs": [{"tool": {"driver": {"name": tool, "rules": [
                {"id": "sql", "properties": {"tags": ["CWE-89"]}}]}}, "results": [
                    {"ruleId": "sql", "message": {"text": "synthetic SQL finding"}, "locations": [
                        {"physicalLocation": {"artifactLocation": {"uri": "api/A.cs"},
                                              "region": {"startLine": line}}}]}]}]}))
        findings = deduplicate(results)
        self.assertEqual(len(findings), 2)
        self.assertEqual(findings[0].tools, ["CodeQL", "Semgrep"])
        self.assertEqual(findings[0].occurrences, 2)
