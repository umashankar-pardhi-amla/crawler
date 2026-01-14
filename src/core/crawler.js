import puppeteer from 'puppeteer-extra';
import StealthPlugin from 'puppeteer-extra-plugin-stealth';
import UserAgent from 'user-agents';
import { createLogger } from '../utils/logger.js';
import { CookieHandler } from '../handlers/cookie-handler.js';
import { ScrollHandler } from '../handlers/scroll-handler.js';
import { defaultConfig } from '../config/default.js';

puppeteer.use(StealthPlugin());

export class Crawler {
  constructor(options = {}) {
    this.config = this.mergeConfig(defaultConfig, options);
    this.logger = createLogger(this.config.logging);
    this.browser = null;
    this.page = null;
    this.cookieHandler = null;
    this.scrollHandler = null;
    this.userAgent = new UserAgent({ deviceCategory: 'desktop' });
  }

  mergeConfig(defaultConf, userConf) {
    const result = { ...defaultConf };
    for (const key in userConf) {
      if (userConf[key] && typeof userConf[key] === 'object' && !Array.isArray(userConf[key])) {
        result[key] = { ...defaultConf[key], ...userConf[key] };
      } else {
        result[key] = userConf[key];
      }
    }
    return result;
  }

  async init() {
    this.logger.info('Initializing crawler...');

    const ua = this.userAgent.random().toString();
    this.logger.debug(`Using User-Agent: ${ua}`);

    this.browser = await puppeteer.launch({
      ...this.config.browser,
      headless: this.config.browser.headless ? 'new' : false,
    });

    this.page = await this.browser.newPage();
    await this.page.setUserAgent(ua);
    await this.page.setViewport(this.config.browser.defaultViewport);

    await this.page.setExtraHTTPHeaders({
      'Accept-Language': 'en-US,en;q=0.9',
      'Accept-Encoding': 'gzip, deflate, br',
      Accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,image/avif,image/webp,*/*;q=0.8',
      'Sec-Fetch-Dest': 'document',
      'Sec-Fetch-Mode': 'navigate',
      'Sec-Fetch-Site': 'none',
      'Sec-Fetch-User': '?1',
      'Upgrade-Insecure-Requests': '1',
    });

    await this.page.evaluateOnNewDocument(() => {
      Object.defineProperty(navigator, 'webdriver', { get: () => undefined });
      Object.defineProperty(navigator, 'plugins', { get: () => [1, 2, 3, 4, 5] });
      Object.defineProperty(navigator, 'languages', { get: () => ['en-US', 'en'] });

      const originalQuery = window.navigator.permissions.query;
      window.navigator.permissions.query = (parameters) =>
        parameters.name === 'notifications'
          ? Promise.resolve({ state: Notification.permission })
          : originalQuery(parameters);

      window.chrome = { runtime: {} };
    });

    this.cookieHandler = new CookieHandler(this.page, this.logger);
    this.scrollHandler = new ScrollHandler(this.page, this.logger, this.config.scroll);

    this.logger.success('Crawler initialized successfully');
    return this;
  }

  async goto(url, options = {}) {
    const {
      waitUntil = this.config.navigation.waitUntil,
      timeout = this.config.navigation.timeout,
      bypassCookies = this.config.cookies.bypassConsent,
    } = options;

    this.logger.info(`Navigating to: ${url}`);

    if (this.config.cookies.clearBeforeVisit) {
      await this.cookieHandler.clearCookies();
    }

    if (bypassCookies) {
      await this.cookieHandler.presetConsentCookies(url);
    }

    let lastError;
    for (let attempt = 1; attempt <= this.config.retry.maxRetries; attempt++) {
      try {
        await this.randomDelay();

        const response = await this.page.goto(url, {
          waitUntil,
          timeout,
        });

        if (!response) {
          throw new Error('No response received');
        }

        const status = response.status();
        if (status >= 400) {
          throw new Error(`HTTP ${status} error`);
        }

        if (bypassCookies) {
          await this.cookieHandler.bypassCookieConsent();
        }

        this.logger.success(`Successfully loaded: ${url} (Status: ${status})`);
        return response;
      } catch (error) {
        lastError = error;
        this.logger.warn(`Navigation attempt ${attempt}/${this.config.retry.maxRetries} failed: ${error.message}`);

        if (attempt < this.config.retry.maxRetries) {
          await this.sleep(this.config.retry.retryDelay * attempt);
        }
      }
    }

    throw new Error(`Failed to navigate to ${url}: ${lastError.message}`);
  }

  async waitForContent(selector, options = {}) {
    const { timeout = 10000, visible = true } = options;

    try {
      await this.page.waitForSelector(selector, {
        timeout,
        visible,
      });
      this.logger.debug(`Element found: ${selector}`);
      return true;
    } catch (error) {
      this.logger.debug(`Element not found within timeout: ${selector}`);
      return false;
    }
  }

  async waitForNetworkIdle(options = {}) {
    const { timeout = 30000, idleTime = 500 } = options;

    try {
      await this.page.waitForNetworkIdle({
        timeout,
        idleTime,
      });
      return true;
    } catch (error) {
      this.logger.debug('Network did not become idle within timeout');
      return false;
    }
  }

  async extract(selectors) {
    this.logger.debug('Extracting data...');

    const data = await this.page.evaluate((sels) => {
      const result = {};

      for (const [key, config] of Object.entries(sels)) {
        const { selector, attribute = 'textContent', multiple = false, transform = null } = 
          typeof config === 'string' ? { selector: config } : config;

        if (multiple) {
          const elements = document.querySelectorAll(selector);
          result[key] = Array.from(elements).map((el) => {
            let value = attribute === 'textContent' ? el.textContent?.trim() : el.getAttribute(attribute);
            return value || null;
          });
        } else {
          const element = document.querySelector(selector);
          if (element) {
            result[key] = attribute === 'textContent' 
              ? element.textContent?.trim() 
              : element.getAttribute(attribute);
          } else {
            result[key] = null;
          }
        }
      }

      return result;
    }, selectors);

    return data;
  }

  async extractCustom(extractFn) {
    return await this.page.evaluate(extractFn);
  }

  async extractLinks(options = {}) {
    const { internal = false, baseUrl = null, selector = 'a[href]' } = options;

    const links = await this.page.evaluate(
      (sel, base) => {
        const anchors = document.querySelectorAll(sel);
        return Array.from(anchors)
          .map((a) => ({
            href: a.href,
            text: a.textContent?.trim(),
            title: a.title,
          }))
          .filter((link) => link.href && !link.href.startsWith('javascript:'));
      },
      selector,
      baseUrl || this.page.url()
    );

    if (internal) {
      const currentDomain = new URL(this.page.url()).hostname;
      return links.filter((link) => {
        try {
          return new URL(link.href).hostname === currentDomain;
        } catch {
          return false;
        }
      });
    }

    return links;
  }

  async extractTable(tableSelector) {
    return await this.page.evaluate((selector) => {
      const table = document.querySelector(selector);
      if (!table) return null;

      const headers = Array.from(table.querySelectorAll('thead th, thead td'))
        .map((th) => th.textContent?.trim());

      const rows = Array.from(table.querySelectorAll('tbody tr')).map((row) => {
        const cells = Array.from(row.querySelectorAll('td'));
        if (headers.length > 0) {
          const rowData = {};
          cells.forEach((cell, index) => {
            const key = headers[index] || `column_${index}`;
            rowData[key] = cell.textContent?.trim();
          });
          return rowData;
        }
        return cells.map((cell) => cell.textContent?.trim());
      });

      return { headers, rows };
    }, tableSelector);
  }

  async scrollAndExtract(itemSelector, extractConfig, options = {}) {
    const { maxItems = Infinity, deduplicateBy = null } = options;
    const allItems = [];
    const seenItems = new Set();

    await this.scrollHandler.scrollToBottom({
      ...options,
      onScroll: async () => {
        const items = await this.page.evaluate(
          (selector, config) => {
            const elements = document.querySelectorAll(selector);
            return Array.from(elements).map((el) => {
              const item = {};
              for (const [key, conf] of Object.entries(config)) {
                const { selector: sel, attribute = 'textContent' } =
                  typeof conf === 'string' ? { selector: conf } : conf;
                const child = sel ? el.querySelector(sel) : el;
                if (child) {
                  item[key] = attribute === 'textContent' 
                    ? child.textContent?.trim() 
                    : child.getAttribute(attribute);
                }
              }
              return item;
            });
          },
          itemSelector,
          extractConfig
        );

        for (const item of items) {
          const key = deduplicateBy ? item[deduplicateBy] : JSON.stringify(item);
          if (!seenItems.has(key)) {
            seenItems.add(key);
            allItems.push(item);
            if (allItems.length >= maxItems) {
              return false;
            }
          }
        }

        this.logger.debug(`Extracted ${allItems.length} unique items`);
        return allItems.length < maxItems;
      },
    });

    this.logger.success(`Total items extracted: ${allItems.length}`);
    return allItems;
  }

  async click(selector, options = {}) {
    const { waitForNavigation = false, timeout = 5000 } = options;

    await this.page.waitForSelector(selector, { timeout });
    
    if (waitForNavigation) {
      await Promise.all([
        this.page.waitForNavigation({ waitUntil: 'networkidle2' }),
        this.page.click(selector),
      ]);
    } else {
      await this.page.click(selector);
    }
  }

  async type(selector, text, options = {}) {
    const { delay = 50, clear = true } = options;

    await this.page.waitForSelector(selector);
    
    if (clear) {
      await this.page.click(selector, { clickCount: 3 });
    }
    
    await this.page.type(selector, text, { delay });
  }

  async select(selector, value) {
    await this.page.waitForSelector(selector);
    await this.page.select(selector, value);
  }

  async screenshot(path, options = {}) {
    await this.page.screenshot({
      path,
      fullPage: options.fullPage || false,
      type: options.type || 'png',
    });
    this.logger.info(`Screenshot saved: ${path}`);
  }

  async getHtml() {
    return await this.page.content();
  }

  async evaluate(fn, ...args) {
    return await this.page.evaluate(fn, ...args);
  }

  async randomDelay() {
    const { minDelay, maxDelay } = this.config.rateLimit;
    const delay = Math.floor(Math.random() * (maxDelay - minDelay)) + minDelay;
    await this.sleep(delay);
  }

  async sleep(ms) {
    return new Promise((resolve) => setTimeout(resolve, ms));
  }

  getScrollHandler() {
    return this.scrollHandler;
  }

  getCookieHandler() {
    return this.cookieHandler;
  }

  getPage() {
    return this.page;
  }

  getBrowser() {
    return this.browser;
  }

  async close() {
    if (this.browser) {
      await this.browser.close();
      this.logger.info('Browser closed');
    }
  }
}

export default Crawler;
