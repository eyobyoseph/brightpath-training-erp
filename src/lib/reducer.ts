/**
 * Pure state transitions for the BrightPath console. Split out of `store.ts`
 * so the provider file stays readable: this module owns the seed state, the
 * action union and the reducer only.
 */
import type {
  ActivityEvent,
  AppState,
  CourseId,
  Deal,
  DealStage,
  Department,
  ErpCourse,
  FlowNodeKey,
  Invoice,
  InvoiceStatus,
  LogLevel,
  PaymentMethod,
  Student,
  Ticket,
} from "../types";
import { COURSES } from "./aiSupport";

export const STATE_VERSION = 1;

const nowIso = () => new Date().toISOString();
const uid = () => Math.random().toString(36).slice(2, 10);
const money = (value: number) => `$${value.toLocaleString("en-US")}`;
const dueIn = (days: number) => {
  const date = new Date();
  date.setDate(date.getDate() + days);
  return date.toISOString().slice(0, 10);
};

export function seedState(): AppState {
  return {
    version: STATE_VERSION,
    students: [],
    invoices: [],
    deals: [],
    erpCourses: [],
    tickets: [],
    activity: [],
    departments: [],
    webhookUrl: "",
    invoiceSeq: 1001,
    welcome: null,
  };
}

type NewEvent = { message: string; level: LogLevel; step: FlowNodeKey };

function withActivity(state: AppState, events: NewEvent[]): ActivityEvent[] {
  const fresh: ActivityEvent[] = events.map((event) => ({
    id: uid(),
    at: nowIso(),
    ...event,
  }));
  return [...fresh.reverse(), ...state.activity].slice(0, 50);
}

export type Action =
  | {
      type: "register";
      name: string;
      email: string;
      phone: string;
      courseId: CourseId;
      method: PaymentMethod;
    }
  | { type: "ticketSaved"; ticket: Ticket }
  | {
      type: "hydrate";
      tickets: Ticket[];
      activity: ActivityEvent[];
      departments: Department[];
      webhookUrl: string;
    }
  | {
      type: "erpHydrate";
      courses: ErpCourse[];
      students: Student[];
      invoices: Invoice[];
      deals: Deal[];
    }
  | { type: "dealSaved"; deal: Deal }
  | { type: "dealStage"; dealId: string; stage: DealStage; updatedAt: string }
  | { type: "studentSaved"; student: Student }
  | { type: "invoiceSaved"; invoice: Invoice }
  | {
      type: "invoiceStatus";
      invoiceId: string;
      status: InvoiceStatus;
      paidAt?: string | null;
      reminderSentAt?: string | null;
      seatDeducted?: boolean;
    }
  | { type: "courseStock"; courseId: CourseId; seatsEnrolled: number; kitStock: number }
  | {
      type: "updateTicket";
      ticketId: string;
      patch: Partial<Pick<Ticket, "status" | "priority" | "suggestedReply" | "department">>;
    }
  | { type: "setWebhook"; url: string }
  | { type: "log"; message: string; level: LogLevel; step: FlowNodeKey }
  | { type: "dismissWelcome" }
  | { type: "reset" };

function nextSeqFrom(invoices: Invoice[], fallback: number): number {
  return invoices.reduce((highest, invoice) => {
    const digits = /(\d+)/.exec(invoice.number);
    return digits ? Math.max(highest, Number(digits[1]) + 1) : highest;
  }, fallback);
}

