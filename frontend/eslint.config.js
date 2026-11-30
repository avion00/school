// ESLint (flat config): TypeScript, React Hooks rules and Vite fast-refresh safety.
// Run: npm run lint
import js from "@eslint/js";
import reactHooks from "eslint-plugin-react-hooks";
import reactRefresh from "eslint-plugin-react-refresh";
import globals from "globals";
import tseslint from "typescript-eslint";

export default tseslint.config(
  // Generated from the backend's OpenAPI schema (npm run api:types).
  { ignores: ["dist", "src/api/openapi.d.ts", "playwright-report", "test-results"] },
  {
    extends: [js.configs.recommended, ...tseslint.configs.recommended],
    files: ["**/*.{ts,tsx}"],
    languageOptions: {
      ecmaVersion: 2022,
      globals: globals.browser,
    },
    plugins: {
      "react-hooks": reactHooks,
      "react-refresh": reactRefresh,
    },
    rules: {
      ...reactHooks.configs.recommended.rules,
      // Helpers deliberately kept next to the component they belong to.
      "react-refresh/only-export-components": ["warn", {
        allowConstantExport: true,
        allowExportNames: [
          "badgeVariants", "buttonVariants", "cardVariants", "iconButtonVariants", "statusChipVariants", "illustrationFor", "initialsOf", "hatchFill", "fieldControlClass", "pageWindow", "fieldInputClass", "scrollToFirstError", "studentLabel",
          "useSelection", "matchesTab", "isSchoolAdminRole", "isChunkLoadError",
          // default filter values shared by a toolbar and its page
          "EMPTY_FILTERS", "EMPTY_SELECTION", "DEFAULT_TICKET_FILTERS", "DEFAULT_NOTIFICATION_FILTERS",
        ],
      }],
      // `_`-prefixed names are intentionally unused (destructuring, callbacks).
      "@typescript-eslint/no-unused-vars": ["error", { argsIgnorePattern: "^_", varsIgnorePattern: "^_" }],
    },
  },
  {
    // The entry point renders the app; it exports nothing by design.
    files: ["src/main.tsx"],
    rules: { "react-refresh/only-export-components": "off" },
  },
  {
    // Tests and tooling run in Node.
    files: ["**/*.test.ts", "*.config.ts", "e2e/**/*.ts"],
    languageOptions: { globals: globals.node },
  },
);
