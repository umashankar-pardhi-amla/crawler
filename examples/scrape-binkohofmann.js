import puppeteer from 'puppeteer-extra';
import StealthPlugin from 'puppeteer-extra-plugin-stealth';
import { DataExporter } from '../src/index.js';
import { createLogger } from '../src/utils/logger.js';

puppeteer.use(StealthPlugin());

const logger = createLogger({ level: 'info' });

async function simulateHumanBehavior(page) {
  const { width, height } = await page.evaluate(() => ({
    width: window.innerWidth,
    height: window.innerHeight,
  }));

  for (let i = 0; i < 5; i++) {
    const x = Math.floor(Math.random() * width);
    const y = Math.floor(Math.random() * height);
    await page.mouse.move(x, y, { steps: 10 });
    await page.waitForTimeout(100 + Math.random() * 200);
  }
}

async function waitForCloudflare(page, maxWait = 60000) {
  logger.info('Waiting for Cloudflare challenge to complete...');
  logger.info('(This may take up to 60 seconds - simulating human behavior)');
  
  const startTime = Date.now();
  
  await page.waitForTimeout(2000);
  
  await simulateHumanBehavior(page);
  
  while (Date.now() - startTime < maxWait) {
    const title = await page.title();
    const content = await page.content();
    
    const isCloudflare = title.toLowerCase().includes('moment') || 
                         title.toLowerCase().includes('challenge') ||
                         content.includes('challenges.cloudflare.com') ||
                         content.includes('cf-turnstile') ||
                         content.includes('Just a moment') ||
                         content.includes('Nur einen Moment') ||
                         content.includes('Checking your browser');
    
    if (!isCloudflare) {
      logger.success('Cloudflare challenge passed!');
      return true;
    }
    
    const elapsed = Math.round((Date.now() - startTime) / 1000);
    if (elapsed % 10 === 0) {
      logger.info(`Cloudflare challenge in progress... (${elapsed}s)`);
    }
    
    await simulateHumanBehavior(page);
    
    try {
      const frames = page.frames();
      for (const frame of frames) {
        const frameUrl = frame.url();
        if (frameUrl.includes('turnstile') || frameUrl.includes('challenges')) {
          try {
            const frameElement = await frame.frameElement();
            if (frameElement) {
              const box = await frameElement.boundingBox();
              if (box) {
                const x = box.x + box.width / 2;
                const y = box.y + box.height / 2;
                await page.mouse.move(x, y, { steps: 20 });
                await page.waitForTimeout(500);
                await page.mouse.click(x, y);
                logger.info('Clicked on Cloudflare turnstile area');
                await page.waitForTimeout(3000);
              }
            }
          } catch (e) {}
        }
      }
    } catch (e) {}
    
    await page.waitForTimeout(2000);
  }
  
  logger.warn('Cloudflare challenge timeout - the site may require manual verification');
  return false;
}

