/**
 * Supabase data layer for the ERP slice: courses, students, invoices and the
 * sales pipeline. Every function returns `{ data, error }` and never throws so
 * callers can toast the message and refresh state. snake_case columns are
 * mapped to camelCase types here and nowhere else.
 */
import { supabase } from "../integrations/supabase/client";
import type {
  CourseId,
  Deal,
  DealStage,
  DealType,
  ErpCourse,
  Invoice,
  InvoiceStatus,
  PaymentMethod,
  Student,
} from "../types";

export interface Result<T> {
  data: T | null;
  error: string | null;
}

const COURSE_IDS: CourseId[] = [
  "data-analytics",
  "ai-automation",
  "it-support",
  "cloud-erp",
];

const STAGES: DealStage[] = ["Lead", "Quote Sent", "Confirmed Sale", "Completed"];
const METHODS: PaymentMethod[] = ["Card", "Bank Transfer", "Cash"];

interface ErpCourseRow {
  id: string | null;
  name: string | null;
  summary: string | null;
  duration: string | null;
  fee: number | string | null;
  seat_capacity: number | string | null;
  seats_enrolled: number | string | null;
  kit_stock: number | string | null;
}

interface ErpStudentRow {
  id: string;
  name: string | null;
  email: string | null;
  phone: string | null;
  course_id: string | null;
  payment_method: string | null;
  created_at: string | null;
}

interface ErpInvoiceRow {
  id: string;
  number: string | null;
  student_id: string | null;
  customer_name: string | null;
  company_name: string | null;
  course_id: string | null;
  unit_price: number | string | null;
  tax_amount: number | string | null;
  total_amount: number | string | null;
  status: string | null;
  due_date: string | null;
  paid_at: string | null;
  reminder_sent_at: string | null;
  seat_deducted: boolean | null;
  created_at: string | null;
}

interface ErpDealRow {
  id: string;
  customer_name: string | null;
  company_name: string | null;
  contact_email: string | null;
  deal_type: string | null;
  course_id: string | null;
  value: number | string | null;
  stage: string | null;
  updated_at: string | null;
  created_at: string | null;
}

/* ------------------------------------------------------------------ helpers */

export function toCourseId(value: string | null | undefined): CourseId {
  return COURSE_IDS.find((id) => id === (value ?? "").trim()) ?? "data-analytics";
}

function num(value: number | string | null | undefined, fallback = 0): number {
  if (typeof value === "number") return Number.isFinite(value) ? value : fallback;
  if (typeof value === "string" && value.trim() !== "") {
    const parsed = Number(value);
    if (Number.isFinite(parsed)) return parsed;
  }
  return fallback;
}

function count(value: number | string | null | undefined): number {
  return Math.max(0, Math.round(num(value, 0)));
}

function toIso(value: string | null | undefined): string {
  if (!value) return new Date().toISOString();
  const normalized = value.replace(" ", "T").replace(/(\.\d{3})\d+/, "$1");
  const parsed = new Date(normalized);
  return Number.isNaN(parsed.getTime()) ? new Date().toISOString() : parsed.toISOString();
}

function toStatus(value: string | null | undefined): InvoiceStatus {
  const next = (value ?? "").trim().toLowerCase();
  if (next === "paid") return "Paid";
  if (next === "void") return "Void";
  return "Unpaid";
}

function toStage(value: string | null | undefined): DealStage {
  const next = (value ?? "").trim().toLowerCase();
  return STAGES.find((stage) => stage.toLowerCase() === next) ?? "Lead";
}

function toMethod(value: string | null | undefined): PaymentMethod {
  const next = (value ?? "").trim().toLowerCase();
  return METHODS.find((method) => method.toLowerCase() === next) ?? "Card";
}

/** `YYYY-MM-DD` due date, `days` from today. */
export function dueDateFromNow(days = 14): string {
  const date = new Date();
  date.setDate(date.getDate() + days);
  return date.toISOString().slice(0, 10);
}

/** Short, timezone-safe label for a `YYYY-MM-DD` date. */
export function formatDue(value: string | null | undefined): string {
  if (!value) return "—";
  const parsed = new Date(`${value.slice(0, 10)}T00:00:00`);
  if (Number.isNaN(parsed.getTime())) return "—";
  return parsed.toLocaleDateString("en-US", { month: "short", day: "numeric" });
}

