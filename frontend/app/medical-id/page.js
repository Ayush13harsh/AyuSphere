"use client";
import { useState, useEffect } from "react";
import Link from "next/link";
import AppLayout from "../components/AppLayout";
import { Icon } from "../components/CareIcon";
import { fetchAPI } from "../lib/api";
import { motion } from "framer-motion";
import { dialablePhone } from "../lib/phone";

const fields = [
  ["allergies", "Allergies"],
  ["medications", "Medicines"],
  ["medical_conditions", "Medical conditions"],
];

export default function MedicalID() {
  const [data, setData] = useState(null);
  const [error, setError] = useState("");
  const [reverse, setReverse] = useState(false);
  useEffect(() => {
    const profile = fetchAPI("/profile/").catch((err) => {
      if (err.status === 404) return {};
      throw err;
    });
    Promise.all([profile, fetchAPI("/contacts/")])
      .then(setData)
      .catch((err) => setError(err.message));
  }, []);
  return (
    <AppLayout title="Medical ID">
      {error ? (
        <p role="alert">{error}</p>
      ) : !data ? (
        <p role="status">Loading your medical ID…</p>
      ) : (
        <motion.article
          className={"medical-record card" + (reverse ? " record-back" : "")}
          key={reverse ? "back" : "front"}
          initial={{ rotateY: reverse ? -90 : 90, opacity: 0.4 }}
          animate={{ rotateY: 0, opacity: 1 }}
          transition={{ type: "spring", stiffness: 160, damping: 20 }}
          style={{ transformPerspective: 1200 }}
        >
          <span className="record-shine" aria-hidden="true" />
          <div className="record-head" key={reverse ? "reverse" : "front"}>
            <div>
              <span className="eyebrow">
                <Icon name="id" size={18} /> Personal medical ID
              </span>
              <h2>
                {reverse
                  ? "Emergency contacts"
                  : data[0].name || "Name not entered"}
              </h2>
              <p>
                {reverse
                  ? data[1].map((c) => c.name).join(" · ") ||
                    "No saved contacts."
                  : "Information entered by the account holder."}
              </p>
            </div>
            <div className="blood-field">
              <span>Blood type</span>
              <strong>{data[0].blood_type || "Not entered"}</strong>
            </div>
          </div>
          <dl className="record-fields">
            {fields.map(([key, label]) => (
              <div key={key}>
                <dt>{label}</dt>
                <dd>{data[0][key] || "Not entered"}</dd>
              </div>
            ))}
          </dl>
          <div className="record-contacts">
            <h3>Emergency contacts</h3>
            {data[1].length ? (
              <ul>
                {data[1].map((c) => (
                  <li key={c._id}>
                    <strong>{c.name}</strong>{" "}
                    {dialablePhone(c.phone) ? (
                      <a href={"tel:" + dialablePhone(c.phone)}>{c.phone}</a>
                    ) : (
                      c.phone
                    )}
                  </li>
                ))}
              </ul>
            ) : (
              <p>No saved contacts.</p>
            )}
          </div>
          <div className="record-actions">
            <button
              className="btn btn-outline"
              aria-pressed={reverse}
              onClick={() => setReverse(!reverse)}
            >
              Turn card over
            </button>
            <Link className="btn btn-outline" href="/profile">
              Edit profile <Icon name="arrow" size={16} />
            </Link>
          </div>
        </motion.article>
      )}
    </AppLayout>
  );
}
