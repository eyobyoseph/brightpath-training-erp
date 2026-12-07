/**
 * BrightPath console store: support desk slice + ERP slice. All records live in
 * Supabase; local state is an optimistic mirror that is re-hydrated from the
 * database after every write. The Zapier/Make webhook stays a CORS "simple
 * request" (`no-cors` + `text/plain`) so catch-hooks never fail preflight.
 */
import {
  createContext,
  createElement,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useReducer,
} from "react";
import type { ReactNode } from "react";
import { toast } from "sonner";
import {
  COURSES,
  ESCALATION_LABEL,
  PAYMENT_METHODS,
  classifyTicketV2,
  routeDepartment,
} from "./aiSupport";
import { dueDateFromNow, insertInvoice, insertStudent } from "./erpApi";
import { useErpActions } from "./erpStore";
import type { ErpActions } from "./erpStore";
import { reducer, seedState } from "./reducer";
import {
  fetchOperationsManager,
  fetchSupportSnapshot,
  insertActivity,
  insertTicket,
  saveWebhookUrl,
  updateTicketRow,
} from "./supportApi";
import type {
  ActivityEvent,
  AppState,
  CourseId,
  PaymentMethod,
  Ticket,
  TicketStatus,
} from "../types";

export { COURSES, PAYMENT_METHODS };

export type CourseDef = (typeof COURSES)[number];

export const BRAND_NAME = "BrightPath Training";
export const BRAND_TAGLINE = "Sales, enrolment, billing and support in one console";

export const TICKET_STATUSES: TicketStatus[] = [
  "Open",
  "In Progress",
  "Escalated",
  "Resolved",
];

const nowIso = () => new Date().toISOString();

export function formatCurrency(value: number): string {
  const rounded = Math.round(value);
  return `$${rounded.toLocaleString("en-US")}`;
}

export function formatDate(value: string): string {
  const normalized = value.includes("T") ? value : `${value}T00:00:00`;
  const parsed = new Date(normalized);
  if (Number.isNaN(parsed.getTime())) return "—";
  return parsed.toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
  });
}

export function formatClock(value: string): string {
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) return "—";
  return parsed.toLocaleTimeString("en-US", {
    hour: "numeric",
    minute: "2-digit",
  });
}

export function courseById(courseId: CourseId): CourseDef {
  return COURSES.find((course) => course.id === courseId) ?? COURSES[0]!;
}

/* --------------------------------------------------------------- webhooks */

export type WebhookResult = { ok: boolean; message: string };

async function postWebhook(url: string, payload: unknown): Promise<WebhookResult> {
  const target = url.trim();
  if (!target) {
    return { ok: false, message: "Webhook skipped — no URL configured" };
  }
  try {
    // Fire-and-forget: `no-cors` + `text/plain` keeps this a CORS "simple
    // request" so Zapier/Make catch-hooks never trigger a preflight failure.
    // The response is opaque (status 0), so a resolved fetch means dispatched.
    await fetch(target, {
      method: "POST",
      mode: "no-cors",
      headers: { "Content-Type": "text/plain" },
      body: JSON.stringify(payload),
    });
    return { ok: true, message: "Webhook payload dispatched to Zapier/Make" };
  } catch {
    return {
      ok: false,
      message: "Webhook failed — endpoint unreachable (check the URL)",
    };
  }
}

/* ---------------------------------------------------------------- context */

export interface RegisterInput {
  name: string;
  email: string;
  phone: string;
  courseId: CourseId;
  method: PaymentMethod;
}

export interface TicketInput {
  name: string;
  email: string;
  description: string;
}

export interface MutationResult {
  ok: boolean;
  message: string;
}

interface StoreValue extends ErpActions {
  state: AppState;
  remainingSeats: Record<CourseId, number>;
  revenue: number;
  openTickets: number;
  lastEvent: ActivityEvent | null;
  supportLoading: boolean;
  registerStudent: (input: RegisterInput) => MutationResult;
  submitTicket: (input: TicketInput) => Promise<MutationResult>;
  updateTicket: (
    ticketId: string,
    patch: Partial<Pick<Ticket, "status" | "priority" | "suggestedReply" | "department">>,
  ) => void;
  escalateTicket: (ticketId: string) => Promise<MutationResult>;
  setWebhookUrl: (url: string) => void;
  testConnection: () => Promise<WebhookResult>;
  /** Re-reads the whole support slice (tickets, departments, activity). */
  refreshSupport: () => Promise<{ error: string | null }>;
  /** Re-reads support + ERP slices in one pass, used by Refresh Live Metrics. */
  refreshAll: () => Promise<{ error: string | null }>;
  /** Fires a `system_alert` test payload through the untouched postWebhook. */
  sendSystemAlert: () => Promise<WebhookResult>;
  /** Timestamp of the most recent hydrate, shown on the health bar clock. */
  lastSyncAt: string | null;
  dismissWelcome: () => void;
  resetAll: () => void;
}

