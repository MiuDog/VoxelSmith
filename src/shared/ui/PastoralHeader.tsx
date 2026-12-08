"use client";

import React from "react";
import Link from "next/link";
import { Home } from "lucide-react";

export function PastoralHeader() {
  return (
    <header className="sticky top-0 z-30 border-b border-[#b8bbad]/60 bg-[#f2efe6]/90 backdrop-blur-md">
      <div className="mx-auto flex max-w-6xl items-center justify-between px-5 py-3.5">
        <Link href="/" className="flex items-center gap-2.5 group">
          <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#294a2b] text-[#fff8e8] shadow-sm transition-transform group-hover:-translate-y-0.5">
            <Home className="h-5 w-5" />
          </span>
          <span className="font-[var(--font-display)] text-2xl font-bold tracking-tight text-[#17331f]">
            VoxelSmith
          </span>
        </Link>

        <nav className="flex items-center gap-5 sm:gap-7">
          <Link
            href="/examples"
            className="text-sm font-bold text-[#17331f] transition-colors hover:text-[#294a2b]"
          >
            Examples
          </Link>
          <Link href="/build" className="vs-btn-primary text-sm">
            Start building
          </Link>
        </nav>
      </div>
    </header>
  );
}
