import fs from 'fs/promises';
import path from 'path';
import { createObjectCsvWriter } from 'csv-writer';

export class DataExporter {
  constructor(options = {}) {
    this.outputDir = options.outputDir || './output';
    this.includeTimestamp = options.includeTimestamp !== false;
  }

  async ensureOutputDir() {
    await fs.mkdir(this.outputDir, { recursive: true });
  }

  generateFilename(baseName, extension) {
    let filename = baseName;
    if (this.includeTimestamp) {
      const timestamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);
      filename = `${baseName}_${timestamp}`;
    }
    return path.join(this.outputDir, `${filename}.${extension}`);
  }

  async toJson(data, filename = 'data') {
    await this.ensureOutputDir();
    const filepath = this.generateFilename(filename, 'json');
    
    const output = {
      meta: {
        exportedAt: new Date().toISOString(),
        totalRecords: Array.isArray(data) ? data.length : 1,
      },
      data,
    };

    await fs.writeFile(filepath, JSON.stringify(output, null, 2));
    return filepath;
  }

  async toCsv(data, filename = 'data', options = {}) {
    await this.ensureOutputDir();
    const filepath = this.generateFilename(filename, 'csv');

    if (!Array.isArray(data) || data.length === 0) {
      throw new Error('Data must be a non-empty array for CSV export');
    }

    const headers = options.headers || this.inferHeaders(data);

    const csvWriter = createObjectCsvWriter({
      path: filepath,
      header: headers.map((h) => ({ id: h, title: h })),
    });

    const flatData = data.map((item) => this.flattenObject(item));

    await csvWriter.writeRecords(flatData);
    return filepath;
  }

  async toBoth(data, filename = 'data') {
    const jsonPath = await this.toJson(data, filename);
    const csvPath = await this.toCsv(data, filename);
    return { json: jsonPath, csv: csvPath };
  }

  inferHeaders(data) {
    const headerSet = new Set();
    for (const item of data) {
      const flat = this.flattenObject(item);
      Object.keys(flat).forEach((key) => headerSet.add(key));
    }
    return Array.from(headerSet);
  }

  flattenObject(obj, prefix = '') {
    const result = {};

    for (const [key, value] of Object.entries(obj)) {
      const newKey = prefix ? `${prefix}_${key}` : key;

      if (value === null || value === undefined) {
        result[newKey] = '';
      } else if (Array.isArray(value)) {
        result[newKey] = value.join('; ');
      } else if (typeof value === 'object') {
        Object.assign(result, this.flattenObject(value, newKey));
      } else {
        result[newKey] = value;
      }
    }

    return result;
  }

  async appendToJson(data, filepath) {
    try {
      const existing = JSON.parse(await fs.readFile(filepath, 'utf-8'));
      if (Array.isArray(existing.data)) {
        existing.data.push(...(Array.isArray(data) ? data : [data]));
        existing.meta.totalRecords = existing.data.length;
        existing.meta.lastUpdated = new Date().toISOString();
      }
      await fs.writeFile(filepath, JSON.stringify(existing, null, 2));
    } catch (error) {
      await this.toJson(data, path.basename(filepath, '.json'));
    }
  }

  async streamToJson(filename = 'data') {
    await this.ensureOutputDir();
    const filepath = this.generateFilename(filename, 'json');
    
    let isFirst = true;
    const handle = await fs.open(filepath, 'w');
    await handle.write('{"data":[');

    return {
      write: async (item) => {
        const prefix = isFirst ? '' : ',';
        await handle.write(prefix + JSON.stringify(item));
        isFirst = false;
      },
      close: async () => {
        await handle.write(']}');
        await handle.close();
        return filepath;
      },
    };
  }
}

export default DataExporter;