const StoreContext = createContext<StoreValue | null>(null);

export function StoreProvider({ children }: { children: ReactNode }) {
  const [state, dispatch] = useReducer(reducer, undefined, seedState);
  const [supportLoading, setSupportLoading] = useStateSafe(true);
  const [lastSyncAt, setLastSyncAt] = useStateSafe<string | null>(null);
  const erp = useErpActions(state, dispatch, postWebhook);
  const { refreshErp } = erp;

  /** Re-reads every support record from Supabase and re-hydrates the mirror. */
  const refreshSupport = useCallback(async (): Promise<{ error: string | null }> => {
    setSupportLoading(true);
    const snapshot = await fetchSupportSnapshot();
    dispatch({
      type: "hydrate",
      tickets: snapshot.tickets,
      activity: snapshot.activity,
      departments: snapshot.departments,
      webhookUrl: snapshot.webhookUrl,
    });
    setSupportLoading(false);
    setLastSyncAt(new Date().toISOString());
    if (snapshot.error) toast.error(snapshot.error);
    return { error: snapshot.error };
  }, []);

  // Support records hydrate from Supabase on mount.
  useEffect(() => {
    void refreshSupport();
  }, [refreshSupport]);

  // ERP slice (courses, students, invoices, deals) hydrates from Supabase.
  useEffect(() => {
    void refreshErp();
  }, [refreshErp]);

  const remainingSeats = useMemo(() => {
    const map = {} as Record<CourseId, number>;
    COURSES.forEach((course) => {
      const row = state.erpCourses.find((item) => item.id === course.id);
      map[course.id] = row
        ? Math.max(0, row.seatCapacity - row.seatsEnrolled)
        : course.seats;
    });
    return map;
  }, [state.erpCourses]);

  const revenue = useMemo(
    () =>
      state.invoices
        .filter((invoice) => invoice.status === "Paid")
        .reduce((total, invoice) => total + invoice.totalAmount, 0),
    [state.invoices],
  );

  const openTickets = useMemo(
    () => state.tickets.filter((ticket) => ticket.status !== "Resolved").length,
    [state.tickets],
  );

  const registerStudent = useCallback(
    (input: RegisterInput): MutationResult => {
      const course = courseById(input.courseId);
      if (remainingSeats[input.courseId] <= 0) {
        return {
          ok: false,
          message: `${course.name} is full — no seats remaining. Release a seat or pick another course.`,
        };
      }

      const number = `INV-${state.invoiceSeq}`;
      const unitPrice = course.fee;
      const taxAmount = Math.round(unitPrice * 0.15 * 100) / 100;
      const totalAmount = Math.round((unitPrice + taxAmount) * 100) / 100;

      dispatch({ type: "register", ...input });

      void (async () => {
        const student = await insertStudent({
          name: input.name,
          email: input.email,
          phone: input.phone,
          courseId: input.courseId,
          method: input.method,
          source: "portal",
        });
        if (student.error || !student.data) {
          toast.error(student.error ?? "Student record could not be saved");
          return;
        }
        const invoice = await insertInvoice({
          number,
          studentId: student.data.id,
          customerName: input.name,
          companyName: null,
          courseId: input.courseId,
          unitPrice,
          taxAmount,
          totalAmount,
          dueDate: dueDateFromNow(14),
          seatDeducted: false,
        });
        if (invoice.error) {
          toast.error(invoice.error);
          return;
        }
        dispatch({
          type: "log",
          message: `${number} stored in Supabase — ${formatCurrency(totalAmount)} incl. 15% VAT`,
          level: "success",
          step: "database",
        });
        await refreshErp();
      })();

      void postWebhook(state.webhookUrl, {
        event: "student.registered",
        event_type: "invoice_updated",
        sentAt: nowIso(),
        student: { name: input.name, email: input.email, phone: input.phone },
        course: { id: course.id, name: course.name, fee: course.fee },
        paymentMethod: input.method,
        invoice: {
          number,
          customer: input.name,
          course: course.name,
          unit_price: unitPrice,
          tax_amount: taxAmount,
          total_amount: totalAmount,
          status: "Unpaid",
          due_date: dueDateFromNow(14),
        },
      }).then((result) =>
        dispatch({
          type: "log",
          message: result.message,
          level: result.ok ? "success" : "error",
          step: "webhook",
        }),
      );

      return {
        ok: true,
        message: `${input.name} enrolled in ${course.name} — ${number} raised for ${formatCurrency(totalAmount)}`,
      };
    },
    [refreshErp, remainingSeats, state.invoiceSeq, state.webhookUrl],
  );

  const submitTicket = useCallback(
    async (input: TicketInput): Promise<MutationResult> => {
      const { category, priority } = classifyTicketV2(input.description);
      const department = routeDepartment(category, state.departments);

      const saved = await insertTicket({
        name: input.name,
        email: input.email,
        description: input.description,
        category,
        priority,
        departmentId: department?.id ?? null,
      });

      if (saved.error || !saved.data) {
        const message = saved.error ?? "Ticket could not be saved — try again";
        toast.error(message);
        return { ok: false, message };
      }

      const ticket = saved.data;
      dispatch({ type: "ticketSaved", ticket });
      dispatch({
        type: "log",
        message: `Support ticket ${ticket.ticketCode} received from ${ticket.name}`,
        level: "info",
        step: "trigger",
      });
      dispatch({
        type: "log",
        message: `AI classifier tagged ${ticket.ticketCode} ${category} / ${priority}`,
        level: priority === "Urgent" ? "error" : "success",
        step: "classifier",
      });
      dispatch({
        type: "log",
        message: `${ticket.ticketCode} routed to ${ticket.department}`,
        level: "success",
        step: "database",
      });

      void insertActivity({
        kind: "ticket-created",
        ticketCode: ticket.ticketCode,
        customerName: ticket.name,
        message: `${ticket.ticketCode} created for ${ticket.name} · ${category} · ${priority}`,
      }).then((result) => {
        if (result.error) toast.error(result.error);
      });
      void insertActivity({
        kind: "department-routed",
        ticketCode: ticket.ticketCode,
        customerName: ticket.name,
        message: `${ticket.ticketCode} routed to ${ticket.department} · draft reply ready`,
      }).then((result) => {
        if (result.error) toast.error(result.error);
      });

      const hook = await postWebhook(state.webhookUrl, {
        event: "ticket.created",
        sentAt: nowIso(),
        customer: { name: ticket.name, email: ticket.email },
        ticket: {
          ticket_code: ticket.ticketCode,
          description: ticket.description,
          category: ticket.category,
          priority: ticket.priority,
          department: ticket.department,
        },
      });
      dispatch({
        type: "log",
        message: hook.message,
        level: hook.ok ? "success" : "error",
        step: "webhook",
      });

      return {
        ok: true,
        message: `${ticket.ticketCode} classified as ${category} · ${priority} priority · routed to ${ticket.department}`,
      };
    },
    [state.departments, state.webhookUrl],
  );

  const updateTicket = useCallback(
    (
      ticketId: string,
      patch: Partial<Pick<Ticket, "status" | "priority" | "suggestedReply" | "department">>,
    ) => {
      dispatch({ type: "updateTicket", ticketId, patch });
      const rowPatch: Parameters<typeof updateTicketRow>[1] = {};
      if (patch.status) rowPatch.status = patch.status;
      if (patch.priority) rowPatch.priority = patch.priority;
      if (patch.status || patch.priority) {
        void updateTicketRow(ticketId, rowPatch).then((result) => {
          if (result.error) toast.error(result.error);
        });
      }
    },
    [],
  );

  const escalateTicket = useCallback(
    async (ticketId: string): Promise<MutationResult> => {
      const ticket = state.tickets.find((item) => item.id === ticketId);
      if (!ticket) return { ok: false, message: "Ticket not found" };

      const manager = await fetchOperationsManager();
      if (manager.error) toast.error(manager.error);

      const updated = await updateTicketRow(ticketId, {
        status: "Escalated",
        priority: "Urgent",
        assigned_user_id: manager.data?.id ?? null,
      });
      if (updated.error) {
        toast.error(updated.error);
        return { ok: false, message: updated.error };
      }

      dispatch({
        type: "updateTicket",
        ticketId,
        patch: {
          status: "Escalated",
          priority: "Urgent",
          department: ESCALATION_LABEL,
        },
      });

      const message = `Ticket ${ticket.ticketCode} escalated to ${ESCALATION_LABEL} — priority Urgent`;
      dispatch({ type: "log", message, level: "error", step: "classifier" });
      void insertActivity({
        kind: "escalation",
        ticketCode: ticket.ticketCode,
        customerName: ticket.name,
        message,
      }).then((result) => {
        if (result.error) toast.error(result.error);
      });

      const hook = await postWebhook(state.webhookUrl, {
        event_type: "ticket_escalated",
        sentAt: nowIso(),
        ticket: {
          ticket_code: ticket.ticketCode,
          customer_name: ticket.name,
          customer_email: ticket.email,
          category: ticket.category,
          priority: "Urgent",
          status: "Escalated",
          assigned_to: manager.data?.fullName ?? ESCALATION_LABEL,
        },
      });
      dispatch({
        type: "log",
        message: hook.message,
        level: hook.ok ? "success" : "error",
        step: "webhook",
      });

      return {
        ok: true,
        message: `${ticket.ticketCode} escalated to ${ESCALATION_LABEL} — Urgent`,
      };
    },
    [state.tickets, state.webhookUrl],
  );

  const setWebhookUrl = useCallback((url: string) => {
    dispatch({ type: "setWebhook", url });
    void saveWebhookUrl(url.trim()).then((result) => {
      if (result.error) toast.error(result.error);
    });
  }, []);

  const testConnection = useCallback(async (): Promise<WebhookResult> => {
    dispatch({
      type: "log",
      message: "Test payload sent to automation webhook",
      level: "info",
      step: "webhook",
    });
    const result = await postWebhook(state.webhookUrl, {
      event: "connection.test",
      sentAt: nowIso(),
      source: "BrightPath Training portal",
    });
    dispatch({
      type: "log",
      message: result.message,
      level: result.ok ? "success" : "error",
      step: "webhook",
    });
    return result;
  }, [state.webhookUrl]);

  const refreshAll = useCallback(async (): Promise<{ error: string | null }> => {
    const [support] = await Promise.all([refreshSupport(), refreshErp()]);
    return { error: support.error };
  }, [refreshErp, refreshSupport]);

  const sendSystemAlert = useCallback(async (): Promise<WebhookResult> => {
    dispatch({
      type: "log",
      message: "System alert payload queued for the automation webhook",
      level: "info",
      step: "webhook",
    });
    const result = await postWebhook(state.webhookUrl, {
      event_type: "system_alert",
      event: "system.alert.test",
      sentAt: nowIso(),
      source: "BrightPath Training portal",
      message: "Test alert from Reporting & Monitoring command center",
    });
    dispatch({
      type: "log",
      message: result.message,
      level: result.ok ? "success" : "error",
      step: "webhook",
    });
    return result;
  }, [state.webhookUrl]);

  const dismissWelcome = useCallback(() => dispatch({ type: "dismissWelcome" }), []);
  const resetAll = useCallback(() => dispatch({ type: "reset" }), []);

  const value: StoreValue = {
    ...erp,
    state,
    remainingSeats,
    revenue,
    openTickets,
    lastEvent: state.activity[0] ?? null,
    supportLoading,
    registerStudent,
    submitTicket,
    updateTicket,
    escalateTicket,
    setWebhookUrl,
    testConnection,
    refreshSupport,
    refreshAll,
    sendSystemAlert,
    lastSyncAt,
    dismissWelcome,
    resetAll,
  };

  return createElement(StoreContext.Provider, { value }, children);
}

export function useStore(): StoreValue {
  const context = useContext(StoreContext);
  if (!context) throw new Error("useStore must be used inside <StoreProvider>");
  return context;
}

/** Local alias so the provider can keep `useState` out of the import churn. */
function useStateSafe<T>(initial: T): [T, (next: T) => void] {
  const [value, setValue] = useReducer(
    (_prev: T, next: T) => next,
    initial,
  );
  return [value, setValue];
}