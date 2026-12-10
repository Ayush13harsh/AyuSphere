"use client";
import { useEffect, useRef, useState } from "react";
import AmbulanceTracker from "./AmbulanceTracker";
import NotificationBanner from "./NotificationBanner";

export default function EmergencyTools({ onReady }) {
  const [mapLink, setMapLink] = useState("");
  const [locating, setLocating] = useState(false);
  const [feedback, setFeedback] = useState("");
  const [listening, setListening] = useState(false);
  const [seconds, setSeconds] = useState(null);
  const speech = useRef(null);
  const confirmed = useRef(onReady);
  confirmed.current = onReady;
  useEffect(
    () => () => {
      if (speech.current) {
        speech.current.onend = null;
        speech.current.onresult = null;
        speech.current.onerror = null;
        speech.current.abort();
      }
    },
    [],
  );
  useEffect(() => {
    if (seconds === null) return;
    if (seconds === 0) {
      setSeconds(null);
      confirmed.current();
      return;
    }
    const timer = window.setTimeout(() => setSeconds(seconds - 1), 1000);
    return () => window.clearTimeout(timer);
  }, [seconds]);
  function toggleVoice() {
    if (listening) {
      speech.current?.abort();
      return;
    }
    const Recognition =
      window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!Recognition) {
      setFeedback(
        "Voice commands are unavailable in this browser. Use the SOS shortcut below.",
      );
      return;
    }
    const rec = new Recognition();
    speech.current = rec;
    rec.continuous = false;
    rec.interimResults = false;
    rec.lang = "en-IN";
    rec.onend = () => setListening(false);
    rec.onerror = () => {
      setListening(false);
      setFeedback(
        "Voice input stopped. You can open the SOS shortcut directly.",
      );
    };
    rec.onresult = (e) => {
      const words = e.results[e.resultIndex]?.[0]?.transcript || "";
      if (/\b(help|emergency|s\s*o\s*s)\b/i.test(words)) {
        setSeconds(5);
        setFeedback("");
      } else
        setFeedback("No SOS command recognized. Try again or use the button.");
    };
    try {
      rec.start();
      setListening(true);
      setFeedback("Listening for “help”, “emergency” or “SOS”.");
    } catch {
      setFeedback("Voice input could not start. Use the button.");
    }
  }
  async function locate() {
    setMapLink("");
    setFeedback("");
    setLocating(true);
    try {
      if (!navigator.geolocation) throw Error();
      const pos = await new Promise((resolve, reject) =>
        navigator.geolocation.getCurrentPosition(resolve, reject, {
          timeout: 12000,
          maximumAge: 0,
        }),
      );
      setMapLink(
        "https://www.google.com/maps?q=" +
          pos.coords.latitude +
          "," +
          pos.coords.longitude,
      );
    } catch {
      setFeedback(
        "Location was unavailable. Check device permissions or describe your location to the operator.",
      );
    } finally {
      setLocating(false);
    }
  }
  async function share() {
    try {
      if (navigator.share) {
        await navigator.share({ title: "My location", url: mapLink });
        setFeedback("Share sheet closed.");
      } else {
        await navigator.clipboard.writeText(mapLink);
        setFeedback("Location link copied.");
      }
    } catch (e) {
      if (e.name !== "AbortError")
        setFeedback("Select the map link and copy it manually.");
    }
  }
  return (
    <>
      <NotificationBanner />
      <details className="card field-tools">
        <summary>Location sharing and SOS shortcuts</summary>
        <h3>Share my location</h3>
        <p>Get a map link, then choose where to send it.</p>
        <button
          className="btn btn-outline"
          disabled={locating}
          onClick={locate}
        >
          {locating
            ? "Getting location…"
            : mapLink
              ? "Update location"
              : "Get my location link"}
        </button>
        {mapLink && (
          <div className="care-flow">
            <a href={mapLink} target="_blank" rel="noreferrer">
              {mapLink}
            </a>
            <button className="btn btn-outline" onClick={share}>
              Share or copy link
            </button>
          </div>
        )}
        <h3>Voice SOS</h3>
        <p>
          When enabled, your browser listens for a short command and may process
          audio with its speech service. The shortcut opens your call and
          contact options after five seconds.
        </p>
        <div className="care-actions">
          <button className="btn btn-outline" onClick={toggleVoice}>
            {listening ? "Stop listening" : "Enable voice shortcut"}
          </button>
          {seconds === null ? (
            <button className="text-button" onClick={() => setSeconds(5)}>
              Start SOS shortcut
            </button>
          ) : (
            <button className="text-button" onClick={() => setSeconds(null)}>
              Cancel shortcut ({seconds}s)
            </button>
          )}
        </div>
        {feedback && <p role="status">{feedback}</p>}
      </details>
      <AmbulanceTracker />
    </>
  );
}
