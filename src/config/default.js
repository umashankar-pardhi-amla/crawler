export const defaultConfig = {
  browser: {
    headless: true,
    args: [
      '--no-sandbox',
      '--disable-setuid-sandbox',
      '--disable-dev-shm-usage',
      '--disable-accelerated-2d-canvas',
      '--disable-gpu',
      '--window-size=1920,1080',
      '--disable-web-security',
      '--disable-features=IsolateOrigins,site-per-process',
    ],
    defaultViewport: {
      width: 1920,
      height: 1080,
    },
    ignoreHTTPSErrors: true,
  },

  navigation: {
    timeout: 60000,
    waitUntil: 'networkidle2',
  },

  scroll: {
    enabled: true,
    maxScrolls: 50,
    scrollDelay: 1000,
    scrollStep: 500,
    waitForNewContent: 2000,
    detectEndOfPage: true,
  },

  cookies: {
    bypassConsent: true,
    clearBeforeVisit: true,
    saveCookies: false,
    cookieFile: './cookies.json',
  },

  rateLimit: {
    minDelay: 1000,
    maxDelay: 3000,
    respectRobotsTxt: true,
  },

  retry: {
    maxRetries: 3,
    retryDelay: 2000,
    retryOn: ['timeout', 'network'],
  },

  output: {
    format: 'json',
    outputDir: './output',
    includeTimestamp: true,
  },

  logging: {
    level: 'info',
    colorize: true,
  },
};

export default defaultConfig;