export function reducer(state: AppState, action: Action): AppState {
  switch (action.type) {
    case "register": {
      const course = COURSES.find((item) => item.id === action.courseId) ?? COURSES[0]!;
      const unitPrice = course.fee;
      const taxAmount = Math.round(unitPrice * 0.15 * 100) / 100;
      const totalAmount = Math.round((unitPrice + taxAmount) * 100) / 100;
      const invoiceNumber = `INV-${state.invoiceSeq}`;
      const createdAt = nowIso();
      const student: Student = {
        id: uid(),
        name: action.name,
        email: action.email,
        phone: action.phone,
        courseId: action.courseId,
        method: action.method,
        createdAt,
      };
      const invoice: Invoice = {
        id: uid(),
        number: invoiceNumber,
        studentId: student.id,
        studentName: student.name,
        companyName: null,
        courseId: action.courseId,
        unitPrice,
        taxAmount,
        totalAmount,
        status: "Unpaid",
        createdAt,
        dueDate: dueIn(14),
        paidAt: null,
        reminderSentAt: null,
        seatDeducted: false,
      };
      return {
        ...state,
        students: [student, ...state.students],
        invoices: [invoice, ...state.invoices],
        invoiceSeq: state.invoiceSeq + 1,
        welcome: {
          name: student.name,
          course: course.name,
          invoiceNumber,
          email: student.email,
        },
        activity: withActivity(state, [
          {
            message: `Enrolment captured — ${student.name} joined ${course.name}`,
            level: "success",
            step: "trigger",
          },
          {
            message: `${invoiceNumber} opened as Unpaid (${money(totalAmount)} incl. 15% VAT)`,
            level: "info",
            step: "database",
          },
          {
            message: "Registration payload queued → POST to automation webhook",
            level: "info",
            step: "webhook",
          },
        ]),
      };
    }
    case "ticketSaved":
      return { ...state, tickets: [action.ticket, ...state.tickets] };
    case "hydrate":
      return {
        ...state,
        tickets: action.tickets,
        activity: action.activity,
        departments: action.departments,
        webhookUrl: action.webhookUrl,
      };
    case "erpHydrate":
      return {
        ...state,
        erpCourses: action.courses,
        students: action.students,
        invoices: action.invoices,
        deals: action.deals,
        invoiceSeq: nextSeqFrom(action.invoices, 1001),
      };
    case "dealSaved":
      return { ...state, deals: [action.deal, ...state.deals] };
    case "dealStage":
      return {
        ...state,
        deals: state.deals.map((deal) =>
          deal.id === action.dealId
            ? { ...deal, stage: action.stage, updatedAt: action.updatedAt }
            : deal,
        ),
      };
    case "studentSaved":
      return { ...state, students: [action.student, ...state.students] };
    case "invoiceSaved":
      return {
        ...state,
        invoices: [action.invoice, ...state.invoices],
        invoiceSeq: nextSeqFrom([action.invoice], state.invoiceSeq),
      };
    case "invoiceStatus":
      return {
        ...state,
        invoices: state.invoices.map((invoice) =>
          invoice.id === action.invoiceId
            ? {
                ...invoice,
                status: action.status,
                paidAt:
                  action.paidAt !== undefined ? action.paidAt : invoice.paidAt,
                reminderSentAt:
                  action.reminderSentAt !== undefined
                    ? action.reminderSentAt
                    : invoice.reminderSentAt,
                seatDeducted:
                  action.seatDeducted !== undefined
                    ? action.seatDeducted
                    : invoice.seatDeducted,
              }
            : invoice,
        ),
      };
    case "courseStock":
      return {
        ...state,
        erpCourses: state.erpCourses.map((course) =>
          course.id === action.courseId
            ? {
                ...course,
                seatsEnrolled: action.seatsEnrolled,
                kitStock: action.kitStock,
              }
            : course,
        ),
      };
    case "updateTicket":
      return {
        ...state,
        tickets: state.tickets.map((ticket) =>
          ticket.id === action.ticketId ? { ...ticket, ...action.patch } : ticket,
        ),
      };
    case "setWebhook":
      return {
        ...state,
        webhookUrl: action.url,
        activity: withActivity(state, [
          {
            message: action.url
              ? "Automation webhook URL saved"
              : "Automation webhook URL cleared",
            level: "info",
            step: "webhook",
          },
        ]),
      };
    case "log":
      return {
        ...state,
        activity: withActivity(state, [
          { message: action.message, level: action.level, step: action.step },
        ]),
      };
    case "dismissWelcome":
      return { ...state, welcome: null };
    case "reset":
      return seedState();
    default:
      return state;
  }
}