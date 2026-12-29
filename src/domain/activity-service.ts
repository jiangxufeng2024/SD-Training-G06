import type { DB } from '../infra/db.js';
import type { Limits } from './config.js';
import { AppError } from './errors.js';
import { isRegistrationClosed, nextWaitlistSeq } from './rules.js';
import type { ActivityStatus, ActivityView, MyRegistrationView, Registration, RegistrationStatus } from './types.js';

interface ActivityRow {
  id: number;
  title: string;
  capacity: number;
  deadline: string;
  status: ActivityStatus;
  created_at: string;
  confirmed_count: number;
  waitlist_count: number;
}

interface RegistrationRow {
  id: number;
  activity_id: number;
  member_id: string;
  status: RegistrationStatus;
  waitlist_seq: number | null;
  created_at: string;
}

function toActivityView(row: ActivityRow): ActivityView {
  return {
    id: row.id,
    title: row.title,
    capacity: row.capacity,
    deadline: row.deadline,
    status: row.status,
    createdAt: row.created_at,
    confirmedCount: row.confirmed_count,
    waitlistCount: row.waitlist_count,
  };
}

function toRegistration(row: RegistrationRow): Registration {
  return {
    id: row.id,
    activityId: row.activity_id,
    memberId: row.member_id,
    status: row.status,
    waitlistSeq: row.waitlist_seq,
    createdAt: row.created_at,
  };
}

export interface CreateActivityInput {
  title: string;
  capacity: number;
  deadline: string;
}

/** 活动 + 计数 的公共 SELECT（列表与单条查询共用，避免两处计数口径漂移） */
const ACTIVITY_SELECT = `
  SELECT a.*,
    (SELECT COUNT(*) FROM registrations r WHERE r.activity_id = a.id AND r.status = 'confirmed') AS confirmed_count,
    (SELECT COUNT(*) FROM registrations r WHERE r.activity_id = a.id AND r.status = 'waitlisted') AS waitlist_count
  FROM activities a
`;

export class ActivityService {
  constructor(
    private readonly db: DB,
    private readonly now: () => Date,
    private readonly limits: Limits,
  ) {}

  createActivity(input: CreateActivityInput): ActivityView {
    const info = this.db
      .prepare(`INSERT INTO activities (title, capacity, deadline, status, created_at) VALUES (?, ?, ?, 'open', ?)`)
      .run(input.title, input.capacity, new Date(input.deadline).toISOString(), this.now().toISOString());
    return this.getActivityView(Number(info.lastInsertRowid));
  }

  listActivities(): ActivityView[] {
    const rows = this.db.prepare(`${ACTIVITY_SELECT} ORDER BY a.id`).all() as ActivityRow[];
    return rows.map(toActivityView);
  }

  getActivityView(activityId: number): ActivityView {
    const row = this.db.prepare(`${ACTIVITY_SELECT} WHERE a.id = ?`).get(activityId) as ActivityRow | undefined;
    if (!row) throw new AppError(404, 'activity_not_found', '活动不存在');
    return toActivityView(row);
  }

  /** 同学报名（幂等）：一个 IMMEDIATE 事务里完成 截止检查 → 查重 → 名额/候补写入。 */
  register(activityId: number, memberId: string): Registration {
    const run = this.db.transaction((): Registration => {
      const activity = this.getActivityView(activityId);
      if (
        isRegistrationClosed({
          status: activity.status,
          deadlineMs: Date.parse(activity.deadline),
          nowMs: this.now().getTime(),
        })
      ) {
        throw new AppError(409, 'registration_closed', '报名已截止或已关闭');
      }
      // 同一同学对同一活动只保留 1 条记录（含已取消）：重复提交由应用层翻译成 409
      if (this.findRegistration(activityId, memberId)) {
        throw new AppError(409, 'already_registered', '已报名该活动');
      }
      // 每人最多同时持有 2 场有效报名（已报名 + 候补中；已取消不算）
      if (this.countActiveByMember(memberId) >= this.limits.maxActiveSignupsPerMember) {
        throw new AppError(409, 'registration_limit', `最多同时报 ${this.limits.maxActiveSignupsPerMember} 场`);
      }
      if (activity.confirmedCount >= activity.capacity) {
        const seqs = this.db
          .prepare(`SELECT waitlist_seq FROM registrations WHERE activity_id = ? AND status = 'waitlisted' ORDER BY waitlist_seq`)
          .all(activityId) as Array<{ waitlist_seq: number }>;
        const nextSeq = nextWaitlistSeq(seqs.map((r) => r.waitlist_seq));
        const info = this.db
          .prepare(`INSERT INTO registrations (activity_id, member_id, status, waitlist_seq, created_at) VALUES (?, ?, 'waitlisted', ?, ?)`)
          .run(activityId, memberId, nextSeq, this.now().toISOString());
        return this.getRegistration(Number(info.lastInsertRowid));
      }
      const info = this.db
        .prepare(`INSERT INTO registrations (activity_id, member_id, status, waitlist_seq, created_at) VALUES (?, ?, 'confirmed', NULL, ?)`)
        .run(activityId, memberId, this.now().toISOString());
      return this.getRegistration(Number(info.lastInsertRowid));
    });
    return run.immediate();
  }

