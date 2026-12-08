"use client";

import React, { useEffect, useRef, useState } from "react";
import { Download } from "lucide-react";
import { listExporters } from "../../engine/exporters/exporterRegistry";

interface ExportMenuProps {
  disabled: boolean;
  exportingFormat: string | null;
  onExport: (exporterId: string) => Promise<void>;
}

const CONFETTI_OFFSETS = [
  { tx: "-48px", ty: "24px", color: "#689838" },
  { tx: "-28px", ty: "46px", color: "#c89848" },
  { tx: "0px", ty: "52px", color: "#294a2b" },
  { tx: "30px", ty: "42px", color: "#c88868" },
  { tx: "-58px", ty: "-6px", color: "#78a848" },
  { tx: "46px", ty: "16px", color: "#988878" },
  { tx: "-18px", ty: "58px", color: "#fff8e8" },
  { tx: "22px", ty: "58px", color: "#689838" },
];

export function ExportMenu({
  disabled,
  exportingFormat,
  onExport,
}: ExportMenuProps) {
  const [open, setOpen] = useState(false);
  const [burstKey, setBurstKey] = useState(0);
  const menuRef = useRef<HTMLDivElement>(null);
  const exporters = listExporters();

  useEffect(() => {
    const onDown = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    window.addEventListener("mousedown", onDown);
    return () => window.removeEventListener("mousedown", onDown);
  }, []);

  const handlePick = async (id: string) => {
    setOpen(false);
    setBurstKey((k) => k + 1);
    await onExport(id);
  };

  return (
    <div ref={menuRef} className="fixed right-4 top-4 z-30">
      <div className="relative">
        <button
          type="button"
          disabled={disabled || exportingFormat !== null}
          onClick={() => setOpen((o) => !o)}
          className="vs-btn-primary rounded-full px-5 text-sm shadow-lg cursor-pointer"
        >
          <Download className="h-4 w-4" />
          <span>{exportingFormat ? "Preparing export..." : "Export"}</span>
        </button>

        {burstKey > 0 && (
          <div
            key={burstKey}
            className="pointer-events-none absolute left-1/2 top-1/2"
            aria-hidden="true"
          >
            {CONFETTI_OFFSETS.map((p, idx) => (
              <span
                key={idx}
                className="vs-confetti-piece absolute h-2.5 w-2.5 rounded-xs"
                style={
                  {
                    backgroundColor: p.color,
                    "--tx": p.tx,
                    "--ty": p.ty,
                  } as React.CSSProperties
                }
              />
            ))}
          </div>
        )}

        {open && !exportingFormat && (
          <div className="absolute right-0 mt-2 w-60 overflow-hidden rounded-2xl border border-[#b8bbad] bg-[#fffcf6] p-1.5 shadow-2xl">
            {exporters.map((ex) => (
              <button
                key={ex.id}
                type="button"
                onClick={() => void handlePick(ex.id)}
                className="flex w-full items-center justify-between rounded-xl px-3.5 py-2.5 text-left transition-colors hover:bg-[#e7e3d8] cursor-pointer"
              >
                <span className="text-sm font-bold text-[#17331f]">
                  {ex.label}
                </span>
                <span className="text-xs font-medium text-[#526451]">
                  {ex.subtitle}
                </span>
              </button>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
