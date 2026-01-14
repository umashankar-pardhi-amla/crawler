export class FlareSolverr {
  constructor(options = {}) {
    this.baseUrl = options.url || 'http://localhost:8191/v1';
    this.maxTimeout = options.maxTimeout || 60000;
  }

  async request(url, options = {}) {
    const payload = {
      cmd: 'request.get',
      url: url,
      maxTimeout: options.maxTimeout || this.maxTimeout,
      ...options,
    };

    try {
      const response = await fetch(this.baseUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });

      const data = await response.json();

      if (data.status === 'ok') {
        return {
          success: true,
          html: data.solution.response,
          cookies: data.solution.cookies,
          userAgent: data.solution.userAgent,
          url: data.solution.url,
        };
      } else {
        return {
          success: false,
          error: data.message || 'Unknown error',
        };
      }
    } catch (error) {
      return {
        success: false,
        error: `FlareSolverr connection failed: ${error.message}. Is FlareSolverr running?`,
      };
    }
  }

  async isAvailable() {
    try {
      const response = await fetch(this.baseUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ cmd: 'sessions.list' }),
      });
      return response.ok;
    } catch {
      return false;
    }
  }
}

export default FlareSolverr;
