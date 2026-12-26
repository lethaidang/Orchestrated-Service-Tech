// Chạy lại job / outbox đã dead (hết lượt thử): npm run ops:replay-dead-letter [-- --job=ID | --outbox=ID | --all]
// Mặc định chỉ liệt kê, không đổi gì. Mỗi lần chạy lại được ghi vào audit_logs.
import { closeDb, initDb, query } from '../db.js';
import { runWithTenantContext } from '../shared/request-context.js';

try {
  process.loadEnvFile();
} catch {
  /* environment can be supplied by the shell or secret manager */
}

const arg = (name: string) => process.argv.find((a) => a.startsWith(`--${name}=`))?.split('=')[1];

async function main() {
  if (!process.env.DATABASE_URL && process.env.NODE_ENV === 'production')
    throw new Error('DATABASE_URL is required in production.');
  await initDb();
  const jobId = arg('job'),
    outboxId = arg('outbox'),
    all = process.argv.includes('--all');
  if (!jobId && !outboxId && !all) {
    const jobs = (
      await query<any>(
        "select id,job_type,attempts,left(coalesce(last_error,''),120) as last_error from svc_platform.jobs where status='dead' order by id desc limit 50",
      )
    ).rows;
    const outbox = (
      await query<any>(
        "select id,event_type,attempts,left(coalesce(last_error,''),120) as last_error from svc_platform.outbox_events where dead_at is not null and published_at is null order by id desc limit 50",
      )
    ).rows;
    console.log('Job dead:', jobs.length ? '' : '(không có)');
    for (const j of jobs) console.log(`  --job=${j.id}  ${j.job_type}  (${j.attempts} lần)  ${j.last_error}`);
    console.log('Outbox dead:', outbox.length ? '' : '(không có)');
    for (const e of outbox)
      console.log(`  --outbox=${e.id}  ${e.event_type}  (${e.attempts} lần)  ${e.last_error}`);
    console.log('Chạy lại: thêm --job=ID, --outbox=ID hoặc --all');
    return;
  }
  const jobs = (
    await query<any>(
      `update svc_platform.jobs set status='queued',attempts=0,run_at=now(),completed_at=null,locked_by=null,locked_until=null
        where status='dead' and (id=$1::bigint or $2::boolean) returning id`,
      [jobId ?? null, all],
    )
  ).rows;
  const outbox = (
    await query<any>(
      `update svc_platform.outbox_events set dead_at=null,attempts=0,available_at=now(),locked_by=null,locked_until=null
        where dead_at is not null and published_at is null and (id=$1::bigint or $2::boolean) returning id`,
      [outboxId ?? null, all],
    )
  ).rows;
  await query(
    `insert into svc_platform.audit_logs(action,resource_type,metadata) values('ops.replay_dead_letter','dead_letter',$1::jsonb)`,
    [JSON.stringify({ jobs: jobs.map((r) => r.id), outbox: outbox.map((r) => r.id) })],
  );
  console.log(`Đã đưa lại hàng đợi: ${jobs.length} job, ${outbox.length} outbox.`);
}

runWithTenantContext({ source: 'system' }, () => main())
  .catch((error) => {
    console.error(error instanceof Error ? error.message : error);
    process.exitCode = 1;
  })
  .finally(() => closeDb());
