import {query} from '../db.js';
import {findPhone} from './profile.js';
import {refreshSummary} from './summary.js';

// One-off clean-up so every existing conversation gets the same behaviour as new ones:
//  1. phones the AI extracted with the old regex (e.g. dates like "2026-12-20" -> "+20261220") are re-checked;
//     invalid AI-filled phones are cleared so staff/AI can fill a real one (staff-entered phones are never touched);
//  2. every conversation summary is rebuilt with the current Vietnamese summary rules.
// Runs once per version key (tracked in hostia_migrations), in the background, without blocking start-up.
const KEY = 'backfill-2026-11-28-v1';

export async function runBackfillOnce(log: (msg: string) => void = console.log) {
  const done = await query('select 1 from public.hostia_migrations where name=$1', [KEY]);
  if (done.rows.length) return { skipped: true };

  let phonesCleared = 0;
  const profiles = await query<any>(
    "select conversation_id, phone, filled_by from public.guest_profiles where phone is not null and coalesce(filled_by->>'phone','ai')='ai'",
  );
  for (const p of profiles.rows) {
    const ok = findPhone(String(p.phone));
    if (ok === p.phone) continue;
    const filled = { ...(p.filled_by || {}) };
    delete filled.phone;
    await query('update public.guest_profiles set phone=$1, filled_by=$2::jsonb, updated_at=now() where conversation_id=$3', [ok, JSON.stringify(filled), p.conversation_id]);
    phonesCleared += 1;
  }

  let summaries = 0, failed = 0;
  const convs = await query<any>('select id from public.conversations order by last_message_at desc nulls last');
  for (const c of convs.rows) {
    try { await refreshSummary(c.id); summaries += 1; } catch { failed += 1; }
  }

  await query('insert into public.hostia_migrations(name) values($1) on conflict do nothing', [KEY]);
  log(`Backfill ${KEY}: ${phonesCleared} AI phone(s) fixed, ${summaries} summaries rebuilt, ${failed} failed`);
  return { phonesCleared, summaries, failed };
}
