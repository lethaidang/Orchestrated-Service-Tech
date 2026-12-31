import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { randomUUID } from 'node:crypto';
import { closeDb, initDb, query } from '../src/db.js';
import {
  claimJobs,
  claimOutbox,
  completeJob,
  markOutboxPublished,
  retryOutbox,
  renewJobLease,
  renewOutboxLease,
  waitForOutbound,
  wakeOutbound,
  workerId,
} from '../src/shared/jobs.js';
import { dispatchDomainEvent, domainEvents } from '../src/shared/domain-events.js';

beforeAll(async () => {
  await initDb({ memory: true });
});
afterAll(async () => {
  await closeDb();
});

describe('durable outbox delivery', () => {
  it('awaits asynchronous EventEmitter consumers before completing delivery', async () => {
    let completed = false;
    domainEvents.once('event', async () => {
      await Promise.resolve();
      completed = true;
    });
    await dispatchDomainEvent({
      id: 0,
      aggregate_type: 'test',
      aggregate_id: 'aggregate-async',
      event_type: `test.async-${randomUUID()}`,
      payload: {},
    });
    expect(completed).toBe(true);
  });
  it('renews job and outbox leases only for the worker that owns them', async () => {
    const job = (
      await query<any>(
        `insert into svc_platform.jobs(queue,job_type,payload,status,attempts,max_attempts,locked_until,locked_by,idempotency_key)
       values('default','test.lease','{}'::jsonb,'processing',1,3,now()+interval '1 second',$1,$2) returning id`,
        ['lease-owner-a', `job-renew:${randomUUID()}`],
      )
    ).rows[0];
    expect(await renewJobLease(job.id, 'lease-owner-b')).toBe(false);
    expect(await renewJobLease(job.id, 'lease-owner-a')).toBe(true);

    const outbox = (
      await query<any>(
        `insert into svc_platform.outbox_events(aggregate_type,aggregate_id,event_type,payload,locked_by,locked_until,idempotency_key)
       values('test','aggregate-renew','test.renew','{}'::jsonb,'lease-owner-a',now()+interval '1 second',$1) returning id`,
        [`outbox-renew:${randomUUID()}`],
      )
    ).rows[0];
    expect(await renewOutboxLease(outbox.id, 'lease-owner-b')).toBe(false);
    expect(await renewOutboxLease(outbox.id, 'lease-owner-a')).toBe(true);
  });

  it('serializes webhook acceptance jobs for the same external conversation', async () => {
    const conversationKey = `provider-conversation:${randomUUID()}`;
    const first = (
      await query<any>(
        `insert into svc_platform.jobs(queue,job_type,payload,idempotency_key)
       values('channel','channel.accept-inbound',$1::jsonb,$2) returning id`,
        [
          JSON.stringify({ conversationKey, event: { propertyId: 'p', externalUserId: 'u' } }),
          `channel-accept:${randomUUID()}`,
        ],
      )
    ).rows[0];
    const second = (
      await query<any>(
        `insert into svc_platform.jobs(queue,job_type,payload,idempotency_key)
       values('channel','channel.accept-inbound',$1::jsonb,$2) returning id`,
        [
          JSON.stringify({ conversationKey, event: { propertyId: 'p', externalUserId: 'u' } }),
          `channel-accept:${randomUUID()}`,
        ],
      )
    ).rows[0];
    const owner = workerId();
    const claimed = await claimJobs(owner, 25);
    expect(claimed.some((job) => job.id === first.id)).toBe(true);
    expect(claimed.some((job) => job.id === second.id)).toBe(false);
    await completeJob(first.id, owner);
    const next = await claimJobs(workerId(), 25);
    expect(next.some((job) => job.id === second.id)).toBe(true);
  });

  it('dead-letters a job whose final processing lease expires', async () => {
    const inserted = await query<any>(
      `insert into svc_platform.jobs(queue,job_type,payload,status,attempts,max_attempts,locked_until,locked_by,idempotency_key)
       values('default','test.crashed','{}'::jsonb,'processing',1,1,now()-interval '1 second','crashed-worker',$1) returning id`,
      [`job-dead:${randomUUID()}`],
    );
    const claimed = await claimJobs(workerId(), 10);
    expect(claimed.some((job) => job.id === inserted.rows[0].id)).toBe(false);
    const stored = (
      await query<any>('select status,last_error from svc_platform.jobs where id=$1', [inserted.rows[0].id])
    ).rows[0];
    expect(stored.status).toBe('dead');
    expect(stored.last_error).toMatch(/retry budget was exhausted/i);
  });
  it('does not mark an event delivered when there is no registered consumer', async () => {
    const idempotencyKey = `outbox-no-consumer:${randomUUID()}`;
    const inserted = await query<any>(
      `insert into svc_platform.outbox_events(aggregate_type,aggregate_id,event_type,payload,idempotency_key)
       values('test','aggregate-1','test.no-consumer','{}'::jsonb,$1) returning id`,
      [idempotencyKey],
    );
    const currentWorker = workerId();
    const events = await claimOutbox(currentWorker, 10);
    const event = events.find((row) => row.id === inserted.rows[0].id);
    if (!event) throw new Error('Outbox event was not claimed');
    await expect(
      dispatchDomainEvent({
        id: event.id,
        aggregate_type: event.aggregate_type,
        aggregate_id: event.aggregate_id,
        event_type: event.event_type,
        payload: event.payload,
      }),
    ).rejects.toThrow(/No consumer registered/);
    await retryOutbox(event.id, event.attempts, new Error('No consumer registered'), currentWorker);
    const stored = (
      await query<any>('select published_at,dead_at,last_error from svc_platform.outbox_events where id=$1', [
        event.id,
      ])
    ).rows[0];
    expect(stored.published_at).toBeNull();
    expect(stored.dead_at).toBeNull();
    expect(stored.last_error).toMatch(/No consumer registered/);
  });

  it('prevents a stale worker from acknowledging an outbox lease reclaimed by another worker', async () => {
    const inserted = await query<any>(
      `insert into svc_platform.outbox_events(aggregate_type,aggregate_id,event_type,payload,idempotency_key)
       values('test','aggregate-lease','test.lease-owner','{}'::jsonb,$1) returning id`,
      [`outbox-lease:${randomUUID()}`],
    );
    const firstWorker = workerId();
    const firstClaim = await claimOutbox(firstWorker, 10);
    const event = firstClaim.find((row) => row.id === inserted.rows[0].id);
    if (!event) throw new Error('Outbox event was not claimed by first worker');

    await query("update svc_platform.outbox_events set locked_until=now()-interval '1 second' where id=$1", [
      event.id,
    ]);
    const secondWorker = workerId();
    const secondClaim = await claimOutbox(secondWorker, 10);
    expect(secondClaim.some((row) => row.id === event.id)).toBe(true);

    await markOutboxPublished(event.id, firstWorker);
    let stored = (
      await query<any>('select published_at,locked_by from svc_platform.outbox_events where id=$1', [
        event.id,
      ])
    ).rows[0];
    expect(stored.published_at).toBeNull();
    expect(stored.locked_by).toBe(secondWorker);

    await markOutboxPublished(event.id, secondWorker);
    stored = (
      await query<any>('select published_at,locked_by from svc_platform.outbox_events where id=$1', [
        event.id,
      ])
    ).rows[0];
    expect(stored.published_at).toBeTruthy();
    expect(stored.locked_by).toBeNull();
  });

  it('moves repeatedly failing outbox events to a visible dead-letter state', async () => {
    const inserted = await query<any>(
      `insert into svc_platform.outbox_events(aggregate_type,aggregate_id,event_type,payload,max_attempts,idempotency_key)
       values('test','aggregate-2','test.dead-letter','{}'::jsonb,1,$1) returning id`,
      [`outbox-dead:${randomUUID()}`],
    );
    const currentWorker = workerId();
    const events = await claimOutbox(currentWorker, 10);
    const event = events.find((row) => row.id === inserted.rows[0].id);
    if (!event) throw new Error('Outbox event was not claimed');
    await retryOutbox(event.id, event.attempts, new Error('permanent failure'), currentWorker);
    const stored = (
      await query<any>('select dead_at,published_at,last_error from svc_platform.outbox_events where id=$1', [
        event.id,
      ])
    ).rows[0];
    expect(stored.dead_at).toBeTruthy();
    expect(stored.published_at).toBeNull();
    expect(stored.last_error).toBe('permanent failure');
    const claimedAgain = await claimOutbox(workerId(), 10);
    expect(claimedAgain.some((row) => row.id === event.id)).toBe(false);
  });
  it('một job / outbox đã dead không khoá vĩnh viễn các tin sau của cùng cuộc chat', async () => {
    const conv = randomUUID();
    await query(
      `insert into svc_platform.jobs(queue,job_type,payload,status,attempts,max_attempts,idempotency_key)
       values('default','inbox.deliver-outbound',$1::jsonb,'dead',8,8,$2)`,
      [JSON.stringify({ conversationId: conv }), `dead-before:${randomUUID()}`],
    );
    const later = await query<any>(
      `insert into svc_platform.jobs(queue,job_type,payload,idempotency_key)
       values('default','inbox.process-inbound',$1::jsonb,$2) returning id`,
      [JSON.stringify({ conversationId: conv }), `after-dead:${randomUUID()}`],
    );
    expect((await claimJobs(workerId(), 50)).some((job) => job.id === later.rows[0].id)).toBe(true);
    const aggregate = `aggregate-${randomUUID()}`;
    await query(
      `insert into svc_platform.outbox_events(aggregate_type,aggregate_id,event_type,payload,attempts,max_attempts,dead_at,idempotency_key)
       values('test',$1,'test.dead-first','{}'::jsonb,1,1,now(),$2)`,
      [aggregate, `outbox-dead-first:${randomUUID()}`],
    );
    const next = await query<any>(
      `insert into svc_platform.outbox_events(aggregate_type,aggregate_id,event_type,payload,idempotency_key)
       values('test',$1,'test.after-dead','{}'::jsonb,$2) returning id`,
      [aggregate, `outbox-after-dead:${randomUUID()}`],
    );
    expect((await claimOutbox(workerId(), 50)).some((row) => row.id === next.rows[0].id)).toBe(true);
  });

  it('làn gửi tin: tin gửi đi không chờ AI đang soạn, nhưng vẫn giữ thứ tự với tin gửi trước', async () => {
    const conv = randomUUID();
    const add = async (type: string) =>
      (
        await query<any>(
          `insert into svc_platform.jobs(queue,job_type,payload,idempotency_key)
           values('default',$1,$2::jsonb,$3) returning id`,
          [type, JSON.stringify({ conversationId: conv }), `lane:${randomUUID()}`],
        )
      ).rows[0].id;
    const ai = await add('inbox.process-inbound');
    const ids = async (type: string | null) =>
      (await claimJobs('lane-test', 25, 60_000, type)).map((job) => job.id);
    expect(await ids(null)).toContain(ai); // AI đang soạn trong cuộc chat này
    const first = await add('inbox.deliver-outbound');
    const second = await add('inbox.deliver-outbound');
    const laterAi = await add('inbox.process-inbound');
    expect(await ids('inbox.deliver-outbound')).toEqual([first]);
    await completeJob(first, 'lane-test');
    expect(await ids('inbox.deliver-outbound')).toEqual([second]);
    expect(await ids(null)).not.toContain(laterAi);
  });

  it('có tin mới thì làn gửi tin thức dậy ngay, kể cả khi chuông reo trước lúc chờ', async () => {
    const startedAt = Date.now();
    wakeOutbound();
    await waitForOutbound(5000);
    setTimeout(wakeOutbound, 20);
    await waitForOutbound(5000);
    expect(Date.now() - startedAt).toBeLessThan(1000);
  });
});
