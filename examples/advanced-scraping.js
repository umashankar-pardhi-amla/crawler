import { Crawler, DataExporter } from '../src/index.js';

async function handleLoadMoreButtons() {
  console.log('=== Load More Button Handling ===\n');

  const crawler = new Crawler({ browser: { headless: true } });

  try {
    await crawler.init();
    await crawler.goto('https://example.com/with-load-more');

    const scrollHandler = crawler.getScrollHandler();
    
    await scrollHandler.clickLoadMore('.load-more-btn', {
      maxClicks: 10,
      waitAfterClick: 2000,
    });

    const items = await crawler.extract({
      items: { selector: '.item', multiple: true }
    });

    console.log(`Loaded ${items.items?.length} items`);
  } catch (error) {
    console.error('Error:', error.message);
  } finally {
    await crawler.close();
  }
}

async function handleNestedScrollContainers() {
  console.log('\n=== Nested Scroll Containers ===\n');

  const crawler = new Crawler();

  try {
    await crawler.init();
    await crawler.goto('https://example.com/with-sidebar');

    const scrollHandler = crawler.getScrollHandler();

    await scrollHandler.scrollToBottom({ maxScrolls: 5 });

    await scrollHandler.scrollContainer('.sidebar-scroll-container', {
      maxScrolls: 20,
      scrollStep: 300,
    });

    const data = await crawler.extract({
      mainContent: { selector: '.main-item', multiple: true },
      sidebarItems: { selector: '.sidebar-item', multiple: true },
    });

    console.log('Main items:', data.mainContent?.length);
    console.log('Sidebar items:', data.sidebarItems?.length);
  } catch (error) {
    console.error('Error:', error.message);
  } finally {
    await crawler.close();
  }
}

async function handleAuthentication() {
  console.log('\n=== Authentication Handling ===\n');

  const crawler = new Crawler({
    browser: { headless: false },
    cookies: { clearBeforeVisit: false },
  });

  try {
    await crawler.init();
    
    await crawler.goto('https://example.com/login');

    await crawler.type('#username', 'your-username');
    await crawler.type('#password', 'your-password');
    
    await crawler.click('#login-button', { waitForNavigation: true });

    const isLoggedIn = await crawler.evaluate(() => {
      return !document.querySelector('.login-form');
    });

    if (isLoggedIn) {
      console.log('Login successful!');
      
      const cookieHandler = crawler.getCookieHandler();
      await cookieHandler.saveCookies('./output/session-cookies.json');
      
      await crawler.goto('https://example.com/dashboard');
      const data = await crawler.extract({
        dashboardData: '.dashboard-widget'
      });
      
      console.log('Dashboard data:', data);
    } else {
      console.log('Login failed');
    }
  } catch (error) {
    console.error('Error:', error.message);
  } finally {
    await crawler.close();
  }
}

async function handleAjaxContent() {
  console.log('\n=== AJAX Content Handling ===\n');

  const crawler = new Crawler();

  try {
    await crawler.init();
    await crawler.goto('https://example.com/ajax-page');

    await crawler.waitForContent('.ajax-loaded-content', { timeout: 15000 });

    await crawler.waitForNetworkIdle({ timeout: 10000, idleTime: 500 });

    const data = await crawler.extract({
      ajaxData: '.ajax-loaded-content'
    });

    console.log('AJAX data:', data);

    await crawler.click('.load-data-btn');
    await crawler.waitForContent('.new-ajax-content', { timeout: 10000 });

    const newData = await crawler.extract({
      newContent: '.new-ajax-content'
    });

    console.log('New AJAX data:', newData);
  } catch (error) {
    console.error('Error:', error.message);
  } finally {
    await crawler.close();
  }
}

