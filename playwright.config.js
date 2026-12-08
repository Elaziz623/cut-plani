// Testleri çalıştır: npm test
const { defineConfig, devices } = require('@playwright/test');
module.exports = defineConfig({
  testDir: 'tests',
  timeout: 20000,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? [['list'], ['html', { open: 'never' }]] : 'list',
  use: {
    baseURL: 'http://127.0.0.1:4173',
    serviceWorkers: 'block',
    locale: 'tr-TR',
    timezoneId: 'Europe/Sarajevo',
    trace: 'retain-on-failure'
  },
  projects: [{ name: 'telefon', use: { ...devices['Pixel 7'] } }],
  webServer: { command: 'python3 -m http.server 4173 --bind 127.0.0.1', url: 'http://127.0.0.1:4173', reuseExistingServer: true }
});
