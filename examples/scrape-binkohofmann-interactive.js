import puppeteer from 'puppeteer-extra';
import StealthPlugin from 'puppeteer-extra-plugin-stealth';
import { DataExporter } from '../src/index.js';
import { createLogger } from '../src/utils/logger.js';
import fs from 'fs/promises';
import readline from 'readline';

puppeteer.use(StealthPlugin());

const logger = createLogger({ level: 'info' });
const COOKIES_FILE = './output/binkohofmann-cookies.json';

function askUser(question) {
  const rl = readline.createInterface({
    input: process.stdin,
    output: process.stdout,
  });

  return new Promise((resolve) => {
    rl.question(question, (answer) => {
      rl.close();
      resolve(answer);
    });
  });
}

async function saveCookies(page) {
  try {
    const cookies = await page.cookies();
    await fs.writeFile(COOKIES_FILE, JSON.stringify(cookies, null, 2));
    logger.success(`Saved ${cookies.length} cookies to ${COOKIES_FILE}`);
  } catch (e) {
    logger.error('Failed to save cookies:', e.message);
  }
}

async function loadCookies(page) {
  try {
    const data = await fs.readFile(COOKIES_FILE, 'utf-8');
    const cookies = JSON.parse(data);
    await page.setCookie(...cookies);
    logger.info(`Loaded ${cookies.length} saved cookies`);
    return true;
  } catch (e) {
    logger.debug('No saved cookies found');
    return false;
  }
}

async function isRealContent(page) {
  const content = await page.content();
  const title = await page.title();
  
  return !content.includes('challenges.cloudflare.com') &&
         !content.includes('Nur einen Moment') &&
         !content.includes('Just a moment') &&
         !title.toLowerCase().includes('moment');
}

async function waitForManualBypass(page, timeout = 180000) {
  logger.info('');
  logger.info('╔══════════════════════════════════════════════════════════════╗');
  logger.info('║  MANUAL ACTION REQUIRED                                      ║');
  logger.info('║                                                              ║');
  logger.info('║  A browser window should have opened.                        ║');
  logger.info('║  Please solve the Cloudflare captcha/verification.           ║');
  logger.info('║                                                              ║');
  logger.info('║  Once you see the actual website, press ENTER here.          ║');
  logger.info('╚══════════════════════════════════════════════════════════════╝');
  logger.info('');

  const checkInterval = setInterval(async () => {
    if (await isRealContent(page)) {
      logger.success('Detected real content - Cloudflare bypassed!');
    }
  }, 3000);

  await askUser('Press ENTER when you have completed the verification... ');
  
  clearInterval(checkInterval);
  
  if (await isRealContent(page)) {
    logger.success('Cloudflare verification successful!');
    return true;
  } else {
    logger.warn('Still seeing Cloudflare page. Please try again.');
    return false;
  }
}