/* -------------------------------------------------------------- normalisers */

function normalizeCourse(row: ErpCourseRow): ErpCourse {
  return {
    id: toCourseId(row.id),
    name: row.name?.trim() || "Training programme",
    summary: row.summary?.trim() || "",
    duration: row.duration?.trim() || "",
    fee: num(row.fee),
    seatCapacity: count(row.seat_capacity),
    seatsEnrolled: count(row.seats_enrolled),
    kitStock: count(row.kit_stock),
  };
}

function normalizeStudent(row: ErpStudentRow): Student {
  return {
    id: row.id,
    name: row.name?.trim() || "Unnamed student",
    email: row.email?.trim() || "",
    phone: row.phone?.trim() || "",
    courseId: toCourseId(row.course_id),
    method: toMethod(row.payment_method),
    createdAt: toIso(row.created_at),
  };
}

function normalizeInvoice(row: ErpInvoiceRow): Invoice {
  return {
    id: row.id,
    number: row.number?.trim() || `INV-${row.id.slice(0, 4).toUpperCase()}`,
    studentId: row.student_id,
    studentName: row.customer_name?.trim() || "Unnamed customer",
    companyName: row.company_name?.trim() || null,
    courseId: toCourseId(row.course_id),
    unitPrice: num(row.unit_price),
    taxAmount: num(row.tax_amount),
    totalAmount: num(row.total_amount),
    status: toStatus(row.status),
    createdAt: toIso(row.created_at),
    dueDate: row.due_date ? row.due_date.slice(0, 10) : dueDateFromNow(),
    paidAt: row.paid_at ? toIso(row.paid_at) : null,
    reminderSentAt: row.reminder_sent_at ? toIso(row.reminder_sent_at) : null,
    seatDeducted: Boolean(row.seat_deducted),
  };
}

function normalizeDeal(row: ErpDealRow): Deal {
  return {
    id: row.id,
    customerName: row.customer_name?.trim() || "Unnamed customer",
    companyName: row.company_name?.trim() || null,
    contactEmail: row.contact_email?.trim() || "",
    dealType: (row.deal_type ?? "").trim() === "Corporate" ? "Corporate" : "Individual",
    courseId: toCourseId(row.course_id),
    value: num(row.value),
    stage: toStage(row.stage),
    updatedAt: toIso(row.updated_at ?? row.created_at),
  };
}

/* -------------------------------------------------------------------- reads */

export interface ErpSnapshot {
  courses: ErpCourse[];
  students: Student[];
  invoices: Invoice[];
  deals: Deal[];
  error: string | null;
}

/** One round-trip for the whole ERP slice. */
export async function fetchErpSnapshot(): Promise<ErpSnapshot> {
  const [courses, students, invoices, deals] = await Promise.all([
    supabase.from("erp_courses").select("*").order("name", { ascending: true }),
    supabase.from("erp_students").select("*").order("created_at", { ascending: false }),
    supabase.from("erp_invoices").select("*").order("created_at", { ascending: false }),
    supabase.from("erp_deals").select("*").order("updated_at", { ascending: false }),
  ]);

  return {
    courses: ((courses.data ?? []) as unknown as ErpCourseRow[]).map(normalizeCourse),
    students: ((students.data ?? []) as unknown as ErpStudentRow[]).map(normalizeStudent),
    invoices: ((invoices.data ?? []) as unknown as ErpInvoiceRow[]).map(normalizeInvoice),
    deals: ((deals.data ?? []) as unknown as ErpDealRow[]).map(normalizeDeal),
    error:
      courses.error?.message ??
      students.error?.message ??
      invoices.error?.message ??
      deals.error?.message ??
      null,
  };
}

/* ------------------------------------------------------------------- writes */

export interface NewDealInput {
  customerName: string;
  companyName: string | null;
  contactEmail: string;
  dealType: DealType;
  courseId: CourseId;
  value: number;
}

export async function insertDeal(input: NewDealInput): Promise<Result<Deal>> {
  const { data, error } = await supabase
    .from("erp_deals")
    .insert({
      customer_name: input.customerName,
      company_name: input.companyName,
      contact_email: input.contactEmail,
      deal_type: input.dealType,
      course_id: input.courseId,
      value: input.value,
      stage: "Lead",
      updated_at: new Date().toISOString(),
    })
    .select("*")
    .single();
  if (error) return { data: null, error: error.message };
  return { data: normalizeDeal(data as unknown as ErpDealRow), error: null };
}

