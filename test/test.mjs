import assert from 'node:assert/strict';
import { fetchFormDFilings, parseFormDXml } from '../src/core.js';

// Unit verify XML parser on Indefinite offering
const sampleXml = `<edgarSubmission><primaryIssuer><entityName>Test AI Inc</entityName><entityType>Corporation</entityType><jurisdictionOfInc>DELAWARE</jurisdictionOfInc><issuerAddress><city>Austin</city><stateOrCountry>TX</stateOrCountry><zipCode>78701</zipCode></issuerAddress><issuerPhoneNumber>5125550100</issuerPhoneNumber></primaryIssuer><relatedPersonsList><relatedPersonInfo><relatedPersonName><firstName>Ada</firstName><lastName>Lovelace</lastName></relatedPersonName><relatedPersonRelationshipList><relationship>Executive Officer</relationship></relatedPersonRelationshipList></relatedPersonInfo></relatedPersonsList><offeringData><industryGroup><industryGroupType>Other Technology</industryGroupType></industryGroup><typesOfSecuritiesOffered><isEquityType>true</isEquityType></typesOfSecuritiesOffered><minimumInvestmentAccepted>50000</minimumInvestmentAccepted><offeringSalesAmounts><totalOfferingAmount>Indefinite</totalOfferingAmount><totalAmountSold>1250000</totalAmountSold><totalRemaining>Indefinite</totalRemaining></offeringSalesAmounts></offeringData></edgarSubmission>`;
const parsed = parseFormDXml(sampleXml);
assert.equal(parsed.companyName, 'Test AI Inc');
assert.equal(parsed.totalOfferingAmountUsd, null);
assert.equal(parsed.totalAmountSoldUsd, 1250000);
assert.equal(parsed.executives[0].name, 'Ada Lovelace');

// Live SEC EDGAR test (3 filings)
const live = await fetchFormDFilings({ daysBack: 10, maxResults: 3, enrichXml: true });
assert.ok(live.length > 0, 'Expected > 0 live SEC Form D filings');
assert.ok(live[0].companyName, 'Expected parsed companyName');
assert.ok(live[0].accessionNumber, 'Expected accessionNumber');
console.log('PASS sec-form-d-funding-api', {
  count: live.length,
  sample: {
    companyName: live[0].companyName,
    filingDate: live[0].filingDate,
    industryGroup: live[0].industryGroup,
    totalAmountSoldUsd: live[0].totalAmountSoldUsd,
    executivesCount: live[0].executives.length
  }
});
