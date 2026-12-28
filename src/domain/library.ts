import type { DB } from '../infra/db.js';
import { limits as defaultLimits, type Limits } from './config.js';
import { AppError } from './errors.js';
import { addDays, checkBorrowEligibility, isOverdue, toDateStr } from './rules.js';
import type { Book, BorrowRecord, BorrowStatus, BorrowView } from './types.js';
import type { CreateBookInput } from './schemas.js';

interface BookRow {
  id: number;
  title: string;
  isbn: string;
  total_copies: number;
  available_copies: number;
  created_at: string;
}

interface BorrowRow {
  id: number;
  book_id: number;
  reader_id: string;
  status: BorrowStatus;
  created_at: string;
  approved_by: string | null;
  approved_at: string | null;
  due_date: string | null;
  returned_at: string | null;
  reject_reason: string | null;
  renew_count: number;
}

function mapBook(row: BookRow): Book {
  return {
    id: row.id,
    title: row.title,
    isbn: row.isbn,
    totalCopies: row.total_copies,
    availableCopies: row.available_copies,
    createdAt: row.created_at,
  };
}

function mapRecord(row: BorrowRow): BorrowRecord {
  return {
    id: row.id,
    bookId: row.book_id,
    readerId: row.reader_id,
    status: row.status,
    createdAt: row.created_at,
    approvedBy: row.approved_by,
    approvedAt: row.approved_at,
    dueDate: row.due_date,
    returnedAt: row.returned_at,
    rejectReason: row.reject_reason,
    renewCount: row.renew_count,
  };
}

/** 业务核心：图书目录 + 借阅记录。所有库存变化都在 SQLite 事务里完成。 */
export class Library {
  constructor(
    private readonly db: DB,
    private readonly clock: () => Date,
    private readonly config: Limits = defaultLimits,
  ) {}

  private getBookRow(id: number): BookRow | undefined {
    return this.db.prepare('SELECT * FROM books WHERE id = ?').get(id) as BookRow | undefined;
  }

  getBookById(id: number): Book | null {
    const row = this.getBookRow(id);
    return row ? mapBook(row) : null;
  }

  private getRecordRow(id: number): BorrowRow | undefined {
    return this.db.prepare('SELECT * FROM borrow_records WHERE id = ?').get(id) as BorrowRow | undefined;
  }

  getRecordById(id: number): BorrowRecord | null {
    const row = this.getRecordRow(id);
    return row ? mapRecord(row) : null;
  }

  addBook(input: CreateBookInput): Book {
    const info = this.db
      .prepare('INSERT INTO books (title, isbn, total_copies, available_copies, created_at) VALUES (?, ?, ?, ?, ?)')
      .run(input.title, input.isbn, input.totalCopies, input.totalCopies, toDateStr(this.clock()));
    return this.getBookById(Number(info.lastInsertRowid)) as Book;
  }

  listBooks(isbn?: string): Book[] {
    const rows = isbn
      ? (this.db.prepare('SELECT * FROM books WHERE isbn = ? ORDER BY id ASC').all(isbn) as BookRow[])
      : (this.db.prepare('SELECT * FROM books ORDER BY id ASC').all() as BookRow[]);
    return rows.map(mapBook);
  }

  private countActiveBorrows(readerId: string): number {
    const row = this.db
      .prepare("SELECT COUNT(*) AS c FROM borrow_records WHERE reader_id = ? AND status IN ('pending', 'borrowed')")
      .get(readerId) as { c: number };
    return row.c;
  }

  /** 读者提交借阅申请：先校验库存与在借上限，通过后预占 1 本并生成 pending 记录。 */
  submitBorrow(bookId: number, readerId: string): BorrowRecord {
    const tx = this.db.transaction((): BorrowRecord => {
      const book = this.getBookById(bookId);
      if (!book) throw new AppError(404, 'not_found', '图书不存在');

      const check = checkBorrowEligibility({
        availableCopies: book.availableCopies,
        activeCount: this.countActiveBorrows(readerId),
        maxActiveBorrows: this.config.maxActiveBorrows,
      });
      if (!check.ok) throw new AppError(409, check.reason, check.message);

      this.db.prepare('UPDATE books SET available_copies = available_copies - 1 WHERE id = ?').run(bookId);
      const info = this.db
        .prepare("INSERT INTO borrow_records (book_id, reader_id, status, created_at) VALUES (?, ?, 'pending', ?)")
        .run(bookId, readerId, this.clock().toISOString());
      return this.getRecordById(Number(info.lastInsertRowid)) as BorrowRecord;
    });
    return tx();
  }

  /** 管理员审批通过：pending → borrowed，记录审批人，应还日期 = 审批当日 + 借期（30 天）。 */
  approveBorrow(recordId: number, adminId: string): BorrowRecord {
    const tx = this.db.transaction((): BorrowRecord => {
      const record = this.getRecordById(recordId);
      if (!record) throw new AppError(404, 'not_found', '借阅记录不存在');
      if (record.status !== 'pending') throw new AppError(409, 'invalid_state', '该记录不是待审批，不能审批');

      const now = this.clock();
      const dueDate = addDays(toDateStr(now), this.config.loanDays);
      this.db
        .prepare("UPDATE borrow_records SET status = 'borrowed', approved_by = ?, approved_at = ?, due_date = ? WHERE id = ?")
        .run(adminId, now.toISOString(), dueDate, recordId);
      return this.getRecordById(recordId) as BorrowRecord;
    });
    return tx();
  }

