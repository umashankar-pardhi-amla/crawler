import { Crawler } from '../src/index.js';

async function basicExample() {
  const crawler = new Crawler({
    browser: { headless: true },
    logging: { level: 'info' },
  });

  try {
    await crawler.init();
    await crawler.goto('https://news.ycombinator.com');

    const data = await crawler.extract({
      title: 'title',
      topStories: {
        selector: '.titleline > a',
        multiple: true,
      },
      scores: {
        selector: '.score',
        multiple: true,
      },
    });

    console.log('Page Title:', data.title);
    console.log('Number of stories:', data.topStories.length);
    console.log('\nTop 5 stories:');
    data.topStories.slice(0, 5).forEach((story, i) => {
      console.log(`${i + 1}. ${story}`);
    });
  } catch (error) {
    console.error('Error:', error.message);
  } finally {
    await crawler.close();
  }
}

async function infiniteScrollExample() {
  const crawler = new Crawler({
    browser: { headless: true },
    scroll: {
      maxScrolls: 10,
      scrollDelay: 1500,
    },
  });

  try {
    await crawler.init();
    await crawler.goto('https://quotes.toscrape.com/scroll');

    const quotes = await crawler.scrollAndExtract(
      '.quote',
      {
        text: '.text',
        author: '.author',
        tags: {
          selector: '.tags .tag',
          multiple: true,
        },
      },
      { maxItems: 50, deduplicateBy: 'text' }
    );

    console.log(`Extracted ${quotes.length} quotes:\n`);
    quotes.slice(0, 5).forEach((quote, i) => {
      console.log(`${i + 1}. "${quote.text?.slice(0, 50)}..." - ${quote.author}`);
    });
  } catch (error) {
    console.error('Error:', error.message);
  } finally {
    await crawler.close();
  }
}

async function tableExtractionExample() {
  const crawler = new Crawler();

  try {
    await crawler.init();
    await crawler.goto('https://en.wikipedia.org/wiki/List_of_countries_by_population_(United_Nations)');

    const table = await crawler.extractTable('table.wikitable');

    if (table) {
      console.log('Table Headers:', table.headers);
      console.log('Number of rows:', table.rows.length);
      console.log('\nFirst 5 rows:');
      table.rows.slice(0, 5).forEach((row) => {
        console.log(row);
      });
    }
  } catch (error) {
    console.error('Error:', error.message);
  } finally {
    await crawler.close();
  }
}

async function customExtractionExample() {
  const crawler = new Crawler();

  try {
    await crawler.init();
    await crawler.goto('https://example.com');

    const customData = await crawler.extractCustom(() => {
      return {
        pageTitle: document.title,
        metaDescription: document.querySelector('meta[name="description"]')?.content,
        allHeadings: Array.from(document.querySelectorAll('h1, h2, h3')).map(h => ({
          tag: h.tagName,
          text: h.textContent?.trim(),
        })),
        allImages: Array.from(document.querySelectorAll('img')).map(img => ({
          src: img.src,
          alt: img.alt,
        })),
        wordCount: document.body?.innerText?.split(/\s+/).length,
      };
    });

    console.log('Custom extracted data:', JSON.stringify(customData, null, 2));
  } catch (error) {
    console.error('Error:', error.message);
  } finally {
    await crawler.close();
  }
}

console.log('=== Basic Scraping Example ===\n');
await basicExample();

console.log('\n=== Infinite Scroll Example ===\n');
await infiniteScrollExample();

console.log('\n=== Table Extraction Example ===\n');
await tableExtractionExample();

console.log('\n=== Custom Extraction Example ===\n');
await customExtractionExample();