export async function updateDealStage(
  dealId: string,
  stage: DealStage,
): Promise<Result<true>> {
  const { error } = await supabase
    .from("erp_deals")
    .update({ stage, updated_at: new Date().toISOString() })
    .eq("id", dealId);
  if (error) return { data: null, error: error.message };
  return { data: true, error: null };
}

export interface NewStudentInput {
  name: string;
  email: string;
  phone: string;
  courseId: CourseId;
  method: PaymentMethod;
  source: "portal" | "sales";
}

export async function insertStudent(input: NewStudentInput): Promise<Result<Student>> {
  const { data, error } = await supabase
    .from("erp_students")
    .insert({
      name: input.name,
      email: input.email,
      phone: input.phone,
      course_id: input.courseId,
      payment_method: input.method,
      source: input.source,
    })
    .select("*")
    .single();
  if (error) return { data: null, error: error.message };
  return { data: normalizeStudent(data as unknown as ErpStudentRow), error: null };
}

export interface NewInvoiceInput {
  number: string;
  studentId: string | null;
  customerName: string;
  companyName: string | null;
  courseId: CourseId;
  unitPrice: number;
  taxAmount: number;
  totalAmount: number;
  dueDate: string;
  seatDeducted: boolean;
}

export async function insertInvoice(input: NewInvoiceInput): Promise<Result<Invoice>> {
  const { data, error } = await supabase
    .from("erp_invoices")
    .insert({
      number: input.number,
      student_id: input.studentId,
      customer_name: input.customerName,
      company_name: input.companyName,
      course_id: input.courseId,
      unit_price: input.unitPrice,
      tax_rate: 0.15,
      tax_amount: input.taxAmount,
      total_amount: input.totalAmount,
      status: "Unpaid",
      due_date: input.dueDate,
      seat_deducted: input.seatDeducted,
    })
    .select("*")
    .single();
  if (error) return { data: null, error: error.message };
  return { data: normalizeInvoice(data as unknown as ErpInvoiceRow), error: null };
}

export interface InvoicePatch {
  status?: InvoiceStatus;
  paidAt?: string | null;
  reminderSentAt?: string | null;
  seatDeducted?: boolean;
}

export async function updateInvoiceRow(
  invoiceId: string,
  patch: InvoicePatch,
): Promise<Result<true>> {
  const row: Record<string, unknown> = {};
  if (patch.status) row.status = patch.status;
  if (patch.paidAt !== undefined) row.paid_at = patch.paidAt;
  if (patch.reminderSentAt !== undefined) row.reminder_sent_at = patch.reminderSentAt;
  if (patch.seatDeducted !== undefined) row.seat_deducted = patch.seatDeducted;

  const { error } = await supabase.from("erp_invoices").update(row).eq("id", invoiceId);
  if (error) return { data: null, error: error.message };
  return { data: true, error: null };
}

export interface StockResult {
  courseId: CourseId;
  seatsEnrolled: number;
  kitStock: number;
}

/** Clamped read-modify-write so a seat or kit can never go negative. */
export async function adjustCourseStock(
  courseId: CourseId,
  seatDelta: number,
  kitDelta: number,
): Promise<Result<StockResult>> {
  const { data, error } = await supabase
    .from("erp_courses")
    .select("seat_capacity, seats_enrolled, kit_stock")
    .eq("id", courseId)
    .maybeSingle();
  if (error) return { data: null, error: error.message };

  const row = data as
    | { seat_capacity: number | null; seats_enrolled: number | null; kit_stock: number | null }
    | null;
  const capacity = count(row?.seat_capacity);
  const seats = Math.min(
    capacity > 0 ? capacity : Number.MAX_SAFE_INTEGER,
    Math.max(0, count(row?.seats_enrolled) + seatDelta),
  );
  const kits = Math.max(0, count(row?.kit_stock) + kitDelta);

  const updated = await supabase
    .from("erp_courses")
    .update({ seats_enrolled: seats, kit_stock: kits })
    .eq("id", courseId);
  if (updated.error) return { data: null, error: updated.error.message };
  return { data: { courseId, seatsEnrolled: seats, kitStock: kits }, error: null };
}