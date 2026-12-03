# SEC EDGAR Form D Startup Funding & Executive Leads API

Real-time structured JSON stream of newly filed **SEC Form D** private placements (`Reg D` fundraising announcements) directly from **SEC EDGAR EFTS + XML**, with **zero residential proxies required**.

## Key Features for B2B Sales & AI Agents
- **Official Real-Time Data:** Queries live `efts.sec.gov` and parses `primary_doc.xml` safely within SEC rate limits.
- **Operating Startup Filter:** Toggle `excludePooledFunds: true` to strip out Venture Capital / Hedge Fund LPs and isolate operating startups (AI, SaaS, Biotech, Hardware).
- **Executive & Contact Signals:** Extracts `executives` (Executive Officers & Directors from `relatedPersonsList`), company address, incorporation state/year, and `phone`.
- **Exact Dollar Amounts:** Captures `totalOfferingAmountUsd`, `totalAmountSoldUsd`, `totalRemainingUsd`, and `minimumInvestmentAcceptedUsd`.

## Example Input
```json
{
  "daysBack": 7,
  "maxResults": 25,
  "query": "AI",
  "excludePooledFunds": true,
  "minAmountSoldUsd": 100000,
  "enrichXml": true
}
```

## Example Output Item
```json
{
  "companyName": "Acme Robotics Inc.",
  "cik": "0002168289",
  "formType": "D",
  "filingDate": "2026-12-03",
  "state": "CA",
  "city": "San Francisco",
  "phone": "4155550199",
  "industryGroup": "Other Technology",
  "isEquity": true,
  "isPooledInvestmentFund": false,
  "totalOfferingAmountUsd": 5000000,
  "totalAmountSoldUsd": 2250000,
  "executives": [
    { "name": "Jane Founder", "roles": ["Executive Officer", "Director"] }
  ],
  "filingUrl": "https://www.sec.gov/Archives/edgar/data/2168289/..."
}
```

## Pricing (Pay Per Event)
- **`funding-lead`**: `$0.004` per structured Form D filing returned (`$4.00` per `1,000` leads).
