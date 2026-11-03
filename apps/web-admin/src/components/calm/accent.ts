import './calm-accent.css';

/** Accent families shared by the Calm pages (see calm-accent.css). Presentation only. */
export type Accent = 'blue' | 'violet' | 'red' | 'green' | 'amber' | 'teal' | 'orange' | 'slate';

const PEOPLE: Accent[] = ['blue', 'teal', 'violet', 'orange', 'green', 'amber'];

/** Stable colour for a person, department or team: the same name always gets the same accent. */
export function accentFor(key: string | null | undefined): Accent {
  let h = 0;
  for (const ch of String(key || '')) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  return PEOPLE[h % PEOPLE.length];
}

export const ROLE_ACCENT: Record<string, Accent> = {
  SUPER_ADMIN: 'red', ADMIN: 'violet', MANAGER: 'blue', ACCOUNTANT: 'teal', IT: 'orange', USER: 'slate', EMPLOYEE: 'slate',
};
export const roleAccent = (role: string | null | undefined): Accent => ROLE_ACCENT[String(role || '').toUpperCase()] ?? 'slate';
