/**
 * ERP mutations: sales pipeline, invoicing and stock movements. Kept out of
 * `store.ts` so the provider stays readable. Every action talks to Supabase,
 * dispatches an optimistic local update, fires a `text/plain` no-cors webhook
 * and records an activity event — the same pattern as `escalateTicket`.
 */
import { useCallback } from "react";
import type { Dispatch } from "react";
import { toast } from "sonner";
import { COURSES } from "./aiSupport";
import {
  adjustCourseStock,
  dueDateFromNow,
  fetchErpSnapshot,
  insertDeal,
  insertInvoice,
  insertStudent,
  updateDealStage,
  updateInvoiceRow,
} from "./erpApi";
import type { Action } from "./reducer";
import { insertActivity } from "./supportApi";
import type { AppState, CourseId, DealStage, DealType } from "../types";

export interface MutationResult {
  ok: boolean;
  message: string;
}

type WebhookFn = (
  url: string,
  payload: unknown,
) => Promise<{ ok: boolean; message: string }>;

export interface NewDealFormInput {
  customerName: string;
  companyName: string;
  contactEmail: string;
  dealType: DealType;
  courseId: CourseId;
  value: number;
}

export interface NewInvoiceFormInput {
  studentId: string | null;
  customerName: string;
  companyName: string;
  courseId: CourseId;
  unitPrice: number;
}

export interface ErpActions {
  createDeal: (input: NewDealFormInput) => Promise<MutationResult>;
  advanceDeal: (dealId: string, stage: DealStage) => Promise<MutationResult>;
  generateInvoice: (input: NewInvoiceFormInput) => Promise<MutationResult>;
  markPaid: (invoiceId: string) => Promise<MutationResult>;
  sendReminder: (invoiceId: string) => Promise<MutationResult>;
  voidInvoice: (invoiceId: string) => Promise<MutationResult>;
  refreshErp: () => Promise<void>;
}

const money = (value: number) => `$${value.toLocaleString("en-US")}`;
const withVat = (unitPrice: number) => {
  const taxAmount = Math.round(unitPrice * 0.15 * 100) / 100;
  return { taxAmount, totalAmount: Math.round((unitPrice + taxAmount) * 100) / 100 };
};
const refOf = (id: string) => id.slice(0, 8).toUpperCase();

