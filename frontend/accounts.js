// One ordered list of account-name rules, used by every import path.
//
// The first rule that matches wins, so a specific name must stand above the
// general word inside it: "common stock" before "stock", "prepaid" before
// "expense", "notes payable" before "payable". Groups are suggestions; the
// user reviews them before any figure is relied on.
//
// This module has no network or storage access and imports nothing.
export const groups={
 'Cash':'Assets','Accounts receivable':'Assets','Inventory':'Assets','Prepayments':'Assets','Other current assets':'Assets','Non-current assets':'Assets',
 'Accounts payable':'Liabilities','Short-term debt':'Liabilities','Other current liabilities':'Liabilities','Long-term debt':'Liabilities','Other non-current liabilities':'Liabilities',
 'Equity':'Equity','Revenue':'Income','Other income':'Income','Cost of sales':'Expenses','Operating expenses':'Expenses','Depreciation & amortization':'Expenses','Interest expense':'Expenses','Tax expense':'Expenses','Unmapped':'Unclassified'
};
// Names used in templates and workbooks saved before the US wording.
const formerNames={'cash & bank':'Cash','receivables':'Accounts receivable','trade receivables':'Accounts receivable','trade payables':'Accounts payable','depreciation & amortisation':'Depreciation & amortization'};
/** The group a "Ratio group" cell names, in the current or a former spelling. */
export function groupNamed(text){
 const key=String(text??'').trim().toLowerCase();
 return Object.keys(groups).find(g=>g.toLowerCase()===key)||formerNames[key]||null;
}

