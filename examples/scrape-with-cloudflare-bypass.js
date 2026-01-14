import puppeteer from 'puppeteer-extra';
import StealthPlugin from 'puppeteer-extra-plugin-stealth';
import * as cheerio from 'cheerio';
import fs from 'fs/promises';

puppeteer.use(StealthPlugin());

const FLARESOLVERR_URL = 'http://localhost:8191/v1';

async function getWithFlareSolverr(url) {
  console.log('🔄 Trying FlareSolverr...');
  
  try {
    const response = await fetch(FLARESOLVERR_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        cmd: 'request.get',
        url: url,
        maxTimeout: 60000,
      }),
    });

    const data = await response.json();
    
    if (data.status === 'ok') {
      console.log('✅ FlareSolverr bypassed Cloudflare!');
      return {
        success: true,
        html: data.solution.response,
        cookies: data.solution.cookies,
        userAgent: data.solution.userAgent,
      };
    } else {
      console.log('❌ FlareSolverr failed:', data.message);
      return { success: false, error: data.message };
    }
  } catch (error) {
    console.log('❌ FlareSolverr not available:', error.message);
    return { success: false, error: error.message };
  }
}

async function getWithCookies(url, cookies, userAgent) {
  console.log('🔄 Using FlareSolverr cookies in Puppeteer...');
  
  const browser = await puppeteer.launch({
    headless: 'new',
    args: ['--no-sandbox'],
  });

  try {
    const page = await browser.newPage();
    await page.setUserAgent(userAgent);
    
    const cookieObjects = cookies.map(c => ({
      name: c.name,
      value: c.value,
      domain: c.domain,
      path: c.path || '/',
      httpOnly: c.httpOnly || false,
      secure: c.secure || false,
    }));
    
    await page.setCookie(...cookieObjects);
    await page.goto(url, { waitUntil: 'networkidle2', timeout: 30000 });
    
    const html = await page.content();
    await browser.close();
    
    return { success: true, html };
  } catch (error) {
    await browser.close();
    return { success: false, error: error.message };
  }
}

function extractProperties(html) {
  const $ = cheerio.load(html);
  const properties = [];

  const selectors = [
    'article', '.property', '.listing', '.immobilie', 
    '.card', '.item', '[class*="property"]', '[class*="listing"]'
  ];

  for (const selector of selectors) {
    $(selector).each((i, el) => {
      const $el = $(el);
      const text = $el.text();
      
      if (text.includes('€') || text.includes('EUR')) {
        const title = $el.find('h1, h2, h3, h4, .title, a').first().text().trim();
        
        if (title && title.length > 5 && title.length < 200) {
          const priceMatch = text.match(/[\d.,]+\s*€|€\s*[\d.,]+|[\d.,]+\s*EUR/i);
          const price = priceMatch ? priceMatch[0] : null;
          
          const sizeMatch = text.match(/[\d.,]+\s*m²|[\d.,]+\s*qm/i);
          const size = sizeMatch ? sizeMatch[0] : null;
          
          const roomsMatch = text.match(/(\d+)\s*Zimmer/i);
          const rooms = roomsMatch ? roomsMatch[1] + ' Zimmer' : null;

          properties.push({
            title,
            price,
            size,
            rooms,
            url: $el.find('a').attr('href'),
          });
        }
      }
    });

    if (properties.length > 0) break;
  }

  return properties.filter((p, i, arr) => 
    arr.findIndex(x => x.title === p.title) === i
  );
}

function extractLinks(html, baseUrl) {
  const $ = cheerio.load(html);
  const links = [];
  
  $('a').each((i, el) => {
    const href = $(el).attr('href');
    const text = $(el).text().trim();
    
    if (href && text && text.length > 2) {
      let fullUrl = href;
      if (href.startsWith('/')) {
        fullUrl = new URL(href, baseUrl).href;
      }
      links.push({ text, href: fullUrl });
    }
  });
  
  return links;
}

