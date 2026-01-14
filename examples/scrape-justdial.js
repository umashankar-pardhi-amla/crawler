import { Crawler, DataExporter } from '../src/index.js';

async function scrapeJustDial() {
  const crawler = new Crawler({
    browser: { headless: true },
    scroll: { maxScrolls: 20, scrollDelay: 1500 },
    rateLimit: { minDelay: 2000, maxDelay: 4000 },
  });

  const exporter = new DataExporter({ outputDir: './output' });

  try {
    await crawler.init();

    const searchUrl = 'https://www.justdial.com/Mumbai/Restaurants';
    console.log(`Navigating to: ${searchUrl}`);
    
    await crawler.goto(searchUrl);
    
    await crawler.waitForContent('.resultbox_info, .store-details, .jsx-1355498498', { timeout: 15000 });
    
    await crawler.waitForNetworkIdle({ timeout: 10000 });
    
    await crawler.screenshot('./output/justdial-restaurants.png', { fullPage: true });
    console.log('Screenshot saved');

    const scrollHandler = crawler.getScrollHandler();
    await scrollHandler.triggerLazyLoad();
    
    const businesses = await crawler.extractCustom(() => {
      const results = [];
      
      let containers = document.querySelectorAll('li.cntanr');
      
      if (containers.length === 0) {
        containers = document.querySelectorAll('[class*="resultbox"], .store-details, .jsx-result');
      }
      
      containers.forEach((container) => {
        const nameLink = container.querySelector('a[title], .lng_cont_name, [class*="store-name"], h2 a, h3 a');
        const name = nameLink?.getAttribute('title') || nameLink?.textContent?.trim();
        
        if (!name || name.length < 3 || name.includes('More')) return;
        
        const ratingEl = container.querySelector('[class*="green"], [class*="rating"], .star');
        let rating = ratingEl?.textContent?.trim();
        
        const addressEl = container.querySelector('[class*="address"], .cont_fl_addr, .mldlo');
        const address = addressEl?.textContent?.trim();
        
        const phoneEl = container.querySelector('[class*="phone"], [class*="contact"], .mobilesv');
        const phone = phoneEl?.textContent?.trim();
        
        const catEl = container.querySelector('[class*="category"], .cate, .jd_category');
        const category = catEl?.textContent?.trim();
        
        const reviewsEl = container.querySelector('[class*="review"], [class*="vote"]');
        const reviews = reviewsEl?.textContent?.trim();
        
        const url = nameLink?.href || container.querySelector('a')?.href;
        
        results.push({
          name,
          rating: rating || null,
          reviews: reviews || null,
          address: address || null,
          phone: phone || null,
          category: category || null,
          url: url || null,
        });
      });
      
      if (results.length === 0) {
        const businessLinks = document.querySelectorAll('a[onclick*="sendCtaV"], a[href*="Mumbai"][title]');
        businessLinks.forEach((link) => {
          const name = link.getAttribute('title') || link.textContent?.trim();
          if (name && name.length > 5 && !name.includes('More') && !results.find(r => r.name === name)) {
            results.push({
              name,
              url: link.href,
            });
          }
        });
      }
      
      return results;
    });

    console.log(`\nExtracted ${businesses.length} businesses:`);
    
    const uniqueBusinesses = businesses.filter((b, i, arr) => 
      b.name && arr.findIndex(x => x.name === b.name) === i
    );
    
    console.log(`Unique businesses: ${uniqueBusinesses.length}`);
    
    if (uniqueBusinesses.length > 0) {
      uniqueBusinesses.slice(0, 10).forEach((b, i) => {
        console.log(`${i + 1}. ${b.name}`);
        if (b.rating) console.log(`   Rating: ${b.rating}`);
        if (b.address) console.log(`   Address: ${b.address}`);
      });
      
      const outputPath = await exporter.toBoth(uniqueBusinesses, 'justdial-businesses');
      console.log('\nExported to:', outputPath);
    } else {
      console.log('No businesses found. The page might use dynamic loading.');
      
      const html = await crawler.getHtml();
      console.log('\nPage HTML length:', html.length);
      console.log('Sample of page content:', html.substring(0, 500));
    }

  } catch (error) {
    console.error('Error:', error.message);
  } finally {
    await crawler.close();
  }
}

await scrapeJustDial();
