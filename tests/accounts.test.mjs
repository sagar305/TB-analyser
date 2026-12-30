import test from 'node:test';
import assert from 'node:assert/strict';
import {suggest,classifyAccount,groupNamed,groups,isContra,isReportFooter} from '../frontend/accounts.js';
import {classify,analyse} from '../frontend/engine.js';
import {suggestGroup} from '../frontend/comparison.js';
import {suggestFromStatement} from '../frontend/importer.js';

// dr: usual debit balance, cr: usual credit balance.
const accounts={
 'Cash':{dr:['Checking','1000 Checking','10100 · Checking','Business Checking (1234)','Savings','Money Market','Petty Cash','Cash on hand','Undeposited Funds','Payments to deposit','Bank current account','Operating bank','PayPal']},
 'Accounts receivable':{dr:['Accounts Receivable (A/R)','Accounts receivable','A/R','Trade receivables','Sundry debtors','Unbilled revenue'],cr:['Allowance for Doubtful Accounts','Allowance for bad debts']},
 'Inventory':{dr:['Inventory Asset','Inventory','Work in progress','Finished goods','Merchandise inventory','Closing stock','Stores and spares','Development WIP']},
 'Prepayments':{dr:['Prepaid Expenses','Prepaid insurance','Prepaid rent','Prepayments']},
 'Other current assets':{dr:['Loans to officers','Notes receivable','Employee Cash Advances','Due from affiliate','Short-term investments','Uncategorized Asset','GST receivable','Interest receivable']},
 'Non-current assets':{dr:['Furniture and Fixtures','Machinery & Equipment','Office equipment','Vehicles','Truck:Original Cost','Buildings','Land','Leasehold Improvements','Goodwill','Construction in progress','Security deposits','Plant & equipment','Plant and machinery','Capitalised development costs','Restricted cash','Property, plant and equipment','Right-of-use asset','Deferred tax asset','Other long-term assets'],cr:['Accumulated Depreciation','Accumulated Depreciation - Vehicles','Accum. Depreciation','Accumulated amortization','Truck:Depreciation']},
 'Accounts payable':{cr:['Accounts Payable (A/P)','Accounts payable','A/P','Trade payables','Sundry creditors']},
 'Short-term debt':{cr:['Line of Credit','Current portion of long-term debt','Notes payable - current','Bank overdraft','Short-term loan','Working capital loan','Bank borrowing','Lease liability, current']},
 'Other current liabilities':{cr:['Sales Tax Payable','Arizona Dept. of Revenue Payable','Board of Equalization Payable','Payroll Liabilities','Payroll Liabilities:Federal Taxes (941/944)','Accrued Expenses','Accrued liabilities','Deferred Revenue','Unearned revenue','Customer deposits','Customer Prepayments','Credit Card Payable','Mastercard','Visa','Wages payable','Income tax payable','Interest payable','Dividends payable','Gift certificates outstanding','Unredeemed gift cards','Tenant security deposits','GST payable','Provision for taxation','Deferred rent','Duties & Taxes','Income taxes payable','VAT','Capital One Visa','Chase Credit Card','Other current liabilities']},
 'Long-term debt':{cr:['Notes Payable','Loan Payable','Long-term debt','Mortgage payable','SBA Loan','PPP Loan','Shareholder loan','Loan from shareholder','Note payable - Ford Credit','Loans from officers','Due to shareholder','Equipment loan','Truck loan','Term loan','Lease liability','Bonds payable']},
 'Other non-current liabilities':{cr:['Deferred tax liability','Other long-term liabilities']},
 'Equity':{cr:['Common Stock','Preferred stock','Additional paid-in capital','Paid-in capital or surplus','Retained Earnings','Opening Balance Equity','Owner\'s Equity','Owner’s investment','Partner capital','Share capital','Members capital','Capital','Reserves','Capital stock'],dr:['Treasury Stock','Owner\'s Draw','Owner draws','Drawings','Shareholder distributions','Partner distributions','Owner\'s Pay & Personal Expenses','Dividends paid','Accumulated deficit']},
 'Revenue':{cr:['Sales','Sales of Product Income','Service Income','Services','Design income','Consulting income','Fees Billed','Gross receipts','Unapplied Cash Payment Income','Billable Expense Income','Uncategorized Income','Landscaping Services:Job Materials:Plants and Soil','Pest Control Services','Food sales','Subscription revenue','Rental income','Export sales','Cash sales','Shipping income','Markup income'],dr:['Discounts given','Refunds-Allowances','Sales returns and allowances','Sales discounts','Contractual adjustments']},
 'Other income':{cr:['Interest Income','Interest Earned','Dividend income','Other Income','Other Miscellaneous Income','Gain on sale of asset','Investment income','Interest received','Bad debts recovered','Discount received','Late fee income']},
 'Cost of sales':{dr:['Cost of Goods Sold','COGS','Cost of sales','Cost of labor - COS','Supplies & Materials - COGS','Subcontractors - COS','Equipment rental - COS','Cost of revenue','Freight in','Direct labor','Inventory Shrinkage','Job Expenses:Cost of Labor:Installation','Raw material consumed']},
 'Operating expenses':{dr:['Utilities','Utilities:Gas and Electric','Advertising & Marketing','Automobile:Fuel','Bank Charges & Fees','Bank service charges','Merchant account fees','QuickBooks Payments Fees','Commissions & fees','Contractors','Dues & subscriptions','Equipment Rental','Equipment repairs','Insurance','Legal & Professional Fees','Legal & Professional Services','Accounting fees','Maintenance and Repair','Meals and Entertainment','Office Expenses','Office Supplies & Software','Outside Services','Payroll Expenses','Payroll Expenses:Taxes','Payroll tax expense','Payroll taxes','Property taxes','Taxes & Licenses','Rent or Lease','Rent & Lease','Rent','Rent expense','Repairs & Maintenance','Building repairs','Salaries & Wages','Officer compensation','Stationery & Printing','Shipping and delivery expense','Supplies','Telephone','Travel','Uniforms','Uncategorized Expense','Unapplied Cash Bill Payment Expense','Bad debt expense','Loss on disposal of assets','Charitable contributions','Employee benefits','Credit card processing','Sales commissions','Tax preparation fees','Vehicle expenses','Freight outward','Property management fees','Professional fees','Cleaning and laundry','Licenses and permits','Bank charges','Merchant fees','Building maintenance','Meals (50%)','Web hosting','Contract labor','Discount allowed','Electricity']},
 'Depreciation & amortization':{dr:['Depreciation','Depreciation Expense','Amortization expense','Amortisation']},
 'Interest expense':{dr:['Interest expense','Interest Paid','Loan interest','Mortgage interest','Finance costs']},
 'Tax expense':{dr:['Income tax expense','Income taxes','Federal income tax','Provision for income taxes','State tax']},
 'Unmapped':{dr:['Ask My Accountant','Purchases','Mystery ledger','Suspense'],cr:['Net income']}
};
const cases=Object.entries(accounts).flatMap(([group,{dr=[],cr=[]}])=>[...dr.map(n=>[n,'debit',group]),...cr.map(n=>[n,'credit',group])]);

