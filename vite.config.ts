import { defineConfig } from "vite";

export default defineConfig(({ command }) => ({
  // The production build deploys to the project pages site at
  // https://GMHaswell.github.io/rld/, so built asset paths need the /rld/ prefix.
  // Local dev keeps the default root base.
  base: command === "build" ? "/rld/" : "/",
}));
