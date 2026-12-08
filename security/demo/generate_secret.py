"""Crée un marqueur synthétique éphémère ; aucun token sérialisé dans Git."""
import argparse
from pathlib import Path

parser = argparse.ArgumentParser()
parser.add_argument("output", type=Path)
args = parser.parse_args()
args.output.mkdir(parents=True, exist_ok=True)
# Ce marqueur n'a jamais été émis par GitHub et ne donne accès à aucun service.
marker = "ghp_" + "a1B2c3D4e5F6g7H8i9J0" * 2
(args.output / "synthetic.txt").write_text('fixture_token = "' + marker + '"\n')
print("Fixture synthétique créée ; valeur volontairement non affichée.")
