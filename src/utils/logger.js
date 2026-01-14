const colors = {
  reset: '\x1b[0m',
  bright: '\x1b[1m',
  dim: '\x1b[2m',
  red: '\x1b[31m',
  green: '\x1b[32m',
  yellow: '\x1b[33m',
  blue: '\x1b[34m',
  magenta: '\x1b[35m',
  cyan: '\x1b[36m',
  white: '\x1b[37m',
};

const levels = {
  debug: 0,
  info: 1,
  warn: 2,
  error: 3,
};

class Logger {
  constructor(options = {}) {
    this.level = levels[options.level || 'info'];
    this.colorize = options.colorize !== false;
    this.prefix = options.prefix || '[Crawler]';
  }

  formatTime() {
    return new Date().toISOString();
  }

  colorText(color, text) {
    if (!this.colorize) return text;
    return `${colors[color]}${text}${colors.reset}`;
  }

  debug(...args) {
    if (this.level <= levels.debug) {
      console.log(
        this.colorText('dim', `${this.formatTime()} ${this.prefix} [DEBUG]`),
        ...args
      );
    }
  }

  info(...args) {
    if (this.level <= levels.info) {
      console.log(
        this.colorText('cyan', `${this.formatTime()} ${this.prefix} [INFO]`),
        ...args
      );
    }
  }

  success(...args) {
    if (this.level <= levels.info) {
      console.log(
        this.colorText('green', `${this.formatTime()} ${this.prefix} [SUCCESS]`),
        ...args
      );
    }
  }

  warn(...args) {
    if (this.level <= levels.warn) {
      console.warn(
        this.colorText('yellow', `${this.formatTime()} ${this.prefix} [WARN]`),
        ...args
      );
    }
  }

  error(...args) {
    if (this.level <= levels.error) {
      console.error(
        this.colorText('red', `${this.formatTime()} ${this.prefix} [ERROR]`),
        ...args
      );
    }
  }

  progress(current, total, message = '') {
    const percentage = Math.round((current / total) * 100);
    const bar = '█'.repeat(Math.floor(percentage / 5)) + '░'.repeat(20 - Math.floor(percentage / 5));
    process.stdout.write(
      `\r${this.colorText('magenta', `${this.prefix}`)} [${bar}] ${percentage}% ${message}    `
    );
    if (current === total) console.log();
  }
}

export const createLogger = (options) => new Logger(options);
export default Logger;