export function useErpActions(
  state: AppState,
  dispatch: Dispatch<Action>,
  postWebhook: WebhookFn,
): ErpActions {
  const courseRow = (courseId: CourseId) =>
    state.erpCourses.find((course) => course.id === courseId);
  const staticCourse = (courseId: CourseId) =>
    COURSES.find((course) => course.id === courseId);

  const courseName = (courseId: CourseId) =>
    courseRow(courseId)?.name ?? staticCourse(courseId)?.name ?? "Training programme";

  const courseFee = (courseId: CourseId) =>
    courseRow(courseId)?.fee ?? staticCourse(courseId)?.fee ?? 0;

  const seatsLeft = (courseId: CourseId) => {
    const row = courseRow(courseId);
    if (!row) return staticCourse(courseId)?.seats ?? 0;
    return Math.max(0, row.seatCapacity - row.seatsEnrolled);
  };

  const kitsLeft = (courseId: CourseId) => courseRow(courseId)?.kitStock ?? 0;

  const refreshErp = useCallback(async () => {
    const snapshot = await fetchErpSnapshot();
    dispatch({
      type: "erpHydrate",
      courses: snapshot.courses,
      students: snapshot.students,
      invoices: snapshot.invoices,
      deals: snapshot.deals,
    });
    if (snapshot.error) toast.error(snapshot.error);
  }, [dispatch]);

  const record = useCallback(
    (kind: string, code: string, customerName: string, message: string) => {
      dispatch({ type: "log", message, level: "info", step: "database" });
      void insertActivity({ kind, ticketCode: code, customerName, message }).then(
        (result) => {
          if (result.error) toast.error(result.error);
        },
      );
    },
    [dispatch],
  );

  const fireHook = useCallback(
    async (payload: unknown) => {
      const result = await postWebhook(state.webhookUrl, payload);
      dispatch({
        type: "log",
        message: result.message,
        level: result.ok ? "success" : "error",
        step: "webhook",
      });
      return result;
    },
    [dispatch, postWebhook, state.webhookUrl],
  );

  const applyStock = useCallback(
    async (courseId: CourseId, seatDelta: number, kitDelta: number) => {
      const stock = await adjustCourseStock(courseId, seatDelta, kitDelta);
      if (stock.error) toast.error(stock.error);
      if (stock.data) {
        dispatch({
          type: "courseStock",
          courseId: stock.data.courseId,
          seatsEnrolled: stock.data.seatsEnrolled,
          kitStock: stock.data.kitStock,
        });
      }
    },
    [dispatch],
  );

  const createDeal = useCallback(
    async (input: NewDealFormInput): Promise<MutationResult> => {
      if (!input.customerName) {
        return { ok: false, message: "A customer name is required" };
      }
      if (!input.contactEmail) {
        return { ok: false, message: "A contact email is required" };
      }
      const saved = await insertDeal({
        customerName: input.customerName,
        companyName: input.companyName.trim() || null,
        contactEmail: input.contactEmail,
        dealType: input.dealType,
        courseId: input.courseId,
        value: input.value,
      });
      if (saved.error || !saved.data) {
        const message = saved.error ?? "Deal could not be saved — try again";
        toast.error(message);
        return { ok: false, message };
      }
      const deal = saved.data;
      dispatch({ type: "dealSaved", deal });
      record(
        "sales-updated",
        refOf(deal.id),
        deal.customerName,
        `New ${deal.dealType.toLowerCase()} deal — ${deal.customerName} · ${courseName(
          deal.courseId,
        )} · Lead`,
      );
      await fireHook({
        event_type: "sales_updated",
        action: "deal_created",
        sentAt: new Date().toISOString(),
        deal: {
          id: deal.id,
          customer_name: deal.customerName,
          company_name: deal.companyName,
          contact_email: deal.contactEmail,
          deal_type: deal.dealType,
          course: courseName(deal.courseId),
          course_id: deal.courseId,
          value: deal.value,
          stage: deal.stage,
        },
      });
      return { ok: true, message: `${deal.customerName} added to the pipeline as a Lead` };
    },
    [courseName, dispatch, fireHook, record],
  );

  const advanceDeal = useCallback(
    async (dealId: string, stage: DealStage): Promise<MutationResult> => {
      const deal = state.deals.find((item) => item.id === dealId);
      if (!deal) return { ok: false, message: "Deal not found" };
      if (deal.stage === stage) {
        return { ok: true, message: `${deal.customerName} is already ${stage}` };
      }
      const confirming = stage === "Confirmed Sale";
      if (confirming) {
        if (seatsLeft(deal.courseId) <= 0) {
          const message = `${courseName(
            deal.courseId,
          )} has no seats left — release a seat before confirming this sale`;
          toast.error(message);
          return { ok: false, message };
        }
        if (kitsLeft(deal.courseId) <= 0) {
          const message = `Training kits for ${courseName(
            deal.courseId,
          )} are out of stock — reorder before confirming`;
          toast.error(message);
          return { ok: false, message };
        }
      }

      const moved = await updateDealStage(dealId, stage);
      if (moved.error) {
        toast.error(moved.error);
        return { ok: false, message: moved.error };
      }
      const updatedAt = new Date().toISOString();
      dispatch({ type: "dealStage", dealId, stage, updatedAt });
      record(
        "sales-updated",
        refOf(deal.id),
        deal.customerName,
        `Deal advanced to ${stage} — ${deal.customerName} · ${courseName(deal.courseId)}`,
      );
      await fireHook({
        event_type: "sales_updated",
        action: "stage_changed",
        sentAt: updatedAt,
        deal: {
          id: deal.id,
          customer_name: deal.customerName,
          company_name: deal.companyName,
          contact_email: deal.contactEmail,
          deal_type: deal.dealType,
          course: courseName(deal.courseId),
          course_id: deal.courseId,
          value: deal.value,
          stage,
        },
      });

      if (!confirming) {
        return { ok: true, message: `${deal.customerName} moved to ${stage}` };
      }

      const student = await insertStudent({
        name: deal.customerName,
        email: deal.contactEmail,
        phone: "",
        courseId: deal.courseId,
        method: deal.dealType === "Corporate" ? "Bank Transfer" : "Card",
        source: "sales",
      });
      if (student.error || !student.data) {
        const message = student.error ?? "Roster record could not be created";
        toast.error(message);
        await refreshErp();
        return { ok: false, message };
      }
      dispatch({ type: "studentSaved", student: student.data });

      const unitPrice = deal.value > 0 ? deal.value : courseFee(deal.courseId);
      const { taxAmount, totalAmount } = withVat(unitPrice);
      const number = `INV-${state.invoiceSeq}`;
      const invoice = await insertInvoice({
        number,
        studentId: student.data.id,
        customerName: deal.customerName,
        companyName: deal.companyName,
        courseId: deal.courseId,
        unitPrice,
        taxAmount,
        totalAmount,
        dueDate: dueDateFromNow(14),
        seatDeducted: true,
      });
      if (invoice.error || !invoice.data) {
        const message = invoice.error ?? "Invoice could not be generated";
        toast.error(message);
        await refreshErp();
        return { ok: false, message };
      }
      const row = invoice.data;
      dispatch({ type: "invoiceSaved", invoice: row });
      await applyStock(deal.courseId, 1, -1);

      record(
        "invoice-updated",
        row.number,
        row.studentName,
        `${row.number} generated for ${row.studentName} — ${money(totalAmount)} incl. 15% VAT`,
      );
      await fireHook({
        event_type: "invoice_updated",
        action: "generated",
        sentAt: new Date().toISOString(),
        invoice: {
          number: row.number,
          customer: row.studentName,
          company: row.companyName,
          course: courseName(row.courseId),
          unit_price: row.unitPrice,
          tax_amount: row.taxAmount,
          total_amount: row.totalAmount,
          status: row.status,
          due_date: row.dueDate,
        },
      });

      return {
        ok: true,
        message: `${deal.customerName} confirmed — roster updated, ${number} raised, 1 seat + 1 kit deducted`,
      };
    },
    [applyStock, courseFee, courseName, dispatch, fireHook, kitsLeft, record, refreshErp, seatsLeft, state.deals, state.invoiceSeq],
  );

  const generateInvoice = useCallback(
    async (input: NewInvoiceFormInput): Promise<MutationResult> => {
      if (!input.customerName) {
        return { ok: false, message: "Pick a customer or type a name first" };
      }
      const unitPrice = input.unitPrice > 0 ? input.unitPrice : courseFee(input.courseId);
      const { taxAmount, totalAmount } = withVat(unitPrice);
      const number = `INV-${state.invoiceSeq}`;
      const saved = await insertInvoice({
        number,
        studentId: input.studentId,
        customerName: input.customerName,
        companyName: input.companyName.trim() || null,
        courseId: input.courseId,
        unitPrice,
        taxAmount,
        totalAmount,
        dueDate: dueDateFromNow(14),
        seatDeducted: false,
      });
      if (saved.error || !saved.data) {
        const message = saved.error ?? "Invoice could not be generated";
        toast.error(message);
        return { ok: false, message };
      }
      dispatch({ type: "invoiceSaved", invoice: saved.data });
      record(
        "invoice-updated",
        saved.data.number,
        saved.data.studentName,
        `${saved.data.number} generated for ${saved.data.studentName} — ${money(totalAmount)} incl. 15% VAT`,
      );
      await fireHook({
        event_type: "invoice_updated",
        action: "generated",
        sentAt: new Date().toISOString(),
        invoice: {
          number: saved.data.number,
          customer: saved.data.studentName,
          company: saved.data.companyName,
          course: courseName(saved.data.courseId),
          unit_price: unitPrice,
          tax_amount: taxAmount,
          total_amount: totalAmount,
          status: saved.data.status,
          due_date: saved.data.dueDate,
        },
      });
      return {
        ok: true,
        message: `${number} generated — ${money(totalAmount)} due in 14 days`,
      };
    },
    [courseFee, courseName, dispatch, fireHook, record, state.invoiceSeq],
  );

  const markPaid = useCallback(
    async (invoiceId: string): Promise<MutationResult> => {
      const invoice = state.invoices.find((item) => item.id === invoiceId);
      if (!invoice) return { ok: false, message: "Invoice not found" };
      if (invoice.status !== "Unpaid") {
        return { ok: false, message: `${invoice.number} is already ${invoice.status}` };
      }
      const paidAt = new Date().toISOString();
      const deduct = !invoice.seatDeducted;
      const updated = await updateInvoiceRow(invoiceId, {
        status: "Paid",
        paidAt,
        seatDeducted: deduct ? true : invoice.seatDeducted,
      });
      if (updated.error) {
        toast.error(updated.error);
        return { ok: false, message: updated.error };
      }
      dispatch({
        type: "invoiceStatus",
        invoiceId,
        status: "Paid",
        paidAt,
        seatDeducted: deduct ? true : invoice.seatDeducted,
      });
      if (deduct) await applyStock(invoice.courseId, 1, -1);
      record(
        "invoice-updated",
        invoice.number,
        invoice.studentName,
        `${invoice.number} marked Paid — ${money(invoice.totalAmount)} booked to revenue`,
      );
      await fireHook({
        event_type: "invoice_updated",
        action: "marked_paid",
        sentAt: paidAt,
        invoice: {
          number: invoice.number,
          customer: invoice.studentName,
          company: invoice.companyName,
          course: courseName(invoice.courseId),
          unit_price: invoice.unitPrice,
          tax_amount: invoice.taxAmount,
          total_amount: invoice.totalAmount,
          status: "Paid",
          due_date: invoice.dueDate,
        },
      });
      return {
        ok: true,
        message: `${invoice.number} marked Paid — ${money(invoice.totalAmount)} recognised`,
      };
    },
    [applyStock, courseName, dispatch, fireHook, record, state.invoices],
  );

  const sendReminder = useCallback(
    async (invoiceId: string): Promise<MutationResult> => {
      const invoice = state.invoices.find((item) => item.id === invoiceId);
      if (!invoice) return { ok: false, message: "Invoice not found" };
      if (invoice.status !== "Unpaid") {
        return { ok: false, message: `${invoice.number} is ${invoice.status} — no reminder needed` };
      }
      const reminderSentAt = new Date().toISOString();
      const updated = await updateInvoiceRow(invoiceId, { reminderSentAt });
      if (updated.error) {
        toast.error(updated.error);
        return { ok: false, message: updated.error };
      }
      dispatch({ type: "invoiceStatus", invoiceId, status: "Unpaid", reminderSentAt });
      record(
        "followup-reminder",
        invoice.number,
        invoice.studentName,
        `Payment reminder sent for ${invoice.number} — ${money(invoice.totalAmount)} still outstanding`,
      );
      await fireHook({
        event_type: "invoice_updated",
        action: "payment_reminder",
        sentAt: reminderSentAt,
        invoice: {
          number: invoice.number,
          customer: invoice.studentName,
          course: courseName(invoice.courseId),
          total_amount: invoice.totalAmount,
          status: invoice.status,
          due_date: invoice.dueDate,
        },
      });
      return { ok: true, message: `Reminder sent for ${invoice.number}` };
    },
    [courseName, dispatch, fireHook, record, state.invoices],
  );

  const voidInvoice = useCallback(
    async (invoiceId: string): Promise<MutationResult> => {
      const invoice = state.invoices.find((item) => item.id === invoiceId);
      if (!invoice) return { ok: false, message: "Invoice not found" };
      if (invoice.status === "Void") {
        return { ok: false, message: `${invoice.number} is already void` };
      }
      const released = invoice.seatDeducted;
      const updated = await updateInvoiceRow(invoiceId, {
        status: "Void",
        seatDeducted: false,
      });
      if (updated.error) {
        toast.error(updated.error);
        return { ok: false, message: updated.error };
      }
      dispatch({ type: "invoiceStatus", invoiceId, status: "Void", seatDeducted: false });
      if (released) await applyStock(invoice.courseId, -1, 1);
      const message = released
        ? `${invoice.number} voided — 1 seat and 1 kit released back to ${courseName(
            invoice.courseId,
          )}`
        : `${invoice.number} voided and removed from receivables`;
      record("invoice-updated", invoice.number, invoice.studentName, message);
      await fireHook({
        event_type: "invoice_updated",
        action: "voided",
        sentAt: new Date().toISOString(),
        invoice: {
          number: invoice.number,
          customer: invoice.studentName,
          course: courseName(invoice.courseId),
          total_amount: invoice.totalAmount,
          status: "Void",
          due_date: invoice.dueDate,
        },
      });
      return { ok: true, message };
    },
    [applyStock, courseName, dispatch, fireHook, record, state.invoices],
  );

  return {
    createDeal,
    advanceDeal,
    generateInvoice,
    markPaid,
    sendReminder,
    voidInvoice,
    refreshErp,
  };
}