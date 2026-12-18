"""Résume un rapport JSON d'OWASP ZAP et échoue s'il contient une alerte High.

Usage : python zap_summary.py <rapport.json> <titre>
Écrit un tableau Markdown dans $GITHUB_STEP_SUMMARY (s'il existe) et sur la sortie standard.
Code de sortie 1 si au moins une alerte de risque High (riskcode 3) est trouvée.
"""
import json
import os
import sys

RISKS = {"3": "🔴 High", "2": "🟠 Medium", "1": "🟡 Low", "0": "ℹ️ Info"}


def main() -> int:
    path, title = sys.argv[1], sys.argv[2]
    with open(path, encoding="utf-8") as f:
        report = json.load(f)

    alerts = [a for site in report.get("site", []) for a in site.get("alerts", [])]
    alerts.sort(key=lambda a: a.get("riskcode", "0"), reverse=True)

    lines = [f"## {title}", ""]
    if not alerts:
        lines.append("Aucune alerte.")
    else:
        lines += ["| Risque | Alerte | CWE | Occurrences |", "|---|---|---|---|"]
        for a in alerts:
            risk = RISKS.get(a.get("riskcode", "0"), a.get("riskdesc", "?"))
            name = a.get("alert", a.get("name", "?")).replace("|", "\\|")
            lines.append(f"| {risk} | {name} | {a.get('cweid', '-')} | {a.get('count', len(a.get('instances', [])))} |")

    high = [a for a in alerts if a.get("riskcode") == "3"]
    lines += ["", f"**{len(high)} alerte(s) High** : " + ("échec de la quality gate." if high else "quality gate OK.")]
    text = "\n".join(lines) + "\n"

    print(text)
    summary = os.environ.get("GITHUB_STEP_SUMMARY")
    if summary:
        with open(summary, "a", encoding="utf-8") as f:
            f.write(text)
    return 1 if high else 0


if __name__ == "__main__":
    sys.exit(main())
