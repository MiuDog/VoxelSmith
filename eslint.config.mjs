import { dirname } from "path";
import { fileURLToPath } from "url";
import { FlatCompat } from "@eslint/eslintrc";

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

const compat = new FlatCompat({
  baseDirectory: __dirname,
});

const PARENT_IMPORT = { group: ["../*"], message: "Use the @/ path alias instead of parent-relative imports." };
const ENGINE_INTERNALS = {
  group: ["@/engine/*"],
  message: 'Import from "@/engine" (src/engine/index.ts) instead of engine internals.',
};

function layerRules(layers) {
  return layers.map(({ files, forbid }) => ({
    files: files.map((f) => `${f}/*.{ts,tsx}`),
    rules: {
      "no-restricted-imports": [
        "error",
        {
          patterns: [
            PARENT_IMPORT,
            ENGINE_INTERNALS,
            ...(forbid.length ? [{ group: forbid, message: "This import points up the layer stack." }] : []),
          ],
        },
      ],
    },
  }));
}

const eslintConfig = [
  {
    ignores: [".next/**", "out/**", "node_modules/**", "next-env.d.ts"],
  },
  ...compat.extends("next/core-web-vitals", "next/typescript"),
  {
    rules: {
      "@typescript-eslint/no-unused-vars": ["warn", { argsIgnorePattern: "^_" }],
    },
  },
  // Layer boundaries (see src/engine/README.md):
  //   app -> features -> renderer / workers / platform / shared -> engine
  // Use the @/ alias, and reach the engine only through its public API.
  ...layerRules([
    { files: ["src/app/**"], forbid: [] },
    { files: ["src/features/**"], forbid: ["@/app/*"] },
    {
      files: ["src/renderer/**", "src/workers/**", "src/platform/**", "src/shared/**"],
      forbid: ["@/app/*", "@/features/*"],
    },
  ]),
  {
    files: ["src/engine/**/*.ts"],
    rules: {
      "no-restricted-imports": [
        "error",
        {
          patterns: [
            PARENT_IMPORT,
            {
              group: ["@/app/*", "@/features/*", "@/renderer/*", "@/workers/*", "@/platform/*", "@/shared/*", "react", "react/*", "react-dom", "react-dom/*", "three", "three/*"],
              message: "src/engine is the bottom layer: it must not depend on UI, rendering or browser code.",
            },
          ],
        },
      ],
    },
  },
  {
    // The engine must run unchanged in Web Workers and Node: no browser globals.
    files: ["src/engine/**/*.ts"],
    rules: {
      "no-restricted-globals": [
        "error",
        { name: "window", message: "src/engine must stay DOM-free." },
        { name: "document", message: "src/engine must stay DOM-free." },
        { name: "localStorage", message: "Inject storage from src/platform instead." },
        { name: "sessionStorage", message: "Inject storage from src/platform instead." },
        { name: "indexedDB", message: "Inject storage from src/platform instead." },
      ],
    },
  },
];

export default eslintConfig;
