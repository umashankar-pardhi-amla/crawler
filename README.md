# 🕷️ Dynamic Web Crawler

A comprehensive Node.js web scraping solution that handles dynamic pages, infinite scrolling, cookie consent bypass, and anti-bot protection.

![Node.js](https://img.shields.io/badge/Node.js-18%2B-green)
![Puppeteer](https://img.shields.io/badge/Puppeteer-21.x-blue)
![License](https://img.shields.io/badge/License-MIT-yellow)

---

##  Table of Contents

- [Features](#-features)
- [Architecture](#-architecture)
- [Installation](#-installation)
- [Quick Start](#-quick-start)
- [Workflow](#-workflow)
- [API Reference](#-api-reference)
- [Handling Protected Sites](#-handling-protected-sites)
- [Examples](#-examples)
- [Output Formats](#-output-formats)
- [Troubleshooting](#-troubleshooting)

---

## Features

| Feature | Description |
|---------|-------------|
|  **Dynamic Content** | Handles JavaScript-rendered pages using Puppeteer |
|  **Infinite Scroll** | Auto-scrolls pages with lazy loading detection |
|  **Cookie Bypass** | Automatically dismisses cookie consent dialogs |
|  **Anti-Detection** | Stealth mode with rotating user agents |
|  **Multiple Exports** | JSON and CSV output formats |
|  **Retry Logic** | Automatic retries with exponential backoff |
|  **Company Scraper** | Ready-to-use module for business data |
|  **Cloudflare Bypass** | Support for FlareSolverr and API services |

---

##  Project Structure

```
crawler/
├── src/
│   ├── index.js                 # Main exports
│   ├── cli.js                   # Command-line interface
│   │
│   ├── config/
│   │   └── default.js           # Default configuration
│   │
│   ├── core/
│   │   └── crawler.js           # Main Crawler class
│   │
│   ├── handlers/
│   │   ├── cookie-handler.js    # Cookie consent bypass
│   │   └── scroll-handler.js    # Infinite scroll handling
│   │
│   ├── scrapers/
│   │   └── company-scraper.js   # Company data scraper
│   │
│   └── utils/
│       ├── logger.js            # Colored logging
│       ├── data-exporter.js     # JSON/CSV export
│       └── flaresolverr.js      # Cloudflare bypass
│
├── examples/
│   ├── basic-scraping.js        # Basic usage examples
│   ├── advanced-scraping.js     # Edge cases & pagination
│   ├── scrape-companies.js      # Company scraping
│   ├── scrape-justdial.js       # JustDial scraper
│   ├── scrape-znodecorp.js      # E-commerce scraper
│   └── scrape-with-cloudflare-bypass.js
│
├── output/                      # Scraped data output
├── package.json
└── README.md
```

---

##  Installation

```bash
# Clone or navigate to project
cd crawler

# Install dependencies
npm install

# Verify installation
npm run start
```

### Dependencies

| Package | Purpose |
|---------|---------|
| `puppeteer` | Browser automation |
| `puppeteer-extra` | Plugin support |
| `puppeteer-extra-plugin-stealth` | Anti-detection |
| `cheerio` | HTML parsing |
| `csv-writer` | CSV export |
| `commander` | CLI interface |
| `user-agents` | User agent rotation |

---

## ⚡ Quick Start

### Using the CLI

```bash
# Scrape a website
npm run scrape -- scrape https://example.com -s ".item" -f json

# Scrape with infinite scroll
npm run scrape -- scrape https://example.com --scroll --max-items 100

# Take a screenshot
npm run scrape -- screenshot https://example.com --full-page

# Extract all links
npm run scrape -- links https://example.com --internal
```

### Using as a Module

```javascript
import { Crawler } from './src/index.js';

const crawler = new Crawler();
await crawler.init();
await crawler.goto('https://example.com');

const data = await crawler.extract({
  title: 'h1',
  items: { selector: '.item', multiple: true }
});

console.log(data);
await crawler.close();
```

---

##  Workflow

### Step-by-Step Process

```
1. INITIALIZATION
   └── Create browser instance with stealth settings
   └── Set up handlers (cookies, scroll)
   └── Configure user agent rotation

2. NAVIGATION
   └── Navigate to target URL
   └── Wait for page load (networkidle2)
   └── Handle cookie consent popups
   └── Apply rate limiting

3. CONTENT LOADING
   └── Wait for dynamic content
   └── Trigger lazy loading
   └── Perform infinite scroll (if enabled)
   └── Click "Load More" buttons

4. DATA EXTRACTION
   └── Use CSS selectors to find elements
   └── Extract text, attributes, links
   └── Handle nested data structures
   └── Deduplicate results

5. EXPORT
   └── Format data as JSON/CSV
   └── Save to output directory
   └── Include metadata (timestamp, count)
```

### Workflow Diagram

```
┌─────────────┐     ┌─────────────┐     ┌─────────────┐
│    START    │────▶│  INIT       │────▶│  NAVIGATE   │
└─────────────┘     │  BROWSER    │     │  TO URL     │
                    └─────────────┘     └──────┬──────┘
                                               │
                    ┌──────────────────────────┘
                    ▼
            ┌───────────────┐
            │ COOKIE POPUP? │──Yes──▶ DISMISS
            └───────┬───────┘
                    │ No
                    ▼
            ┌───────────────┐
            │ NEEDS SCROLL? │──Yes──▶ SCROLL & LOAD
            └───────┬───────┘
                    │ No
                    ▼
            ┌───────────────┐
            │   EXTRACT     │
            │    DATA       │
            └───────┬───────┘
                    │
                    ▼
            ┌───────────────┐
            │    EXPORT     │
            │  JSON / CSV   │
            └───────┬───────┘
                    │
                    ▼
            ┌───────────────┐
            │     END       │
            └───────────────┘
```

---

## 📚 API Reference

### Crawler Class

```javascript
import { Crawler } from './src/index.js';

const crawler = new Crawler({
  browser: { headless: true },
  scroll: { maxScrolls: 50 },
  cookies: { bypassConsent: true },
  rateLimit: { minDelay: 1000, maxDelay: 3000 }
});
```

#### Methods

| Method | Description | Returns |
|--------|-------------|---------|
| `init()` | Initialize browser | `Promise<this>` |
| `goto(url, options)` | Navigate to URL | `Promise<Response>` |
| `extract(selectors)` | Extract data using CSS selectors | `Promise<Object>` |
| `extractCustom(fn)` | Extract using custom function | `Promise<any>` |
| `scrollAndExtract(selector, config, options)` | Scroll and extract items | `Promise<Array>` |
| `extractLinks(options)` | Get all page links | `Promise<Array>` |
| `extractTable(selector)` | Extract table data | `Promise<Object>` |
| `click(selector, options)` | Click an element | `Promise<void>` |
| `type(selector, text)` | Type into input | `Promise<void>` |
| `screenshot(path, options)` | Take screenshot | `Promise<void>` |
| `close()` | Close browser | `Promise<void>` |

### ScrollHandler

```javascript
const scrollHandler = crawler.getScrollHandler();

// Scroll to bottom
await scrollHandler.scrollToBottom({ maxScrolls: 20 });

// Scroll container
await scrollHandler.scrollContainer('.sidebar', { scrollStep: 300 });

// Click load more
await scrollHandler.clickLoadMore('.load-more-btn', { maxClicks: 10 });
```

### CookieHandler

```javascript
const cookieHandler = crawler.getCookieHandler();

// Bypass cookie consent
await cookieHandler.bypassCookieConsent();

// Save/Load cookies
await cookieHandler.saveCookies('./cookies.json');
await cookieHandler.loadCookies('./cookies.json');
```

### DataExporter

```javascript
import { DataExporter } from './src/index.js';

const exporter = new DataExporter({ outputDir: './output' });

await exporter.toJson(data, 'my-data');
await exporter.toCsv(data, 'my-data');
await exporter.toBoth(data, 'my-data');
```

---

## Handling Protected Sites

### Protection Level Guide

| Protection | Solution | Difficulty |
|------------|----------|------------|
| None | Direct Puppeteer |  Easy |
| Basic cookies | Cookie Handler |  Easy |
| JavaScript challenge | Stealth Plugin |  Medium |
| Cloudflare | FlareSolverr |  Medium |
| Advanced (MeinImmoPortal) | Paid API Service |  Hard |

### FlareSolverr Setup

```bash
# Docker
docker run -d --name flaresolverr -p 8191:8191 \
  ghcr.io/flaresolverr/flaresolverr:latest

# Then use:
node examples/scrape-with-cloudflare-bypass.js
```

### API Services (For Heavily Protected Sites)

| Service | Free Tier | URL |
|---------|-----------|-----|
| ScraperAPI | 5,000 requests | https://www.scraperapi.com |
| ScrapingBee | 1,000 requests | https://www.scrapingbee.com |
| ZenRows | 1,000 requests | https://www.zenrows.com |

---

##  Examples

### Basic Scraping

```javascript
import { Crawler } from './src/index.js';

const crawler = new Crawler();
await crawler.init();
await crawler.goto('https://news.ycombinator.com');

const data = await crawler.extract({
  title: 'title',
  stories: { selector: '.titleline > a', multiple: true }
});

console.log(data);
await crawler.close();
```

### Infinite Scroll

```javascript
const items = await crawler.scrollAndExtract(
  '.item',
  {
    title: '.title',
    price: '.price',
    url: { selector: 'a', attribute: 'href' }
  },
  { maxItems: 200, deduplicateBy: 'title' }
);
```

### Company Scraping

```javascript
import { CompanyScraper } from './src/index.js';

const scraper = new CompanyScraper();
await scraper.init();

const companies = await scraper.scrapeCompanyList(
  'https://example.com/companies',
  {
    name: '.company-name',
    website: { selector: 'a.website', attribute: 'href' },
    description: '.description'
  },
  { maxCompanies: 100 }
);

await scraper.exportCompanies('both', 'companies');
await scraper.close();
```

---

## 📊 Output Formats

### JSON Output

```json
{
  "meta": {
    "exportedAt": "2026-01-14T05:00:00.000Z",
    "totalRecords": 50
  },
  "data": [
    {
      "title": "Example Item",
      "price": "$99.99",
      "url": "https://example.com/item/1"
    }
  ]
}
```

### CSV Output

```csv
title,price,url
"Example Item","$99.99","https://example.com/item/1"
```

---

##  Troubleshooting

### Common Issues

| Issue | Solution |
|-------|----------|
| `Timeout` error | Increase timeout in config |
| `Execution context destroyed` | Page navigated during scrape - add waits |
| `Element not found` | Check selector, wait for element |
| `403 Forbidden` | Site has bot protection - use FlareSolverr |
| `Cloudflare challenge` | Use FlareSolverr or API service |

### Debug Mode

```javascript
const crawler = new Crawler({
  browser: { headless: false }, // See the browser
  logging: { level: 'debug' }   // Verbose logging
});
```

---

## 📄 License

MIT License - feel free to use for personal and commercial projects.

---
