import type { DB } from '../infra/db.js';
import { limits as defaultLimits, type Limits } from './config.js';
import { AppError } from './errors.js';
import { checkBorrowEligibility, toDateStr } from './rules.js';
import type { Book, BorrowRecord, BorrowStatus } from './types.js';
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

  /** 迭代 2 的最小读取口：读者看自己的全部记录，管理员看全部。筛选/分页/逾期留给迭代 6。 */
  listBorrows(readerId?: string): BorrowRecord[] {
    const rows = readerId
      ? (this.db.prepare('SELECT * FROM borrow_records WHERE reader_id = ? ORDER BY id ASC').all(readerId) as BorrowRow[])
      : (this.db.prepare('SELECT * FROM borrow_records ORDER BY id ASC').all() as BorrowRow[]);
    return rows.map(mapRecord);
  }
}