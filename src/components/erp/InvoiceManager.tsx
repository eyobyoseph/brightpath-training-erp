import { useMemo, useState } from "react";
import {
  BellRinging,
  CheckCircle,
  Clock,
  Plus,
  Prohibit,
  Receipt,
  Users,
} from "@phosphor-icons/react";
import { toast } from "sonner";
import { formatCurrency, useStore } from "../../lib/store";
import { formatDue } from "../../lib/erpApi";
import type { CourseId, InvoiceStatus } from "../../types";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "../ui/dialog";

const fieldClass =
  "mt-1.5 w-full rounded-lg border border-[#dbe3ed] bg-white px-3 py-2.5 text-[16px] text-[#0f1c2e] outline-none transition focus:border-[#0e9f6e] focus:ring-2 focus:ring-[#0e9f6e]/25";
const labelClass =
  "block text-[13px] font-semibold uppercase tracking-[0.08em] text-[#55647a]";

const statusChip: Record<InvoiceStatus, string> = {
  Unpaid: "bg-[#fdf3e3] text-[#b45309]",
  Paid: "bg-[#e7f7f0] text-[#0b7f58]",
  Void: "bg-[#eef2f7] text-[#55647a]",
};

interface InvoiceManagerProps {
  onGoToPortal: () => void;
}