async function handlePopupsAndModals() {
  console.log('\n=== Popups and Modals Handling ===\n');

  const crawler = new Crawler({
    cookies: { bypassConsent: true },
  });

  try {
    await crawler.init();
    await crawler.goto('https://example.com/with-popups');

    const popup = await crawler.getPage().$('.welcome-popup, .modal, [role="dialog"]');
    if (popup) {
      const closeBtn = await crawler.getPage().$('.close-btn, .modal-close, [aria-label="Close"]');
      if (closeBtn) {
        await closeBtn.click();
        await crawler.sleep(500);
        console.log('Closed popup');
      }
    }

    await crawler.evaluate(() => {
      document.querySelectorAll('.newsletter-popup, .subscribe-modal, .overlay').forEach(el => {
        el.remove();
      });
      document.body.style.overflow = 'auto';
      document.body.style.position = 'static';
    });

    const data = await crawler.extract({
      content: '.main-content'
    });

    console.log('Content extracted successfully');
  } catch (error) {
    console.error('Error:', error.message);
  } finally {
    await crawler.close();
  }
}

async function handleIframes() {
  console.log('\n=== Iframe Handling ===\n');

  const crawler = new Crawler();

  try {
    await crawler.init();
    await crawler.goto('https://example.com/with-iframe');

    const page = crawler.getPage();

    await page.waitForSelector('iframe#content-frame');

    const frameHandle = await page.$('iframe#content-frame');
    const frame = await frameHandle.contentFrame();

    if (frame) {
      const iframeData = await frame.evaluate(() => {
        return {
          title: document.querySelector('h1')?.textContent,
          items: Array.from(document.querySelectorAll('.item')).map(el => el.textContent),
        };
      });

      console.log('Data from iframe:', iframeData);
    }

    const mainData = await crawler.extract({
      mainTitle: 'h1',
    });

    console.log('Main page data:', mainData);
  } catch (error) {
    console.error('Error:', error.message);
  } finally {
    await crawler.close();
  }
}

async function multiPageCrawl() {
  console.log('\n=== Multi-Page Crawling ===\n');

  const crawler = new Crawler({
    rateLimit: { minDelay: 2000, maxDelay: 4000 },
  });
  const exporter = new DataExporter({ outputDir: './output' });

  try {
    await crawler.init();
    await crawler.goto('https://quotes.toscrape.com/');

    const authorLinks = await crawler.extractLinks({
      selector: 'small.author + a',
      internal: true,
    });

    console.log(`Found ${authorLinks.length} author links`);

    const authors = [];
    const uniqueLinks = [...new Set(authorLinks.map(l => l.href))].slice(0, 5);

    for (const link of uniqueLinks) {
      console.log(`Visiting: ${link}`);
      
      try {
        await crawler.goto(link);
        
        const authorData = await crawler.extract({
          name: '.author-title',
          birthDate: '.author-born-date',
          birthLocation: '.author-born-location',
          description: '.author-description',
        });

        authors.push({
          url: link,
          ...authorData,
        });

        await crawler.randomDelay();
      } catch (e) {
        console.error(`Failed to scrape ${link}:`, e.message);
      }
    }

    console.log(`\nScraped ${authors.length} authors`);
    
    const outputPath = await exporter.toJson(authors, 'authors');
    console.log('Exported to:', outputPath);
  } catch (error) {
    console.error('Error:', error.message);
  } finally {
    await crawler.close();
  }
}

async function handleRateLimiting() {
  console.log('\n=== Rate Limiting and Retries ===\n');

  const crawler = new Crawler({
    rateLimit: {
      minDelay: 3000,
      maxDelay: 6000,
    },
    retry: {
      maxRetries: 5,
      retryDelay: 5000,
    },
  });

  try {
    await crawler.init();

    const urls = [
      'https://quotes.toscrape.com/',
      'https://quotes.toscrape.com/page/2/',
      'https://quotes.toscrape.com/page/3/',
    ];

    const results = [];

    for (const url of urls) {
      console.log(`Scraping: ${url}`);
      
      await crawler.goto(url);
      
      const quotes = await crawler.extractCustom(() => {
        return Array.from(document.querySelectorAll('.quote')).map(q => ({
          text: q.querySelector('.text')?.textContent,
          author: q.querySelector('.author')?.textContent,
        }));
      });

      results.push(...quotes);
      console.log(`Got ${quotes.length} quotes from ${url}`);
      
      await crawler.randomDelay();
    }

    console.log(`\nTotal quotes: ${results.length}`);
  } catch (error) {
    console.error('Error:', error.message);
  } finally {
    await crawler.close();
  }
}

await multiPageCrawl();
await handleRateLimiting();
