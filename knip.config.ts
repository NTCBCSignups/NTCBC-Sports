import type { KnipConfig } from "knip";

const config: KnipConfig = {
  entry: [
    "app/**/{page,layout,loading,error,not-found}.tsx",
    "app/api/**/route.ts",
    "lib/actions/**/*.ts",
    "scripts/**/*.ts",
  ],
  project: ["**/*.{ts,tsx}"],
  ignore: ["__tests__/**"],
  ignoreDependencies: ["tw-animate-css", "tailwindcss"],
  // System tools (qrencode, ifconfig) used in npm scripts are not npm packages
  ignoreBinaries: ["qrencode", "ifconfig"],
  // components/ui holds unmodified shadcn registry output. Its files export the
  // full upstream API, so unused exports there are expected, not dead code.
  ignoreIssues: {
    "components/ui/**": ["exports", "types"],
  },
  rules: {
    // Fail on structural issues (dead files, missing deps)
    files: "error",
    dependencies: "error",
    devDependencies: "error",
    unlisted: "error",
    exports: "error",
    types: "error",
    binaries: "warn",
  },
  next: {
    entry: [
      "next.config.ts",
      "app/**/{page,layout,loading,error,not-found}.tsx",
      "app/api/**/route.ts",
    ],
  },
};

export default config;
