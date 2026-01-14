import * as cheerio from 'cheerio';
import fs from 'fs/promises';

const API_KEY = 'YOUR_API_KEY_HERE';

async function scrape(url) {
  console.log(`\n🔄 Fetching: ${url}`);
  
  const apiUrl = `http://api.scraperapi.com?api_key=${API_KEY}&url=${encodeURIComponent(url)}&render=true&country_code=de`;
  
  const response = await fetch(apiUrl, { timeout: 120000 });
  
  if (!response.ok) {
    throw new Error(`HTTP ${response.status}: ${response.statusText}`);
  }
  
  return await response.text();
}

async function main() {
  console.log('\n' + '='.repeat(60));
  console.log('🏠 BINKO HOFMANN SCRAPER (ScraperAPI)');
  console.log('='.repeat(60));

  if (API_KEY === 'YOUR_API_KEY_HERE') {
    console.log(`
❌ API KEY NOT SET!

To use this scraper:
1. Go to https://www.scraperapi.com
2. Sign up for FREE (5000 requests included)
3. Copy your API key from the dashboard
4. Paste it in this file (line 4)
5. Run again: node examples/scrape-binkohofmann-scraperapi.js
`);
    return;
  }

  try {
    console.log('\n📡 Fetching main page...');
    const html = await scrape('https://binkohofmann.de/');
    
    await fs.mkdir('./output', { recursive: true });
    await fs.writeFile('./output/binkohofmann-scraperapi.html', html);
    console.log('💾 HTML saved to output/binkohofmann-scraperapi.html');
    
    const $ = cheerio.load(html);
    const title = $('title').text();
    console.log(`📄 Page title: ${title}`);
    
    if (title.includes('Moment') || html.includes('challenge')) {
      console.log('\n❌ Still blocked by Cloudflare');
      return;
    }
    
    console.log('\n✅ Successfully bypassed Cloudflare!\n');
    
    const links = [];
    $('a').each((i, el) => {
      const href = $(el).attr('href');
      const text = $(el).text().trim();
      if (href && text) links.push({ text, href });
    });
    
    console.log(`🔗 Found ${links.length} links`);
    
    const propertyLinks = links.filter(l => 
      l.text.toLowerCase().includes('immobilie') ||
      l.text.toLowerCase().includes('objekt') ||
      l.text.toLowerCase().includes('angebot') ||
      (l.href && l.href.includes('immobilie'))
    );
    
    if (propertyLinks.length > 0) {
      console.log('\n🏘️ Property pages found:');
      propertyLinks.forEach(l => console.log(`   - ${l.text}: ${l.href}`));
      
      if (propertyLinks[0].href) {
        let propUrl = propertyLinks[0].href;
        if (propUrl.startsWith('/')) {
          propUrl = 'https://binkohofmann.de' + propUrl;
        }
        
        console.log(`\n📄 Fetching property page: ${propUrl}`);
        const propHtml = await scrape(propUrl);
        await fs.writeFile('./output/binkohofmann-properties.html', propHtml);
        
        const $p = cheerio.load(propHtml);
        const properties = [];
        
        $p('article, .card, .item, [class*="property"], [class*="immobilie"]').each((i, el) => {
          const $el = $p(el);
          const text = $el.text();
          
          if (text.includes('€')) {
            const itemTitle = $el.find('h1, h2, h3, h4, .title').first().text().trim();
            const priceMatch = text.match(/[\d.,]+\s*€/);
            const sizeMatch = text.match(/[\d.,]+\s*m²/);
            
            if (itemTitle) {
              properties.push({
                title: itemTitle,
                price: priceMatch ? priceMatch[0] : null,
                size: sizeMatch ? sizeMatch[0] : null,
              });
            }
          }
        });
        
        if (properties.length > 0) {
          console.log(`\n📋 Found ${properties.length} properties:\n`);
          properties.forEach((p, i) => {
            console.log(`${i+1}. ${p.title}`);
            if (p.price) console.log(`   💰 ${p.price}`);
            if (p.size) console.log(`   📐 ${p.size}`);
          });
          
          await fs.writeFile(
            './output/binkohofmann-properties.json',
            JSON.stringify({ properties }, null, 2)
          );
          console.log('\n💾 Saved to output/binkohofmann-properties.json');
        }
      }
    } else {
      console.log('\n📋 Available links:');
      links.slice(0, 20).forEach(l => console.log(`   - ${l.text}`));
    }
    
  } catch (error) {
    console.error('\n❌ Error:', error.message);
  }
  
  console.log('\n' + '='.repeat(60) + '\n');
}

main();
