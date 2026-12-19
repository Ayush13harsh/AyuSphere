"use client";
import { useEffect, useState } from "react";

// The theme lives on <html data-theme>. Dark is the default look.
export const THEME_KEY = "healthsos-theme";

export function readTheme() {
  try {
    return localStorage.getItem(THEME_KEY) === "light" ? "light" : "dark";
  } catch {
    return "dark";
  }
}

export function applyTheme(theme) {
  document.documentElement.dataset.theme = theme;
  try {
    localStorage.setItem(THEME_KEY, theme);
  } catch {}
  window.dispatchEvent(new CustomEvent("ayu-theme", { detail: theme }));
}

export function useTheme() {
  const [theme, setTheme] = useState("dark");
  useEffect(() => {
    setTheme(document.documentElement.dataset.theme === "light" ? "light" : "dark");
    const onChange = (e) => setTheme(e.detail);
    window.addEventListener("ayu-theme", onChange);
    return () => window.removeEventListener("ayu-theme", onChange);
  }, []);
  return theme;
}
