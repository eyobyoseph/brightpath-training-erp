import { computeTeamMetrics } from "../../lib/monitoring";
import { useStore } from "../../lib/store";

const CARD =
  "rounded-2xl border border-[#e2e8f0] bg-white shadow-[0_1px_2px_rgba(15,28,46,0.04)]";

const HEAD_CELL =
  "whitespace-nowrap px-4 py-3 text-left text-[13px] font-semibold uppercase tracking-[0.08em] text-[#55647a]";

export default function TeamPerformance() {
  const { state } = useStore();
  const rows = computeTeamMetrics(state);

  return (
    <section className={CARD}>
      <div className="flex flex-wrap items-end justify-between gap-3 border-b border-[#e2e8f0] px-5 py-4">
        <div>
          <h3 className="font-display text-[17px] font-semibold text-[#0f1c2e]">
            Department &amp; team performance
          </h3>
          <p className="mt-1 text-[13px] leading-5 text-[#55647a]">
            Derived live from ticket timestamps and outcomes.
          </p>
        </div>
        <span className="tnum rounded-full bg-[#eef2f7] px-2.5 py-0.5 text-[13px] font-semibold text-[#3d4d63]">
          {rows.length} teams
        </span>
      </div>

      <div className="w-full overflow-x-auto">
        <table className="w-full min-w-[680px] border-collapse">
          <caption className="sr-only">
            Tickets handled, average response time and SLA compliance per team
          </caption>
          <thead>
            <tr className="border-b border-[#eef2f7] bg-[#f8fafc]">
              <th scope="col" className={HEAD_CELL}>
                Team
              </th>
              <th scope="col" className={HEAD_CELL}>
                Tickets / deals handled
              </th>
              <th scope="col" className={HEAD_CELL}>
                Avg response time
              </th>
              <th scope="col" className={HEAD_CELL}>
                SLA compliance
              </th>
              <th scope="col" className={HEAD_CELL}>
                Status
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#eef2f7]">
            {rows.map((metric) => {
              const onTarget = metric.status === "On Target";
              const sla = metric.sla;
              const barTone =
                sla === null || sla >= 80
                  ? "bg-[#0e9f6e]"
                  : sla >= 50
                    ? "bg-[#b45309]"
                    : "bg-[#b91c1c]";
              return (
                <tr key={metric.key} className="transition-colors hover:bg-[#f8fafc]">
                  <th
                    scope="row"
                    className="px-4 py-3.5 text-left text-[14px] font-semibold text-[#0f1c2e]"
                  >
                    {metric.team}
                  </th>
                  <td className="tnum whitespace-nowrap px-4 py-3.5 text-[14px] text-[#3d4d63]">
                    {metric.handledLabel}
                  </td>
                  <td className="tnum whitespace-nowrap px-4 py-3.5 font-mono text-[14px] text-[#3d4d63]">
                    {metric.avgResponse}
                  </td>
                  <td className="px-4 py-3.5">
                    <div className="flex items-center gap-2.5">
                      <span className="h-1.5 w-20 shrink-0 overflow-hidden rounded-full bg-[#eef2f7]">
                        <span
                          className={`block h-full rounded-full ${barTone}`}
                          style={{ width: `${sla ?? 0}%` }}
                        />
                      </span>
                      <span className="tnum text-[14px] font-semibold text-[#0f1c2e]">
                        {sla === null ? "—" : `${sla}%`}
                      </span>
                    </div>
                  </td>
                  <td className="px-4 py-3.5">
                    <span
                      className={`inline-flex items-center rounded-full px-2.5 py-1 text-[13px] font-semibold ring-1 ${
                        onTarget
                          ? "bg-[#f4fdf9] text-[#0b7f58] ring-[#d6f2e6]"
                          : "bg-[#fef2f2] text-[#b91c1c] ring-[#fecaca]"
                      }`}
                    >
                      {metric.status}
                    </span>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      <p className="border-t border-[#eef2f7] px-5 py-3 text-[13px] leading-5 text-[#8a99ad]">
        Response times for open tickets are measured to now; resolved tickets use the latest
        matching activity event.
      </p>
    </section>
  );
}