  private findRegistration(activityId: number, memberId: string): RegistrationRow | undefined {
    return this.db.prepare(`SELECT * FROM registrations WHERE activity_id = ? AND member_id = ?`).get(activityId, memberId) as
      | RegistrationRow
      | undefined;
  }

  /** 组织者手动关闭报名：状态置为 closed，已存在的报名与候补记录保持原状。 */
  closeActivity(activityId: number): ActivityView {
    this.getActivityView(activityId);
    this.db.prepare(`UPDATE activities SET status = 'closed' WHERE id = ? AND status <> 'closed'`).run(activityId);
    return this.getActivityView(activityId);
  }

  /** 组织者查看完整名单：已报名在前、候补按序号在后；不含已取消的记录。 */
  listRegistrations(activityId: number): Registration[] {
    this.getActivityView(activityId);
    const rows = this.db
      .prepare(
        `SELECT * FROM registrations
         WHERE activity_id = ? AND status IN ('confirmed', 'waitlisted')
         ORDER BY CASE status WHEN 'confirmed' THEN 0 ELSE 1 END, waitlist_seq ASC, id ASC`,
      )
      .all(activityId) as RegistrationRow[];
    return rows.map(toRegistration);
  }

  /** 同学取消自己的报名：已报名者取消后，候补第 1 名自动递补为已报名，剩余候补序号前移重排。 */
  cancel(activityId: number, memberId: string): Registration {
    const run = this.db.transaction((): Registration => {
      this.getActivityView(activityId);
      const existing = this.findRegistration(activityId, memberId);
      if (!existing || existing.status === 'cancelled') {
        throw new AppError(404, 'registration_not_found', '未找到有效报名记录');
      }
      this.db.prepare(`UPDATE registrations SET status = 'cancelled', waitlist_seq = NULL WHERE id = ?`).run(existing.id);
      if (existing.status === 'confirmed') {
        const first = this.db
          .prepare(`SELECT * FROM registrations WHERE activity_id = ? AND status = 'waitlisted' ORDER BY waitlist_seq ASC, id ASC LIMIT 1`)
          .get(activityId) as RegistrationRow | undefined;
        if (first) {
          this.db.prepare(`UPDATE registrations SET status = 'confirmed', waitlist_seq = NULL WHERE id = ?`).run(first.id);
        }
      }
      this.renumberWaitlist(activityId);
      return this.getRegistration(existing.id);
    });
    return run.immediate();
  }

  /** 同学查看自己的报名记录：只含本人记录（含已取消），带活动名称。 */
  listMyRegistrations(memberId: string): MyRegistrationView[] {
    const rows = this.db
      .prepare(
        `SELECT r.*, a.title AS activity_title
         FROM registrations r JOIN activities a ON a.id = r.activity_id
         WHERE r.member_id = ? ORDER BY r.id ASC`,
      )
      .all(memberId) as Array<RegistrationRow & { activity_title: string }>;
    return rows.map((row) => ({ ...toRegistration(row), activityTitle: row.activity_title }));
  }

  /** 把某活动的候补队列按原序号升序重排为 1..n（取消/递补后调用，保持序号连续）。 */
  private renumberWaitlist(activityId: number): void {
    const rows = this.db
      .prepare(`SELECT id FROM registrations WHERE activity_id = ? AND status = 'waitlisted' ORDER BY waitlist_seq ASC, id ASC`)
      .all(activityId) as Array<{ id: number }>;
    const update = this.db.prepare(`UPDATE registrations SET waitlist_seq = ? WHERE id = ?`);
    rows.forEach((row, index) => update.run(index + 1, row.id));
  }

  /** 某同学当前的有效报名数（已报名 + 候补中；已取消不计入限报 2 场）。 */
  private countActiveByMember(memberId: string): number {
    const row = this.db
      .prepare(`SELECT COUNT(*) AS n FROM registrations WHERE member_id = ? AND status IN ('confirmed', 'waitlisted')`)
      .get(memberId) as { n: number };
    return row.n;
  }

  getRegistration(registrationId: number): Registration {
    const row = this.db.prepare(`SELECT * FROM registrations WHERE id = ?`).get(registrationId) as RegistrationRow | undefined;
    if (!row) throw new AppError(404, 'registration_not_found', '报名记录不存在');
    return toRegistration(row);
  }
}
