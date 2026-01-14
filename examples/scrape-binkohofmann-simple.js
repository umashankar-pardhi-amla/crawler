import puppeteer from 'puppeteer-extra';
import StealthPlugin from 'puppeteer-extra-plugin-stealth';
import fs from 'fs/promises';

puppeteer.use(StealthPlugin());

const sleep = (ms) => new Promise(r => setTimeout(r, ms));

async function scrape() {
  console.log('\n🏠 BINKO HOFMANN REAL ESTATE SCRAPER');
  console.log('=====================================\n');

  const browser = await puppeteer.launch({
    headless: false,
    args: ['--no-sandbox', '--window-size=1400,900'],
    defaultViewport: { width: 1400, height: 900 },
  });

  const page = await browser.newPage();
  
  await page.setUserAgent(
    'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36'
  );

  try {
    console.log('📡 Opening website...');
    await page.goto('https://binkohofmann.de/', { 
      waitUntil: 'domcontentloaded',
      timeout: 30000 
    }).catch(() => {});

    console.log('\n⏳ WAITING 60 SECONDS...');
    console.log('   → If you see a Cloudflare captcha, please solve it in the browser');
    console.log('   → The script will continue automatically after 60 seconds\n');

    for (let i = 60; i > 0; i--) {
      process.stdout.write(`\r   Waiting: ${i} seconds remaining...  `);
      await sleep(1000);
    }
    console.log('\n');

    await page.screenshot({ path: './output/binkohofmann-page.png', fullPage: true });
    console.log('📸 Screenshot saved: output/binkohofmann-page.png');

    const pageTitle = await page.title();
    console.log(`📄 Page title: ${pageTitle}`);

    if (pageTitle.includes('Moment') || pageTitle.includes('moment')) {
      console.log('\n❌ Still on Cloudflare page. Could not bypass protection.');
      console.log('   Try solving the captcha faster next time, or use a VPN.\n');
    } else {
      console.log('\n✅ Successfully accessed the website!\n');

      const links = await page.evaluate(() => {
        return Array.from(document.querySelectorAll('a'))
          .map(a => ({ text: a.textContent?.trim(), href: a.href }))
          .filter(l => l.text && l.href && l.text.length > 2);
      });

      console.log('🔗 Found links on page:');
      links.slice(0, 20).forEach((l, i) => {
        console.log(`   ${i + 1}. ${l.text} → ${l.href}`);
      });

      const propertyLink = links.find(l => 
        l.text?.toLowerCase().includes('immobilie') ||
        l.text?.toLowerCase().includes('angebot') ||
        l.text?.toLowerCase().includes('objekt') ||
        l.href?.toLowerCase().includes('immobilie')
      );

      if (propertyLink) {
        console.log(`\n🏘️ Found property page: ${propertyLink.text}`);
        console.log(`   Navigating to: ${propertyLink.href}\n`);
        
        await page.goto(propertyLink.href, { waitUntil: 'networkidle2', timeout: 30000 }).catch(() => {});
        await sleep(3000);
        
        await page.screenshot({ path: './output/binkohofmann-properties.png', fullPage: true });
        console.log('📸 Screenshot saved: output/binkohofmann-properties.png');
      }

      await page.evaluate(async () => {
        for (let i = 0; i < 5; i++) {
          window.scrollBy(0, 500);
          await new Promise(r => setTimeout(r, 500));
        }
      });

      const properties = await page.evaluate(() => {
        const results = [];
        
        const containers = document.querySelectorAll('article, .card, .item, [class*="property"], [class*="immobilie"], [class*="listing"], div');
        
        containers.forEach(container => {
          const text = container.textContent || '';
          if (text.includes('€') && (text.includes('Zimmer') || text.includes('m²') || text.includes('Wohnung') || text.includes('Haus'))) {
            const title = container.querySelector('h1, h2, h3, h4, strong, a')?.textContent?.trim();
            if (title && title.length > 5 && title.length < 200) {
              results.push({
                title,
                content: text.substring(0, 500).replace(/\s+/g, ' ').trim(),
                url: container.querySelector('a')?.href
              });
            }
          }
        });

        return results.filter((p, i, arr) => 
          arr.findIndex(x => x.title === p.title) === i
        ).slice(0, 50);
      });

      console.log(`\n📋 Found ${properties.length} potential property listings:`);
      
      if (properties.length > 0) {
        properties.slice(0, 10).forEach((p, i) => {
          console.log(`\n${i + 1}. ${p.title}`);
          console.log(`   ${p.content.substring(0, 150)}...`);
        });

        await fs.mkdir('./output', { recursive: true });
        await fs.writeFile(
          './output/binkohofmann-properties.json',
          JSON.stringify({ extractedAt: new Date().toISOString(), properties }, null, 2)
        );
        console.log('\n💾 Saved to: output/binkohofmann-properties.json');
      } else {
        console.log('   No properties with pricing found.');
        console.log('   Check the screenshots to see the page structure.');
        
        const html = await page.content();
        await fs.writeFile('./output/binkohofmann-page.html', html);
        console.log('   Saved page HTML to: output/binkohofmann-page.html');
      }
    }

    console.log('\n🔍 Check the output folder for screenshots and data.');
    console.log('   Press Ctrl+C to exit or the browser will close in 30 seconds.\n');
    
    await sleep(30000);

  } catch (error) {
    console.error('\n❌ Error:', error.message);
    await page.screenshot({ path: './output/binkohofmann-error.png' }).catch(() => {});
  } finally {
    await browser.close();
    console.log('Browser closed.');
  }
}

scrape();
