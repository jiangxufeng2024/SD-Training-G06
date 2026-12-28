import { z } from 'zod';

export const createBookSchema = z.object({
  title: z.string().trim().min(1, '书名不能为空'),
  isbn: z.string().trim().min(1, 'ISBN 不能为空'),
  totalCopies: z
    .number({ invalid_type_error: '馆藏数必须为正整数' })
    .int('馆藏数必须为正整数')
    .positive('馆藏数必须为正整数'),
});

export type CreateBookInput = z.infer<typeof createBookSchema>;

export const createBorrowSchema = z.object({
  bookId: z.number({ invalid_type_error: 'bookId 必须为正整数' }).int().positive('bookId 必须为正整数'),
});

export type CreateBorrowInput = z.infer<typeof createBorrowSchema>;

export const rejectBorrowSchema = z.object({
  reason: z.string().trim().min(1, '驳回原因不能为空'),
});

export type RejectBorrowInput = z.infer<typeof rejectBorrowSchema>;