// Public values only. Leave both empty to keep the mailto fallback.
export const workerOrigin: string = 'https://portfolio-contact.signal-portfolio.workers.dev';
export const siteKey: string = '0x4AAAAAAHM_xEyTG_dYEgxV';
export const enabled = Boolean(siteKey && /^https:\/\/portfolio-contact\.[a-z0-9-]+\.workers\.dev$/.test(workerOrigin));
