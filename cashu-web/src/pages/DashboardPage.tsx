import { useEffect, useState } from "react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";

import { getSummary } from "../api";
import BudgetCard from "../components/BudgetCard";
import { currentMonth, formatCurrency, formatMonth, shortMonth } from "../format";
import type { Summary } from "../types";

// Recharts takes colours as props, so these mirror the tokens in index.css
const ACCENT = "#2f4a3a";

const BAR_NEUTRAL = "#d6cbb5";

const GRID = "rgba(47, 74, 58, 0.12)";

const TICK = "#5c6b61";

const TRACK = "#eae0ce";

const SURFACE = "#fbf8f1";

const FONT_MONO = '"IBM Plex Mono", ui-monospace, SFMono-Regular, Menlo, Consolas, monospace';

const TOOLTIP_STYLE = {
  background: SURFACE,
  border: `1px solid ${GRID}`,
  borderRadius: 8,
  boxShadow: "0 8px 24px rgba(0, 0, 0, 0.06)",
  fontFamily: FONT_MONO,
  fontSize: 12,
};

// Rounds the top of the y-axis up so the five ticks land on tidy steps
// (25k, 50k, 100k, 250k, 1M ...) and an empty chart still reads sensibly
function niceMax(value: number): number {
  const rough = Math.max(value, 100000) / 4;

  const magnitude = 10 ** Math.floor(Math.log10(rough));

  const step = [1, 2, 2.5, 5, 10].map((n) => n * magnitude).find((s) => s >= rough) ?? rough;

  return step * 4;
}

// 0, 250k, 500k ... and 1.5M once the numbers get large
function formatTick(value: number): string {
  if (value === 0) {
    return "0";
  }

  if (value >= 1_000_000) {
    return `${Number((value / 1_000_000).toFixed(1))}M`;
  }

  return `${Math.round(value / 1000)}k`;
}

