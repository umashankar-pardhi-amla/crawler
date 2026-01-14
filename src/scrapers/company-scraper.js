import { Crawler } from '../core/crawler.js';
import { DataExporter } from '../utils/data-exporter.js';

export class CompanyScraper {
  constructor(options = {}) {
    this.crawler = new Crawler(options);
    this.exporter = new DataExporter(options.output);
    this.companies = [];
  }

  async init() {
    await this.crawler.init();
    return this;
  }

  async scrapeLinkedInCompanies(searchUrl, options = {}) {
    const { maxCompanies = 100 } = options;

    await this.crawler.goto(searchUrl);

    const companies = await this.crawler.scrollAndExtract(
      '.search-result__wrapper, .entity-result',
      {
        name: { selector: '.entity-result__title-text a, .search-result__title' },
        url: { selector: '.entity-result__title-text a, .search-result__title a', attribute: 'href' },
        industry: { selector: '.entity-result__primary-subtitle' },
        location: { selector: '.entity-result__secondary-subtitle' },
        description: { selector: '.entity-result__summary' },
        followers: { selector: '.entity-result__simple-insight-text' },
      },
      { maxItems: maxCompanies, deduplicateBy: 'url' }
    );

    this.companies.push(...companies);
    return companies;
  }

  async scrapeCrunchbaseCompanies(listUrl, options = {}) {
    const { maxCompanies = 100 } = options;

    await this.crawler.goto(listUrl);
    await this.crawler.waitForContent('.component--results-list-row');

    const companies = await this.crawler.scrollAndExtract(
      '.component--results-list-row',
      {
        name: { selector: '.identifier-label' },
        url: { selector: 'a.component--field-formatter', attribute: 'href' },
        description: { selector: '.description-value' },
        location: { selector: '[data-columnid="location_identifiers"]' },
        funding: { selector: '[data-columnid="funding_total"]' },
        employees: { selector: '[data-columnid="num_employees_enum"]' },
        foundedDate: { selector: '[data-columnid="founded_on"]' },
        lastFunding: { selector: '[data-columnid="last_funding_type"]' },
      },
      { maxItems: maxCompanies, deduplicateBy: 'name' }
    );

    this.companies.push(...companies);
    return companies;
  }

  async scrapeYCombinator(options = {}) {
    const { batch = null, maxCompanies = 500 } = options;

    let url = 'https://www.ycombinator.com/companies';
    if (batch) {
      url += `?batch=${batch}`;
    }

    await this.crawler.goto(url);
    await this.crawler.waitForContent('a[href^="/companies/"]');

    const companies = await this.crawler.scrollAndExtract(
      'a[href^="/companies/"]',
      {
        name: { selector: '.company-name, span:first-child' },
        url: { attribute: 'href' },
        description: { selector: '.company-one-liner, p' },
        location: { selector: '.company-location' },
        batch: { selector: '.yc-batch, .batch' },
      },
      { maxItems: maxCompanies, deduplicateBy: 'url' }
    );

    const processedCompanies = companies.map((company) => ({
      ...company,
      url: company.url?.startsWith('http')
        ? company.url
        : `https://www.ycombinator.com${company.url}`,
    }));

    this.companies.push(...processedCompanies);
    return processedCompanies;
  }

  async scrapeCompanyDetails(companyUrl) {
    await this.crawler.goto(companyUrl);

    const details = await this.crawler.extract({
      name: 'h1, .company-name, [data-test="company-name"]',
      description: {
        selector: '.company-description, .about-section p, [data-test="description"]',
      },
      website: {
        selector: 'a[href*="website"], a[rel="noopener"][target="_blank"]',
        attribute: 'href',
      },
      industry: '.company-industry, [data-test="industry"]',
      employees: '.company-size, [data-test="employees"]',
      founded: '.company-founded, [data-test="founded"]',
      headquarters: '.company-location, [data-test="location"]',
      socialLinks: {
        selector: 'a[href*="linkedin"], a[href*="twitter"], a[href*="facebook"]',
        attribute: 'href',
        multiple: true,
      },
      fundingInfo: '.funding-info, [data-test="funding"]',
      teamSize: '.team-size',
      revenue: '.revenue-range',
    });

    return details;
  }

