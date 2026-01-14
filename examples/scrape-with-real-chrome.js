import puppeteer from 'puppeteer-extra';
import StealthPlugin from 'puppeteer-extra-plugin-stealth';
import * as cheerio from 'cheerio';
import fs from 'fs/promises';
import path from 'path';
import os from 'os';

puppeteer.use(StealthPlugin());

function getChromeUserDataDir() {
  const homeDir = os.homedir();
  
  if (process.platform === 'win32') {
    return path.join(homeDir, 'AppData', 'Local', 'Google', 'Chrome', 'User Data');
  } else if (process.platform === 'darwin') {
    return path.join(homeDir, 'Library', 'Application Support', 'Google', 'Chrome');
  } else {
    return path.join(homeDir, '.config', 'google-chrome');
  }
}

function getChromeExecutable() {
  if (process.platform === 'win32') {
    const paths = [
      'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
      'C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe',
      path.join(os.homedir(), 'AppData', 'Local', 'Google', 'Chrome', 'Application', 'chrome.exe'),
    ];
    return paths.find(p => {
      try { fs.accessSync(p); return true; } catch { return false; }
    }) || paths[0];
  } else if (process.platform === 'darwin') {
    return '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
  } else {
    return '/usr/bin/google-chrome';
  }
}

async function main() {
  console.log('\n' + '='.repeat(60));
  console.log('🏠 SCRAPER USING YOUR REAL CHROME PROFILE');
  console.log('='.repeat(60) + '\n');
  
  console.log('⚠️  IMPORTANT: Close ALL Chrome windows first!\n');
  console.log('Waiting 5 seconds for you to close Chrome...\n');
  await new Promise(r => setTimeout(r, 5000));

  const userDataDir = getChromeUserDataDir();
  const chromePath = getChromeExecutable();

  console.log(`📂 Chrome profile: ${userDataDir}`);
  console.log(`🌐 Chrome executable: ${chromePath}\n`);

  let browser;
  
  try {
    browser = await puppeteer.launch({
      headless: false,
      executablePath: chromePath,
      userDataDir: userDataDir,
      args: [
        '--no-sandbox',
        '--profile-directory=Default',
        '--disable-blink-features=AutomationControlled',
      ],
      defaultViewport: null,
    });

    const page = await browser.newPage();
    
    console.log('📡 Navigating to binkohofmann.de...');
    await page.goto('https://binkohofmann.de/', {
      waitUntil: 'networkidle2',
      timeout: 60000,
    });

    console.log('⏳ Waiting for page to load (15 seconds)...\n');
    await new Promise(r => setTimeout(r, 15000));

    const title = await page.title();
    console.log(`📄 Page title: ${title}`);

    await fs.mkdir('./output', { recursive: true });
    await page.screenshot({ path: './output/real-chrome-screenshot.png', fullPage: true });
    console.log('📸 Screenshot saved: output/real-chrome-screenshot.png');

    const html = await page.content();
    await fs.writeFile('./output/real-chrome-page.html', html);
    console.log('💾 HTML saved: output/real-chrome-page.html');

    if (title.includes('Moment') || html.includes('Cloudflare')) {
      console.log('\n❌ Still blocked. Your Chrome profile may not be recognized.');
      console.log('   Try visiting the site manually in Chrome first.');
    } else {
      console.log('\n✅ Successfully accessed site!');
      
      const $ = cheerio.load(html);
      const links = [];
      $('a').each((i, el) => {
        const href = $(el).attr('href');
        const text = $(el).text().trim();
        if (href && text && text.length > 2) {
          links.push({ text, href });
        }
      });
      
      console.log(`\n🔗 Found ${links.length} links on page:`);
      links.slice(0, 15).forEach((l, i) => console.log(`   ${i+1}. ${l.text}`));

      const propLinks = links.filter(l => 
        l.text?.toLowerCase().includes('immobilie') ||
        l.href?.toLowerCase().includes('immobilie')
      );
      
      if (propLinks.length > 0) {
        console.log(`\n🏘️ Property links found:`);
        propLinks.forEach(l => console.log(`   - ${l.text}: ${l.href}`));
      }
    }

    console.log('\n🔍 Browser will stay open for 30 seconds...');
    console.log('   You can navigate manually to explore the site.\n');
    await new Promise(r => setTimeout(r, 30000));

  } catch (error) {
    console.error('\n❌ Error:', error.message);
    
    if (error.message.includes('user data directory')) {
      console.log('\n💡 TIP: Make sure ALL Chrome windows are closed and try again.');
    }
  } finally {
    if (browser) {
      await browser.close();
      console.log('Browser closed.');
    }
  }

  console.log('\n' + '='.repeat(60) + '\n');
}

main().catch(console.error);
