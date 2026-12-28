export type Role = 'reader' | 'admin';

export interface Actor {
  id: string;
  role: Role;
}

export type BorrowStatus = 'pending' | 'borrowed' | 'rejected' | 'returned';

export interface Book {
  id: number;
  title: string;
  isbn: string;
  totalCopies: number;
  availableCopies: number;
  createdAt: string;
}

export interface BorrowRecord {
  id: number;
  bookId: number;
  readerId: string;
  status: BorrowStatus;
  createdAt: string;
  approvedBy: string | null;
  approvedAt: string | null;
  dueDate: string | null;
  returnedAt: string | null;
  rejectReason: string | null;
  renewCount: number;
}

export interface BorrowView extends BorrowRecord {
  overdue: boolean;
}