import React from "react";
import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { PastoralHeader } from "../../components/PastoralHeader";
import { EXAMPLE_PRESETS } from "../../engine/presets/exampleTowns";

export default function ExamplesPage() {
  return (
    <div className="min-h-screen bg-[#f2efe6] text-[#17331f]">
      <PastoralHeader />

      <main className="mx-auto max-w-6xl px-5 py-14">
        <div className="max-w-2xl">
          <h1 className="text-4xl font-bold sm:text-5xl">Examples</h1>
          <p className="mt-3 text-lg text-[#526451]">
            Open a build to explore it in 3D, inspect how the macro-grid cells
            came together, or remix it directly in the brush editor.
          </p>
        </div>

        <div className="mt-10 grid gap-6 md:grid-cols-3">
          {EXAMPLE_PRESETS.map((ex) => (
            <div
              key={ex.slug}
              className="flex flex-col justify-between rounded-3xl border border-[#b8bbad] bg-[#e7e3d8]/75 p-6 shadow-sm"
            >
              <div>
                <span className="inline-block rounded-full bg-[#294a2b] px-3 py-1 text-xs font-bold text-[#fff8e8]">
                  {ex.styleLabel}
                </span>
                <h2 className="mt-4 text-3xl font-bold text-[#17331f]">
                  {ex.title}
                </h2>
                <p className="mt-2 text-sm leading-relaxed text-[#526451]">
                  {ex.description}
                </p>
                <ul className="mt-4 space-y-1.5 text-xs font-medium text-[#17331f]/85">
                  {ex.highlights.map((h) => (
                    <li key={h} className="flex items-start gap-2">
                      <span className="mt-1 h-1.5 w-1.5 shrink-0 rounded-full bg-[#689838]" />
                      <span>{h}</span>
                    </li>
                  ))}
                </ul>
              </div>

              <div className="mt-6 flex flex-wrap gap-2.5">
                <Link
                  href={`/examples/brush/${ex.slug}`}
                  className="vs-btn-primary flex-1 text-sm"
                >
                  Explore 3D <ArrowRight className="h-4 w-4" />
                </Link>
                <Link
                  href={`/build?example=${ex.slug}`}
                  className="vs-btn-secondary text-sm"
                >
                  Remix
                </Link>
              </div>
            </div>
          ))}
        </div>
      </main>
    </div>
  );
}
