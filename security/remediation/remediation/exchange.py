"""Frontière v1 : proposition sans credential, publication sans exécuter le projet.

Le consommateur reconstruit la modification de version autorisée depuis les fichiers
de base. Un patch produit par un job réussi reste une entrée non fiable.
"""
from __future__ import annotations

import argparse
import difflib
import hashlib
import json
import re
import stat
import tempfile
from dataclasses import asdict
from pathlib import Path, PurePosixPath

from . import fixers, guardrails, sandbox, versions
from .github import GitHub
from .gitops import Git
from .triage_input import Candidate, load_triage, select

MAX_BUNDLE_BYTES = 1_000_000
MAX_PATCH_BYTES = 200_000
MAX_FILE_BYTES = 100_000
SHA_RE = re.compile(r"^[0-9a-f]{40}$")
REPO_RE = re.compile(r"^[A-Za-z0-9_.-]+/[A-Za-z0-9_.-]+$")


class ExchangeError(ValueError):
    pass


def digest(text: str) -> str:
    return hashlib.sha256(text.encode()).hexdigest()


def regular_file(root: Path, relative: str) -> Path:
    clean = guardrails.safe_relative_path(relative)
    if guardrails.is_forbidden(clean):
        raise ExchangeError("chemin interdit")
    current = root.resolve()
    for part in PurePosixPath(clean).parts:
        current = current / part
        if current.is_symlink():
            raise ExchangeError("lien symbolique interdit")
    if not current.is_file() or not stat.S_ISREG(current.stat().st_mode):
        raise ExchangeError("fichier ordinaire existant requis")
    if current.stat().st_size > MAX_FILE_BYTES:
        raise ExchangeError("fichier trop volumineux")
    return current


def make_patch(edits: list[dict], before: dict[str, str]) -> str:
    return "".join("".join(difflib.unified_diff(
        before[e["path"]].splitlines(keepends=True), e["content"].splitlines(keepends=True),
        fromfile="a/" + e["path"], tofile="b/" + e["path"],
    )) for e in sorted(edits, key=lambda e: e["path"]))


def validate_lock(before: str, after: str, candidate: Candidate) -> None:
    """v1 conservatrice : seul le paquet ciblé change, graphe transitif inchangé."""
    old, new = json.loads(before), json.loads(after)
    if not isinstance(old, dict) or not isinstance(new, dict) or old.keys() != new.keys():
        raise ExchangeError("structure du lockfile modifiée")
    if any(old[k] != new[k] for k in old if k != "dependencies"):
        raise ExchangeError("métadonnées du lockfile modifiées")
    old_deps, new_deps = old.get("dependencies"), new.get("dependencies")
    if not isinstance(old_deps, dict) or not isinstance(new_deps, dict) or old_deps.keys() != new_deps.keys():
        raise ExchangeError("frameworks modifiés")
    changed = False
    for framework, entries in old_deps.items():
        updated = new_deps[framework]
        if not isinstance(entries, dict) or not isinstance(updated, dict) or entries.keys() != updated.keys():
            raise ExchangeError("graphe des paquets modifié : revue manuelle requise")
        for package, entry in entries.items():
            replacement = updated[package]
            if package.lower() != candidate.package.lower():
                if entry != replacement:
                    raise ExchangeError("paquet hors cible modifié")
                continue
            if not isinstance(entry, dict) or not isinstance(replacement, dict) or entry.keys() != replacement.keys():
                raise ExchangeError("structure du paquet modifiée")
            if any(entry[k] != replacement[k] for k in entry if k not in {"resolved", "requested", "contentHash"}):
                raise ExchangeError("dépendances du paquet modifiées")
            if entry.get("resolved") != candidate.installed_version or replacement.get("resolved") != candidate.target_version:
                raise ExchangeError("version de lockfile incohérente")
            if "requested" in replacement and replacement["requested"] != f"[{candidate.target_version}, )":
                raise ExchangeError("contrainte NuGet inattendue")
            if not re.fullmatch(r"[A-Za-z0-9+/]{86}==", replacement.get("contentHash", "")):
                raise ExchangeError("empreinte NuGet invalide")
            changed = True
    if not changed:
        raise ExchangeError("paquet absent du lockfile")


