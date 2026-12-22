import { defineConfig, globalIgnores } from "eslint/config";
import nextCoreWebVitals from "eslint-config-next/core-web-vitals";
import nextTypescript from "eslint-config-next/typescript";
import prettier from "eslint-config-prettier/flat";
import eslintComments from "@eslint-community/eslint-plugin-eslint-comments/configs";

const eslintConfig = defineConfig([
  ...nextCoreWebVitals,
  ...nextTypescript,
  prettier,
  eslintComments.recommended,
  {
    rules: {
      "no-console": ["error", { allow: ["error", "warn"] }],
      "@typescript-eslint/no-unused-vars": [
        "error",
        {
          argsIgnorePattern: "^_",
          varsIgnorePattern: "^_",
          caughtErrorsIgnorePattern: "^_",
        },
      ],
      // React 19 compiler rules — disabled (false positives on common patterns)
      "react-hooks/purity": "off",
      "react-hooks/set-state-in-effect": "off",
      "react-hooks/static-components": "off",
      // Require a description comment on all eslint-disable directives
      "@eslint-community/eslint-comments/require-description": "error",
    },
  },
  {
    // Enforce unidirectional imports: shared code must never import from sport-specific folders
    files: [
      "lib/**/*.ts",
      "lib/**/*.tsx",
      "components/sports/**/*.ts",
      "components/sports/**/*.tsx",
      "components/ui/**/*.ts",
      "components/ui/**/*.tsx",
      "components/shared/**/*.ts",
      "components/shared/**/*.tsx",
      "config/**/*.ts",
    ],
    ignores: [
      // Registry files are the intended wiring points for sport-specific code
      "config/admin-tab-registry.ts",
      "components/sports/session/session-views/registry.ts",
      // Sport-specific lib folders can import their own siblings
      "lib/softball/**",
    ],
    rules: {
      "no-restricted-imports": [
        "error",
        {
          patterns: [
            {
              group: ["@/lib/softball/*", "@/components/softball/*"],
              message:
                "Generic/shared code must not import from sport-specific folders. Use the registry pattern instead.",
            },
          ],
        },
      ],
    },
  },
  {
    // Controls come from components/ui (shadcn), so focus rings, sizing, disabled
    // states and the iOS-safe 16px font stay consistent. A raw element that really
    // is the right tool needs an eslint-disable with a specific reason.
    files: ["app/**/*.{tsx,jsx}", "components/**/*.{tsx,jsx}"],
    ignores: ["components/ui/**"],
    rules: {
      "no-restricted-syntax": [
        "error",
        {
          selector: "JSXOpeningElement[name.name='button']",
          message: "Use <Button> from @/components/ui/button instead of a raw <button>.",
        },
        {
          selector: "JSXOpeningElement[name.name='input']",
          message:
            "Use <Input> from @/components/ui/input (or <Checkbox> / <Switch> for toggles) instead of a raw <input>.",
        },
        {
          selector: "JSXOpeningElement[name.name='textarea']",
          message: "Use <Textarea> from @/components/ui/textarea instead of a raw <textarea>.",
        },
        {
          selector: "JSXOpeningElement[name.name='select']",
          message: "Use <Select> from @/components/ui/select instead of a raw <select>.",
        },
        {
          selector: "JSXOpeningElement[name.name='table']",
          message: "Use <Table> and its parts from @/components/ui/table instead of a raw <table>.",
        },
        {
          selector: "JSXOpeningElement[name.name='label']",
          message: "Use <Label> from @/components/ui/label instead of a raw <label>.",
        },
      ],
    },
  },
  globalIgnores(["scripts/**"]),
]);

export default eslintConfig;
