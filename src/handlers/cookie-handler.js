import fs from 'fs/promises';
import path from 'path';

const CONSENT_SELECTORS = [
  '[data-testid="cookie-policy-dialog-accept-button"]',
  '[data-testid="accept-cookies"]',
  '#onetrust-accept-btn-handler',
  '.onetrust-accept-btn-handler',
  '#accept-cookies',
  '#acceptCookies',
  '.accept-cookies',
  '.accept-cookie',
  '#cookie-accept',
  '.cookie-accept',
  '[aria-label="Accept cookies"]',
  '[aria-label="Accept all cookies"]',
  'button[title="Accept"]',
  'button[title="Accept all"]',
  'button[title="Accept cookies"]',
  'button[title="Accept All Cookies"]',
  'button:has-text("Accept")',
  'button:has-text("Accept All")',
  'button:has-text("Accept Cookies")',
  'button:has-text("I Accept")',
  'button:has-text("I Agree")',
  'button:has-text("Agree")',
  'button:has-text("OK")',
  'button:has-text("Got it")',
  'button:has-text("Allow")',
  'button:has-text("Allow all")',
  'button:has-text("Allow All Cookies")',
  '.gdpr-accept',
  '#gdpr-accept',
  '[data-gdpr-accept]',
  '.cc-accept',
  '.cc-btn.cc-allow',
  '#CybotCookiebotDialogBodyLevelButtonLevelOptinAllowAll',
  '#CybotCookiebotDialogBodyButtonAccept',
  '.cookie-banner__close',
  '.cookie-notice__close',
  '[data-cookie-close]',
  '.js-cookie-consent-agree',
  '#cookieconsent-agree',
];

const BANNER_SELECTORS = [
  '#cookie-banner',
  '.cookie-banner',
  '#cookie-notice',
  '.cookie-notice',
  '#cookie-consent',
  '.cookie-consent',
  '#cookies-popup',
  '.cookies-popup',
  '#gdpr-banner',
  '.gdpr-banner',
  '#onetrust-banner-sdk',
  '.onetrust-banner-sdk',
  '#CybotCookiebotDialog',
  '.cc-banner',
  '[data-testid="cookie-policy-dialog"]',
  '[aria-label="Cookie banner"]',
  '[role="dialog"][aria-label*="cookie"]',
];

export class CookieHandler {
  constructor(page, logger) {
    this.page = page;
    this.logger = logger;
  }

  async bypassCookieConsent() {
    try {
      this.logger.debug('Attempting to bypass cookie consent...');

      await this.page.waitForTimeout(1500);

      for (const selector of CONSENT_SELECTORS) {
        try {
          if (selector.includes(':has-text(')) {
            const textMatch = selector.match(/:has-text\("(.+)"\)/);
            if (textMatch) {
              const buttonText = textMatch[1];
              const clicked = await this.clickButtonByText(buttonText);
              if (clicked) {
                this.logger.debug(`Clicked cookie accept button with text: "${buttonText}"`);
                await this.page.waitForTimeout(500);
                return true;
              }
            }
          } else {
            const element = await this.page.$(selector);
            if (element) {
              const isVisible = await element.isIntersectingViewport();
              if (isVisible) {
                await element.click();
                this.logger.debug(`Clicked cookie consent button: ${selector}`);
                await this.page.waitForTimeout(500);
                return true;
              }
            }
          }
        } catch (e) {
        }
      }

      const hidden = await this.hideCookieBanner();
      if (hidden) {
        this.logger.debug('Hidden cookie banner via CSS');
        return true;
      }

      this.logger.debug('No cookie consent dialog found or already accepted');
      return false;
    } catch (error) {
      this.logger.warn('Error bypassing cookie consent:', error.message);
      return false;
    }
  }

  async clickButtonByText(text) {
    try {
      const clicked = await this.page.evaluate((searchText) => {
        const buttons = Array.from(document.querySelectorAll('button, a, [role="button"]'));
        for (const button of buttons) {
          if (button.textContent?.toLowerCase().includes(searchText.toLowerCase())) {
            const rect = button.getBoundingClientRect();
            if (rect.width > 0 && rect.height > 0) {
              button.click();
              return true;
            }
          }
        }
        return false;
      }, text);
      return clicked;
    } catch (e) {
      return false;
    }
  }

  async hideCookieBanner() {
    try {
      const hidden = await this.page.evaluate((selectors) => {
        let hiddenAny = false;
        for (const selector of selectors) {
          const elements = document.querySelectorAll(selector);
          elements.forEach((el) => {
            el.style.display = 'none';
            el.style.visibility = 'hidden';
            hiddenAny = true;
          });
        }
        document.querySelectorAll('[class*="overlay"], [class*="backdrop"]').forEach((el) => {
          if (el.style.position === 'fixed' || getComputedStyle(el).position === 'fixed') {
            el.style.display = 'none';
          }
        });
        return hiddenAny;
      }, BANNER_SELECTORS);
      return hidden;
    } catch (e) {
      return false;
    }
  }

  async presetConsentCookies(url) {
    const domain = new URL(url).hostname;
    const commonConsentCookies = [
      { name: 'cookie_consent', value: 'accepted', domain },
      { name: 'cookies_accepted', value: 'true', domain },
      { name: 'gdpr_consent', value: '1', domain },
      { name: 'CookieConsent', value: 'true', domain },
      { name: 'cookieconsent_status', value: 'allow', domain },
      { name: 'euconsent', value: '1', domain },
    ];

    for (const cookie of commonConsentCookies) {
      try {
        await this.page.setCookie({
          ...cookie,
          path: '/',
          httpOnly: false,
          secure: url.startsWith('https'),
        });
      } catch (e) {
      }
    }
  }

  async saveCookies(filePath) {
    try {
      const cookies = await this.page.cookies();
      const dir = path.dirname(filePath);
      await fs.mkdir(dir, { recursive: true });
      await fs.writeFile(filePath, JSON.stringify(cookies, null, 2));
      this.logger.debug(`Saved ${cookies.length} cookies to ${filePath}`);
    } catch (error) {
      this.logger.error('Failed to save cookies:', error.message);
    }
  }

  async loadCookies(filePath) {
    try {
      const data = await fs.readFile(filePath, 'utf-8');
      const cookies = JSON.parse(data);
      await this.page.setCookie(...cookies);
      this.logger.debug(`Loaded ${cookies.length} cookies from ${filePath}`);
      return true;
    } catch (error) {
      this.logger.debug('No existing cookies to load');
      return false;
    }
  }

  async clearCookies() {
    try {
      const client = await this.page.target().createCDPSession();
      await client.send('Network.clearBrowserCookies');
      this.logger.debug('Cleared all cookies');
    } catch (error) {
      this.logger.warn('Failed to clear cookies:', error.message);
    }
  }
}

export default CookieHandler;
