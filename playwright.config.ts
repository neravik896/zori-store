import { defineConfig } from "@playwright/test";
export default defineConfig({
  testDir: "tests",
  testMatch: /.*\.spec\.ts$/,
  workers: 1,
  timeout: 75000,
  reporter: "list",
  use: {
    baseURL: process.env.ZORI_URL || "http://127.0.0.1:3011",
    browserName: "webkit",
    locale: "uk-UA",
    actionTimeout: 15000,
    reducedMotion: "reduce",
  },
});
