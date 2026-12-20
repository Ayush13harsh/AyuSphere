"use client";
import { useEffect, useState } from "react";
import AppLayout from "../components/AppLayout";
import { fetchAPI } from "../lib/api";
import { motion } from "framer-motion";

const labels = {
  accepted: "Accepted by SMS provider",
  partial: "Some messages accepted",
  failed: "No acceptance confirmed",
  pending: "Submission pending",
  unknown: "Acceptance unconfirmed",
};

function ActivityChart({ rows, days }) {
  const now = new Date();
  const buckets = Array.from({ length: days }, (_, index) => {
    const date = new Date(now.getFullYear(), now.getMonth(), now.getDate() - days + index + 1);
    return {
      date,
      label: date.toLocaleDateString(undefined, { month: "short", day: "numeric" }),
      tick: days <= 7 ? date.toLocaleDateString(undefined, { weekday: "short" }) : date.getDate() % 5 === 0 ? String(date.getDate()) : "",
      count: 0, accepted: 0, total: 0,
    };
  });
  const byDate = new Map(buckets.map((day) => [day.date.toDateString(), day]));
  rows.forEach((row) => {
    const day = byDate.get(new Date(row.timestamp).toDateString());
    if (!day) return;
    day.count++;
    if (Number.isInteger(row.accepted_count)) day.accepted += row.accepted_count;
    if (Number.isInteger(row.total_count)) day.total += row.total_count;
  });
  const alerts = buckets.reduce((n, d) => n + d.count, 0);
  const accepted = buckets.reduce((n, d) => n + d.accepted, 0);
  const total = buckets.reduce((n, d) => n + d.total, 0);
  const rate = total ? Math.round((accepted / total) * 100) : null;
  const max = Math.max(1, ...buckets.map((day) => day.total || day.count));
  const ring = 2 * Math.PI * 42;
  return (
    <div className="activity-chart">
      <div className="chart-stats">
        <div><strong>{alerts}</strong><span>Recorded alerts</span></div>
        <div><strong>{accepted}<small>/{total}</small></strong><span>Messages accepted</span></div>
        <div className="rate-ring" aria-label={rate === null ? "No messages in this period" : rate + " percent of messages accepted"}>
          <svg viewBox="0 0 100 100" aria-hidden="true">
            <circle cx="50" cy="50" r="42" className="ring-track" />
            <motion.circle cx="50" cy="50" r="42" className="ring-fill" strokeDasharray={ring}
              initial={{ strokeDashoffset: ring }} animate={{ strokeDashoffset: ring * (1 - (rate || 0) / 100) }} transition={{ duration: 1.2, ease: [0.22, 1, 0.36, 1] }} />
          </svg>
          <b>{rate === null ? "–" : rate + "%"}</b><span>acceptance</span>
        </div>
      </div>
      <div className={"chart-bars" + (days > 7 ? " dense" : "")} aria-hidden="true">
        {buckets.map((day, i) => {
          const height = ((day.total || day.count) / max) * 100;
          const share = day.total ? (day.accepted / day.total) * 100 : 0;
          return (
            <div key={day.label} title={day.label + " · " + day.count + " alerts, " + day.accepted + " of " + day.total + " messages accepted"}>
              <motion.span className="bar" initial={{ height: 0 }} animate={{ height: (day.count ? Math.max(height, 8) : 3) + "%" }} transition={{ delay: i * 0.03, duration: 0.7, ease: [0.22, 1, 0.36, 1] }}>
                {day.count > 0 && <i style={{ height: share + "%" }} />}
              </motion.span>
              <em>{day.tick}</em>
            </div>
          );
        })}
      </div>
      <div className="chart-legend"><span><i className="ok" /> Accepted</span><span><i className="no" /> Not confirmed</span></div>
      <details>
        <summary>Daily counts</summary>
        <ul>
          {buckets.map((day) => (
            <li key={day.label}>{day.label} · {day.count} alerts · {day.accepted} of {day.total} messages accepted</li>
          ))}
        </ul>
      </details>
    </div>
  );
}
export default function AlertHistory() {
  const [rows, setRows] = useState(null);
  const [days, setDays] = useState(7);
  const [error, setError] = useState("");
  function load() {
    setError("");
    setRows(null);
    fetchAPI("/sos/incidents")
      .then((data) => {
        if (!Array.isArray(data))
          throw new Error("Alert history is unavailable.");
        setRows(data);
      })
      .catch((e) => setError(e.message));
  }
  useEffect(load, []);
  return (
    <AppLayout title="Alert analytics">
      <section className="card care-flow">
        <h2>Contact alert activity</h2>
        <p>
          Counts use the recent incident records returned for your account. A
          provider can accept a text before the recipient receives it.
        </p>
        <label htmlFor="activity-range">Time period</label>
        <select
          className="form-control"
          id="activity-range"
          value={days}
          onChange={(e) => setDays(Number(e.target.value))}
        >
          <option value="7">Last 7 days</option>
          <option value="30">Last 30 days</option>
        </select>
        {rows && <ActivityChart rows={rows} days={days} />}
      </section>
      <section className="card care-flow">
        <h2>My contact alerts</h2>
        {error ? (
          <p role="alert">{error}</p>
        ) : !rows ? (
          <p role="status">Loading history…</p>
        ) : !rows.length ? (
          <p>You have no recorded contact alerts.</p>
        ) : (
          <ul className="care-results">
            {rows.map((row, i) => (
              <li key={row.id || row._id || i}>
                <strong>{labels[row.status] || labels.unknown}</strong>
                <p>
                  {row.timestamp
                    ? new Date(row.timestamp).toLocaleString()
                    : "Time unavailable"}
                </p>
                {Number.isInteger(row.accepted_count) &&
                  Number.isInteger(row.total_count) && (
                    <p>
                      {row.accepted_count} of {row.total_count} messages
                      accepted
                    </p>
                  )}
              </li>
            ))}
          </ul>
        )}
        <button
          className="btn btn-outline"
          onClick={load}
          disabled={!rows && !error}
        >
          Refresh history
        </button>
      </section>
    </AppLayout>
  );
}