// A rule may name the side the balance must be on. "Security deposits" is money
// paid out on the debit side and money held for a tenant on the credit side.
const DEBIT='debit',CREDIT='credit';
const rules=[
 // Contra and deferred balances whose names contain an income or expense word.
 [/original cost|\bat cost\b|accumulated (depreciation|amorti)|accum\.? ?(depr|amort)|allowance for depreciation/,'Non-current assets'],
 [/deferred tax asset/,'Non-current assets'],
 [/deferred.*tax.*(expense|benefit)/,'Tax expense'],
 [/deferred.*tax/,'Other non-current liabilities'],
 [/allowance.*(doubtful|bad|claim|uncollect|credit loss)|reserve for (bad|doubtful)/,'Accounts receivable'],
 [/(customer|client|tenant)s?'?s? (deposit|prepay|advance|credit balance)|unearned|deferred.*(revenue|income|rent)|gift (card|certificate)/,'Other current liabilities'],
 [/prepaid|prepayment/,'Prepayments'],
 [/restricted|escrow|refundable.*deposit/,'Non-current assets'],
 [/security deposits?/,'Non-current assets',DEBIT],
 [/security deposits?/,'Other current liabilities'],
 [/net (income|profit|loss|earnings)\b/,'Unmapped'],

 // Equity, before "stock", "capital" and "expense".
 [/(common|preferred|preference|capital|treasury) (stock|shares)|share capital|paid.?in (capital|surplus)|retained earnings|accumulated (deficit|other comprehensive)|opening balance equity/,'Equity'],
 [/(owner|partner|member|shareholder|stockholder|proprietor|founder)s?'?s? (contributed )?(capital|equity|draw|distribution|contribution|investment|pay\b|personal)|drawings?\b|^(owner )?draws?$|^distributions?$|^dividends?( (paid|declared|disbursed))?$/,'Equity'],

 // Money owed, before the income or expense word in the name.
 [/(tax|dept|department|board|agency|commission|wage|salar|payroll|interest|dividend|credit card|tip|benefit|pension|bonus|vacation|gst|vat|401).*payable|unredeemed/,'Other current liabilities'],

 // Income and direct costs whose names contain another group's word.
 [/purchase (discount|return)|^purchases?\b|opening stock/,'Unmapped'],
 [/cost of (goods|sales|revenue|labou?r|services?|products?|materials?|operations)|\bcogs\b|[- ]cos$|raw material|direct (labou?r|materials?|costs?|expenses?)|factory overhead|power and fuel|scrap and wastage|freight.?in(ward)?\b|supplies consumed|lab outsourcing|cloud infrastructure cost|inventory (shrinkage|adjustment|write)/,'Cost of sales'],
 [/interest.*(income|earned|received)|bad debts? recover|(dividend|investment|other|misc\w*|grant|late fee|finance charge) (income|revenue)|other misc\w* income|gain (on|from|\(|or)|discounts? (received|earned)|cash.?back/,'Other income'],
 [/unapplied cash payment|billable expense income|contractual adjustment|discounts? given|refunds?.{1,5}allowances?|(sales|customer).*(return|refund|discount|allowance|credits)|fees? (billed|earned)|gross receipts|cash sales/,'Revenue'],

 // Expenses whose names contain a balance sheet word.
 [/(bank|card|merchant|paypal|payment|quickbooks|wire|atm|loan) (service )?(fees?|charges?|processing)|service charges?|processing fees?|cash (over|short)|loss (on|from)|bad debts?|write.?offs?|impairment/,'Operating expenses'],
 [/(equipment|vehicle|truck|auto(mobile)?|machine(ry)?|building|furniture|computer|land|software)s? .*(rent|repair|maintenance|expense|fuel|insurance|suppl|subscription|upkeep)/,'Operating expenses'],
 [/sales (and|salar|commission|expense|staff|team|travel|promotion|wages)|commissions? (expense|paid|and)|property management fees|tax (prep|consult|advis|return|filing)/,'Operating expenses'],

 // Debt. A name that does not say "current" is treated as long-term.
 [/interest.*(expense|paid|cost)|(loan|mortgage) interest|interest on|finance (cost|charge)s?/,'Interest expense'],
 [/(loans?|advances?) to |due from|(notes?|loans?|interest|tax|vat|gst|employee|other) receivable|employee.*(advance|loan)|input tax/,'Other current assets'],
 [/(note|loan|mortgage|debt|lease|borrowing).*(current|short.term)|current (portion|maturit)|short.term.*(loan|debt|note|borrow)|lines? of credit|credit line|overdraft|working capital loan|bank borrowing/,'Short-term debt'],
 [/\bloans?\b|notes? payable|mortgages?\b|long.term debt|bonds? payable|lease (liabilit|obligation)|(capital|finance) lease|\b(ppp|sba|eidl)\b|due to (owner|partner|member|shareholder|stockholder|officer|related|parent)/,'Long-term debt'],

 [/depreciation|amorti[sz]ation|depletion/,'Non-current assets',CREDIT],
 [/depreciation|amorti[sz]ation|depletion/,'Depreciation & amortization'],

 // Taxes. Income tax sits below EBIT; the rest are running costs or money held.
 [/(payroll|sales|property|franchise|use|excise|unemployment|withholding|service) tax|taxes and licen|licen[cs]es? and tax|94[0145]\b|\bfica\b|\bfuta\b|\bsuta\b|withholding|\btaxes\b(?!.*income)|\bvat\b|output (gst|tax)/,'Other current liabilities',CREDIT],
 [/(payroll|sales|property|franchise|use|excise|unemployment|service) tax|taxes and licen|licen[cs]es? and tax|\bfica\b|\bfuta\b|\bsuta\b/,'Operating expenses'],
 [/income tax|provision for.*tax|(federal|state|corporat\w+|current) tax/,'Other current liabilities',CREDIT],
 [/income tax|provision for.*tax|(federal|state|corporat\w+|current) tax|tax expense/,'Tax expense'],

 // Other liabilities.
 [/unbilled|accrued (revenue|income)/,'Accounts receivable'],
 [/accrued|accrual|payroll liabilit|due to\b/,'Other current liabilities'],
 [/(long.term|non.?current) liabilit/,'Other non-current liabilities'],
 [/liabilit/,'Other current liabilities'],
 [/payables?\b|\ba\/p\b|creditors?\b/,'Accounts payable'],
 [/credit cards?\b|master ?card|\bvisa\b|american express|\bamex\b/,'Other current liabilities'],

 // Assets.
 [/receivables?\b|\ba\/r\b|debtors?\b/,'Accounts receivable'],
 [/expenses?\b/,'Operating expenses'],
 [/construction in (progress|process)|capitali[sz]ed|capital improvements|leasehold|goodwill|intangible|patents?\b|trademarks?\b|right.of.use|\brou\b|organi[sz]ation(al)? costs/,'Non-current assets'],
 [/inventor|\bstock\b|work in pro(gress|cess)|\bwip\b|finished goods|stores and spares|medical consumables|merchandise/,'Inventory'],
 [/furniture|fixtures|machinery|equipment|vehicles?\b|trucks?\b|buildings?\b|^land\b|property and plant|fixed assets?|long.term investment|non.?current assets?|\bplant\b/,'Non-current assets'],
 [/marketable securities|short.term investment|certificates? of deposit|other current assets?|uncategori[sz]ed asset|supplies on hand|^deposits?\b/,'Other current assets'],
 [/investments?\b|\bassets?\b/,'Non-current assets'],
 [/accounting|professional|legal|suppl(y|ies)\b/,'Operating expenses'],
 [/\bsales\b|revenue|turnover/,'Revenue'],
 [/\bcash\b|checking|\bsavings\b|money market|undeposited|payments? to deposit|\bbank\b|\bbanks\b|paypal|venmo/,'Cash'],
 [/\bcapital\b|equity|\breserves?\b|surplus|net assets|fund balance/,'Equity'],

 // What is left is income or a running cost.
 [/\bincome\b/,'Revenue'],
 [/\b(services?|fees?|commissions?|royalt(y|ies)|rent|rentals?)\b/,'Revenue',CREDIT],
 [/expenses?\b|costs?\b|\bfees?\b|charges?\b|advertis|marketing|promotion|salar|wages?\b|payroll|compensation|commission|benefits|\brent\b|rentals?\b|\blease\b|utilit|electric|\bgas\b|water|telephone|\bphones?\b|internet|communication|insurance|office|software|subscription|dues\b|licen[cs]e|permits?\b|consult|contractor|contract labou?r|outside services?|travel|meals|entertainment|lodging|airfare|parking|automobile|\bauto\b|fuel|mileage|repairs?\b|maintenance|cleaning|janitor|laundry|waste|pest control|postage|shipping|freight|delivery|courier|printing|stationery|training|education|recruit|uniform|charit|donation|penalt|\btaxes\b|overhead|storage|moving|research|job materials|small tools|discount allowed|hosting|conference|medical|general and admin/,'Operating expenses']
];

/** An account name without its number, in the plain form the rules expect. */
function plain(name){
 return String(name??'').toLowerCase().replace(/[‘’]/g,"'").replace(/&/g,' and ').replace(/^\s*\d[\d.-]*\s*[·•:-]?\s+/,'').replace(/\s+/g,' ').trim();
}
export function sideOf(row){const net=(row.debit||0)-(row.credit||0);return net>0?DEBIT:net<0?CREDIT:'';}

/**
 * The suggested ratio group for an account.
 *
 * `category` and `statement` limit the answer when the workbook states them.
 * A stated category always gets a group of that category, or Unmapped.
 */
export function suggest(name,{category='',statement='',side=''}={}){
 const n=plain(name),known=category&&category!=='Unclassified'?category:'';
 const allowed=known?[known]:statement==='bs'?['Assets','Liabilities','Equity']:statement==='pl'?['Income','Expenses']:null;
 if(known==='Income')side=CREDIT;
 // Purchases need stock adjustments before they can be treated as cost of sales.
 if(known==='Expenses'&&/purchase|(opening|closing) stock/.test(n))return 'Unmapped';
 for(const [pattern,group,only] of rules){
  if(only&&only!==side)continue;
  if(group!=='Unmapped'&&allowed&&!allowed.includes(groups[group]))continue;
  if(pattern.test(n))return group;
 }
 return {Equity:'Equity',Income:'Other income',Expenses:'Operating expenses'}[known]||'Unmapped';
}

/** The statement a workbook column names: 'bs', 'pl' or ''. */
export function statementKind(text){
 return /balance\s*sheet|^bs$/i.test(text)?'bs':/^pl$|p\s*&\s*l|profit|income statement/i.test(text)?'pl':'';
}

// Xero's "Account Type" column and the "Account class" of a general workbook.
// These state the group or category outright, so they outrank the name.
const typeGroups={bank:'Cash',inventory:'Inventory',prepayment:'Prepayments','fixed asset':'Non-current assets','non-current asset':'Non-current assets','direct costs':'Cost of sales','cost of goods sold':'Cost of sales',depreciation:'Depreciation & amortization','other income':'Other income',revenue:'Revenue',sales:'Revenue'};
const typeCategories={asset:'Assets','contra asset':'Assets','current asset':'Assets','other current asset':'Assets','other asset':'Assets','accounts receivable':'Assets',liability:'Liabilities','current liability':'Liabilities','non-current liability':'Liabilities','accounts payable':'Liabilities','credit card':'Liabilities','other current liability':'Liabilities','long term liability':'Liabilities',equity:'Equity',distribution:'Equity',income:'Income',expense:'Expenses',overhead:'Expenses','other expense':'Expenses'};
const typeDefaults={'current asset':'Other current assets','other current asset':'Other current assets','other asset':'Non-current assets','accounts receivable':'Accounts receivable','current liability':'Other current liabilities','other current liability':'Other current liabilities','credit card':'Other current liabilities','non-current liability':'Other non-current liabilities','long term liability':'Other non-current liabilities','accounts payable':'Accounts payable',income:'Revenue'};
export function classifyAccount(name,statement='',accountType='',side=''){
 const type=accountType.trim().toLowerCase();
 const byName=suggest(name,{category:typeCategories[type],statement:statementKind(statement),side});
 if(typeGroups[type]){
  // "Revenue" also covers a refund or interest line; keep the name's answer when it agrees on the category.
  const named=suggest(name,{category:groups[typeGroups[type]],side});
  return groups[typeGroups[type]]==='Income'&&named==='Other income'&&/interest|gain|dividend/i.test(name)?named:typeGroups[type];
 }
 if(typeDefaults[type]&&(byName==='Unmapped'||byName==='Other income'))return typeDefaults[type];
 return byName;
}

/** A balance that belongs on the opposite side to its category. */
export function isContra(row){
 const n=plain(row.name);
 if(row.category==='Assets')return /accumulated|accum\.?|depreciation|amorti[sz]ation|allowance/.test(n);
 if(row.category==='Equity')return /draw|distribution|dividend|treasury|deficit|(owner|partner|member)s?'?s? (pay|personal)/.test(n);
 if(row.category==='Income')return /returns?\b|refund|discount|allowance|contractual adjustment/.test(n);
 if(row.category==='Expenses')return /purchase (discount|return)|discounts? earned/.test(n);
 return false;
}

/** The row that holds the column totals. QuickBooks Desktop prints the word one column left of the names. */
export function isTotalRow(cells,nameColumn){
 const total=/^(grand\s+)?total(s)?\s*:?$/i,name=String(cells[nameColumn]??'').trim();
 return total.test(name||cells.map(v=>String(v??'').trim()).find(Boolean)||'');
}

/** The line QuickBooks prints under a report: run date, time and basis. */
export function isReportFooter(name){
 return /\b(accrual|cash) basis\b/i.test(name)||/^(mon|tues|wednes|thurs|fri|satur|sun)day,? .*\d/i.test(name)||/\bGMT\s?[+-]\d/.test(name);
}