export default function DashboardPage() {
  const [month, setMonth] = useState(currentMonth());

  const [summary, setSummary] = useState<Summary | null>(null);

  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;

    getSummary(month)
      .then((data) => {
        if (!cancelled) {
          setSummary(data);

          setError(null);
        }
      })
      .catch((err: Error) => {
        if (!cancelled) {
          setError(err.message);
        }
      });

    // Ignore the answer if the month changed again before it arrived
    return () => {
      cancelled = true;
    };
  }, [month]);

  const topCategory = summary?.byCategory[0];

  // Share of the month's total, with a small floor so a tiny category stays visible
  function shareOf(value: number): string {
    if (!summary || summary.total <= 0) {
      return "0%";
    }

    return `${Math.max((value / summary.total) * 100, 2).toFixed(1)}%`;
  }

  return (
    <div className="dash">
      <div className="page-head">
        <h2 className="page-title">{formatMonth(month)}</h2>

        <label className="field-inline">
          Month
          <input
            type="month"
            value={month}
            onChange={(event) => setMonth(event.target.value || currentMonth())}
          />
        </label>
      </div>

      {error && <p className="error">{error}</p>}

      {!summary && !error && <p className="hint">Loading...</p>}

      {summary && (
        <div className="stat-row">
          <div className="stat stat-lead">
            <span className="stat-label">Total spent</span>

            <strong className="stat-figure">{formatCurrency(summary.total)}</strong>
          </div>

          <div className="stat">
            <span className="stat-label">Expenses</span>

            <strong className="stat-figure">{summary.count}</strong>
          </div>

          <div className="stat">
            <span className="stat-label">Top category</span>

            <strong className="stat-name">
              {topCategory && (
                <span className="dot" style={{ backgroundColor: topCategory.categoryColor }} />
              )}

              <span className="stat-name-text">
                {topCategory ? topCategory.categoryName : "-"}
              </span>
            </strong>
          </div>
        </div>
      )}

      {summary && <BudgetCard budgets={summary.budgets} />}

      {summary && (
        <div className="dash-grid">
          {summary.count > 0 && (
            <section className="card card-categories">
              <h2>By category</h2>

              <div className="cat-body">
                <div className="donut">
                  <ResponsiveContainer width="100%" height="100%">
                    <PieChart>
                      <Pie
                        data={[{ value: 1 }]}
                        dataKey="value"
                        innerRadius="72%"
                        outerRadius="100%"
                        startAngle={90}
                        endAngle={-270}
                        fill={TRACK}
                        stroke="none"
                        tooltipType="none"
                        isAnimationActive={false}
                      />

                      <Pie
                        data={summary.byCategory}
                        dataKey="total"
                        nameKey="categoryName"
                        innerRadius="72%"
                        outerRadius="100%"
                        startAngle={90}
                        endAngle={-270}
                        stroke={SURFACE}
                        strokeWidth={2}
                        animationDuration={400}
                        animationEasing="ease-out"
                      >
                        {summary.byCategory.map((entry) => (
                          <Cell key={entry.categoryId} fill={entry.categoryColor} />
                        ))}
                      </Pie>

                      <Tooltip
                        formatter={(value) => formatCurrency(Number(value))}
                        contentStyle={TOOLTIP_STYLE}
                      />
                    </PieChart>
                  </ResponsiveContainer>
                </div>

                <ul className="rank">
                  {summary.byCategory.map((entry) => (
                    <li key={entry.categoryId} className="rank-item">
                      <div className="rank-row">
                        <span
                          className="dot"
                          style={{ backgroundColor: entry.categoryColor }}
                        />

                        <span className="rank-name">{entry.categoryName}</span>

                        <span className="amount">{formatCurrency(entry.total)}</span>
                      </div>

                      <div className="rank-track">
                        <div
                          className="rank-fill"
                          style={{
                            width: shareOf(entry.total),
                            backgroundColor: entry.categoryColor,
                          }}
                        />
                      </div>
                    </li>
                  ))}
                </ul>
              </div>
            </section>
          )}

          {summary.count === 0 && (
            <section className="card card-categories card-empty">
              <p className="hint">No expenses in this month yet.</p>
            </section>
          )}

          <section className="card card-trend">
            <h2>Last 6 months</h2>

            <div className="chart-fill">
              <div className="chart-inner">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart
                    data={summary.lastMonths.map((entry) => ({
                      month: entry.month,
                      label: shortMonth(entry.month),
                      total: entry.total,
                    }))}
                    margin={{ top: 8, right: 0, bottom: 0, left: 0 }}
                  >
                    <CartesianGrid vertical={false} stroke={GRID} />

                    <XAxis
                      dataKey="label"
                      tickLine={false}
                      axisLine={{ stroke: GRID }}
                      tick={{ fill: TICK, fontSize: 12, fontFamily: FONT_MONO }}
                      tickMargin={8}
                    />

                    <YAxis
                      width={48}
                      tickLine={false}
                      axisLine={false}
                      allowDecimals={false}
                      domain={[0, (dataMax: number) => niceMax(dataMax)]}
                      tickCount={5}
                      tick={{ fill: TICK, fontSize: 12, fontFamily: FONT_MONO }}
                      tickFormatter={(value) => formatTick(Number(value))}
                    />

                    <Tooltip
                      formatter={(value) => formatCurrency(Number(value))}
                      contentStyle={TOOLTIP_STYLE}
                      cursor={{ fill: "rgba(47, 74, 58, 0.06)" }}
                    />

                    <Bar
                      dataKey="total"
                      radius={[4, 4, 0, 0]}
                      maxBarSize={40}
                      animationDuration={400}
                      animationEasing="ease-out"
                    >
                      {summary.lastMonths.map((entry) => (
                        <Cell
                          key={entry.month}
                          fill={entry.month === month ? ACCENT : BAR_NEUTRAL}
                        />
                      ))}
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>
          </section>
        </div>
      )}
    </div>
  );
}
