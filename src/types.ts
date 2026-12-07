/**
 * Shared data contract for the BrightPath Training operations console.
 * Every literal union below is used by the store, the badges and the filters
 * so records can never drift apart.
 */

export type TabKey = "portal" | "erp" | "support" | "automation";

export type CourseId =
  | "data-analytics"
  | "ai-automation"
  | "it-support"
  | "cloud-erp";

export type PaymentMethod = "Card" | "Bank Transfer" | "Cash";

export type InvoiceStatus = "Unpaid" | "Paid" | "Void";

/** Sales pipeline columns — these exact strings live in `erp_deals.stage`. */
export type DealStage = "Lead" | "Quote Sent" | "Confirmed Sale" | "Completed";

export type DealType = "Corporate" | "Individual";

export type TicketCategory =
  | "Billing & Invoices"
  | "Technical Support"
  | "Course & Registration"
  | "General Inquiry";

export type TicketPriority = "Urgent" | "High" | "Normal";

export type TicketStatus = "Open" | "In Progress" | "Escalated" | "Resolved";

export type LogLevel = "success" | "error" | "info";

/** Keys of the automation flow diagram, used to highlight live activity. */
export type FlowNodeKey =
  | "trigger"
  | "database"
  | "webhook"
  | "classifier"
  | "delivery";

export interface CourseDef {
  id: CourseId;
  name: string;
  fee: number;
  seats: number;
  summary: string;
  duration: string;
}

export interface Student {
  id: string;
  name: string;
  email: string;
  phone: string;
  courseId: CourseId;
  method: PaymentMethod;
  createdAt: string;
}

export interface Invoice {
  id: string;
  /** Human readable, monospace: INV-1001 */
  number: string;
  studentId: string | null;
  /** Maps `erp_invoices.customer_name`. */
  studentName: string;
  companyName: string | null;
  courseId: CourseId;
  /** Net price before VAT. */
  unitPrice: number;
  /** 15% of `unitPrice`, already rounded to 2 decimals. */
  taxAmount: number;
  totalAmount: number;
  status: InvoiceStatus;
  createdAt: string;
  /** `YYYY-MM-DD`, created date + 14 days. */
  dueDate: string;
  paidAt: string | null;
  reminderSentAt: string | null;
  /** Guards the one-time seat/kit deduction. */
  seatDeducted: boolean;
}

/** A course row from `erp_courses` with live seat and kit stock. */
export interface ErpCourse {
  id: CourseId;
  name: string;
  summary: string;
  duration: string;
  fee: number;
  seatCapacity: number;
  seatsEnrolled: number;
  kitStock: number;
}

/** A row from the `erp_deals` sales pipeline. */
export interface Deal {
  id: string;
  customerName: string;
  companyName: string | null;
  contactEmail: string;
  dealType: DealType;
  courseId: CourseId;
  value: number;
  stage: DealStage;
  updatedAt: string;
}

export interface Ticket {
  id: string;
  /** Human readable, monospace: TCK-1049 */
  ticketCode: string;
  name: string;
  email: string;
  description: string;
  category: TicketCategory;
  priority: TicketPriority;
  status: TicketStatus;
  /** Owning team resolved from the `departments` rows, or the Tier 2 label. */
  department: string;
  departmentId: string | null;
  suggestedReply: string;
  createdAt: string;
}

export interface Department {
  id: string;
  name: string;
  leadEmail: string | null;
  slackChannel: string | null;
}

export interface ActivityEvent {
  id: string;
  /** ISO timestamp. */
  at: string;
  message: string;
  level: LogLevel;
  step: FlowNodeKey;
}

export interface WelcomeBanner {
  name: string;
  course: string;
  invoiceNumber: string;
  email: string;
}

export interface AppState {
  version: number;
  students: Student[];
  invoices: Invoice[];
  deals: Deal[];
  erpCourses: ErpCourse[];
  tickets: Ticket[];
  activity: ActivityEvent[];
  departments: Department[];
  webhookUrl: string;
  /** Next invoice sequence number, starts at 1001. */
  invoiceSeq: number;
  welcome: WelcomeBanner | null;
}