"use client";

import React, { useEffect } from "react";
import { useProjectFileStore } from "./projectFileStore";

/** Short-lived message for project file open / save results. */
export function ProjectFileToast({ theme = "dark" }: { theme?: "dark" | "light" }) {
  const notice = useProjectFileStore((s) => s.notice);
  const setNotice = useProjectFileStore((s) => s.setNotice);

  useEffect(() => {
    if (!notice) return;
    const t = setTimeout(() => setNotice(null), notice.kind === "error" ? 8000 : 4000);
    return () => clearTimeout(t);
  }, [notice, setNotice]);

  if (!notice) return null;

  const tone =
    notice.kind === "error"
      ? "border-[#b91c1c] bg-[#fee2e2] text-[#b91c1c]"
      : theme === "dark"
      ? "border-black/10 bg-white/80 text-[#1f2937]"
      : "border-[#b8bbad] bg-[#fffaf0] text-[#17331f]";

  return (
    <div
      role={notice.kind === "error" ? "alert" : "status"}
      className={`fixed bottom-14 left-1/2 z-[70] max-w-md -translate-x-1/2 rounded-xl border px-4 py-2.5 text-xs font-semibold shadow-2xl ${tone}`}
    >
      <div className="flex items-start gap-3">
        <span className="flex-1">{notice.text}</span>
        <button
          type="button"
          onClick={() => setNotice(null)}
          className="opacity-70 hover:opacity-100 cursor-pointer"
          aria-label="Dismiss"
        >
          ×
        </button>
      </div>
    </div>
  );
}
