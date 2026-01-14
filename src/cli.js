#!/usr/bin/env node

import { Command } from 'commander';
import { Crawler } from './core/crawler.js';
import { CompanyScraper } from './scrapers/company-scraper.js';
import { DataExporter } from './utils/data-exporter.js';
import { createLogger } from './utils/logger.js';

const program = new Command();

program
  .name('crawler')
  .description('Advanced web scraper for dynamic pages')
  .version('1.0.0');

program
  .command('scrape <url>')
  .description('Scrape data from a URL')
  .option('-s, --selector <selector>', 'Item selector to extract', '.item, article, .result')
  .option('-e, --extract <fields>', 'Fields to extract (JSON format)')
  .option('-o, --output <file>', 'Output file name', 'scraped-data')
  .option('-f, --format <format>', 'Output format (json|csv|both)', 'json')
  .option('--scroll', 'Enable infinite scroll', false)
  .option('--max-items <number>', 'Maximum items to scrape', parseInt, 100)
  .option('--headless', 'Run in headless mode', true)
  .option('--no-headless', 'Run with visible browser')
  .option('-d, --output-dir <dir>', 'Output directory', './output')
  .action(async (url, options) => {
    const logger = createLogger({ level: 'info' });
    
    try {
      logger.info(`Starting scrape of: ${url}`);

      const crawler = new Crawler({
        browser: { headless: options.headless },
        scroll: { enabled: options.scroll },
      });

      await crawler.init();
      await crawler.goto(url);

      let data;
      const defaultExtractConfig = {
        title: 'h1, h2, .title, .text',
        content: 'p, .content, .description',
        link: { selector: 'a', attribute: 'href' },
      };
      const extractConfig = options.extract ? JSON.parse(options.extract) : defaultExtractConfig;

      if (options.scroll) {
        data = await crawler.scrollAndExtract(
          options.selector,
          extractConfig,
          { maxItems: options.maxItems, deduplicateBy: 'title' }
        );
      } else {
        const page = crawler.getPage();
        const itemSelector = options.selector;
        const config = extractConfig;
        
        data = await page.evaluate((sel, conf) => {
          const items = document.querySelectorAll(sel);
          return Array.from(items).map((item) => {
            const result = {};
            for (const [key, c] of Object.entries(conf)) {
              const { selector: childSel, attribute = 'textContent' } =
                typeof c === 'string' ? { selector: c } : c;
              const el = childSel ? item.querySelector(childSel) : item;
              if (el) {
                result[key] = attribute === 'textContent' 
                  ? el.textContent?.trim() 
                  : el.getAttribute(attribute);
              }
            }
            return result;
          });
        }, itemSelector, config);
      }

      const exporter = new DataExporter({
        outputDir: options.outputDir,
      });

      let outputPath;
      switch (options.format) {
        case 'csv':
          outputPath = await exporter.toCsv(data, options.output);
          break;
        case 'both':
          outputPath = await exporter.toBoth(data, options.output);
          break;
        default:
          outputPath = await exporter.toJson(data, options.output);
      }

      logger.success(`Data exported to: ${JSON.stringify(outputPath)}`);
      await crawler.close();
    } catch (error) {
      logger.error('Scrape failed:', error.message);
      process.exit(1);
    }
  });

program
  .command('companies <source>')
  .description('Scrape company data from various sources')
  .option('-u, --url <url>', 'URL to scrape (if applicable)')
  .option('-m, --max <number>', 'Maximum companies to scrape', parseInt, 100)
  .option('-o, --output <file>', 'Output file name', 'companies')
  .option('-f, --format <format>', 'Output format (json|csv|both)', 'json')
  .option('--enrich', 'Enrich data with details from company pages', false)
  .option('--headless', 'Run in headless mode', true)
  .option('--no-headless', 'Run with visible browser')
  .option('-d, --output-dir <dir>', 'Output directory', './output')
  .action(async (source, options) => {
    const logger = createLogger({ level: 'info' });

    try {
      const scraper = new CompanyScraper({
        browser: { headless: options.headless },
        output: { outputDir: options.outputDir },
      });

      await scraper.init();

      let companies;
      switch (source.toLowerCase()) {
        case 'yc':
        case 'ycombinator':
          logger.info('Scraping Y Combinator companies...');
          companies = await scraper.scrapeYCombinator({
            maxCompanies: options.max,
          });
          break;

        case 'linkedin':
          if (!options.url) {
            throw new Error('LinkedIn scraping requires --url parameter');
          }
          logger.info('Scraping LinkedIn companies...');
          companies = await scraper.scrapeLinkedInCompanies(options.url, {
            maxCompanies: options.max,
          });
          break;

        case 'crunchbase':
          if (!options.url) {
            throw new Error('Crunchbase scraping requires --url parameter');
          }
          logger.info('Scraping Crunchbase companies...');
          companies = await scraper.scrapeCrunchbaseCompanies(options.url, {
            maxCompanies: options.max,
          });
          break;

        case 'custom':
          if (!options.url) {
            throw new Error('Custom scraping requires --url parameter');
          }
          logger.info('Scraping companies from custom URL...');
          companies = await scraper.scrapeCompanyList(options.url, {
            name: '.company-name, h2, h3',
            description: '.description, p',
            url: { selector: 'a', attribute: 'href' },
          }, {
            maxCompanies: options.max,
          });
          break;

        default:
          throw new Error(`Unknown source: ${source}. Use: yc, linkedin, crunchbase, or custom`);
      }

      if (options.enrich && companies.length > 0) {
        logger.info('Enriching company data...');
        companies = await scraper.enrichCompanies(companies);
      }

      const outputPath = await scraper.exportCompanies(options.format, options.output);
      logger.success(`Scraped ${companies.length} companies to: ${JSON.stringify(outputPath)}`);

      await scraper.close();
    } catch (error) {
      logger.error('Company scrape failed:', error.message);
      process.exit(1);
    }
  });

program
  .command('screenshot <url>')
  .description('Take a screenshot of a page')
  .option('-o, --output <file>', 'Output file path', './screenshot.png')
  .option('--full-page', 'Capture full page', false)
  .option('--scroll-first', 'Scroll page before screenshot', false)
  .action(async (url, options) => {
    const logger = createLogger({ level: 'info' });

    try {
      const crawler = new Crawler();
      await crawler.init();
      await crawler.goto(url);

      if (options.scrollFirst) {
        await crawler.getScrollHandler().triggerLazyLoad();
      }

      await crawler.screenshot(options.output, {
        fullPage: options.fullPage,
      });

      logger.success(`Screenshot saved to: ${options.output}`);
      await crawler.close();
    } catch (error) {
      logger.error('Screenshot failed:', error.message);
      process.exit(1);
    }
  });

program
  .command('links <url>')
  .description('Extract all links from a page')
  .option('-i, --internal', 'Only internal links', false)
  .option('-o, --output <file>', 'Output file name', 'links')
  .option('-f, --format <format>', 'Output format (json|csv)', 'json')
  .action(async (url, options) => {
    const logger = createLogger({ level: 'info' });

    try {
      const crawler = new Crawler();
      await crawler.init();
      await crawler.goto(url);

      const links = await crawler.extractLinks({
        internal: options.internal,
      });

      const exporter = new DataExporter();
      const outputPath = options.format === 'csv'
        ? await exporter.toCsv(links, options.output)
        : await exporter.toJson(links, options.output);

      logger.success(`Extracted ${links.length} links to: ${outputPath}`);
      await crawler.close();
    } catch (error) {
      logger.error('Link extraction failed:', error.message);
      process.exit(1);
    }
  });

program.parse();
