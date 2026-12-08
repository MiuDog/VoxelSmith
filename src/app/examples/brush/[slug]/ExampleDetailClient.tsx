"use client";

import React, { useState } from "react";
import Link from "next/link";
import { ArrowLeft, ChevronDown, ChevronRight, Sparkles } from "lucide-react";
import { ExampleViewerCanvas } from "../../../../components/ExampleViewerCanvas";
import { ViewControlsModal } from "../../../../components/editor/ViewControlsModal";
import { EXAMPLE_PRESETS, getExamplePreset } from "../../../../engine/presets/exampleTowns";

export function ExampleDetailClient({ slug }: { slug: string }) {
  const preset = getExamplePreset(slug) ?? EXAMPLE_PRESETS[0];
  const [drawerOpen, setDrawerOpen] = useState(false);

  const others = EXAMPLE_PRESETS.filter((p) => p.slug !== preset.slug);

  return (
    <main
      className="relative w-screen overflow-hidden"
      style={{ height: "var(--build-viewport-height)" }}
    >
      <ExampleViewerCanvas doc={preset.document} />

      {/* Top-left back + title pill */}
      <div className="vs-pill fixed left-4 top-4 z-30 flex items-center gap-2.5 rounded-full py-1.5 pl-2 pr-5">
        <Link
          href="/examples"
          aria-label="Back to examples"
          className="flex h-9 w-9 items-center justify-center rounded-full bg-[#e7e3d8] text-[#17331f] transition-colors hover:bg-[#ddd7c9]"
        >
          <ArrowLeft className="h-4 w-4" />
        </Link>
        <div>
          <div className="text-[11px] font-bold uppercase tracking-wider text-[#526451]">
            {preset.styleLabel} style
          </div>
          <h1 className="text-lg font-bold leading-tight text-[#17331f]">
            {preset.title}
          </h1>
        </div>
      </div>

      {/* Top-right collapsible About this build drawer */}
      <div className="fixed right-4 top-4 z-30 flex flex-col items-end">
        <button
          type="button"
          onClick={() => setDrawerOpen((o) => !o)}
          className="vs-pill flex items-center gap-2 rounded-full px-4 py-2.5 text-sm font-bold text-[#17331f] cursor-pointer"
        >
          {drawerOpen ? (
            <ChevronDown className="h-4 w-4" />
          ) : (
            <ChevronRight className="h-4 w-4" />
          )}
          <span>About this build</span>
        </button>

        {drawerOpen && (
          <div className="vs-pill mt-2.5 max-h-[75vh] w-80 overflow-y-auto rounded-3xl p-5 text-sm text-[#17331f] shadow-2xl">
            <span className="inline-block rounded-full bg-[#294a2b] px-2.5 py-0.5 text-xs font-bold text-[#fff8e8]">
              {preset.styleLabel}
            </span>
            <h2 className="mt-2 text-2xl font-bold">{preset.title}</h2>
            <p className="mt-2 leading-relaxed text-[#526451]">
              {preset.description}
            </p>

            <ul className="mt-4 space-y-1.5 text-xs font-medium text-[#17331f]">
              {preset.highlights.map((h) => (
                <li key={h} className="flex items-start gap-2">
                  <span className="mt-1 h-1.5 w-1.5 shrink-0 rounded-full bg-[#689838]" />
                  <span>{h}</span>
                </li>
              ))}
            </ul>

            <div className="mt-5 border-t border-[#b8bbad]/70 pt-4">
              <div className="mb-2 text-xs font-bold uppercase tracking-wider text-[#526451]">
                Explore another build
              </div>
              <div className="space-y-1.5">
                {others.map((o) => (
                  <Link
                    key={o.slug}
                    href={`/examples/brush/${o.slug}`}
                    className="block rounded-xl bg-[#e7e3d8] px-3 py-2 text-xs font-bold text-[#17331f] hover:bg-[#ddd7c9]"
                  >
                    {o.title} ({o.styleLabel})
                  </Link>
                ))}
              </div>
            </div>

            <div className="mt-4 flex flex-col gap-2">
              <Link
                href={`/build?example=${preset.slug}`}
                className="vs-btn-primary w-full text-xs"
              >
                Remix in editor
              </Link>
              <Link
                href="/examples"
                className="text-center text-xs font-bold text-[#526451] hover:underline"
              >
                All examples
              </Link>
            </div>
          </div>
        )}
      </div>

      {/* Bottom-left View Controls */}
      <div className="fixed bottom-6 left-4 z-30">
        <ViewControlsModal />
      </div>

      {/* Bottom-center CTA */}
      <div className="pointer-events-none fixed inset-x-0 bottom-6 z-20 flex justify-center px-4">
        <Link
          href="/build"
          className="vs-btn-primary pointer-events-auto rounded-full px-6 text-sm shadow-xl"
        >
          <Sparkles className="h-4 w-4" />
          <span>Start building your own</span>
        </Link>
      </div>
    </main>
  );
}