test('common US, UK and Indian account names get the group a preparer would choose',()=>{
 const wrong=cases.map(([name,side,group])=>[name,side,group,suggest(name,{side})]).filter(([,,want,got])=>want!==got);
 assert.deepEqual(wrong,[]);
});
test('manual mapping gives the same group as the automatic import',()=>{
 for(const [name,side,group] of cases.filter(([n])=>n!=='Purchases')){
  const row={name,debit:side==='debit'?100:0,credit:side==='credit'?100:0};
  row.category=classify(name,row);
  assert.equal(row.category,groups[group],name);
  assert.equal(suggestGroup(row),classifyAccount(name,'','',side),name);
 }
 assert.equal(classify('Purchases'),'Expenses');
});
test('the six accounts that a US trial balance got wrong',()=>{
 for(const [name,side,group,category] of [['Common Stock','credit','Equity','Equity'],['Accumulated Depreciation','credit','Non-current assets','Assets'],['Prepaid Expenses','debit','Prepayments','Assets'],['Notes Payable','credit','Long-term debt','Liabilities'],['Checking','debit','Cash','Assets'],['Utilities','debit','Operating expenses','Expenses']]){
  assert.equal(suggest(name,{side}),group);assert.equal(classify(name),category);assert.equal(suggest(name),group,name+' without a balance');
 }
});
test('a stated category or statement always wins over the name',()=>{
 for(const [name] of cases)for(const category of ['Assets','Liabilities','Equity','Income','Expenses'])assert.ok(['Unmapped',category].includes(suggest(name,{category})==='Unmapped'?'Unmapped':groups[suggest(name,{category})]),`${name} as ${category}`);
 assert.equal(suggest('Accumulated depreciation',{category:'Expenses'}),'Depreciation & amortization');
 assert.equal(suggestFromStatement({name:'Insurance',category:'Unclassified'},'Balance Sheet'),'Unmapped');
 assert.equal(suggestFromStatement({name:'Prepaid insurance',category:'Unclassified'},'P&L'),'Operating expenses');
});
test('account types from an export set the group when the name does not',()=>{
 for(const [name,type,group] of [['Harbor National 0042','Bank','Cash'],['Blue van','Fixed Asset','Non-current assets'],['Accumulated Depreciation','Fixed Asset','Non-current assets'],['Installers','Direct Costs','Cost of sales'],['Snow plowing','Revenue','Revenue'],['Interest Income','Revenue','Other income'],['Acme','Current Liability','Other current liabilities'],['Notes Payable','Non-current Liability','Long-term debt'],['Team lunches','Expense','Operating expenses'],['Prepaid Expenses','Current Asset','Prepayments'],['Food sales','Revenue','Revenue']])assert.equal(classifyAccount(name,'',type),group,name);
});
test('former group names in saved templates are still read',()=>{
 for(const [old,now] of [['Cash & bank','Cash'],['Receivables','Accounts receivable'],['Trade payables','Accounts payable'],['Depreciation & amortisation','Depreciation & amortization'],['equity','Equity']])assert.equal(groupNamed(old),now);
 assert.equal(groupNamed('Something else'),null);
});
test('contra accounts are expected on the other side and are not flagged',()=>{
 const row=(name,debit,credit,category)=>({name,debit,credit,category});
 assert.ok(isContra(row('Accumulated Depreciation',0,10,'Assets')));assert.ok(!isContra(row('Checking',10,0,'Assets')));
 assert.deepEqual(analyse([row('Accumulated Depreciation',0,10,'Assets'),row('Treasury stock',10,0,'Equity'),row('Sales returns',5,0,'Income')]).issues,[]);
 assert.equal(analyse([row('Accumulated Depreciation',10,0,'Assets')]).issues.length,1);
 assert.equal(analyse([row('Checking',0,10,'Assets')]).issues.length,1);
});
test('report footers are told apart from accounts',()=>{
 for(const t of ['Monday, January 5, 2026 10:12 AM GMT-5 - Accrual Basis','Accrual Basis  Monday, January 05, 2026 10:12 AM GMT-05:00','Cash Basis'])assert.ok(isReportFooter(t),t);
 for(const t of ['Checking','Friday Night Lights Fund','Cash','Accrued expenses','Accumulated Depreciation'])assert.ok(!isReportFooter(t),t);
});