async function scrapeBinkoHofmann() {
  logger.info('Starting Binko Hofmann scraper...');
  logger.info('Using visible browser with enhanced stealth...');

  const browser = await puppeteer.launch({
    headless: false,
    args: [
      '--no-sandbox',
      '--disable-setuid-sandbox',
      '--disable-dev-shm-usage',
      '--window-size=1366,768',
      '--disable-blink-features=AutomationControlled',
      '--start-maximized',
      '--disable-extensions',
      '--disable-plugins-discovery',
      '--disable-infobars',
    ],
    ignoreHTTPSErrors: true,
    defaultViewport: null,
    executablePath: undefined,
  });

  const page = await browser.newPage();

  await page.setViewport({ width: 1920, height: 1080 });

  await page.setUserAgent(
    'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36'
  );

  await page.setExtraHTTPHeaders({
    'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,image/avif,image/webp,image/apng,*/*;q=0.8',
    'Accept-Language': 'de-DE,de;q=0.9,en-US;q=0.8,en;q=0.7',
    'Accept-Encoding': 'gzip, deflate, br',
    'Connection': 'keep-alive',
    'Upgrade-Insecure-Requests': '1',
    'Sec-Fetch-Dest': 'document',
    'Sec-Fetch-Mode': 'navigate',
    'Sec-Fetch-Site': 'none',
    'Sec-Fetch-User': '?1',
    'Cache-Control': 'max-age=0',
    'sec-ch-ua': '"Not_A Brand";v="8", "Chromium";v="120", "Google Chrome";v="120"',
    'sec-ch-ua-mobile': '?0',
    'sec-ch-ua-platform': '"Windows"',
  });

  await page.evaluateOnNewDocument(() => {
    Object.defineProperty(navigator, 'webdriver', {
      get: () => undefined,
    });

    Object.defineProperty(navigator, 'plugins', {
      get: () => [1, 2, 3, 4, 5],
    });

    Object.defineProperty(navigator, 'languages', {
      get: () => ['de-DE', 'de', 'en-US', 'en'],
    });

    window.chrome = {
      runtime: {},
    };

    const originalQuery = window.navigator.permissions.query;
    window.navigator.permissions.query = (parameters) =>
      parameters.name === 'notifications'
        ? Promise.resolve({ state: Notification.permission })
        : originalQuery(parameters);
  });

  const exporter = new DataExporter({ outputDir: './output' });

  try {
    logger.info('Navigating to binkohofmann.de...');

    await page.goto('https://binkohofmann.de/', {
      waitUntil: 'domcontentloaded',
      timeout: 60000,
    });

    let passed = await waitForCloudflare(page, 30000);
    
    if (!passed) {
      logger.warn('Automatic bypass failed. Please solve the captcha manually in the browser window.');
      logger.info('Waiting up to 2 minutes for manual verification...');
      
      passed = await waitForCloudflare(page, 120000);
      
      if (!passed) {
        logger.error('Could not bypass Cloudflare protection.');
        logger.info('TIP: Try running with your own browser session or use a VPN/different IP.');
        throw new Error('Cloudflare protection could not be bypassed');
      }
    }

    await page.waitForTimeout(5000);

    await page.screenshot({ 
      path: './output/binkohofmann-homepage.png', 
      fullPage: true 
    });
    logger.info('Screenshot saved');

    try {
      const cookieButtons = await page.$$('button, a');
      for (const button of cookieButtons) {
        const text = await button.evaluate(el => el.textContent?.toLowerCase() || '');
        if (text.includes('akzeptieren') || text.includes('accept') || text.includes('zustimmen') || text.includes('einverstanden')) {
          await button.click();
          logger.info('Clicked cookie consent button');
          await page.waitForTimeout(1000);
          break;
        }
      }
    } catch (e) {
      logger.debug('No cookie banner or already dismissed');
    }

    const offersLink = await page.evaluate(() => {
      const links = Array.from(document.querySelectorAll('a'));
      for (const link of links) {
        const text = link.textContent?.toLowerCase() || '';
        const href = link.href?.toLowerCase() || '';
        if (text.includes('angebot') || text.includes('immobilie') || 
            href.includes('angebot') || href.includes('immobilie') ||
            text.includes('objekt') || href.includes('objekt') ||
            text.includes('kauf') || text.includes('miete') ||
            href.includes('expose') || text.includes('expose')) {
          return link.href;
        }
      }
      return null;
    });

    if (offersLink) {
      logger.info(`Found offers/properties link: ${offersLink}`);
      await page.goto(offersLink, { waitUntil: 'networkidle2' });
      await page.waitForTimeout(3000);
      await page.screenshot({ path: './output/binkohofmann-offers.png', fullPage: true });
    }

    await page.evaluate(async () => {
      for (let i = 0; i < 5; i++) {
        window.scrollBy(0, 500);
        await new Promise(r => setTimeout(r, 500));
      }
    });

    const offers = await page.evaluate(() => {
      const results = [];

      const selectors = [
        '.immobilie', '.property', '.listing', '.expose',
        '.immo-item', '.property-item', '.estate-item',
        '[class*="immobilie"]', '[class*="property"]', '[class*="listing"]',
        '[class*="expose"]', '[class*="estate"]',
        '.card', 'article', '.item', '.offer', '.angebot',
        '.result', '.object', '.objekt',
        '.elementor-post', '.wp-block-post',
      ];

      for (const selector of selectors) {
        const items = document.querySelectorAll(selector);
        if (items.length > 0) {
          items.forEach((item) => {
            const titleEl = item.querySelector('h1, h2, h3, h4, .title, .name, a[title], [class*="title"]');
            const priceEl = item.querySelector('[class*="price"], [class*="preis"], .price, .preis, .kaufpreis, .miete');
            const locationEl = item.querySelector('[class*="location"], [class*="ort"], [class*="address"], .location, .ort, .adresse');
            const sizeEl = item.querySelector('[class*="size"], [class*="flaeche"], [class*="area"], .size, .flaeche, .wohnflaeche');
            const roomsEl = item.querySelector('[class*="room"], [class*="zimmer"], .rooms, .zimmer');
            const descEl = item.querySelector('p, .description, .desc, .content, [class*="beschreibung"]');
            const imgEl = item.querySelector('img');
            const linkEl = item.querySelector('a');

            const title = titleEl?.textContent?.trim() || titleEl?.getAttribute('title');
            
            if (title && title.length > 3) {
              results.push({
                title,
                price: priceEl?.textContent?.trim(),
                location: locationEl?.textContent?.trim(),
                size: sizeEl?.textContent?.trim(),
                rooms: roomsEl?.textContent?.trim(),
                description: descEl?.textContent?.trim()?.substring(0, 300),
                image: imgEl?.src,
                url: linkEl?.href,
                type: item.querySelector('[class*="type"], [class*="typ"]')?.textContent?.trim(),
              });
            }
          });
          if (results.length > 0) break;
        }
      }

      if (results.length === 0) {
        const allElements = document.querySelectorAll('div, article, section, li');
        allElements.forEach((el) => {
          const text = el.textContent || '';
          if (text.includes('€') && (text.includes('Zimmer') || text.includes('m²') || text.includes('qm'))) {
            const titleEl = el.querySelector('h1, h2, h3, h4, a[title], strong');
            const title = titleEl?.textContent?.trim();
            if (title && title.length > 5 && !results.find(r => r.title === title)) {
              results.push({
                title,
                details: text.substring(0, 500),
                url: el.querySelector('a')?.href,
              });
            }
          }
        });
      }

      return results;
    });

    const pageContent = await page.evaluate(() => {
      return {
        title: document.title,
        headings: Array.from(document.querySelectorAll('h1, h2, h3')).map(h => h.textContent?.trim()),
        links: Array.from(document.querySelectorAll('a')).map(a => ({
          text: a.textContent?.trim(),
          href: a.href
        })).filter(l => l.text && l.text.length > 2).slice(0, 30),
      };
    });

    logger.info(`Page title: ${pageContent.title}`);
    logger.info(`Found ${pageContent.headings.length} headings`);
    logger.info(`Found ${offers.length} real estate listings`);

    if (offers.length > 0) {
      logger.success('Extracted property listings:');
      offers.slice(0, 10).forEach((offer, i) => {
        console.log(`\n${i + 1}. ${offer.title}`);
        if (offer.price) console.log(`   💰 Price: ${offer.price}`);
        if (offer.location) console.log(`   📍 Location: ${offer.location}`);
        if (offer.size) console.log(`   📐 Size: ${offer.size}`);
        if (offer.rooms) console.log(`   🛏️ Rooms: ${offer.rooms}`);
      });

      const outputPath = await exporter.toBoth(offers, 'binkohofmann-immobilien');
      logger.success(`\nExported to: ${JSON.stringify(outputPath)}`);
    } else {
      logger.warn('No property listings found directly. Page structure:');
      console.log('Headings:', pageContent.headings.slice(0, 10));
      console.log('\nNavigation links:');
      pageContent.links.slice(0, 20).forEach(l => {
        if (l.text.length > 2) {
          console.log(`  - ${l.text}: ${l.href}`);
        }
      });

      await exporter.toJson({ 
        pageInfo: pageContent, 
        url: page.url(),
        note: 'Could not extract property listings - Cloudflare protection may have blocked access'
      }, 'binkohofmann-pageinfo');
      
      logger.info('\n📋 MANUAL STEPS TO SCRAPE THIS SITE:');
      logger.info('1. Open https://binkohofmann.de/ in your regular browser');
      logger.info('2. Complete any Cloudflare verification');
      logger.info('3. Copy the page HTML or use browser dev tools to inspect');
      logger.info('4. Update the scraper selectors based on actual page structure');
    }

  } catch (error) {
    logger.error('Error:', error.message);
    
    try {
      await page.screenshot({ path: './output/binkohofmann-error.png' });
    } catch (e) {}
  } finally {
    await browser.close();
    logger.info('Browser closed');
  }
}

await scrapeBinkoHofmann();