async function scrapeBinkoHofmann() {
  console.log('\n' + '='.repeat(60));
  console.log('🏠 BINKO HOFMANN SCRAPER WITH CLOUDFLARE BYPASS');
  console.log('='.repeat(60) + '\n');

  const targetUrl = 'https://binkohofmann.de/';
  let html = null;
  let cookies = null;
  let userAgent = null;

  const flareResult = await getWithFlareSolverr(targetUrl);
  
  if (flareResult.success) {
    html = flareResult.html;
    cookies = flareResult.cookies;
    userAgent = flareResult.userAgent;
  } else {
    console.log('\n📋 FLARESOLVERR NOT RUNNING');
    console.log('─'.repeat(50));
    console.log('To bypass Cloudflare, install FlareSolverr:\n');
    console.log('Option 1 - Docker (easiest):');
    console.log('  docker run -d --name flaresolverr -p 8191:8191 ghcr.io/flaresolverr/flaresolverr:latest\n');
    console.log('Option 2 - Download Windows exe:');
    console.log('  https://github.com/FlareSolverr/FlareSolverr/releases\n');
    console.log('After starting FlareSolverr, run this script again.');
    console.log('─'.repeat(50) + '\n');
    
    console.log('🔄 Attempting direct Puppeteer (likely to fail)...\n');
    
    const browser = await puppeteer.launch({
      headless: false,
      args: ['--no-sandbox', '--window-size=1366,768'],
      defaultViewport: { width: 1366, height: 768 },
    });

    const page = await browser.newPage();
    await page.setUserAgent('Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/120.0.0.0 Safari/537.36');
    
    try {
      await page.goto(targetUrl, { waitUntil: 'domcontentloaded', timeout: 15000 });
      
      console.log('⏳ Waiting 30 seconds - solve captcha if you see one...\n');
      await new Promise(r => setTimeout(r, 30000));
      
      html = await page.content();
      await page.screenshot({ path: './output/binkohofmann-final.png', fullPage: true });
      
    } catch (e) {
      console.log('❌ Direct access failed:', e.message);
    }
    
    await browser.close();
  }

  if (html) {
    await fs.mkdir('./output', { recursive: true });
    await fs.writeFile('./output/binkohofmann-page.html', html);
    console.log('💾 Saved HTML to: output/binkohofmann-page.html');

    if (html.includes('Cloudflare') || html.includes('challenge') || html.includes('Moment')) {
      console.log('\n❌ Still blocked by Cloudflare. Please use FlareSolverr.\n');
    } else {
      console.log('\n✅ Got page content! Extracting data...\n');
      
      const links = extractLinks(html, targetUrl);
      console.log(`🔗 Found ${links.length} links on page`);
      
      const propertyLinks = links.filter(l => 
        l.text?.toLowerCase().includes('immobilie') ||
        l.text?.toLowerCase().includes('angebot') ||
        l.href?.toLowerCase().includes('immobilie') ||
        l.href?.toLowerCase().includes('objekt')
      );
      
      if (propertyLinks.length > 0) {
        console.log(`\n🏘️ Found ${propertyLinks.length} property-related links:`);
        propertyLinks.forEach((l, i) => console.log(`   ${i+1}. ${l.text} → ${l.href}`));
        
        if (cookies && propertyLinks[0]) {
          console.log(`\n📄 Fetching property page: ${propertyLinks[0].href}`);
          const propResult = await getWithFlareSolverr(propertyLinks[0].href);
          if (propResult.success) {
            html = propResult.html;
          }
        }
      }

      const properties = extractProperties(html);
      
      if (properties.length > 0) {
        console.log(`\n📋 EXTRACTED ${properties.length} PROPERTIES:\n`);
        properties.forEach((p, i) => {
          console.log(`${i+1}. ${p.title}`);
          if (p.price) console.log(`   💰 ${p.price}`);
          if (p.size) console.log(`   📐 ${p.size}`);
          if (p.rooms) console.log(`   🛏️  ${p.rooms}`);
          console.log('');
        });

        await fs.writeFile(
          './output/binkohofmann-properties.json',
          JSON.stringify({ extractedAt: new Date().toISOString(), properties }, null, 2)
        );
        console.log('💾 Saved to: output/binkohofmann-properties.json');
      } else {
        console.log('\n⚠️ No properties found. Check output/binkohofmann-page.html');
        
        console.log('\nPage links found:');
        links.slice(0, 15).forEach(l => console.log(`  - ${l.text}: ${l.href}`));
      }
    }
  }

  console.log('\n' + '='.repeat(60));
  console.log('Done!');
  console.log('='.repeat(60) + '\n');
}

scrapeBinkoHofmann().catch(console.error);
