# SETU TB Analyzer

An offline financial review application. All workbook parsing, account suggestions, calculations, charts, management questions and exports run in the browser. There are no AI calls, API keys, cloud services, analytics SDKs or runtime CDN dependencies, and the app itself makes no network calls.

When the app is framed by its product page on setutechnology.com, `frontend/activity.js` tells that page that a step was reached (`sample_loaded`, `template_downloaded`, `periods_imported`, `cash_flow_saved`, `excel_exported`, `pdf_exported`) so the site can count usage. A signal is a name from that fixed list and nothing else: no figures, account names, file names or counts. Opened on its own, the app announces nothing.

## Run without internet

With Node.js 20 or newer installed, run from the repository directory:

```sh
node backend/server.mjs
```

Open **http://127.0.0.1:4173/**. No package installation is needed. The app also caches its bundled assets after its first successful visit over localhost or HTTPS; wait for **Offline ready**. A first visit to an uncached hosted URL still needs connectivity. Browser cache removal removes offline availability. Use the local server for a completely disconnected first launch.

## Source folders

- `frontend/`: all browser UI, financial logic, importers, SVG charts, exports, bundled libraries and offline service worker.
- `backend/`: optional local static server. It accepts GET/HEAD only and has no upload or analysis endpoint.
- `tests/`: regression tests for imports, calculations, reconciliation, reports and cached assets.

The backend is intentionally not needed for financial processing, allowing the frontend to run on GitHub Pages or any static host.

## User workflow

1. Import one or several Excel/CSV workbooks (up to 20 files, 10 MB each). Each client holds up to three periods. Supported automatic layouts include the QuickBooks Online and QuickBooks Desktop trial balance (title rows, a header with a blank first cell, then Debit and Credit), the Xero trial balance (its year-to-date columns are used), separate yearly sheets, year-labeled debit/credit columns (adjacent or separated), and year-labeled signed closing columns. Title rows, repeated headers, total rows and the report footer ("… Accrual Basis") are left out. Three files of one company join as its three periods when the company name is in the title rows. Files are read locally, not uploaded to a server.
2. Entity and explicit currency metadata are detected when present. Currency symbols/number formats are considered; an ambiguous dollar sign alone does not establish USD. Missing or conflicting currencies require review. There is no exchange-rate conversion, and figures are taken in whole currency units, not automatically scaled from thousands.
3. Review suggested account groups. Every import path uses the one ordered rule list in `frontend/accounts.js`, where a specific name stands above the general word inside it ("common stock" above "stock"). An account type or statement column in the file outranks the name. Accounts on the opposite side to their category, such as accumulated depreciation, are marked as contra accounts. Name-based classification is a draft, not a reliable substitute for accounting judgment. Unmapped accounts suppress statement and ratio values. Confirm completeness and inventory adjustments under **Review data**. An unbalanced TB remains visible with reconciliation errors, never silently balanced.
4. Review dates. A closing date in the title rows ("As of December 31, 2025") sets the period end, and a full year is assumed; the import message shows both dates. For a part-year trial balance, correct the start date. Where only a year is provided, the saved fiscal-year start setting is used (January unless changed) and an assumption is recorded. Exact start/end dates can be edited separately for each period; overlapping dates are rejected. Use independent period activity, not cumulative year-to-date TBs. Unrecognized/undated layouts open the manual mapping screen.
5. Review Overview, Drivers & ratios, Income Statement & Balance Sheet, Working capital, Management insights, Management questions, Peer comparison, Review data, and Evidence & checks.
6. Supply cash-flow statement amounts and a source in Review data if available. The three statement tables include Income Statement, Balance Sheet and Cash Flow. Missing cash-flow amounts stay unavailable. The app checks both the cash-flow arithmetic and its closing-cash difference from the TB.
7. Export the Excel or PDF review pack. Both include all loaded clients, three statements, variances/common-size analysis, all 15 ratios and explanations, working capital, EBITDA bridge, management findings/questions, checks, peer comparisons and account-level source TBs. PDFs include revenue and waterfall charts; Excel provides their underlying numeric tables, wrapped text, frozen headings and formatted headers.

