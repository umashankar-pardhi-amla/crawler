import { CompanyScraper, Crawler, DataExporter } from '../src/index.js';

async function scrapeGenericCompanyList() {
  console.log('=== Scraping Generic Company List ===\n');

  const scraper = new CompanyScraper({
    browser: { headless: true },
    output: { outputDir: './output' },
  });

  try {
    await scraper.init();

    const companies = await scraper.scrapeCompanyList(
      'https://example-startup-list.com',
      {
        name: '.company-name, h2, h3',
        description: '.company-description, .tagline',
        website: { selector: 'a.website-link', attribute: 'href' },
        category: '.company-category',
        location: '.company-location',
      },
      {
        itemSelector: '.company-card, .startup-item',
        maxCompanies: 50,
      }
    );

    console.log(`Found ${companies.length} companies`);
    
    const outputPath = await scraper.exportCompanies('both', 'generic-companies');
    console.log('Exported to:', outputPath);
  } catch (error) {
    console.error('Error:', error.message);
  } finally {
    await scraper.close();
  }
}

async function scrapeJobBoardCompanies() {
  console.log('\n=== Scraping Job Board Companies ===\n');

  const crawler = new Crawler({
    browser: { headless: true },
    scroll: { maxScrolls: 20, scrollDelay: 1000 },
  });

  try {
    await crawler.init();

    await crawler.goto('https://remoteok.io');
    await crawler.waitForContent('.job');

    const jobs = await crawler.scrollAndExtract(
      '.job',
      {
        company: '.company h3, .company',
        position: '.position h2',
        location: '.location',
        tags: { selector: '.tag', multiple: true },
        logo: { selector: '.logo img', attribute: 'src' },
        companyUrl: { selector: 'a.company', attribute: 'href' },
      },
      { maxItems: 100, deduplicateBy: 'company' }
    );

    const uniqueCompanies = [];
    const seen = new Set();
    for (const job of jobs) {
      if (job.company && !seen.has(job.company)) {
        seen.add(job.company);
        uniqueCompanies.push({
          name: job.company,
          logo: job.logo,
          url: job.companyUrl,
          isHiring: true,
          positions: [job.position],
        });
      }
    }

    console.log(`Found ${uniqueCompanies.length} unique companies`);

    const exporter = new DataExporter({ outputDir: './output' });
    const outputPath = await exporter.toJson(uniqueCompanies, 'job-board-companies');
    console.log('Exported to:', outputPath);

    await crawler.close();
  } catch (error) {
    console.error('Error:', error.message);
  }
}

async function scrapeWithPagination() {
  console.log('\n=== Scraping with Pagination ===\n');

  const crawler = new Crawler({
    browser: { headless: true },
    rateLimit: { minDelay: 2000, maxDelay: 4000 },
  });

  try {
    await crawler.init();

    const allCompanies = [];
    let currentPage = 1;
    const maxPages = 5;

    while (currentPage <= maxPages) {
      const url = `https://example-directory.com/companies?page=${currentPage}`;
      console.log(`Scraping page ${currentPage}...`);

      await crawler.goto(url);
      await crawler.waitForContent('.company-item');

      const pageData = await crawler.extract({
        companies: {
          selector: '.company-item',
          multiple: true,
        },
      });

      const companies = await crawler.extractCustom(() => {
        return Array.from(document.querySelectorAll('.company-item')).map(el => ({
          name: el.querySelector('.name')?.textContent?.trim(),
          website: el.querySelector('a.website')?.href,
          description: el.querySelector('.description')?.textContent?.trim(),
          industry: el.querySelector('.industry')?.textContent?.trim(),
          employees: el.querySelector('.employees')?.textContent?.trim(),
        }));
      });

      if (companies.length === 0) {
        console.log('No more companies found, stopping.');
        break;
      }

      allCompanies.push(...companies);
      console.log(`Page ${currentPage}: Found ${companies.length} companies (Total: ${allCompanies.length})`);

      currentPage++;
      await crawler.randomDelay();
    }

    console.log(`\nTotal companies scraped: ${allCompanies.length}`);

    const exporter = new DataExporter({ outputDir: './output' });
    await exporter.toJson(allCompanies, 'paginated-companies');
  } catch (error) {
    console.error('Error:', error.message);
  } finally {
    await crawler.close();
  }
}

