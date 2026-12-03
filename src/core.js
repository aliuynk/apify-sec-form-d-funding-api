const SEC_HEADERS = {
  'User-Agent': 'FlowVaultResearch/1.0 (ali.uyanik6@gmail.com)',
  Accept: 'application/json, application/xml, text/xml;q=0.9'
};

function sleep(ms) {
  return new Promise((r) => setTimeout(r, ms));
}

function xmlTag(xml, tag) {
  const m = xml.match(new RegExp(`<${tag}>([\\s\\S]*?)<\\/${tag}>`, 'i'));
  return m ? decodeXml(m[1].trim()) : '';
}

function xmlAllBlocks(xml, tag) {
  return [...xml.matchAll(new RegExp(`<${tag}>([\\s\\S]*?)<\\/${tag}>`, 'gi'))].map((m) => m[1]);
}

function decodeXml(str) {
  return str
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'");
}

function toNumOrNull(val) {
  if (!val || /indefinite/i.test(val)) return null;
  const n = Number(String(val).replace(/[^0-9.-]/g, ''));
  return Number.isFinite(n) ? n : null;
}

export function parseFormDXml(xmlText) {
  const issuerBlock = xmlAllBlocks(xmlText, 'primaryIssuer')[0] || xmlText;
  const addrBlock = xmlAllBlocks(issuerBlock, 'issuerAddress')[0] || '';
  const offeringBlock = xmlAllBlocks(xmlText, 'offeringData')[0] || xmlText;
  const amountsBlock = xmlAllBlocks(offeringBlock, 'offeringSalesAmounts')[0] || offeringBlock;
  const incBlock = xmlAllBlocks(issuerBlock, 'yearOfInc')[0] || '';
  const sizeBlock = xmlAllBlocks(offeringBlock, 'issuerSize')[0] || '';

  const executives = xmlAllBlocks(xmlText, 'relatedPersonInfo').map((personXml) => {
    const first = xmlTag(personXml, 'firstName');
    const middle = xmlTag(personXml, 'middleName');
    const last = xmlTag(personXml, 'lastName');
    const roles = xmlAllBlocks(personXml, 'relationship').map(decodeXml);
    return {
      name: [first, middle, last].filter(Boolean).join(' '),
      roles
    };
  }).filter((p) => p.name);

  return {
    companyName: xmlTag(issuerBlock, 'entityName') || null,
    entityType: xmlTag(issuerBlock, 'entityType') || null,
    jurisdiction: xmlTag(issuerBlock, 'jurisdictionOfInc') || null,
    yearOfIncorporation: xmlTag(incBlock, 'value') || null,
    phone: xmlTag(issuerBlock, 'issuerPhoneNumber') || null,
    street: [xmlTag(addrBlock, 'street1'), xmlTag(addrBlock, 'street2')].filter(Boolean).join(', ') || null,
    city: xmlTag(addrBlock, 'city') || null,
    state: xmlTag(addrBlock, 'stateOrCountry') || null,
    zipCode: xmlTag(addrBlock, 'zipCode') || null,
    industryGroup: xmlTag(offeringBlock, 'industryGroupType') || null,
    investmentFundType: xmlTag(offeringBlock, 'investmentFundType') || null,
    revenueRange: xmlTag(sizeBlock, 'revenueRange') || null,
    isEquity: /true/i.test(xmlTag(offeringBlock, 'isEquityType')),
    isDebt: /true/i.test(xmlTag(offeringBlock, 'isDebtType')),
    isPooledInvestmentFund: /true/i.test(xmlTag(offeringBlock, 'isPooledInvestmentFundType')),
    isAmendment: /true/i.test(xmlTag(offeringBlock, 'isAmendment')),
    totalOfferingAmountUsd: toNumOrNull(xmlTag(amountsBlock, 'totalOfferingAmount')),
    totalAmountSoldUsd: toNumOrNull(xmlTag(amountsBlock, 'totalAmountSold')),
    totalRemainingUsd: toNumOrNull(xmlTag(amountsBlock, 'totalRemaining')),
    minimumInvestmentAcceptedUsd: toNumOrNull(xmlTag(offeringBlock, 'minimumInvestmentAccepted')),
    executives
  };
}

