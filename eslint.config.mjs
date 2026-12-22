// Prüfregeln des Obsidian-Verzeichnisses: npm run lint
import tsparser from "@typescript-eslint/parser";
import obsidianmd from "eslint-plugin-obsidianmd";

export default [
  { ignores: ["main.js", "out/**", "node_modules/**", "scripts/**", "test/**", "*.mjs", "*.json", "tools/**", "setup/**"] },
  ...obsidianmd.configs.recommended,
  { files: ["src/**/*.ts"], languageOptions: { parser: tsparser, parserOptions: { project: "./tsconfig.json" } } },
];
