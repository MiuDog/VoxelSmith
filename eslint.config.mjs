import { dirname } from "path";
import { fileURLToPath } from "url";
import { FlatCompat } from "@eslint/eslintrc";

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

const compat = new FlatCompat({
  baseDirectory: __dirname,
});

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
  {
    // Layer boundaries: use the @/ alias, and reach the engine only through its public API.
    files: ["src/**/*.ts", "src/**/*.tsx"],
    ignores: ["src/engine/**"],
    rules: {
      "no-restricted-imports": [
        "error",
        {
          patterns: [
            { group: ["@/engine/*"], message: "Import from \"@/engine\" (src/engine/index.ts) instead of engine internals." },
            { group: ["../*"], message: "Use the @/ path alias instead of parent-relative imports." },
          ],
        },
      ],
    },
  },
  {
    files: ["src/engine/**/*.ts"],
    rules: {
      "no-restricted-imports": [
        "error",
        { patterns: [{ group: ["../*"], message: "Use the @/ path alias instead of parent-relative imports." }] },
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
