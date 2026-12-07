import { useMemo } from "react";
import {
  ChartBar,
  Download,
  Package,
  TrendUp,
  Users,
  Wallet,
} from "@phosphor-icons/react";
import { toast } from "sonner";
import { COURSES, formatCurrency, useStore } from "../../lib/store";
import { formatDue } from "../../lib/erpApi";

const cardClass =
  "rounded-2xl border border-[#e2e8f0] bg-white p-5 shadow-[0_1px_2px_rgba(15,28,46,0.04)]";

function downloadCsv(filename: string, rows: string[][]) {
  const escapeCell = (value: string) => `"${value.replace(/"/g, '""')}"`;
  const body = rows.map((row) => row.map(escapeCell).join(",")).join("\r\n");
  const blob = new Blob([`﻿${body}`], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  URL.revokeObjectURL(url);
}

export default function FinanceDashboard() {
  const { state, revenue } = useStore();
  const { invoices, erpCourses } = state;

  const figures = useMemo(() => {
    const paid = invoices.filter((invoice) => invoice.status === "Paid");
    const unpaid = invoices.filter((invoice) => invoice.status === "Unpaid");
    const receivable = unpaid.reduce((total, invoice) => total + invoice.totalAmount, 0);
    const billed = paid.length + unpaid.length;
    const capacity = COURSES.reduce((total, course) => {
      const row = erpCourses.find((item) => item.id === course.id);
      if (!row) return total + course.seats;
      return total + Math.max(0, row.seatCapacity - row.seatsEnrolled);
    }, 0);

    const byCourse = COURSES.map((course) => {
      const coursePaid = paid.filter((invoice) => invoice.courseId === course.id);
      const courseUnpaid = unpaid.filter((invoice) => invoice.courseId === course.id);
      const row = erpCourses.find((item) => item.id === course.id);
      return {
        id: course.id,
        name: row?.name ?? course.name,
        paidTotal: coursePaid.reduce((total, invoice) => total + invoice.totalAmount, 0),
        unpaidTotal: courseUnpaid.reduce((total, invoice) => total + invoice.totalAmount, 0),
        seatsUsed: row?.seatsEnrolled ?? coursePaid.length,
        capacity: row?.seatCapacity ?? course.seats,
      };
    }).sort((a, b) => b.paidTotal - a.paidTotal);

    return {
      paidCount: paid.length,
      unpaidCount: unpaid.length,
      receivable,
      billed,
      collectionRate: billed ? Math.round((paid.length / billed) * 100) : 0,
      capacity,
      byCourse,
      paidTotal: paid.reduce((total, invoice) => total + invoice.totalAmount, 0),
    };
  }, [erpCourses, invoices]);

  const maxCourseTotal = Math.max(1, ...figures.byCourse.map((row) => row.paidTotal));
  const outstandingTotal = figures.paidTotal + figures.receivable;
  const paidShare = outstandingTotal ? (figures.paidTotal / outstandingTotal) * 100 : 0;

  const exportReport = () => {
    const courseName = (id: string) =>
      erpCourses.find((course) => course.id === id)?.name ??
      COURSES.find((course) => course.id === id)?.name ??
      id;
    const rows: string[][] = [
      [
        "Invoice",
        "Customer",
        "Company",
        "Course",
        "Unit price",
        "VAT (15%)",
        "Total",
        "Status",
        "Due date",
        "Paid at",
      ],
      ...invoices.map((invoice) => [
        invoice.number,
        invoice.studentName,
        invoice.companyName ?? "",
        courseName(invoice.courseId),
        invoice.unitPrice.toFixed(2),
        invoice.taxAmount.toFixed(2),
        invoice.totalAmount.toFixed(2),
        invoice.status,
        invoice.dueDate,
        invoice.paidAt ? formatDue(invoice.paidAt) : "",
      ]),
    ];
    try {
      downloadCsv("brightpath-finance-report.csv", rows);
      toast.success(
        `Finance report exported — ${invoices.length} invoice${
          invoices.length === 1 ? "" : "s"
        } with recognised revenue of ${formatCurrency(figures.paidTotal)}`,
      );
    } catch {
      toast.error("The finance report could not be generated in this browser");
    }
  };

  const kpis = [
    {
      label: "Recognised revenue",
      value: formatCurrency(revenue),
      hint: `${figures.paidCount} invoice${figures.paidCount === 1 ? "" : "s"} paid in full`,
      icon: Wallet,
      tone: "text-[#0b7f58] bg-[#e7f7f0]",
    },
    {
      label: "Accounts receivable",
      value: formatCurrency(figures.receivable),
      hint: `${figures.unpaidCount} unpaid balance${
        figures.unpaidCount === 1 ? "" : "s"
      } outstanding`,
      icon: TrendUp,
      tone: "text-[#b45309] bg-[#fdf3e3]",
    },
    {
      label: "Collection rate",
      value: `${figures.collectionRate}%`,
      hint: `${figures.paidCount} of ${figures.billed} issued invoices settled`,
      icon: ChartBar,
      tone: "text-[#0f1c2e] bg-[#eef2f7]",
    },
    {
      label: "Remaining capacity",
      value: `${figures.capacity}`,
      hint: "Seats still sellable across all four courses",
      icon: Users,
      tone: "text-[#0f1c2e] bg-[#eef2f7]",
    },
  ];

  return (
    <section className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="font-mono text-[13px] uppercase tracking-[0.12em] text-[#8a99ad]">
            01 · Finance
          </p>
          <h3 className="font-display mt-1 text-[19px] font-semibold text-[#0f1c2e]">
            Revenue, receivables &amp; collections
          </h3>
        </div>
        <button
          type="button"
          onClick={exportReport}
          className="flex items-center gap-2 rounded-lg border border-[#e2e8f0] bg-white px-3.5 py-2.5 text-[14px] font-semibold text-[#0f1c2e] transition-colors hover:border-[#0e9f6e]/45 hover:bg-[#f4fbf8] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0e9f6e]"
        >
          <Download size={18} weight="bold" className="text-[#0b7f58]" />
          Export finance report (CSV)
        </button>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {kpis.map((kpi) => {
          const Icon = kpi.icon;
          return (
            <article key={kpi.label} className={cardClass}>
              <div className="flex items-start justify-between gap-2">
                <p className="text-[13px] font-semibold uppercase tracking-[0.08em] text-[#55647a]">
                  {kpi.label}
                </p>
                <span className={`flex h-8 w-8 items-center justify-center rounded-lg ${kpi.tone}`}>
                  <Icon size={17} weight="bold" />
                </span>
              </div>
              <p className="tnum font-display mt-2.5 text-[27px] font-semibold leading-none text-[#0f1c2e]">
                {kpi.value}
              </p>
              <p className="mt-2 text-[13px] leading-5 text-[#55647a]">{kpi.hint}</p>
            </article>
          );
        })}
      </div>

      <div className="grid gap-4 lg:grid-cols-[1.55fr_1fr]">
        <article className={cardClass}>
          <div className="flex items-center justify-between gap-2">
            <h4 className="text-[15px] font-semibold text-[#0f1c2e]">
              Revenue by training course
            </h4>
            <span className="text-[13px] text-[#55647a]">Paid only, incl. VAT</span>
          </div>
          <ul className="mt-4 space-y-3.5">
            {figures.byCourse.map((row) => {
              const width = Math.round((row.paidTotal / maxCourseTotal) * 100);
              return (
                <li key={row.id}>
                  <div className="flex items-baseline justify-between gap-3 text-[14px]">
                    <span className="truncate font-medium text-[#0f1c2e]">{row.name}</span>
                    <span className="tnum shrink-0 text-[13px] text-[#55647a]">
                      {formatCurrency(row.paidTotal)}
                    </span>
                  </div>
                  <div className="mt-1.5 h-2.5 w-full overflow-hidden rounded-full bg-[#eef2f7]">
                    <div
                      className="h-full rounded-full bg-[#0e9f6e] transition-[width] duration-500"
                      style={{ width: `${Math.max(width, row.paidTotal > 0 ? 4 : 0)}%` }}
                    />
                  </div>
                </li>
              );
            })}
          </ul>
          <div className="mt-4 flex items-center gap-2 border-t border-[#eef2f7] pt-3 text-[13px] text-[#55647a]">
            <Package size={15} className="text-[#8a99ad]" />
            Seats sold:{" "}
            <span className="tnum font-semibold text-[#0f1c2e]">
              {figures.byCourse.reduce((total, row) => total + row.seatsUsed, 0)}
            </span>{" "}
            across {figures.byCourse.length} programmes
          </div>
        </article>

        <article className={cardClass}>
          <h4 className="text-[15px] font-semibold text-[#0f1c2e]">Paid vs unpaid</h4>
          <div className="mt-4 flex items-center gap-5">
            <svg
              viewBox="0 0 42 42"
              className="h-[104px] w-[104px] shrink-0"
              role="img"
              aria-label={`Collected ${formatCurrency(
                figures.paidTotal,
              )} of ${formatCurrency(outstandingTotal)} billed`}
            >
              <circle
                cx="21"
                cy="21"
                r="15.9"
                fill="none"
                stroke="#fdf3e3"
                strokeWidth="6"
              />
              <circle
                cx="21"
                cy="21"
                r="15.9"
                fill="none"
                stroke="#0e9f6e"
                strokeWidth="6"
                strokeLinecap="round"
                strokeDasharray={`${paidShare} ${100 - paidShare}`}
                strokeDashoffset="25"
                transform="rotate(-90 21 21)"
              />
              <text
                x="21"
                y="20"
                textAnchor="middle"
                className="fill-[#0f1c2e]"
                style={{ fontSize: "7px", fontWeight: 600 }}
              >
                {Math.round(paidShare)}%
              </text>
              <text
                x="21"
                y="26"
                textAnchor="middle"
                className="fill-[#55647a]"
                style={{ fontSize: "4px" }}
              >
                collected
              </text>
            </svg>
            <dl className="min-w-0 flex-1 space-y-2.5 text-[14px]">
              <div className="flex items-center justify-between gap-2">
                <dt className="flex items-center gap-1.5 text-[#55647a]">
                  <span className="h-2.5 w-2.5 rounded-full bg-[#0e9f6e]" />
                  Paid
                </dt>
                <dd className="tnum font-semibold text-[#0f1c2e]">
                  {formatCurrency(figures.paidTotal)}
                </dd>
              </div>
              <div className="flex items-center justify-between gap-2">
                <dt className="flex items-center gap-1.5 text-[#55647a]">
                  <span className="h-2.5 w-2.5 rounded-full bg-[#b45309]" />
                  Unpaid
                </dt>
                <dd className="tnum font-semibold text-[#b45309]">
                  {formatCurrency(figures.receivable)}
                </dd>
              </div>
              <div className="flex items-center justify-between gap-2 border-t border-[#eef2f7] pt-2">
                <dt className="text-[#55647a]">Billed total</dt>
                <dd className="tnum font-semibold text-[#0f1c2e]">
                  {formatCurrency(outstandingTotal)}
                </dd>
              </div>
            </dl>
          </div>
          <p className="mt-4 text-[13px] leading-5 text-[#55647a]">
            {figures.collectionRate}% of issued invoices are settled. Voided invoices are
            excluded from every figure on this card.
          </p>
        </article>
      </div>
    </section>
  );
}