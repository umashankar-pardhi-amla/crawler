import puppeteer from 'puppeteer-extra';
import StealthPlugin from 'puppeteer-extra-plugin-stealth';
import fs from 'fs/promises';

puppeteer.use(StealthPlugin());

async function scrapeZnodeCorp() {
  console.log('\n' + '='.repeat(60));
  console.log('🛒 ZNODECORP WEBSTORE SCRAPER');
  console.log('='.repeat(60) + '\n');

  const browser = await puppeteer.launch({
    headless: 'new',
    args: ['--no-sandbox', '--disable-setuid-sandbox'],
  });

  const page = await browser.newPage();
  await page.setViewport({ width: 1920, height: 1080 });
  await page.setUserAgent(
    'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/120.0.0.0 Safari/537.36'
  );

  try {
    console.log('📡 Loading https://webstore-z10-qa.znodecorp.com/...\n');
    
    await page.goto('https://webstore-z10-qa.znodecorp.com/', {
      waitUntil: 'networkidle2',
      timeout: 60000,
    });

    const title = await page.title();
    console.log(`📄 Page title: ${title}`);

    await fs.mkdir('./output', { recursive: true });
    await page.screenshot({ path: './output/znodecorp-homepage.png', fullPage: true });
    console.log('📸 Screenshot saved: output/znodecorp-homepage.png');

    await page.waitForTimeout(3000);

    await page.evaluate(async () => {
      for (let i = 0; i < 5; i++) {
        window.scrollBy(0, 500);
        await new Promise(r => setTimeout(r, 500));
      }
      window.scrollTo(0, 0);
    });

    const data = await page.evaluate(() => {
      const results = {
        pageTitle: document.title,
        url: window.location.href,
        scrapedAt: new Date().toISOString(),
        navigation: [],
        products: [],
        banners: [],
        headings: [],
        forms: [],
        contactInfo: null,
      };

      document.querySelectorAll('nav a, header a, .menu a, [class*="nav"] a').forEach(el => {
        const text = el.textContent?.trim();
        const href = el.href;
        if (text && text.length > 1 && href) {
          results.navigation.push({ text, href });
        }
      });

      document.querySelectorAll('img').forEach(img => {
        const alt = img.alt || '';
        const src = img.src;
        const parent = img.closest('a, div, article');
        const link = parent?.querySelector('a')?.href || img.closest('a')?.href;
        
        if (src && (alt.toLowerCase().includes('product') || src.includes('product'))) {
          results.products.push({
            name: alt || 'Product Image',
            image: src,
            link,
          });
        }
      });

      document.querySelectorAll('[class*="banner"], [class*="promo"], [class*="slide"]').forEach(el => {
        const text = el.textContent?.trim();
        const img = el.querySelector('img')?.src;
        if (text || img) {
          results.banners.push({
            text: text?.substring(0, 200),
            image: img,
          });
        }
      });

      document.querySelectorAll('h1, h2, h3, h4').forEach(el => {
        const text = el.textContent?.trim();
        if (text && text.length > 2) {
          results.headings.push(text);
        }
      });

      document.querySelectorAll('form').forEach(form => {
        const formData = {
          action: form.action,
          method: form.method,
          fields: [],
        };
        
        form.querySelectorAll('input, select, textarea, button').forEach(field => {
          formData.fields.push({
            type: field.type || field.tagName.toLowerCase(),
            name: field.name || field.id,
            placeholder: field.placeholder,
            label: field.labels?.[0]?.textContent?.trim(),
          });
        });
        
        if (formData.fields.length > 0) {
          results.forms.push(formData);
        }
      });

      const bodyText = document.body.innerText;
      const phoneMatch = bodyText.match(/\+?\d{1,3}[-.\s]?\(?\d{3}\)?[-.\s]?\d{3}[-.\s]?\d{4}/g);
      const emailMatch = bodyText.match(/[\w.-]+@[\w.-]+\.\w+/g);
      
      if (phoneMatch || emailMatch) {
        results.contactInfo = {
          phones: [...new Set(phoneMatch || [])],
          emails: [...new Set(emailMatch || [])],
        };
      }

      results.contentBlocks = [];
      document.querySelectorAll('p, .content, .description, [class*="text"]').forEach(el => {
        const text = el.textContent?.trim();
        if (text && text.length > 30 && text.length < 500) {
          results.contentBlocks.push(text);
        }
      });

      return results;
    });

    data.navigation = data.navigation.filter((v, i, a) => 
      a.findIndex(t => t.text === v.text) === i
    );
    data.headings = [...new Set(data.headings)];
    data.contentBlocks = [...new Set(data.contentBlocks)];

    console.log('\n' + '─'.repeat(50));
    console.log('📊 EXTRACTION RESULTS');
    console.log('─'.repeat(50));

    console.log(`\n🔗 Navigation Links (${data.navigation.length}):`);
    data.navigation.slice(0, 10).forEach((link, i) => {
      console.log(`   ${i + 1}. ${link.text}`);
    });

    console.log(`\n📝 Headings (${data.headings.length}):`);
    data.headings.slice(0, 10).forEach((h, i) => {
      console.log(`   ${i + 1}. ${h}`);
    });

    console.log(`\n📦 Products/Images Found: ${data.products.length}`);
    console.log(`🎯 Banners/Promos: ${data.banners.length}`);
    console.log(`📋 Forms: ${data.forms.length}`);

    if (data.forms.length > 0) {
      console.log('\n📝 Forms Found:');
      data.forms.forEach((form, i) => {
        console.log(`   Form ${i + 1}: ${form.fields.length} fields`);
        form.fields.slice(0, 5).forEach(f => {
          console.log(`      - ${f.name || f.type}: ${f.placeholder || f.label || ''}`);
        });
      });
    }

    if (data.contactInfo) {
      console.log('\n📞 Contact Info:');
      if (data.contactInfo.phones.length > 0) {
        console.log('   Phones:', data.contactInfo.phones.join(', '));
      }
      if (data.contactInfo.emails.length > 0) {
        console.log('   Emails:', data.contactInfo.emails.join(', '));
      }
    }

    await fs.writeFile(
      './output/znodecorp-data.json',
      JSON.stringify(data, null, 2)
    );
    console.log('\n💾 Full data saved to: output/znodecorp-data.json');

    const csvData = {
      navigation: data.navigation,
      headings: data.headings.map(h => ({ heading: h })),
      products: data.products,
    };
    await fs.writeFile(
      './output/znodecorp-summary.json',
      JSON.stringify(csvData, null, 2)
    );

  } catch (error) {
    console.error('\n❌ Error:', error.message);
    await page.screenshot({ path: './output/znodecorp-error.png' }).catch(() => {});
  } finally {
    await browser.close();
  }

  console.log('\n' + '='.repeat(60));
  console.log('✅ Scraping Complete!');
  console.log('='.repeat(60) + '\n');
}

scrapeZnodeCorp();
