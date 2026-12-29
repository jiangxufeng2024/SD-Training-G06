export type Role = 'member' | 'organizer';

export interface Actor {
  id: string;
  role: Role;
}

/** 活动状态：open = 报名中，closed = 已关闭（组织者手动关闭） */
export type ActivityStatus = 'open' | 'closed';

/** 报名状态：confirmed = 已报名，waitlisted = 候补中，cancelled = 已取消 */
export type RegistrationStatus = 'confirmed' | 'waitlisted' | 'cancelled';

export interface Activity {
  id: number;
  title: string;
  capacity: number;
  deadline: string;
  status: ActivityStatus;
  createdAt: string;
}

/** 活动 + 两个实时计数：已报名人数、候补人数 */
export interface ActivityView extends Activity {
  confirmedCount: number;
  waitlistCount: number;
}

export interface Registration {
  id: number;
  activityId: number;
  memberId: string;
  status: RegistrationStatus;
  waitlistSeq: number | null;
  createdAt: string;
}

/** 同学查看「我的报名记录」时附带活动名称 */
export interface MyRegistrationView extends Registration {
  activityTitle: string;
}
