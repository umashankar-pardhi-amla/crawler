import * as cheerio from 'cheerio';
import fs from 'fs/promises';

const SCRAPER_API_KEY = 'YOUR_SCRAPERAPI_KEY';
const SCRAPINGBEE_KEY = 'YOUR_SCRAPINGBEE_KEY';
const ZENROWS_KEY = 'YOUR_ZENROWS_KEY';

async function fetchWithScraperAPI(url) {
  if (SCRAPER_API_KEY === 'YOUR_SCRAPERAPI_KEY') {
    return { success: false, error: 'ScraperAPI key not configured' };
  }
  
  const apiUrl = `http://api.scraperapi.com?api_key=${SCRAPER_API_KEY}&url=${encodeURIComponent(url)}&render=true`;
  
  try {
    console.log('🔄 Fetching with ScraperAPI...');
    const response = await fetch(apiUrl);
    
    if (response.ok) {
      const html = await response.text();
      console.log('✅ ScraperAPI success!');
      return { success: true, html };
    } else {
      return { success: false, error: `HTTP ${response.status}` };
    }
  } catch (error) {
    return { success: false, error: error.message };
  }
}

async function fetchWithScrapingBee(url) {
  if (SCRAPINGBEE_KEY === 'YOUR_SCRAPINGBEE_KEY') {
    return { success: false, error: 'ScrapingBee key not configured' };
  }
  
  const apiUrl = `https://app.scrapingbee.com/api/v1?api_key=${SCRAPINGBEE_KEY}&url=${encodeURIComponent(url)}&render_js=true&premium_proxy=true`;
  
  try {
    console.log('🔄 Fetching with ScrapingBee...');
    const response = await fetch(apiUrl);
    
    if (response.ok) {
      const html = await response.text();
      console.log('✅ ScrapingBee success!');
      return { success: true, html };
    } else {
      return { success: false, error: `HTTP ${response.status}` };
    }
  } catch (error) {
    return { success: false, error: error.message };
  }
}

async function fetchWithZenRows(url) {
  if (ZENROWS_KEY === 'YOUR_ZENROWS_KEY') {
    return { success: false, error: 'ZenRows key not configured' };
  }
  
  const apiUrl = `https://api.zenrows.com/v1/?apikey=${ZENROWS_KEY}&url=${encodeURIComponent(url)}&js_render=true&antibot=true`;
  
  try {
    console.log('🔄 Fetching with ZenRows...');
    const response = await fetch(apiUrl);
    
    if (response.ok) {
      const html = await response.text();
      console.log('✅ ZenRows success!');
      return { success: true, html };
    } else {
      return { success: false, error: `HTTP ${response.status}` };
    }
  } catch (error) {
    return { success: false, error: error.message };
  }
}

function extractProperties(html) {
  const $ = cheerio.load(html);
  const properties = [];

  $('article, .card, .item, [class*="property"], [class*="listing"]').each((i, el) => {
    const $el = $(el);
    const text = $el.text();
    
    if (text.includes('€') || text.includes('EUR')) {
      const title = $el.find('h1, h2, h3, h4, .title, a').first().text().trim();
      
      if (title && title.length > 5 && title.length < 200) {
        const priceMatch = text.match(/[\d.,]+\s*€|€\s*[\d.,]+/i);
        const sizeMatch = text.match(/[\d.,]+\s*m²|[\d.,]+\s*qm/i);
        const roomsMatch = text.match(/(\d+)\s*Zimmer/i);

        properties.push({
          title,
          price: priceMatch ? priceMatch[0] : null,
          size: sizeMatch ? sizeMatch[0] : null,
          rooms: roomsMatch ? roomsMatch[1] + ' Zimmer' : null,
          url: $el.find('a').attr('href'),
        });
      }
    }
  });

  return properties.filter((p, i, arr) => 
    arr.findIndex(x => x.title === p.title) === i
  );
}

async function main() {
  console.log('\n' + '='.repeat(60));
  console.log('🏠 SCRAPER WITH API SERVICE (Cloudflare Bypass)');
  console.log('='.repeat(60) + '\n');

  const url = 'https://binkohofmann.de/';
  let html = null;

  const hasKey = SCRAPER_API_KEY !== 'YOUR_SCRAPERAPI_KEY' ||
                 SCRAPINGBEE_KEY !== 'YOUR_SCRAPINGBEE_KEY' ||
                 ZENROWS_KEY !== 'YOUR_ZENROWS_KEY';

  if (!hasKey) {
    console.log('❌ NO API KEY CONFIGURED!\n');
    console.log('To use this scraper, sign up for a free account at one of:');
    console.log('');
    console.log('  1. ScraperAPI   → https://www.scraperapi.com (5000 free requests)');
    console.log('  2. ScrapingBee  → https://www.scrapingbee.com (1000 free requests)');
    console.log('  3. ZenRows      → https://www.zenrows.com (1000 free requests)');
    console.log('');
    console.log('Then edit this file and paste your API key at the top.');
    console.log('');
    return;
  }

  let result = await fetchWithScraperAPI(url);
  if (!result.success) {
    result = await fetchWithScrapingBee(url);
  }
  if (!result.success) {
    result = await fetchWithZenRows(url);
  }

  if (result.success) {
    html = result.html;
    
    await fs.mkdir('./output', { recursive: true });
    await fs.writeFile('./output/binkohofmann-api.html', html);
    console.log('\n💾 Saved HTML to: output/binkohofmann-api.html');

    const properties = extractProperties(html);
    
    if (properties.length > 0) {
      console.log(`\n📋 Found ${properties.length} properties:\n`);
      properties.forEach((p, i) => {
        console.log(`${i+1}. ${p.title}`);
        if (p.price) console.log(`   💰 ${p.price}`);
        if (p.size) console.log(`   📐 ${p.size}`);
        if (p.rooms) console.log(`   🛏️  ${p.rooms}`);
        console.log('');
      });

      await fs.writeFile(
        './output/binkohofmann-properties.json',
        JSON.stringify({ properties }, null, 2)
      );
      console.log('💾 Saved to: output/binkohofmann-properties.json');
    } else {
      console.log('\n⚠️ No properties extracted. Check the HTML file.');
    }
  } else {
    console.log('\n❌ All API services failed:', result.error);
  }

  console.log('\n' + '='.repeat(60) + '\n');
}

main().catch(console.error);