  /** 管理员驳回：pending → rejected，保存原因，并把申请时预占的 1 本可借数还回去。 */
  rejectBorrow(recordId: number, adminId: string, reason: string): BorrowRecord {
    const tx = this.db.transaction((): BorrowRecord => {
      const record = this.getRecordById(recordId);
      if (!record) throw new AppError(404, 'not_found', '借阅记录不存在');
      if (record.status !== 'pending') throw new AppError(409, 'invalid_state', '该记录不是待审批，不能审批');

      this.db
        .prepare("UPDATE borrow_records SET status = 'rejected', approved_by = ?, approved_at = ?, reject_reason = ? WHERE id = ?")
        .run(adminId, this.clock().toISOString(), reason, recordId);
      this.db.prepare('UPDATE books SET available_copies = available_copies + 1 WHERE id = ?').run(record.bookId);
      return this.getRecordById(recordId) as BorrowRecord;
    });
    return tx();
  }

  /** 读者归还：borrowed → returned，记录归还时间，并把 1 本可借数加回去。 */
  returnBorrow(recordId: number, readerId: string): BorrowRecord {
    const tx = this.db.transaction((): BorrowRecord => {
      const record = this.getRecordById(recordId);
      if (!record) throw new AppError(404, 'not_found', '借阅记录不存在');
      if (record.readerId !== readerId) throw new AppError(403, 'forbidden', '无权限：只能操作自己的借阅记录');
      if (record.status !== 'borrowed') throw new AppError(409, 'invalid_state', '该记录不是借出中');

      const now = this.clock();
      this.db.prepare("UPDATE borrow_records SET status = 'returned', returned_at = ? WHERE id = ?").run(now.toISOString(), recordId);
      this.db.prepare('UPDATE books SET available_copies = available_copies + 1 WHERE id = ?').run(record.bookId);
      return this.getRecordById(recordId) as BorrowRecord;
    });
    return tx();
  }

  /** 读者续借：只允许 borrowed、未逾期、续借次数未达上限（1 次）的记录，应还日期延后 30 天。 */
  renewBorrow(recordId: number, readerId: string): BorrowRecord {
    const tx = this.db.transaction((): BorrowRecord => {
      const record = this.getRecordById(recordId);
      if (!record) throw new AppError(404, 'not_found', '借阅记录不存在');
      if (record.readerId !== readerId) throw new AppError(403, 'forbidden', '无权限：只能操作自己的借阅记录');
      if (record.status !== 'borrowed') throw new AppError(409, 'invalid_state', '该记录不是借出中');
      if (record.renewCount >= this.config.maxRenewals) throw new AppError(409, 'renew_limit', '每本只能续借 1 次');

      const now = this.clock();
      if (isOverdue(record.status, record.dueDate, now)) throw new AppError(409, 'overdue', '已逾期，不能续借');

      const newDueDate = addDays(record.dueDate as string, this.config.renewDays);
      this.db.prepare('UPDATE borrow_records SET due_date = ?, renew_count = renew_count + 1 WHERE id = ?').run(newDueDate, recordId);
      return this.getRecordById(recordId) as BorrowRecord;
    });
    return tx();
  }

  /** 借阅记录查询：按 status 可选筛选、按 page/pageSize 分页，读时计算每条记录的 overdue。 */
  listBorrows(query: ListBorrowsQuery = {}): ListBorrowsResult {
    const page = query.page ?? 1;
    const pageSize = query.pageSize ?? this.config.defaultPageSize;
    const where: string[] = [];
    const params: unknown[] = [];
    if (query.readerId) {
      where.push('reader_id = ?');
      params.push(query.readerId);
    }
    if (query.status) {
      where.push('status = ?');
      params.push(query.status);
    }
    const whereSql = where.length ? `WHERE ${where.join(' AND ')}` : '';
    const total = (this.db.prepare(`SELECT COUNT(*) AS c FROM borrow_records ${whereSql}`).get(...params) as { c: number }).c;
    const rows = this.db
      .prepare(`SELECT * FROM borrow_records ${whereSql} ORDER BY id ASC LIMIT ? OFFSET ?`)
      .all(...params, pageSize, (page - 1) * pageSize) as BorrowRow[];
    const now = this.clock();
    const items: BorrowView[] = rows.map((row) => ({
      ...mapRecord(row),
      overdue: isOverdue(row.status, row.due_date, now),
    }));
    return { items, total, page, pageSize };
  }
}

export interface ListBorrowsQuery {
  status?: BorrowStatus;
  page?: number;
  pageSize?: number;
  readerId?: string;
}

export interface ListBorrowsResult {
  items: BorrowView[];
  total: number;
  page: number;
  pageSize: number;
}