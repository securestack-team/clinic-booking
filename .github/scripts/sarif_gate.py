"""Quality gate commune : échoue si un rapport SARIF contient un finding bloquant.

Usage : python3 .github/scripts/sarif_gate.py <rapport.sarif> <error|warning>

Les findings supprimés avec justification dans le code (ex. checkov:skip) sont ignorés.
Un rapport absent, illisible ou sans analyse fait échouer la gate : pas de faux vert.
"""

import json
import sys
from pathlib import Path

LEVELS = {"none": 0, "note": 1, "warning": 2, "error": 3}


def blocking_findings(sarif: dict, threshold: str) -> list[str]:
    if not sarif["runs"]:
        raise ValueError("aucune analyse dans le rapport")
    found = []
    for run in sarif["runs"]:
        rules = {rule["id"]: rule for rule in run["tool"]["driver"].get("rules", [])}
        for result in run.get("results", []):
            if result.get("suppressions"):
                continue
            rule_id = result.get("ruleId", "?")
            default = rules.get(rule_id, {}).get("defaultConfiguration", {}).get("level", "warning")
            # Niveau inconnu : traité comme bloquant.
            if LEVELS.get(result.get("level", default), 3) < LEVELS[threshold]:
                continue
            place = (result.get("locations") or [{}])[0].get("physicalLocation", {})
            path = place.get("artifactLocation", {}).get("uri", "?")
            line = place.get("region", {}).get("startLine", "?")
            found.append(f"{rule_id} ({path}:{line})")
    return found


def main(argv: list[str]) -> int:
    if len(argv) != 2 or argv[1] not in LEVELS:
        print("::error::Usage : sarif_gate.py <rapport.sarif> <error|warning>")
        return 2
    try:
        found = blocking_findings(json.loads(Path(argv[0]).read_text(encoding="utf-8")), argv[1])
    except (OSError, ValueError, KeyError, TypeError, AttributeError) as exc:
        print(f"::error::Rapport SARIF inexploitable ({type(exc).__name__})")
        return 1
    for item in found:
        print(f"Bloquant : {item}")
    if found:
        print(f"::error::Quality gate : {len(found)} finding(s) de niveau {argv[1]} ou plus")
        return 1
    print(f"Quality gate réussie : aucun finding de niveau {argv[1]} ou plus.")
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
