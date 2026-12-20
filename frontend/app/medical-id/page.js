"use client";
import { useState, useEffect } from "react";
import Link from "next/link";
import QRCode from "qrcode";
import AppLayout from "../components/AppLayout";
import { Icon } from "../components/CareIcon";
import { fetchAPI } from "../lib/api";
import { motion, useReducedMotion } from "framer-motion";
import { dialablePhone } from "../lib/phone";

const fields = [
  ["allergies", "Allergies"],
  ["medications", "Medicines"],
  ["medical_conditions", "Medical conditions"],
];

// Plain text that any phone camera can read without internet or an app.
function summary(profile, contacts) {
  const lines = ["AyuSphere medical ID"];
  if (profile.name) lines.push("Name: " + profile.name);
  if (profile.blood_type) lines.push("Blood type: " + profile.blood_type);
  fields.forEach(([key, label]) => profile[key] && lines.push(label + ": " + profile[key]));
  contacts.slice(0, 3).forEach((c) => lines.push("Contact: " + c.name + " " + c.phone));
  return lines.join("\n").slice(0, 900);
}

export default function MedicalID() {
  const [data, setData] = useState(null);
  const [error, setError] = useState("");
  const [flipped, setFlipped] = useState(false);
  const [qr, setQr] = useState("");
  const reduce = useReducedMotion();
  useEffect(() => {
    const profile = fetchAPI("/profile/").catch((err) => {
      if (err.status === 404) return {};
      throw err;
    });
    Promise.all([profile, fetchAPI("/contacts/")])
      .then(setData)
      .catch((err) => setError(err.message));
  }, []);
  useEffect(() => {
    if (!data) return;
    QRCode.toString(summary(data[0], data[1]), { type: "svg", margin: 1, errorCorrectionLevel: "M", color: { dark: "#1c1614", light: "#ffffff" } })
      .then(setQr).catch(() => setQr(""));
  }, [data]);
  const [profile, contacts] = data || [{}, []];
  const filled = data ? ["name", "blood_type", ...fields.map(([k]) => k)].filter((k) => profile[k]).length : 0;
  return (
    <AppLayout title="Medical ID">
      {error ? (
        <p role="alert" className="alert alert-error">{error}</p>
      ) : !data ? (
        <div className="id-skeleton" role="status"><span className="skeleton-line">Loading your medical ID…</span></div>
      ) : (
        <div className="id-stage">
          <motion.div className="id-flip" animate={{ rotateY: flipped ? 180 : 0 }}
            transition={reduce ? { duration: 0 } : { type: "spring", stiffness: 90, damping: 16 }}>
            <article className="medical-record card id-face front" aria-hidden={flipped} inert={flipped}>
              <span className="record-shine" aria-hidden="true" />
              <div className="record-head">
                <div>
                  <span className="eyebrow"><Icon name="id" size={18} /> Personal medical ID</span>
                  <h2>{profile.name || "Name not entered"}</h2>
                  <p>Information entered by the account holder.</p>
                </div>
                <div className="blood-field">
                  <span>Blood type</span>
                  <strong>{profile.blood_type || "–"}</strong>
                </div>
              </div>
              <dl className="record-fields">
                {fields.map(([key, label]) => (
                  <div key={key}><dt>{label}</dt><dd>{profile[key] || "Not entered"}</dd></div>
                ))}
              </dl>
              <div className="id-meter" aria-label={filled + " of 5 details filled in"}>
                <span><i style={{ width: (filled / 5) * 100 + "%" }} /></span>
                <small>{filled === 5 ? "All details filled in" : filled + " of 5 details filled in"}</small>
              </div>
            </article>
            <article className="medical-record card id-face back record-back" aria-hidden={!flipped} inert={!flipped}>
              <div className="record-head">
                <div>
                  <span className="eyebrow"><Icon name="people" size={18} /> For responders</span>
                  <h2>Emergency contacts</h2>
                  <p>Scan the code with any phone camera to read this card. It works offline.</p>
                </div>
              </div>
              <div className="id-back-grid">
                <ul className="id-contacts">
                  {contacts.length ? contacts.map((c) => (
                    <li key={c._id}>
                      <span className="avatar">{c.name.trim().split(/\s+/).slice(0, 2).map((w) => w[0]?.toUpperCase()).join("")}</span>
                      <span><strong>{c.name}</strong><small>{c.relationship}</small></span>
                      {dialablePhone(c.phone) ? <a className="btn btn-outline btn-sm" href={"tel:" + dialablePhone(c.phone)}><Icon name="call" size={15} /> {c.phone}</a> : <small>{c.phone}</small>}
                    </li>
                  )) : <li className="muted">No saved contacts. <Link href="/contacts">Add one</Link></li>}
                </ul>
                {qr && <figure className="id-qr"><div dangerouslySetInnerHTML={{ __html: qr }} /><figcaption>Medical ID code</figcaption></figure>}
              </div>
            </article>
          </motion.div>
          <div className="record-actions">
            <button className="btn btn-primary" aria-pressed={flipped} onClick={() => setFlipped(!flipped)}>
              {flipped ? "Show health details" : "Show contacts and code"}
            </button>
            <Link className="btn btn-outline" href="/profile">Edit details <Icon name="arrow" size={16} /></Link>
          </div>
        </div>
      )}
    </AppLayout>
  );
}