def validate_bundle(bundle: dict, root: Path, repository: str, pr_number: int, head_sha: str) -> list[dict]:
    if not REPO_RE.fullmatch(repository) or not SHA_RE.fullmatch(head_sha) or type(pr_number) is not int or pr_number < 1:
        raise ExchangeError("contexte de publication invalide")
    expected = {"schema_version", "repository", "pr_number", "head_sha", "fixes"}
    if not isinstance(bundle, dict) or set(bundle) != expected or bundle["schema_version"] != 1:
        raise ExchangeError("schéma de proposition invalide")
    if (bundle["repository"], bundle["pr_number"], bundle["head_sha"]) != (repository, pr_number, head_sha):
        raise ExchangeError("proposition provenant d'un autre dépôt, PR ou commit")
    fixes = bundle["fixes"]
    if not isinstance(fixes, list) or len(fixes) > guardrails.DEFAULT_MAX_PRS:
        raise ExchangeError("nombre de correctifs invalide")
    seen = set()
    for fix in fixes:
        if not isinstance(fix, dict) or set(fix) != {"candidate", "edits", "patch"}:
            raise ExchangeError("correctif mal formé")
        try:
            candidate = Candidate(**fix["candidate"])
        except (TypeError, ValueError):
            raise ExchangeError("métadonnées de paquet invalides") from None
        if candidate.ecosystem != "nuget" or not guardrails.FINDING_ID_RE.fullmatch(candidate.id) or candidate.id in seen:
            raise ExchangeError("identifiant ou écosystème refusé")
        seen.add(candidate.id)
        if not guardrails.valid_package_name("nuget", candidate.package):
            raise ExchangeError("nom de paquet refusé")
        if versions.pick_fixed_version(candidate.installed_version, candidate.target_version) != candidate.target_version:
            raise ExchangeError("mise à jour de version invalide")
        manifest = guardrails.safe_relative_path(candidate.manifest)
        regular_file(root, manifest)
        if PurePosixPath(manifest).name != "packages.lock.json":
            raise ExchangeError("v1 limitée aux projets NuGet avec lockfile")
        edits = fix["edits"]
        if not isinstance(edits, list) or not edits or len(edits) > guardrails.MAX_FILES_PER_FIX:
            raise ExchangeError("nombre de fichiers invalide")
        before, paths, manifest_change = {}, set(), False
        for edit in edits:
            if not isinstance(edit, dict) or set(edit) != {"path", "before_sha256", "content"}:
                raise ExchangeError("édition mal formée")
            relative, content = edit["path"], edit["content"]
            guardrails.check_changed_files([relative])
            if relative in paths or not isinstance(content, str) or len(content.encode()) > MAX_FILE_BYTES:
                raise ExchangeError("édition dupliquée ou trop volumineuse")
            paths.add(relative)
            path = regular_file(root, relative)
            before[relative] = path.read_text(encoding="utf-8")
            if digest(before[relative]) != edit["before_sha256"] or before[relative] == content:
                raise ExchangeError("base de fichier incohérente ou absence de changement")
            if relative == manifest:
                validate_lock(before[relative], content, candidate)
            elif path.suffix in {".csproj", ".props"} and path.parent == regular_file(root, manifest).parent:
                expected_text, changed, _, _ = fixers.bump_msbuild(before[relative], candidate.package, candidate.target_version)
                if not changed or expected_text != content:
                    raise ExchangeError("seule la version du paquet ciblé peut changer dans MSBuild")
                manifest_change = True
            else:
                raise ExchangeError("fichier hors périmètre du paquet")
        if not manifest_change or manifest not in paths:
            raise ExchangeError("manifest et lockfile doivent être corrigés ensemble")
        patch = fix["patch"]
        if not isinstance(patch, str) or len(patch.encode()) > MAX_PATCH_BYTES or patch != make_patch(edits, before):
            raise ExchangeError("patch incohérent ou trop volumineux")
    return fixes


def read_bundle(path: Path) -> dict:
    if path.is_symlink() or path.stat().st_size > MAX_BUNDLE_BYTES:
        raise ExchangeError("artefact trop volumineux ou lien")
    return json.loads(path.read_text(encoding="utf-8"))


def propose(triage: Path, root: Path, repository: str, pr_number: int, head_sha: str, output: Path, run_tool=None) -> dict:
    git = Git(root)
    if git.run("rev-parse", "HEAD").strip() != head_sha:
        raise ExchangeError("checkout différent du head attendu")
    candidates, _ = select(load_triage(triage))
    bundle = {"schema_version": 1, "repository": repository, "pr_number": pr_number, "head_sha": head_sha, "fixes": []}
    for candidate in candidates[:guardrails.DEFAULT_MAX_PRS]:
        if candidate.ecosystem != "nuget" or PurePosixPath(candidate.manifest).name != "packages.lock.json":
            continue
        with tempfile.TemporaryDirectory(prefix="remediation-propose-") as tmp:
            work = Path(tmp) / "source"
            try:
                git.run("worktree", "add", "--detach", str(work), head_sha)
                fixers.apply(work, fixers.plan(work, candidate), run_tool or sandbox.run_tool)
                paths = git.changed_files(work)
                guardrails.check_changed_files(paths)
                edits, before = [], {}
                for relative in sorted(paths):
                    original = regular_file(root, relative).read_text()
                    before[relative] = original
                    edits.append({"path": relative, "before_sha256": digest(original), "content": regular_file(work, relative).read_text()})
                fix = {"candidate": asdict(candidate), "edits": edits, "patch": make_patch(edits, before)}
                single = {**bundle, "fixes": [fix]}
                validate_bundle(single, root, repository, pr_number, head_sha)
                bundle["fixes"].append(fix)
            finally:
                git.run("worktree", "remove", "--force", str(work))
    output.mkdir(parents=True, exist_ok=True)
    (output / "proposal.json").write_text(json.dumps(bundle, ensure_ascii=False, indent=2) + "\n")
    for fix in bundle["fixes"]:
        (output / (fix["candidate"]["id"] + ".patch")).write_text(fix["patch"])
    return bundle


