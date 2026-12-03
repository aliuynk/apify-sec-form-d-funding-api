import { Actor } from 'apify';
import { fetchFormDFilings } from './core.js';

await Actor.init();
try {
  const input = (await Actor.getInput()) || {};
  const filings = await fetchFormDFilings(input);
  for (const item of filings) {
    try {
      await Actor.pushData(item, 'funding-lead');
    } catch {
      await Actor.pushData(item);
    }
  }
} finally {
  await Actor.exit();
}
