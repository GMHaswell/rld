import js from "@eslint/js";
import json from "@eslint/json";
import tseslint from "typescript-eslint";

export default [
  {
    ...js.configs.recommended,
    files: ["**/*.{js,mjs,cjs}"],
  },
  ...tseslint.configs.recommended,
  {
    ...json.configs.recommended,
    files: ["**/*.json"],
    ignores: ["package-lock.json"],
    language: "json/json",
  },
  {
    ignores: ["dist/**"],
  },
];
