import { ArrowClockwise, Cube, Package, Users, WarningCircle } from "@phosphor-icons/react";
import { COURSES, formatCurrency, useStore } from "../../lib/store";
import type { ErpCourse } from "../../types";

export default function CourseInventory() {
  const { state, refreshErp } = useStore();

  const rows: ErpCourse[] = state.erpCourses.length
    ? state.erpCourses
    : COURSES.map((course) => ({
        id: course.id,
        name: course.name,
        summary: course.summary,
        duration: course.duration,
        fee: course.fee,
        seatCapacity: course.seats,
        seatsEnrolled: 0,
        kitStock: 0,
      }));

  return (
    <section className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="font-mono text-[13px] uppercase tracking-[0.12em] text-[#8a99ad]">
            04 · Inventory
          </p>
          <h3 className="font-display mt-1 text-[19px] font-semibold text-[#0f1c2e]">
            Course seats &amp; training kits
          </h3>
          <p className="mt-1 max-w-2xl text-[15px] leading-6 text-[#55647a]">
            Seats and kits move automatically: confirming a sale or marking an
            invoice Paid deducts one of each, voiding an invoice releases them
            back.
          </p>
        </div>
        <button
          type="button"
          onClick={() => void refreshErp()}
          className="flex items-center gap-2 rounded-lg border border-[#e2e8f0] bg-white px-3.5 py-2.5 text-[14px] font-semibold text-[#0f1c2e] transition-colors hover:border-[#0e9f6e]/45 hover:bg-[#f4fbf8] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0e9f6e]"
        >
          <ArrowClockwise size={18} weight="bold" className="text-[#0b7f58]" />
          Sync stock
        </button>
      </div>

      <div className="grid gap-4 md:grid-cols-2">
        {rows.map((course) => {
          const available = Math.max(0, course.seatCapacity - course.seatsEnrolled);
          const used = course.seatCapacity
            ? Math.min(100, Math.round((course.seatsEnrolled / course.seatCapacity) * 100))
            : 0;
          const soldOut = available === 0;
          const lowSeats = available > 0 && available < 3;
          const kitsOut = course.kitStock === 0;
          const kitsLow = course.kitStock > 0 && course.kitStock < 3;

          return (
            <article
              key={course.id}
              className="rounded-2xl border border-[#e2e8f0] bg-white p-5 shadow-[0_1px_2px_rgba(15,28,46,0.04)]"
            >
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <h4 className="text-[16px] font-semibold text-[#0f1c2e]">
                    {course.name}
                  </h4>
                  <p className="mt-0.5 text-[13px] leading-5 text-[#55647a]">
                    {course.duration || "Self-paced"} · {formatCurrency(course.fee)} per seat
                  </p>
                </div>
                <span className="flex items-center gap-1.5 rounded-lg bg-[#e7f7f0] px-2.5 py-1 text-[13px] font-semibold text-[#0b7f58]">
                  <Users size={14} weight="bold" />
                  <span className="tnum">{available}</span> open
                </span>
              </div>

              <div className="mt-4">
                <div className="flex items-center justify-between text-[13px] text-[#55647a]">
                  <span>
                    Seats enrolled{" "}
                    <span className="tnum font-semibold text-[#0f1c2e]">
                      {course.seatsEnrolled}
                    </span>{" "}
                    of {course.seatCapacity}
                  </span>
                  <span className="tnum">{used}%</span>
                </div>
                <div
                  className="mt-1.5 h-2 w-full overflow-hidden rounded-full bg-[#eef2f7]"
                  role="progressbar"
                  aria-valuenow={used}
                  aria-valuemin={0}
                  aria-valuemax={100}
                  aria-label={`${course.name} seats enrolled`}
                >
                  <div
                    className={`h-full rounded-full transition-[width] duration-500 ${
                      soldOut ? "bg-[#b91c1c]" : lowSeats ? "bg-[#b45309]" : "bg-[#0e9f6e]"
                    }`}
                    style={{ width: `${used}%` }}
                  />
                </div>
              </div>

              <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-[#eef2f7] pt-3.5">
                <span className="flex items-center gap-1.5 rounded-lg bg-[#f8fafc] px-2.5 py-1 text-[13px] font-medium text-[#3d4d63]">
                  <Package size={14} className="text-[#8a99ad]" />
                  Kits{" "}
                  <span className="tnum font-semibold text-[#0f1c2e]">
                    {course.kitStock}
                  </span>
                </span>
                <span className="flex items-center gap-1.5 rounded-lg bg-[#f8fafc] px-2.5 py-1 text-[13px] font-medium text-[#3d4d63]">
                  <Cube size={14} className="text-[#8a99ad]" />
                  Capacity{" "}
                  <span className="tnum font-semibold text-[#0f1c2e]">
                    {course.seatCapacity}
                  </span>
                </span>
                {soldOut ? (
                  <span className="flex items-center gap-1 rounded-full bg-[#fdecec] px-2.5 py-0.5 text-[13px] font-semibold text-[#b91c1c]">
                    <WarningCircle size={14} weight="fill" />
                    Sold out
                  </span>
                ) : null}
                {lowSeats ? (
                  <span className="flex items-center gap-1 rounded-full bg-[#fdf3e3] px-2.5 py-0.5 text-[13px] font-semibold text-[#b45309]">
                    <WarningCircle size={14} weight="fill" />
                    Low capacity
                  </span>
                ) : null}
                {kitsOut ? (
                  <span className="flex items-center gap-1 rounded-full bg-[#fdecec] px-2.5 py-0.5 text-[13px] font-semibold text-[#b91c1c]">
                    <WarningCircle size={14} weight="fill" />
                    Kits out of stock
                  </span>
                ) : null}
                {kitsLow ? (
                  <span className="flex items-center gap-1 rounded-full bg-[#fdf3e3] px-2.5 py-0.5 text-[13px] font-semibold text-[#b45309]">
                    <WarningCircle size={14} weight="fill" />
                    Reorder kits
                  </span>
                ) : null}
              </div>
            </article>
          );
        })}
      </div>
    </section>
  );
}