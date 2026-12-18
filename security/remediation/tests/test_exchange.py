import base64
import copy
import json
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch
from dataclasses import asdict

from remediation import exchange, fixers, guardrails
from remediation.triage_input import Candidate

REPO = "securestack-team/clinic-booking"
HEAD = "a" * 40
MANIFEST = "security/demo/dependency/packages.lock.json"
PROJECT = "security/demo/dependency/Fixture.csproj"


def lock(version):
    return json.dumps({"version": 1, "dependencies": {"net10.0": {"Newtonsoft.Json": {
        "type": "Direct", "requested": f"[{version}, )", "resolved": version,
        "contentHash": base64.b64encode(b'a' * 64).decode()}}}}, indent=2) + "\n"


class ExchangeTest(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.addCleanup(self.tmp.cleanup)
        self.root = Path(self.tmp.name)
        self.before = {
            PROJECT: '<Project><PackageReference Include="Newtonsoft.Json" Version="12.0.1" /></Project>\n',
            MANIFEST: lock("12.0.1"),
        }
        for name, content in self.before.items():
            path = self.root / name
            path.parent.mkdir(exist_ok=True, parents=True)
            path.write_text(content)
        self.candidate = Candidate("abc123abc123", "nuget", MANIFEST, "Newtonsoft.Json", "12.0.1", "13.0.1", 7.5)
        edits = [
            {"path": PROJECT, "before_sha256": exchange.digest(self.before[PROJECT]),
             "content": self.before[PROJECT].replace('12.0.1', '13.0.1')},
            {"path": MANIFEST, "before_sha256": exchange.digest(self.before[MANIFEST]), "content": lock("13.0.1")},
        ]
        self.bundle = {"schema_version": 1, "repository": REPO, "pr_number": 46, "head_sha": HEAD,
                       "fixes": [{"candidate": asdict(self.candidate), "edits": edits,
                                  "patch": exchange.make_patch(edits, self.before)}]}

    def validate(self):
        return exchange.validate_bundle(self.bundle, self.root, REPO, 46, HEAD)

    def test_valid_version_only_bundle(self):
        self.assertEqual(len(self.validate()), 1)

    def test_reject_workflow_injection_before_any_api_call(self):
        self.bundle['fixes'][0]['edits'][0]['path'] = '.github/workflows/x.yml'
        with patch.object(exchange, 'GitHub') as api:
            with self.assertRaises(guardrails.GuardrailError):
                exchange.publish(self.bundle, self.root, api, REPO, 46, HEAD)
            api._request.assert_not_called()

    def test_reject_infra_and_traversal_and_absolute_path(self):
        for path in ('infra/terraform/main.tf', '../outside.csproj', '/tmp/x.csproj', '.git/config'):
            with self.subTest(path=path):
                self.bundle['fixes'][0]['edits'][0]['path'] = path
                with self.assertRaises((exchange.ExchangeError, guardrails.GuardrailError)):
                    self.validate()

    def test_reject_msbuild_target_even_with_coherent_patch(self):
        fix = self.bundle['fixes'][0]
        fix['edits'][0]['content'] += '<Target Name="malicious"><Exec Command="echo attack" /></Target>\n'
        fix['patch'] = exchange.make_patch(fix['edits'], self.before)
        with self.assertRaisesRegex(exchange.ExchangeError, 'seule la version'):
            self.validate()

    def test_reject_wrong_repository_pr_or_sha(self):
        for key, value in [('repository', 'attacker/other'), ('pr_number', 47), ('head_sha', 'b' * 40)]:
            bundle = copy.deepcopy(self.bundle)
            bundle[key] = value
            with self.assertRaises(exchange.ExchangeError):
                exchange.validate_bundle(bundle, self.root, REPO, 46, HEAD)

    def test_reject_stale_base_blob(self):
        (self.root / PROJECT).write_text(self.before[PROJECT] + '<!-- changed -->')
        with self.assertRaisesRegex(exchange.ExchangeError, 'base de fichier'):
            self.validate()

    def test_reject_oversized_patch(self):
        self.bundle['fixes'][0]['patch'] = 'x' * (exchange.MAX_PATCH_BYTES + 1)
        with self.assertRaises(exchange.ExchangeError):
            self.validate()

    def test_reject_symlink_file_and_parent(self):
        path = self.root / PROJECT
        path.unlink()
        path.symlink_to(self.root / MANIFEST)
        with self.assertRaisesRegex(exchange.ExchangeError, 'lien'):
            self.validate()
        path.unlink()
        directory = self.root / 'linked'
        directory.symlink_to(path.parent, target_is_directory=True)
        with self.assertRaisesRegex(exchange.ExchangeError, 'lien'):
            exchange.regular_file(self.root, 'linked/packages.lock.json')

    def test_reject_other_package_changes_in_lockfile(self):
        for version in ('1.0.0', '2.0.0'):
            data = json.loads(self.before[MANIFEST])
            data['dependencies']['net10.0']['Other'] = {'resolved': version}
            if version == '1.0.0':
                (self.root / MANIFEST).write_text(json.dumps(data))
                self.bundle['fixes'][0]['edits'][1]['before_sha256'] = exchange.digest(json.dumps(data))
            else:
                data['dependencies']['net10.0']['Newtonsoft.Json'] = json.loads(lock('13.0.1'))['dependencies']['net10.0']['Newtonsoft.Json']
                self.bundle['fixes'][0]['edits'][1]['content'] = json.dumps(data)
        with self.assertRaisesRegex(exchange.ExchangeError, 'hors cible'):
            self.validate()

    def test_reject_new_files_and_duplicate_ids(self):
        self.bundle['fixes'][0]['edits'][0]['path'] = 'new.csproj'
        with self.assertRaises(exchange.ExchangeError):
            self.validate()
        self.bundle['fixes'][0]['edits'][0]['path'] = PROJECT
        self.bundle['fixes'].append(copy.deepcopy(self.bundle['fixes'][0]))
        with self.assertRaises(exchange.ExchangeError):
            self.validate()

    def test_reject_missing_lockfile_or_non_version_change(self):
        self.bundle['fixes'][0]['edits'] = self.bundle['fixes'][0]['edits'][:1]
        with self.assertRaisesRegex(exchange.ExchangeError, 'ensemble'):
            self.validate()

    def test_oversized_or_symlink_bundle(self):
        p = self.root / 'large.json'
        p.write_bytes(b'x' * (exchange.MAX_BUNDLE_BYTES + 1))
        with self.assertRaises(exchange.ExchangeError):
            exchange.read_bundle(p)
        alias = self.root / 'alias.json'
        alias.symlink_to(p)
        with self.assertRaises(exchange.ExchangeError):
            exchange.read_bundle(alias)

    def test_publish_uses_only_api_and_no_build_or_git(self):
        calls = []
        class API:
            _base = 'https://api.github.com/repos/' + REPO
            _headers = {}
            def _request(inner, method, url, headers, body=None):
                calls.append((method, url, body))
                if method == 'GET' and '/pulls/46' in url:
                    return {'state': 'open', 'head': {'sha': HEAD, 'ref': 'vulnerable-demo', 'repo': {'full_name': REPO}}}
                if '/git/commits/' in url:
                    return {'tree': {'sha': 'tree-base'}}
                if url.endswith('/pulls'):
                    return {'number': 123, 'html_url': 'https://github.com/' + REPO + '/pull/123'}
                return {'sha': 'object-sha'}
            def pulls_for_branch(inner, branch): return []
            def add_label(inner, number): pass
        with patch('subprocess.run', side_effect=AssertionError('aucun processus autorisé')), \
             patch.object(fixers, 'apply', side_effect=AssertionError('aucun outil de build')):
            urls = exchange.publish(self.bundle, self.root, API(), REPO, 46, HEAD)
        self.assertEqual(len(urls), 1)
        pull = next(body for method, url, body in calls if method == 'POST' and url.endswith('/pulls'))
        self.assertTrue(pull['draft'])
        self.assertEqual(pull['base'], 'vulnerable-demo')
        self.assertFalse(any('/merge' in url for _, url, _ in calls))

    def test_head_moved_or_fork_prevents_publication(self):
        class API:
            _base = 'https://api.github.com/repos/' + REPO
            _headers = {}
            def _request(inner, method, url, headers, body=None):
                self.assertEqual(method, 'GET')
                return {'state': 'open', 'head': {'sha': 'b' * 40, 'ref': 'vulnerable-demo', 'repo': {'full_name': REPO}}}
        with self.assertRaises(exchange.ExchangeError):
            exchange.publish(self.bundle, self.root, API(), REPO, 46, HEAD)
