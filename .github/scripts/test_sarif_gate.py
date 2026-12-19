"""Tests de la quality gate SARIF : python3 -m unittest discover -s .github/scripts"""

import contextlib
import io
import json
import tempfile
import unittest
from pathlib import Path

import sarif_gate


def report(*results, rule_level=None):
    rule = {"id": "R1"}
    if rule_level:
        rule["defaultConfiguration"] = {"level": rule_level}
    return {"runs": [{"tool": {"driver": {"name": "t", "rules": [rule]}},
                      "results": [{"ruleId": "R1", **result} for result in results]}]}


class SarifGateTest(unittest.TestCase):
    def run_gate(self, content, threshold="error"):
        with tempfile.TemporaryDirectory() as tmp, contextlib.redirect_stdout(io.StringIO()):
            path = Path(tmp) / "r.sarif"
            if content is not None:
                path.write_text(content if isinstance(content, str) else json.dumps(content), encoding="utf-8")
            return sarif_gate.main([str(path), threshold])

    def test_rapport_sans_finding(self):
        self.assertEqual(self.run_gate(report()), 0)

    def test_seuil(self):
        self.assertEqual(self.run_gate(report({"level": "error"})), 1)
        self.assertEqual(self.run_gate(report({"level": "warning"})), 0)
        self.assertEqual(self.run_gate(report({"level": "warning"}), "warning"), 1)

    def test_niveau_herite_de_la_regle(self):
        self.assertEqual(self.run_gate(report({}, rule_level="error")), 1)
        self.assertEqual(self.run_gate(report({}, rule_level="note")), 0)

    def test_suppression_justifiee_ignoree(self):
        self.assertEqual(self.run_gate(report({"level": "error", "suppressions": [{"kind": "inSource"}]})), 0)

    def test_rapport_inexploitable_bloque(self):
        for content in (None, "", "[]", "{}", {"runs": []}):
            with self.subTest(content=content):
                self.assertEqual(self.run_gate(content), 1)


if __name__ == "__main__":
    unittest.main()
