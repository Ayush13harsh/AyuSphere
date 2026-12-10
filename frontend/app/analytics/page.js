"use client";
import { useEffect, useState } from "react";
import AppLayout from "../components/AppLayout";
import { fetchAPI } from "../lib/api";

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
    const date = new Date(
      now.getFullYear(),
      now.getMonth(),
      now.getDate() - days + index + 1,
    );
    return {
      date,
      label: date.toLocaleDateString(undefined, {
        month: "short",
        day: "numeric",
      }),
      count: 0,
      accepted: 0,
    };
  });
  const byDate = new Map(buckets.map((day) => [day.date.toDateString(), day]));
  rows.forEach((row) => {
    const day = byDate.get(new Date(row.timestamp).toDateString());
    if (day) {
      day.count++;
      if (Number.isInteger(row.accepted_count))
        day.accepted += row.accepted_count;
    }
  });
  const max = Math.max(1, ...buckets.map((day) => day.count));
  return (
    <div className="activity-chart">
      <div className="chart-stats">
        <div>
          <strong>{buckets.reduce((n, d) => n + d.count, 0)}</strong>
          <span>Recorded alerts</span>
        </div>
        <div>
          <strong>{buckets.reduce((n, d) => n + d.accepted, 0)}</strong>
          <span>SMS submissions accepted</span>
        </div>
      </div>
      <div className="chart-bars" aria-hidden="true">
        {buckets.map((day) => (
          <div
            key={day.label}
            title={day.label + " · " + day.count + " alerts"}
          >
            <i style={{ height: (day.count / max) * 100 + "%" }} />
          </div>
        ))}
      </div>
      <div className="chart-range">
        <span>{buckets[0].label}</span>
        <span>{buckets[days - 1].label}</span>
      </div>
      <details>
        <summary>Daily counts</summary>
        <ul>
          {buckets.map((day) => (
            <li key={day.label}>
              {day.label} · {day.count} alerts
            </li>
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