async function scrapeBinkoHofmann() {
  logger.info('╔══════════════════════════════════════════════════════════════╗');
  logger.info('║       BINKO HOFMANN REAL ESTATE SCRAPER                      ║');
  logger.info('║       Interactive Mode with Cloudflare Bypass                ║');
  logger.info('╚══════════════════════════════════════════════════════════════╝');
  logger.info('');

  const browser = await puppeteer.launch({
    headless: false,
    args: [
      '--no-sandbox',
      '--disable-setuid-sandbox',
      '--window-size=1366,768',
      '--disable-blink-features=AutomationControlled',
    ],
    defaultViewport: { width: 1366, height: 768 },
  });

  const page = await browser.newPage();

  await page.setUserAgent(
    'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36'
  );

  await page.setExtraHTTPHeaders({
    'Accept-Language': 'de-DE,de;q=0.9,en-US;q=0.8,en;q=0.7',
  });

  const exporter = new DataExporter({ outputDir: './output' });

  try {
    const hasCookies = await loadCookies(page);

    logger.info('Navigating to binkohofmann.de...');
    await page.goto('https://binkohofmann.de/', {
      waitUntil: 'networkidle2',
      timeout: 30000,
    }).catch(() => {});

    await page.waitForTimeout(3000);

    if (!(await isRealContent(page))) {
      logger.warn('Cloudflare protection detected.');
      
      const success = await waitForManualBypass(page);
      
      if (!success) {
        throw new Error('Could not bypass Cloudflare protection');
      }

      await saveCookies(page);
    } else {
      logger.success('Accessed site successfully (cookies worked or no protection)');
    }

    await page.screenshot({ path: './output/binkohofmann-main.png', fullPage: true });
    logger.info('Screenshot saved: binkohofmann-main.png');

    const pageInfo = await page.evaluate(() => ({
      title: document.title,
      headings: Array.from(document.querySelectorAll('h1, h2, h3')).map(h => h.textContent?.trim()),
      links: Array.from(document.querySelectorAll('a')).map(a => ({
        text: a.textContent?.trim(),
        href: a.href
      })).filter(l => l.text && l.text.length > 2)
    }));

    logger.info(`Page title: ${pageInfo.title}`);

    const propertyLinks = pageInfo.links.filter(l => 
      l.text?.toLowerCase().includes('immobilie') ||
      l.text?.toLowerCase().includes('angebot') ||
      l.text?.toLowerCase().includes('objekt') ||
      l.href?.toLowerCase().includes('immobilie') ||
      l.href?.toLowerCase().includes('objekt')
    );

    if (propertyLinks.length > 0) {
      logger.info(`Found ${propertyLinks.length} property-related links`);
      logger.info(`Navigating to: ${propertyLinks[0].text} - ${propertyLinks[0].href}`);
      
      await page.goto(propertyLinks[0].href, { waitUntil: 'networkidle2' });
      await page.waitForTimeout(2000);
      await page.screenshot({ path: './output/binkohofmann-properties.png', fullPage: true });
    }

    await page.evaluate(async () => {
      for (let i = 0; i < 10; i++) {
        window.scrollBy(0, 500);
        await new Promise(r => setTimeout(r, 300));
      }
      window.scrollTo(0, 0);
    });

    const properties = await page.evaluate(() => {
      const results = [];
      
      const containers = document.querySelectorAll(
        '[class*="immobilie"], [class*="property"], [class*="listing"], ' +
        '[class*="expose"], [class*="objekt"], article, .card, .item'
      );

      containers.forEach((item) => {
        const getText = (selectors) => {
          for (const sel of selectors) {
            const el = item.querySelector(sel);
            if (el?.textContent?.trim()) return el.textContent.trim();
          }
          return null;
        };

        const title = getText(['h1', 'h2', 'h3', 'h4', '.title', '[class*="title"]', 'a[title]']);
        if (!title || title.length < 5) return;

        const property = {
          title,
          price: getText(['[class*="price"]', '[class*="preis"]', '.price', '.preis']),
          location: getText(['[class*="location"]', '[class*="ort"]', '[class*="address"]', '.location', '.ort']),
          size: getText(['[class*="flaeche"]', '[class*="size"]', '[class*="area"]', '.size', '.flaeche']),
          rooms: getText(['[class*="zimmer"]', '[class*="room"]', '.zimmer', '.rooms']),
          type: getText(['[class*="type"]', '[class*="typ"]', '.type', '.kategorie']),
          image: item.querySelector('img')?.src,
          url: item.querySelector('a')?.href,
        };

        if (property.price || property.location || property.size) {
          results.push(property);
        }
      });

      const unique = results.filter((p, i, arr) => 
        arr.findIndex(x => x.title === p.title) === i
      );

      return unique;
    });

    logger.info(`Found ${properties.length} property listings`);

    if (properties.length > 0) {
      logger.success('\n📋 EXTRACTED PROPERTIES:');
      properties.forEach((p, i) => {
        console.log(`\n${i + 1}. ${p.title}`);
        if (p.price) console.log(`   💰 ${p.price}`);
        if (p.location) console.log(`   📍 ${p.location}`);
        if (p.size) console.log(`   📐 ${p.size}`);
        if (p.rooms) console.log(`   🛏️  ${p.rooms}`);
        if (p.type) console.log(`   🏠 ${p.type}`);
      });

      const output = await exporter.toBoth(properties, 'binkohofmann-properties');
      logger.success(`\n✅ Exported to: ${JSON.stringify(output)}`);
    } else {
      logger.warn('No properties extracted. Saving page info for manual analysis...');
      
      await exporter.toJson({
        url: page.url(),
        title: pageInfo.title,
        headings: pageInfo.headings,
        links: pageInfo.links.slice(0, 50),
        note: 'No properties auto-detected. Check the screenshots and update selectors.'
      }, 'binkohofmann-analysis');
      
      logger.info('Check output/binkohofmann-main.png and output/binkohofmann-properties.png');
      logger.info('Use browser dev tools to find the correct CSS selectors for properties.');
    }

  } catch (error) {
    logger.error('Error:', error.message);
    await page.screenshot({ path: './output/binkohofmann-error.png' }).catch(() => {});
  } finally {
    await askUser('\nPress ENTER to close the browser... ');
    await browser.close();
    logger.info('Browser closed');
  }
}

await scrapeBinkoHofmann();
