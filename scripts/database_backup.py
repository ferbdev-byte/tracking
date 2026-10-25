"""Explicit operator tool: backup production or restore only to an empty local test DB.
Credentials come from environment, never command arguments, files in Git or console output.
"""
import argparse
import hashlib
import json
import os
from pathlib import Path
import shutil
import subprocess
from urllib.parse import unquote, urlparse

REPO = Path(__file__).resolve().parents[1]

def connection_env(url, local=False):
    parsed = urlparse(url)
    if parsed.scheme not in ('postgres', 'postgresql') or not parsed.hostname or not parsed.username:
        raise ValueError('Invalid database connection')
    database = unquote(parsed.path.lstrip('/'))
    if local and (parsed.hostname not in ('127.0.0.1', 'localhost', '::1') or not database.startswith('fieldpulse_restore_test_')):
        raise ValueError('Restore requires a localhost fieldpulse_restore_test_* database')
    env = {key: os.environ[key] for key in ('PATH', 'SystemRoot', 'WINDIR', 'TEMP', 'TMP') if key in os.environ}
    env.update(PGHOST=parsed.hostname, PGPORT=str(parsed.port or 5432), PGDATABASE=database,
               PGUSER=unquote(parsed.username), PGPASSWORD=unquote(parsed.password or ''),
               PGSSLMODE='disable' if local else 'verify-full', PGCONNECT_TIMEOUT='10',
               PGPASSFILE=str(REPO / '__no_password_file__'), PGCLIENTENCODING='UTF8')
    if not local and os.environ.get('DATABASE_BACKUP_CA_FILE'):
        certificate = Path(os.environ['DATABASE_BACKUP_CA_FILE']).resolve(strict=True)
        if not certificate.is_file():
            raise ValueError('Backup CA must be a certificate file')
        env['PGSSLROOTCERT'] = str(certificate)
    return env

def run(tool, args, env):
    binary = shutil.which(tool)
    if not binary:
        raise RuntimeError(f'Install PostgreSQL client tools first: missing {tool}')
    result = subprocess.run([binary, *args], env=env, capture_output=True, timeout=300)
    if result.returncode:
        raise RuntimeError(f'{tool} failed; credentials and database output were not printed')
    return result.stdout

def backup(output):
    output = Path(output).resolve()
    if output == REPO or REPO in output.parents:
        raise ValueError('Backup must be outside the repository')
    env = connection_env(os.environ.get('DATABASE_BACKUP_URL', ''))
    output.mkdir(parents=False, exist_ok=False)
    if os.name == 'nt':
        result = subprocess.run(['icacls', str(output), '/inheritance:r', '/grant:r', f'{os.environ["USERNAME"]}:(OI)(CI)F'], capture_output=True)
        if result.returncode:
            raise RuntimeError('Could not restrict backup folder permissions; backup not started')
    else:
        output.chmod(0o700)
    dump = output / 'database.pgdump'
    run('pg_dump', ['--format=custom', '--no-owner', '--no-privileges', '--file', str(dump)], env)
    digest = hashlib.file_digest(dump.open('rb'), 'sha256').hexdigest()
    run('pg_restore', ['--list', str(dump)], env)
    (output / 'manifest.json').write_text(json.dumps({'sha256': digest, 'bytes': dump.stat().st_size, 'restoreTested': False}, indent=2), encoding='utf-8')
    print('Backup created and archive listing verified. Restore has NOT been tested. Keep this folder private.')

def restore(folder):
    folder = Path(folder).resolve()
    dump = folder / 'database.pgdump'
    metadata = json.loads((folder / 'manifest.json').read_text(encoding='utf-8'))
    if hashlib.file_digest(dump.open('rb'), 'sha256').hexdigest() != metadata['sha256']:
        raise ValueError('Backup checksum mismatch')
    env = connection_env(os.environ.get('RESTORE_TEST_DATABASE_URL', ''), local=True)
    state = run('psql', ['-X', '-w', '-A', '-t', '-c', "SELECT (SELECT rolsuper FROM pg_roles WHERE rolname=current_user)::text || '|' || (SELECT count(*) FROM pg_tables WHERE schemaname NOT IN ('pg_catalog','information_schema'))::text"], env).decode().strip()
    if state != 'false|0':
        raise ValueError('Restore requires a non-superuser and an empty dedicated test database')
    run('pg_restore', ['--exit-on-error', '--single-transaction', '--no-owner', '--no-privileges', str(dump)], env)
    tables = run('psql', ['-X', '-w', '-A', '-t', '-c', "SELECT count(*) FROM pg_tables WHERE schemaname='public'"], env).decode().strip()
    (folder / 'restore-result.json').write_text(json.dumps({'localOnly': True, 'completed': True, 'publicTables': int(tables)}, indent=2), encoding='utf-8')
    print('Restore completed in the local test database. Compare payroll, attendance and user counts before declaring recovery ready.')

if __name__ == '__main__':
    parser = argparse.ArgumentParser()
    parser.add_argument('operation', choices=['backup', 'restore-test'])
    parser.add_argument('folder')
    args = parser.parse_args()
    try:
        (backup if args.operation == 'backup' else restore)(args.folder)
    except (ValueError, RuntimeError, OSError, subprocess.TimeoutExpired):
        parser.exit(1, 'Operation stopped safely. Check client tools, connection, permissions and the dedicated test database; no credentials were printed.\n')
