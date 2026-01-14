export class ScrollHandler {
  constructor(page, logger, config = {}) {
    this.page = page;
    this.logger = logger;
    this.config = {
      maxScrolls: config.maxScrolls || 50,
      scrollDelay: config.scrollDelay || 1000,
      scrollStep: config.scrollStep || 500,
      waitForNewContent: config.waitForNewContent || 2000,
      detectEndOfPage: config.detectEndOfPage !== false,
      ...config,
    };
  }

  async scrollToBottom(options = {}) {
    const {
      maxScrolls = this.config.maxScrolls,
      onScroll = null,
      stopCondition = null,
      waitForSelector = null,
    } = options;

    this.logger.info('Starting infinite scroll...');
    let scrollCount = 0;
    let previousHeight = 0;
    let noNewContentCount = 0;
    const maxNoNewContent = 3;

    while (scrollCount < maxScrolls) {
      const currentHeight = await this.page.evaluate(() => document.body.scrollHeight);

      if (this.config.detectEndOfPage && currentHeight === previousHeight) {
        noNewContentCount++;
        this.logger.debug(`No new content detected (${noNewContentCount}/${maxNoNewContent})`);
        
        if (noNewContentCount >= maxNoNewContent) {
          this.logger.info('Reached end of page - no more content loading');
          break;
        }
      } else {
        noNewContentCount = 0;
      }

      previousHeight = currentHeight;

      await this.smoothScroll();
      scrollCount++;

      await this.waitForContent(waitForSelector);

      if (onScroll) {
        const shouldContinue = await onScroll(scrollCount, currentHeight);
        if (shouldContinue === false) {
          this.logger.info('Scroll stopped by callback');
          break;
        }
      }

      if (stopCondition) {
        const shouldStop = await this.page.evaluate(stopCondition);
        if (shouldStop) {
          this.logger.info('Scroll stopped by condition');
          break;
        }
      }

      this.logger.debug(`Scroll ${scrollCount}/${maxScrolls} - Height: ${currentHeight}px`);
    }

    this.logger.success(`Completed scrolling - ${scrollCount} scrolls performed`);
    return scrollCount;
  }

  async smoothScroll() {
    await this.page.evaluate(async (step, delay) => {
      const scrollHeight = document.body.scrollHeight;
      const currentPosition = window.scrollY;
      const targetPosition = Math.min(currentPosition + step, scrollHeight);

      return new Promise((resolve) => {
        window.scrollTo({
          top: targetPosition,
          behavior: 'smooth',
        });
        setTimeout(resolve, delay);
      });
    }, this.config.scrollStep, this.config.scrollDelay);
  }

  async waitForContent(selector = null) {
    if (selector) {
      try {
        await this.page.waitForSelector(selector, {
          timeout: this.config.waitForNewContent,
        });
      } catch (e) {
      }
    } else {
      await this.page.waitForTimeout(this.config.waitForNewContent);
    }
  }

  async scrollToElement(selector) {
    try {
      await this.page.evaluate((sel) => {
        const element = document.querySelector(sel);
        if (element) {
          element.scrollIntoView({ behavior: 'smooth', block: 'center' });
        }
      }, selector);
      await this.page.waitForTimeout(500);
      return true;
    } catch (error) {
      this.logger.warn(`Failed to scroll to element: ${selector}`);
      return false;
    }
  }

  async scrollContainer(containerSelector, options = {}) {
    const {
      maxScrolls = this.config.maxScrolls,
      scrollStep = this.config.scrollStep,
      onScroll = null,
    } = options;

    this.logger.info(`Starting container scroll: ${containerSelector}`);
    let scrollCount = 0;
    let previousScrollTop = -1;

    while (scrollCount < maxScrolls) {
      const result = await this.page.evaluate(
        (selector, step) => {
          const container = document.querySelector(selector);
          if (!container) return { success: false, scrollTop: 0, scrollHeight: 0 };

          const previousTop = container.scrollTop;
          container.scrollTop += step;

          return {
            success: true,
            scrollTop: container.scrollTop,
            scrollHeight: container.scrollHeight,
            clientHeight: container.clientHeight,
          };
        },
        containerSelector,
        scrollStep
      );

      if (!result.success) {
        this.logger.error(`Container not found: ${containerSelector}`);
        break;
      }

      if (result.scrollTop === previousScrollTop) {
        this.logger.info('Reached end of container');
        break;
      }

      previousScrollTop = result.scrollTop;
      scrollCount++;

      await this.page.waitForTimeout(this.config.scrollDelay);

      if (onScroll) {
        await onScroll(scrollCount, result);
      }

      this.logger.debug(
        `Container scroll ${scrollCount}/${maxScrolls} - ` +
        `Position: ${result.scrollTop}/${result.scrollHeight - result.clientHeight}px`
      );
    }

    this.logger.success(`Container scroll completed - ${scrollCount} scrolls`);
    return scrollCount;
  }

  async triggerLazyLoad() {
    this.logger.info('Triggering lazy load...');

    const totalHeight = await this.page.evaluate(() => document.body.scrollHeight);
    const viewportHeight = await this.page.evaluate(() => window.innerHeight);
    const scrollPositions = [];

    for (let pos = 0; pos <= totalHeight; pos += viewportHeight * 0.8) {
      scrollPositions.push(pos);
    }

    for (const pos of scrollPositions) {
      await this.page.evaluate((scrollPos) => {
        window.scrollTo({ top: scrollPos, behavior: 'instant' });
      }, pos);
      await this.page.waitForTimeout(300);
    }

    await this.page.evaluate(() => {
      window.scrollTo({ top: 0, behavior: 'instant' });
    });

    await this.waitForLazyImages();

    this.logger.success('Lazy load trigger completed');
  }

  async waitForLazyImages() {
    await this.page.evaluate(async () => {
      const images = Array.from(document.querySelectorAll('img'));
      await Promise.all(
        images
          .filter((img) => !img.complete)
          .map(
            (img) =>
              new Promise((resolve) => {
                img.onload = resolve;
                img.onerror = resolve;
                setTimeout(resolve, 5000);
              })
          )
      );
    });
  }

  async clickLoadMore(buttonSelector, options = {}) {
    const { maxClicks = 50, waitAfterClick = 2000 } = options;

    this.logger.info(`Clicking load more buttons: ${buttonSelector}`);
    let clickCount = 0;

    while (clickCount < maxClicks) {
      try {
        const button = await this.page.$(buttonSelector);
        if (!button) {
          this.logger.info('Load more button not found');
          break;
        }

        const isVisible = await button.isIntersectingViewport();
        if (!isVisible) {
          await this.scrollToElement(buttonSelector);
        }

        await button.click();
        clickCount++;
        this.logger.debug(`Clicked load more button (${clickCount}/${maxClicks})`);

        await this.page.waitForTimeout(waitAfterClick);
      } catch (error) {
        this.logger.debug('Load more click error:', error.message);
        break;
      }
    }

    this.logger.success(`Load more completed - ${clickCount} clicks`);
    return clickCount;
  }
}

export default ScrollHandler;