export async function fetchFormDFilings(input = {}) {
  const daysBack = Math.min(90, Math.max(1, Number(input.daysBack) || 7));
  const maxResults = Math.min(200, Math.max(1, Number(input.maxResults) || 10));
  const query = (input.query || '').trim();
  const excludePooledFunds = Boolean(input.excludePooledFunds);
  const minAmountSoldUsd = Math.max(0, Number(input.minAmountSoldUsd) || 0);
  const enrichXml = input.enrichXml !== false;

  const endDate = new Date();
  const startDate = new Date(endDate.getTime() - daysBack * 86400 * 1000);
  const startdt = startDate.toISOString().slice(0, 10);
  const enddt = endDate.toISOString().slice(0, 10);

  const pageSize = Math.min(100, Math.max(maxResults * (excludePooledFunds ? 3 : 1), 20));
  const params = new URLSearchParams({
    forms: 'D',
    dateRange: 'custom',
    startdt,
    enddt,
    from: '0',
    size: String(pageSize)
  });
  if (query) params.set('q', query);

  const searchUrl = `https://efts.sec.gov/LATEST/search-index?${params.toString()}`;
  const resp = await fetch(searchUrl, { headers: SEC_HEADERS, signal: AbortSignal.timeout(15000) });
  if (!resp.ok) {
    throw new Error(`SEC EFTS query failed with HTTP ${resp.status}`);
  }
  const data = await resp.json();
  const hits = data?.hits?.hits || [];
  const results = [];

  for (const hit of hits) {
    if (results.length >= maxResults) break;
    const src = hit._source || {};
    const cikRaw = (src.ciks || [])[0] || '';
    const cikNum = cikRaw ? String(Number(cikRaw)) : '';
    const [accNoRaw, docRaw] = String(hit._id || '').split(':');
    const accNo = src.adsh || accNoRaw || '';
    const accNoNoDash = accNo.replace(/-/g, '');
    const docName = docRaw || 'primary_doc.xml';
    const xmlUrl = cikNum && accNoNoDash ? `https://www.sec.gov/Archives/edgar/data/${cikNum}/${accNoNoDash}/${docName}` : null;
    const filingIndexUrl = cikNum && accNoNoDash ? `https://www.sec.gov/Archives/edgar/data/${cikNum}/${accNoNoDash}/${accNo}-index.htm` : null;

    let xmlMeta = {};
    if (enrichXml && xmlUrl) {
      await sleep(160); // Respect SEC EDGAR fair access <= 10 req/s
      try {
        const xr = await fetch(xmlUrl, {
          headers: { 'User-Agent': SEC_HEADERS['User-Agent'] },
          signal: AbortSignal.timeout(12000)
        });
        if (xr.ok) {
          xmlMeta = parseFormDXml(await xr.text());
        }
      } catch {
        // Keep base EFTS metadata on transient XML fetch timeout
      }
    }

    if (excludePooledFunds && xmlMeta.isPooledInvestmentFund) continue;
    const sold = xmlMeta.totalAmountSoldUsd ?? 0;
    if (sold < minAmountSoldUsd) continue;

    const rawDisplay = (src.display_names || [])[0] || '';
    const fallbackName = rawDisplay.replace(/\s*\(CIK\s*\d+\)\s*$/i, '').trim() || null;

    results.push({
      companyName: xmlMeta.companyName || fallbackName,
      cik: cikRaw,
      accessionNumber: accNo,
      formType: src.form || 'D',
      filingDate: src.file_date || null,
      state: xmlMeta.state || (src.biz_states || [])[0] || null,
      city: xmlMeta.city || null,
      street: xmlMeta.street || null,
      zipCode: xmlMeta.zipCode || null,
      phone: xmlMeta.phone || null,
      entityType: xmlMeta.entityType || null,
      jurisdiction: xmlMeta.jurisdiction || (src.inc_states || [])[0] || null,
      yearOfIncorporation: xmlMeta.yearOfIncorporation || null,
      industryGroup: xmlMeta.industryGroup || null,
      investmentFundType: xmlMeta.investmentFundType || null,
      revenueRange: xmlMeta.revenueRange || null,
      isEquity: Boolean(xmlMeta.isEquity),
      isPooledInvestmentFund: Boolean(xmlMeta.isPooledInvestmentFund),
      isAmendment: Boolean(xmlMeta.isAmendment),
      totalOfferingAmountUsd: xmlMeta.totalOfferingAmountUsd ?? null,
      totalAmountSoldUsd: xmlMeta.totalAmountSoldUsd ?? null,
      totalRemainingUsd: xmlMeta.totalRemainingUsd ?? null,
      minimumInvestmentAcceptedUsd: xmlMeta.minimumInvestmentAcceptedUsd ?? null,
      executives: xmlMeta.executives || [],
      xmlUrl,
      filingUrl: filingIndexUrl
    });
  }

  return results;
}
