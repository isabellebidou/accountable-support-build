import { useEffect, useState } from "react";
import {
  Bar, BarChart, CartesianGrid, Legend, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis,
} from "recharts";
import { getDashboard, type Dashboard as Data } from "../api";
import { formatHours, formatWeek } from "../format";

const SEA_GREEN = "#06d6a0";
const MARIGOLD = "#ffc145";
const CERULEAN = "#118ab2";
const RASPBERRY = "#ef476f";
const AXIS = { fontSize: 12, fill: "#5b7580" };

function Stat({ label, value, tone }: { label: string; value: number; tone?: string }) {
  return (
    <div className="panel stat">
      <div className="stat-value mono" style={tone ? { color: tone } : undefined}>{value}</div>
      <div className="muted">{label}</div>
    </div>
  );
}

export default function Dashboard() {
  const [data, setData] = useState<Data | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    getDashboard().then(setData, () => setError("Could not load the dashboard."));
  }, []);

  if (error) return <p className="error">{error}</p>;
  if (!data) return <p className="muted">Loading…</p>;

  const volume = data.volume_by_week.map((w) => ({ ...w, label: formatWeek(w.week) }));
  const times = data.response_times.map((r) => ({
    priority: r.priority,
    "First reply": r.median_first_reply_hours,
    Solve: r.median_solve_hours,
  }));
  const hoursTip = (v: unknown) => formatHours(typeof v === "number" ? v : null);

  return (
    <>
      <div className="page-header">
        <div>
          <h1>Dashboard</h1>
          <p className="hint">How support is going, based on every ticket in the system.</p>
        </div>
      </div>

      <div className="stats">
        <Stat label="Tickets in total" value={data.totals.tickets} />
        <Stat label="Still open" value={data.totals.open} tone={CERULEAN} />
        <Stat label="Solved" value={data.totals.solved} tone="#04795a" />
        <Stat label="Past an SLA target" value={data.totals.breached} tone={RASPBERRY} />
      </div>

      <div className="charts">
        <section className="panel wide" aria-label="Ticket volume by week">
          <h2>Ticket volume by week</h2>
          <p className="hint">New tickets per week, weeks starting on Monday.</p>
          <div className="chart">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={volume} margin={{ top: 12, right: 12, bottom: 0, left: -16 }}>
                <CartesianGrid vertical={false} stroke="#e6ecee" />
                <XAxis dataKey="label" tick={AXIS} tickLine={false} axisLine={false} />
                <YAxis allowDecimals={false} tick={AXIS} tickLine={false} axisLine={false} />
                <Tooltip formatter={(v) => [v, "Tickets"]} />
                <Line type="monotone" dataKey="tickets" stroke={CERULEAN} strokeWidth={3} dot={{ r: 3 }} />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </section>

        <section className="panel" aria-label="Median time by priority">
          <h2>Median time by priority</h2>
          <p className="hint">Time from creation to first reply, and to solved.</p>
          <div className="chart">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={times} margin={{ top: 12, right: 12, bottom: 0, left: -8 }}>
                <CartesianGrid vertical={false} stroke="#e6ecee" />
                <XAxis dataKey="priority" tick={AXIS} tickLine={false} axisLine={false} />
                <YAxis tick={AXIS} tickLine={false} axisLine={false} tickFormatter={(v) => `${v}h`} />
                <Tooltip formatter={hoursTip} />
                <Legend />
                <Bar dataKey="First reply" fill={SEA_GREEN} radius={[6, 6, 0, 0]} />
                <Bar dataKey="Solve" fill={MARIGOLD} radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </section>

        <section className="panel" aria-label="SLA breaches by priority">
          <h2>SLA breaches by priority</h2>
          <p className="hint">Tickets that missed, or are past, a first reply or solve target.</p>
          <div className="chart">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={data.breaches} margin={{ top: 12, right: 12, bottom: 0, left: -16 }}>
                <CartesianGrid vertical={false} stroke="#e6ecee" />
                <XAxis dataKey="priority" tick={AXIS} tickLine={false} axisLine={false} />
                <YAxis allowDecimals={false} tick={AXIS} tickLine={false} axisLine={false} />
                <Tooltip />
                <Legend />
                <Bar dataKey="first_reply" name="First reply" fill={CERULEAN} radius={[6, 6, 0, 0]} />
                <Bar dataKey="solve" name="Solve" fill={RASPBERRY} radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </section>

        <section className="panel wide" aria-label="Satisfaction score over time">
          <h2>Satisfaction score over time</h2>
          {data.satisfaction === null ? (
            <p className="empty">Ratings will appear here once customers can rate solved tickets.</p>
          ) : (
            <div className="chart">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart
                  data={data.satisfaction.map((s) => ({ ...s, label: formatWeek(s.week) }))}
                  margin={{ top: 12, right: 12, bottom: 0, left: -16 }}
                >
                  <CartesianGrid vertical={false} stroke="#e6ecee" />
                  <XAxis dataKey="label" tick={AXIS} tickLine={false} axisLine={false} />
                  <YAxis domain={[1, 5]} tick={AXIS} tickLine={false} axisLine={false} />
                  <Tooltip />
                  <Line type="monotone" dataKey="average" name="Average rating" stroke={SEA_GREEN} strokeWidth={3} />
                </LineChart>
              </ResponsiveContainer>
            </div>
          )}
        </section>
      </div>
    </>
  );
}
