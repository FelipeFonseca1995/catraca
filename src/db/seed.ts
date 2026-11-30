import { pool } from './pool';
import { hashPassword } from '../lib/security';

const SEED_LOCK_ID = 72839105;

export const SEED_ACCOUNTS = [
  {
    id: 'usr_org_a',
    name: 'Organizador A',
    email: 'org-a@catraca.local',
    password: 'OrganizadorA123!',
    role: 'organizer' as const,
  },
  {
    id: 'usr_org_b',
    name: 'Organizador B',
    email: 'org-b@catraca.local',
    password: 'OrganizadorB123!',
    role: 'organizer' as const,
  },
  {
    id: 'usr_part_seed',
    name: 'Participante Seed',
    email: 'participante@catraca.local',
    password: 'Participante123!',
    role: 'participant' as const,
  },
];

export async function runSeed(): Promise<void> {
  const client = await pool.connect();
  try {
    await client.query('SELECT pg_advisory_lock($1)', [SEED_LOCK_ID]);
    for (const acc of SEED_ACCOUNTS) {
      const passwordHash = hashPassword(acc.password);
      await client.query(
        `INSERT INTO users (id, name, email, password_hash, role)
         VALUES ($1, $2, $3, $4, $5)
         ON CONFLICT (email) DO UPDATE
           SET name = EXCLUDED.name,
               password_hash = EXCLUDED.password_hash,
               role = EXCLUDED.role`,
        [acc.id, acc.name, acc.email.toLowerCase(), passwordHash, acc.role]
      );
    }
  } finally {
    await client.query('SELECT pg_advisory_unlock($1)', [SEED_LOCK_ID]).catch(() => {});
    client.release();
  }
}
