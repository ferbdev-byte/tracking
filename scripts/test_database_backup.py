import unittest
from database_backup import connection_env

class BackupSafetyTests(unittest.TestCase):
    def test_backup_requires_tls(self):
        env = connection_env('postgresql://dummy:dummy@db.example/test')
        self.assertEqual(env['PGSSLMODE'], 'verify-full')
        self.assertNotIn('DATABASE_URL', env)

    def test_restore_is_local_and_explicit(self):
        for url in ['postgresql://dummy:dummy@db.example/fieldpulse_restore_test_x',
                    'postgresql://dummy:dummy@localhost/production']:
            with self.assertRaises(ValueError):
                connection_env(url, local=True)
        self.assertEqual(connection_env('postgresql://dummy:dummy@127.0.0.1/fieldpulse_restore_test_x', local=True)['PGHOST'], '127.0.0.1')

if __name__ == '__main__':
    unittest.main()
