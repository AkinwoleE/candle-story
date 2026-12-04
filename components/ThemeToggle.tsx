"use client";

import { useEffect, useState } from "react";

export function ThemeToggle() {
  const [theme, setTheme] = useState<"light" | "dark">("dark");

  useEffect(() => {
    const current = document.documentElement.dataset.theme === "light" ? "light" : "dark";
    setTheme(current);
  }, []);

  function toggle() {
    const next = theme === "light" ? "dark" : "light";
    document.documentElement.dataset.theme = next;
    localStorage.setItem("candle-theme", next);
    setTheme(next);
  }

  const light = theme === "light";
  return (
    <button
      type="button"
      onClick={toggle}
      aria-label={light ? "Switch to night" : "Switch to day"}
      className="grid h-11 w-11 place-items-center rounded-full border border-line bg-paper text-lg"
    >
      {light ? "🌙" : "☀️"}
    </button>
  );
}
