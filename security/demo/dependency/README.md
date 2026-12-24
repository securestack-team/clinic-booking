# Fixture isolée de remédiation — ne jamais merger dans main

Ce projet volontairement vulnérable est une entrée de scanner, pas une application.
Il nest référencé ni par la solution API ni par les images de production. Aucun
code du paquet nest exécuté. Le lockfile est produit par un vrai restore NuGet.

Objectif : Trivy → triage réel → remediation-propose → remediation-open-pr →
vraie PR corrective ciblant cette branche, nouveaux checks et revue humaine.
Aucun merge automatique. Ne pas publier cette fixture sur Azure. LAPI de main
reste inchangée. Cette branche complète la démo de Mohammed sans réécrire #46.
