// Chrome for the checks, past the screen that everyone reads first. first.mjs tests it.
import { chromium as real } from "playwright-core";
export const chromium = {
  async launch(options) {
    const browser = await real.launch(options),
      newContext = browser.newContext.bind(browser);
    browser.newContext = async (more) => {
      const context = await newContext(more);
      await context.addInitScript(() => {
        try {
          sessionStorage.setItem("readFirst", "1");
        } catch {
          // A page without storage, or one that is not the app.
        }
      });
      return context;
    };
    browser.newPage = async (more) => (await browser.newContext(more)).newPage();
    return browser;
  },
};
