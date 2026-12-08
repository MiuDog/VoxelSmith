import React from "react";
import { EXAMPLE_PRESETS } from "../../../../engine/presets/exampleTowns";
import { ExampleDetailClient } from "./ExampleDetailClient";

export function generateStaticParams() {
  return EXAMPLE_PRESETS.map((preset) => ({
    slug: preset.slug,
  }));
}

export default async function ExampleDetailPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  return <ExampleDetailClient slug={slug} />;
}
