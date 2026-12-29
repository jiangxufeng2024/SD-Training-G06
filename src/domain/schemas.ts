import { z } from 'zod';

export const createActivitySchema = z.object({
  title: z
    .string({ required_error: '活动名称不能为空', invalid_type_error: '活动名称不能为空' })
    .trim()
    .min(1, '活动名称不能为空'),
  capacity: z
    .number({ required_error: '容量必须为正整数', invalid_type_error: '容量必须为正整数' })
    .int('容量必须为正整数')
    .positive('容量必须为正整数'),
  deadline: z
    .string({ required_error: '报名截止时间不能为空', invalid_type_error: '报名截止时间必须是带时区的 ISO 8601 时间' })
    .datetime({ offset: true, message: '报名截止时间必须是带时区的 ISO 8601 时间' }),
});

export type CreateActivityInput = z.infer<typeof createActivitySchema>;