  async scrapeCompanyList(url, selectors, options = {}) {
    const {
      itemSelector = '.company-item, .result-item, article',
      maxCompanies = 100,
      pagination = null,
    } = options;

    await this.crawler.goto(url);

    if (pagination) {
      return await this.scrapeWithPagination(itemSelector, selectors, pagination, maxCompanies);
    }

    const companies = await this.crawler.scrollAndExtract(
      itemSelector,
      selectors,
      { maxItems: maxCompanies, deduplicateBy: 'name' }
    );

    this.companies.push(...companies);
    return companies;
  }

  async scrapeWithPagination(itemSelector, selectors, paginationConfig, maxCompanies) {
    const {
      nextButtonSelector = 'a.next, button.next, [aria-label="Next"]',
      pageParamName = 'page',
      maxPages = 50,
    } = paginationConfig;

    let allCompanies = [];
    let pageNum = 1;

    while (pageNum <= maxPages && allCompanies.length < maxCompanies) {
      const pageCompanies = await this.crawler.extract({
        items: {
          selector: itemSelector,
          multiple: true,
        },
      });

      const extractedCompanies = await this.crawler.extractCustom(
        (selector, config) => {
          const items = document.querySelectorAll(selector);
          return Array.from(items).map((item) => {
            const data = {};
            for (const [key, conf] of Object.entries(config)) {
              const { selector: sel, attribute = 'textContent' } =
                typeof conf === 'string' ? { selector: conf } : conf;
              const el = item.querySelector(sel);
              if (el) {
                data[key] = attribute === 'textContent' ? el.textContent?.trim() : el.getAttribute(attribute);
              }
            }
            return data;
          });
        }
      );

      allCompanies.push(...extractedCompanies);
      this.crawler.logger.info(`Page ${pageNum}: Found ${extractedCompanies.length} companies`);

      try {
        const nextButton = await this.crawler.getPage().$(nextButtonSelector);
        if (!nextButton) break;

        await this.crawler.click(nextButtonSelector, { waitForNavigation: true });
        pageNum++;
        await this.crawler.randomDelay();
      } catch (error) {
        this.crawler.logger.info('No more pages available');
        break;
      }
    }

    this.companies.push(...allCompanies.slice(0, maxCompanies));
    return allCompanies.slice(0, maxCompanies);
  }

  async enrichCompanies(companies = null) {
    const companiesToEnrich = companies || this.companies;
    const enrichedCompanies = [];

    for (let i = 0; i < companiesToEnrich.length; i++) {
      const company = companiesToEnrich[i];
      this.crawler.logger.progress(i + 1, companiesToEnrich.length, `Enriching: ${company.name}`);

      if (company.url) {
        try {
          const details = await this.scrapeCompanyDetails(company.url);
          enrichedCompanies.push({ ...company, ...details });
        } catch (error) {
          this.crawler.logger.warn(`Failed to enrich ${company.name}: ${error.message}`);
          enrichedCompanies.push(company);
        }
      } else {
        enrichedCompanies.push(company);
      }

      await this.crawler.randomDelay();
    }

    return enrichedCompanies;
  }

  async exportCompanies(format = 'json', filename = 'companies') {
    switch (format) {
      case 'csv':
        return await this.exporter.toCsv(this.companies, filename);
      case 'both':
        return await this.exporter.toBoth(this.companies, filename);
      default:
        return await this.exporter.toJson(this.companies, filename);
    }
  }

  getCompanies() {
    return this.companies;
  }

  clearCompanies() {
    this.companies = [];
  }

  async close() {
    await this.crawler.close();
  }
}

export default CompanyScraper;