The app starts empty. **Analyze three-period sample** explicitly loads synthetic demonstration data, which is labeled illustrative. The downloadable template contains illustrative balances to replace, and currency metadata to update. It imports all three sheets together.

## Calculation conventions and boundaries

- Monetary arithmetic uses integer hundredths; no rounding plug is inserted to force reconciliation. Input must use dot decimals; negative numbers in explicit debit/credit columns are rejected, while signed-net columns preserve their signs. Two-decimal fixed precision is used for all supported currencies.
- Income Statement: revenue plus other income, less mapped COGS, operating expenses, depreciation/amortization, interest expense and income tax. It is not a statutory statement or automated accounting-adjustment engine.
- Balance Sheet: assets = liabilities + mapped equity + net income not yet closed. Debt/equity and ROE use this same closing equity. If the income statement has already been closed out, its mapped nominal balance should be zero. Do not include both period activity and duplicate profit-transfer balances.
- All 15 ratios: revenue growth, gross/EBITDA/net margins, current/quick ratios, debt/equity, interest coverage, ROE, operating cash flow / net income, return on average assets, receivable days (DSO), inventory days (DIO), payable days (DPO) and cash conversion cycle.
- Days use actual period length and closing balances. Revenue substitutes for credit sales, and COGS substitutes for purchases. ROA needs contiguous opening balances. Growth requires comparable period durations. No annualization is applied.
- Common size uses revenue for the Income Statement and total assets for Balance Sheet. Percentage variance needs a prior amount; after a zero or a prior loss it shows unavailable. Costs are shown as deductions, and their percentage is measured against the size of the prior cost. Absolute movements are still reported.
- The EBITDA waterfall reconciles prior EBITDA plus revenue, other income and cost contributions to latest EBITDA. Working-capital balance changes are not represented as measured cash flows.
- Management screening uses disclosed thresholds: 5% of prior revenue for large account movements, 1 percentage point for EBITDA margin, 5 days for cash-cycle components, current ratio below 1, interest cover below 2, losses and non-positive equity. It generates review questions, not invented business causes or assurance.
- Account movement matching aggregates trimmed, case-insensitive names. Renamed accounts appear separately. Source rows, GL codes and worksheet names remain available for review.
- TBs cannot establish AR/AP aging, inventory obsolescence, contractual debt maturities, statutory adjustments, or actual operating/investing/financing cash flows without supporting evidence. There are no fabricated industry benchmarks; import an actual peer TB for comparisons.
- PDF uses standard Latin fonts. Unsupported characters are preserved as explicit Unicode code-point labels, e.g. `[U+...]`; Excel retains the original Unicode text. Excel contains numeric results rather than editable financial calculation formulas.
- Financial data stays in page memory. Refresh/close clears it; export before leaving. Only the default fiscal-year month is remembered locally. The service worker stores application code, not client TBs.

## Tests

```sh
node --test tests/*.test.mjs
```

For a sandbox that blocks worker processes, use:

```sh
node --test --test-isolation=none tests/*.test.mjs
```

See `TESTING.md` for the latest test coverage and manual workflow results. Test outputs are excluded from Git.

## GitHub

Repository: https://github.com/sagar305/TB-analyser

GitHub Actions runs tests on pushes to `main`. Public hosting is **not automatically enabled or deployed**. The workflow includes an optional manual `deploy_pages` input for deployment to an already-enabled GitHub Pages site. Hosting requires the repository owner to enable Pages and deliberately run that deployment; source-code availability on GitHub is not the same as a live website. A Pages deployment serves only `frontend/`; no backend or financial APIs are required.

## Bundled dependencies

SheetJS 0.20.3 (Excel parsing/writing), pdf-lib 1.17.1 (local PDF generation), and JSZip 3.10.1 (Excel formatting). Their distributable code and licence files are in `frontend/vendor/`. These files are bundled, cached and used offline; there is no install step for end users. Developer/CI use of GitHub is separate from client-side TB analysis.