export default function InvoiceManager({ onGoToPortal }: InvoiceManagerProps) {
  const { state, generateInvoice, markPaid, sendReminder, voidInvoice } = useStore();
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);
  const [confirmVoid, setConfirmVoid] = useState<string | null>(null);
  const [customerId, setCustomerId] = useState<string>("new");

  const courseOptions = useMemo(
    () =>
      state.erpCourses.length
        ? state.erpCourses.map((course) => ({
            id: course.id,
            name: course.name,
            fee: course.fee,
          }))
        : [],
    [state.erpCourses],
  );

  const [courseId, setCourseId] = useState<CourseId>("data-analytics");
  const [unitPrice, setUnitPrice] = useState("499");

  const courseName = (id: CourseId) =>
    courseOptions.find((course) => course.id === id)?.name ??
    state.erpCourses.find((course) => course.id === id)?.name ??
    id;

  const previewNet = Number(unitPrice) || 0;
  const previewTax = Math.round(previewNet * 0.15 * 100) / 100;

  const run = async (
    id: string,
    action: () => Promise<{ ok: boolean; message: string }>,
  ) => {
    setBusy(id);
    const result = await action();
    setBusy(null);
    if (!result.ok) {
      toast.error(result.message);
      return;
    }
    toast.success(result.message);
  };

  const handleGenerate = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const form = event.currentTarget;
    const data = new FormData(form);
    const student = state.students.find((item) => item.id === customerId);
    const result = await generateInvoice({
      studentId: student?.id ?? null,
      customerName: student
        ? student.name
        : String(data.get("customerName") ?? "").trim(),
      companyName: student ? "" : String(data.get("companyName") ?? "").trim(),
      courseId,
      unitPrice: Number(unitPrice) || 0,
    });
    if (!result.ok) {
      toast.error(result.message);
      return;
    }
    toast.success(result.message);
    form.reset();
    setCustomerId("new");
    setOpen(false);
  };

  return (
    <section className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="font-mono text-[13px] uppercase tracking-[0.12em] text-[#8a99ad]">
            03 · Invoicing
          </p>
          <h3 className="font-display mt-1 text-[19px] font-semibold text-[#0f1c2e]">
            Itemised invoices &amp; collections
          </h3>
          <p className="mt-1 max-w-2xl text-[15px] leading-6 text-[#55647a]">
            Every invoice is itemised with 15% VAT, a 14-day due date and a
            Paid / Reminder / Void lifecycle. Marking Paid deducts that
            course&rsquo;s seat and kit exactly once.
          </p>
        </div>

        <Dialog open={open} onOpenChange={setOpen}>
          <DialogTrigger asChild>
            <button
              type="button"
              className="flex items-center gap-2 rounded-lg bg-[#0e9f6e] px-3.5 py-2.5 text-[14px] font-semibold text-white transition-colors hover:bg-[#0b8a5f] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0e9f6e]"
            >
              <Plus size={18} weight="bold" />
              Auto-generate invoice
            </button>
          </DialogTrigger>
          <DialogContent className="max-w-lg">
            <DialogHeader>
              <DialogTitle className="font-display text-[19px] text-[#0f1c2e]">
                Generate an invoice
              </DialogTitle>
              <DialogDescription className="text-[14px] leading-5 text-[#55647a]">
                VAT is calculated at 15% and the due date is set 14 days out. The
                invoice opens as Unpaid.
              </DialogDescription>
            </DialogHeader>
            <form className="space-y-4" onSubmit={handleGenerate}>
              <div>
                <label className={labelClass} htmlFor="invoice-customer">
                  Customer
                </label>
                <select
                  id="invoice-customer"
                  value={customerId}
                  onChange={(event) => setCustomerId(event.target.value)}
                  className={fieldClass}
                >
                  <option value="new">New customer…</option>
                  {state.students.map((student) => (
                    <option key={student.id} value={student.id}>
                      {student.name} · {courseName(student.courseId)}
                    </option>
                  ))}
                </select>
              </div>

              {customerId === "new" ? (
                <div className="grid gap-4 sm:grid-cols-2">
                  <div>
                    <label className={labelClass} htmlFor="invoice-name">
                      Customer name
                    </label>
                    <input
                      id="invoice-name"
                      name="customerName"
                      type="text"
                      required
                      placeholder="Ikenna Balogun"
                      className={fieldClass}
                    />
                  </div>
                  <div>
                    <label className={labelClass} htmlFor="invoice-company">
                      Company (optional)
                    </label>
                    <input
                      id="invoice-company"
                      name="companyName"
                      type="text"
                      placeholder="Keystone Bank"
                      className={fieldClass}
                    />
                  </div>
                </div>
              ) : null}

              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label className={labelClass} htmlFor="invoice-course">
                    Course
                  </label>
                  <select
                    id="invoice-course"
                    value={courseId}
                    onChange={(event) => {
                      const next = event.target.value as CourseId;
                      setCourseId(next);
                      const match = courseOptions.find((course) => course.id === next);
                      if (match) setUnitPrice(String(match.fee));
                    }}
                    className={fieldClass}
                  >
                    {courseOptions.length === 0 ? (
                      <option value="data-analytics">Data Analytics</option>
                    ) : null}
                    {courseOptions.map((course) => (
                      <option key={course.id} value={course.id}>
                        {course.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className={labelClass} htmlFor="invoice-price">
                    Unit price
                  </label>
                  <input
                    id="invoice-price"
                    type="number"
                    min={0}
                    step="1"
                    required
                    value={unitPrice}
                    onChange={(event) => setUnitPrice(event.target.value)}
                    className={fieldClass}
                  />
                </div>
              </div>

              <dl className="rounded-xl border border-[#e2e8f0] bg-[#f8fafc] px-4 py-3 text-[14px]">
                <div className="flex items-center justify-between">
                  <dt className="text-[#55647a]">Net</dt>
                  <dd className="tnum font-medium text-[#0f1c2e]">
                    {formatCurrency(previewNet)}
                  </dd>
                </div>
                <div className="mt-1.5 flex items-center justify-between">
                  <dt className="text-[#55647a]">VAT (15%)</dt>
                  <dd className="tnum font-medium text-[#0f1c2e]">
                    {formatCurrency(previewTax)}
                  </dd>
                </div>
                <div className="mt-2 flex items-center justify-between border-t border-[#e2e8f0] pt-2">
                  <dt className="font-semibold text-[#0f1c2e]">Total due</dt>
                  <dd className="tnum font-semibold text-[#0b7f58]">
                    {formatCurrency(previewNet + previewTax)}
                  </dd>
                </div>
              </dl>

              <button
                type="submit"
                className="flex w-full items-center justify-center gap-2 rounded-lg bg-[#0f1c2e] px-4 py-3 text-[16px] font-semibold text-white transition-colors hover:bg-[#182c47] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0f1c2e]"
              >
                <Receipt size={18} weight="bold" />
                Generate invoice
              </button>
            </form>
          </DialogContent>
        </Dialog>
      </div>

      <div className="overflow-hidden rounded-2xl border border-[#e2e8f0] bg-white shadow-[0_1px_2px_rgba(15,28,46,0.04)]">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#e2e8f0] px-5 py-3.5">
          <div className="flex items-center gap-2">
            <Receipt size={18} weight="bold" className="text-[#0b7f58]" />
            <h4 className="text-[15px] font-semibold text-[#0f1c2e]">Billing ledger</h4>
          </div>
          <p className="text-[13px] text-[#55647a]">
            {state.invoices.length} invoice{state.invoices.length === 1 ? "" : "s"} ·{" "}
            {state.students.length} students on file
          </p>
        </div>

        {state.invoices.length === 0 ? (
          <div className="flex flex-col items-start gap-3 px-5 py-12 sm:items-center sm:text-center">
            <span className="flex h-12 w-12 items-center justify-center rounded-xl bg-[#eef2f7] text-[#55647a]">
              <Receipt size={22} />
            </span>
            <div>
              <p className="text-[16px] font-semibold text-[#0f1c2e]">No invoices yet</p>
              <p className="mt-1 max-w-md text-[14px] leading-5 text-[#55647a]">
                Generate one here, or enrol a student in the customer portal — both
                paths raise an itemised invoice with 15% VAT.
              </p>
            </div>
            <button
              type="button"
              onClick={onGoToPortal}
              className="flex items-center gap-2 rounded-lg border border-[#0e9f6e]/40 bg-white px-3.5 py-2 text-[14px] font-semibold text-[#0b7f58] transition-colors hover:bg-[#e7f7f0]"
            >
              <Users size={16} weight="bold" />
              Open customer portal
            </button>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[980px] border-collapse text-left">
              <thead>
                <tr className="border-b border-[#e2e8f0] bg-[#f8fafc] text-[13px] uppercase tracking-[0.06em] text-[#55647a]">
                  <th className="px-4 py-2.5 font-semibold">Invoice</th>
                  <th className="px-4 py-2.5 font-semibold">Customer</th>
                  <th className="px-4 py-2.5 font-semibold">Course</th>
                  <th className="px-4 py-2.5 text-right font-semibold">Net</th>
                  <th className="px-4 py-2.5 text-right font-semibold">VAT</th>
                  <th className="px-4 py-2.5 text-right font-semibold">Total</th>
                  <th className="px-4 py-2.5 font-semibold">Due</th>
                  <th className="px-4 py-2.5 font-semibold">Status</th>
                  <th className="px-4 py-2.5 font-semibold">Actions</th>
                </tr>
              </thead>
              <tbody>
                {state.invoices.map((invoice) => (
                  <tr
                    key={invoice.id}
                    className="border-b border-[#eef2f7] text-[14px] text-[#3d4d63] last:border-0"
                  >
                    <td className="px-4 py-3 font-mono text-[13px] font-semibold text-[#0f1c2e]">
                      {invoice.number}
                    </td>
                    <td className="px-4 py-3">
                      <p className="font-medium text-[#0f1c2e]">{invoice.studentName}</p>
                      {invoice.companyName ? (
                        <p className="text-[13px] text-[#8a99ad]">{invoice.companyName}</p>
                      ) : null}
                    </td>
                    <td className="px-4 py-3">{courseName(invoice.courseId)}</td>
                    <td className="tnum px-4 py-3 text-right">
                      {formatCurrency(invoice.unitPrice)}
                    </td>
                    <td className="tnum px-4 py-3 text-right">
                      {formatCurrency(invoice.taxAmount)}
                    </td>
                    <td className="tnum px-4 py-3 text-right font-semibold text-[#0f1c2e]">
                      {formatCurrency(invoice.totalAmount)}
                    </td>
                    <td className="px-4 py-3">
                      <span className="flex items-center gap-1.5">
                        <Clock size={14} className="text-[#8a99ad]" />
                        {formatDue(invoice.dueDate)}
                      </span>
                      {invoice.reminderSentAt ? (
                        <span className="text-[13px] text-[#b45309]">Reminder sent</span>
                      ) : null}
                    </td>
                    <td className="px-4 py-3">
                      <span
                        className={`rounded-full px-2.5 py-0.5 text-[13px] font-semibold ${statusChip[invoice.status]}`}
                      >
                        {invoice.status}
                      </span>
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex flex-wrap items-center gap-1.5">
                        {invoice.status === "Unpaid" ? (
                          <>
                            <button
                              type="button"
                              disabled={busy === invoice.id}
                              onClick={() => void run(invoice.id, () => markPaid(invoice.id))}
                              className="flex items-center gap-1 rounded-md border border-[#0e9f6e]/40 px-2 py-1 text-[13px] font-semibold text-[#0b7f58] transition-colors hover:bg-[#e7f7f0] disabled:opacity-60"
                            >
                              <CheckCircle size={14} weight="bold" />
                              Mark paid
                            </button>
                            <button
                              type="button"
                              disabled={busy === invoice.id}
                              onClick={() =>
                                void run(invoice.id, () => sendReminder(invoice.id))
                              }
                              className="flex items-center gap-1 rounded-md border border-[#dbe3ed] px-2 py-1 text-[13px] font-semibold text-[#3d4d63] transition-colors hover:bg-[#f8fafc] disabled:opacity-60"
                            >
                              <BellRinging size={14} weight="bold" />
                              Reminder
                            </button>
                          </>
                        ) : null}
                        {invoice.status !== "Void" ? (
                          confirmVoid === invoice.id ? (
                            <span className="flex items-center gap-1">
                              <button
                                type="button"
                                disabled={busy === invoice.id}
                                onClick={() => {
                                  setConfirmVoid(null);
                                  void run(invoice.id, () => voidInvoice(invoice.id));
                                }}
                                className="rounded-md bg-[#b91c1c] px-2 py-1 text-[13px] font-semibold text-white hover:bg-[#991b1b] disabled:opacity-60"
                              >
                                Confirm void
                              </button>
                              <button
                                type="button"
                                onClick={() => setConfirmVoid(null)}
                                className="rounded-md border border-[#dbe3ed] px-2 py-1 text-[13px] font-semibold text-[#55647a] hover:bg-[#f8fafc]"
                              >
                                Cancel
                              </button>
                            </span>
                          ) : (
                            <button
                              type="button"
                              onClick={() => setConfirmVoid(invoice.id)}
                              className="flex items-center gap-1 rounded-md border border-[#dbe3ed] px-2 py-1 text-[13px] font-semibold text-[#55647a] transition-colors hover:border-[#b91c1c]/40 hover:text-[#b91c1c]"
                            >
                              <Prohibit size={14} weight="bold" />
                              Void
                            </button>
                          )
                        ) : null}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </section>
  );
}