def publish(bundle: dict, root: Path, api: GitHub, repository: str, pr_number: int, head_sha: str) -> list[str]:
    # Aucune commande Git, aucun import de code PR, aucun restore/build dans cette fonction.
    fixes = validate_bundle(bundle, root, repository, pr_number, head_sha)
    base_url = api._base
    request = lambda method, endpoint, body=None: api._request(method, base_url + endpoint, api._headers, body)

    def current_pull():
        pull = request("GET", f"/pulls/{pr_number}")
        if pull["state"] != "open" or pull["head"]["sha"] != head_sha or pull["head"]["repo"]["full_name"] != repository:
            raise ExchangeError("PR fermée, fork ou head modifié")
        branch = pull["head"]["ref"]
        if not guardrails.BRANCH_RE.fullmatch(branch) or branch.startswith("autofix/"):
            raise ExchangeError("branche cible interdite")
        return branch

    base = current_pull()
    urls = []
    for fix in fixes:
        candidate = Candidate(**fix["candidate"])
        branch = "autofix/" + candidate.id
        if api.pulls_for_branch(branch):
            continue
        tree_sha = request("GET", "/git/commits/" + head_sha)["tree"]["sha"]
        entries = []
        for edit in fix["edits"]:
            blob = request("POST", "/git/blobs", {"content": edit["content"], "encoding": "utf-8"})
            entries.append({"path": edit["path"], "mode": "100644", "type": "blob", "sha": blob["sha"]})
        tree = request("POST", "/git/trees", {"base_tree": tree_sha, "tree": entries})
        commit = request("POST", "/git/commits", {"message": f"fix: update {candidate.package} to {candidate.target_version}", "tree": tree["sha"], "parents": [head_sha]})
        if current_pull() != base:
            raise ExchangeError("branche cible modifiée")
        request("POST", "/git/refs", {"ref": "refs/heads/" + branch, "sha": commit["sha"]})
        pull = request("POST", "/pulls", {"title": f"fix: update {candidate.package} to {candidate.target_version}", "head": branch, "base": base, "draft": True,
            "body": f"Correctif déterministe de {candidate.package}, généré depuis le triage de #{pr_number}.\n\nProposition isolée puis publication sans exécution du code de PR. Version {candidate.installed_version} → {candidate.target_version}.\n\nRevue humaine et nouveaux scans obligatoires. Aucun merge automatique. Cette PR cible la branche analysée, jamais main par substitution."})
        api.add_label(pull["number"])
        urls.append(pull["html_url"])
    return urls


def main(argv=None):
    import os
    parser = argparse.ArgumentParser()
    parser.add_argument("mode", choices=["propose", "publish"])
    parser.add_argument("--repo-root", type=Path, required=True)
    parser.add_argument("--repository", required=True)
    parser.add_argument("--pr-number", type=int, required=True)
    parser.add_argument("--head-sha", required=True)
    parser.add_argument("--triage", type=Path)
    parser.add_argument("--output", type=Path, default=Path("proposal"))
    parser.add_argument("--bundle", type=Path)
    args = parser.parse_args(argv)
    try:
        if args.mode == "propose":
            result = propose(args.triage, args.repo_root, args.repository, args.pr_number, args.head_sha, args.output)
            print(f"[remediation] {len(result['fixes'])} proposition(s) validée(s), aucun accès publication")
        else:
            token = os.environ.get("AUTOFIX_TOKEN") or os.environ.get("GITHUB_TOKEN")
            if not token:
                raise ExchangeError("identité de publication absente")
            urls = publish(read_bundle(args.bundle), args.repo_root, GitHub(args.repository, token), args.repository, args.pr_number, args.head_sha)
            print("\n".join(urls) or "[remediation] aucun nouveau correctif à publier")
    except (ExchangeError, guardrails.GuardrailError, fixers.CannotFix, ValueError, OSError) as error:
        print(f"[remediation] refus : {type(error).__name__}")
        return 2
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
