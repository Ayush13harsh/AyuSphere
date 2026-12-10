"use client";
import { useEffect, useState } from "react";

export default function NotificationBanner() {
  const [notice, setNotice] = useState("");
  useEffect(() => {
    const offline = () =>
      setNotice(
        "Your device is offline. Internet features are unavailable. Use a phone to place an emergency call.",
      );
    const online = () =>
      setNotice("The device has reconnected. You can retry your last request.");
    if (!navigator.onLine) offline();
    window.addEventListener("offline", offline);
    window.addEventListener("online", online);
    return () => {
      window.removeEventListener("offline", offline);
      window.removeEventListener("online", online);
    };
  }, []);
  return (
    notice && (
      <div className="connection-notice" role="status">
        {notice}
        <button className="text-button" onClick={() => setNotice("")}>
          Dismiss
        </button>
      </div>
    )
  );
}