async function scrapeCompanyDetails() {
  console.log('\n=== Scraping Company Details ===\n');

  const crawler = new Crawler({
    browser: { headless: true },
  });

  try {
    await crawler.init();

    const companyUrls = [
      'https://example.com/company/acme-corp',
      'https://example.com/company/startup-xyz',
    ];

    const companiesWithDetails = [];

    for (const url of companyUrls) {
      console.log(`Scraping: ${url}`);

      try {
        await crawler.goto(url);

        const details = await crawler.extract({
          name: 'h1, .company-name',
          description: '.company-description, .about',
          website: { selector: 'a.website', attribute: 'href' },
          founded: '.founded-year',
          employees: '.employee-count',
          funding: '.funding-amount',
          location: '.headquarters',
          industry: '.industry-tag',
          socialLinks: {
            selector: 'a[href*="linkedin"], a[href*="twitter"]',
            attribute: 'href',
            multiple: true,
          },
          teamMembers: {
            selector: '.team-member .name',
            multiple: true,
          },
        });

        companiesWithDetails.push({
          sourceUrl: url,
          ...details,
        });

        await crawler.randomDelay();
      } catch (e) {
        console.error(`Failed to scrape ${url}:`, e.message);
      }
    }

    console.log(`\nScraped details for ${companiesWithDetails.length} companies`);

    const exporter = new DataExporter({ outputDir: './output' });
    await exporter.toBoth(companiesWithDetails, 'company-details');
  } catch (error) {
    console.error('Error:', error.message);
  } finally {
    await crawler.close();
  }
}

async function realWorldExample() {
  console.log('\n=== Real World Scraping Example ===\n');

  const crawler = new Crawler({
    browser: { headless: true },
    cookies: { bypassConsent: true },
    scroll: { maxScrolls: 15 },
    retry: { maxRetries: 3 },
  });

  const exporter = new DataExporter({ 
    outputDir: './output',
    includeTimestamp: true,
  });

  try {
    await crawler.init();

    await crawler.goto('https://quotes.toscrape.com/');

    console.log('Page loaded, extracting data...');

    const quotes = await crawler.extractCustom(() => {
      return Array.from(document.querySelectorAll('.quote')).map(q => ({
        text: q.querySelector('.text')?.textContent,
        author: q.querySelector('.author')?.textContent,
        authorUrl: q.querySelector('a')?.href,
        tags: Array.from(q.querySelectorAll('.tag')).map(t => t.textContent),
      }));
    });

    console.log(`Found ${quotes.length} quotes on first page`);

    let allQuotes = [...quotes];
    let hasNextPage = true;
    let pageNum = 1;

    while (hasNextPage && pageNum < 5) {
      const nextButton = await crawler.getPage().$('.next > a');
      if (nextButton) {
        await crawler.click('.next > a', { waitForNavigation: true });
        pageNum++;

        const pageQuotes = await crawler.extractCustom(() => {
          return Array.from(document.querySelectorAll('.quote')).map(q => ({
            text: q.querySelector('.text')?.textContent,
            author: q.querySelector('.author')?.textContent,
            authorUrl: q.querySelector('a')?.href,
            tags: Array.from(q.querySelectorAll('.tag')).map(t => t.textContent),
          }));
        });

        allQuotes.push(...pageQuotes);
        console.log(`Page ${pageNum}: Found ${pageQuotes.length} quotes (Total: ${allQuotes.length})`);
      } else {
        hasNextPage = false;
      }
    }

    const jsonPath = await exporter.toJson(allQuotes, 'quotes-example');
    const csvPath = await exporter.toCsv(allQuotes, 'quotes-example');

    console.log(`\nExported ${allQuotes.length} total quotes`);
    console.log('JSON:', jsonPath);
    console.log('CSV:', csvPath);
  } catch (error) {
    console.error('Error:', error.message);
  } finally {
    await crawler.close();
  }
}

await realWorldExample();
