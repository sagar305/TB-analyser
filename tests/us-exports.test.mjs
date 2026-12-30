// Trial balances laid out the way US accounting software prints them. These
// files are built by hand from the known report layouts; they are not exports
// from a real QuickBooks or Xero company.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import {parseWorkbook,readWorkbook,sheetGrid,singleClosingDate,findHeader} from '../frontend/workbook-import.js';
import {mapRows} from '../frontend/engine.js';
import {financials,ratios} from '../frontend/comparison.js';

const context={setTimeout,clearTimeout,Uint8Array,ArrayBuffer,TextDecoder,Date};
vm.createContext(context);vm.runInContext(fs.readFileSync(new URL('../frontend/vendor/xlsx.full.min.js',import.meta.url),'utf8'),context);
const {XLSX}=context;
const zipModule={exports:{}};new Function('exports','module',fs.readFileSync(new URL('../frontend/vendor/jszip.min.js',import.meta.url),'utf8'))(zipModule.exports,zipModule);

const workbookOf=(rows,name='Trial Balance')=>{const book=XLSX.utils.book_new();XLSX.utils.book_append_sheet(book,XLSX.utils.aoa_to_sheet(rows),name);return new Uint8Array(XLSX.write(book,{type:'array',bookType:'xlsx'}));};
const read=(bytes,filename,options={})=>{const book=readWorkbook(XLSX,bytes,filename);return parseWorkbook(book.SheetNames.map(name=>({name,grid:sheetGrid(XLSX,book.Sheets[name])})),{source:filename,...options});};
const groupsOf=period=>Object.fromEntries(period.rows.map(r=>[r.name,r.group]));

const balances=[['Checking',84250.75,''],['Accounts Receivable (A/R)',56300,''],['Inventory Asset',41200,''],['Prepaid Expenses',6000,''],['Machinery & Equipment',120000,''],['Accumulated Depreciation','',36000],['Accounts Payable (A/P)','',28450],['Credit Card','',4300.75],['Payroll Liabilities','',5200],['Notes Payable','',60000],['Common Stock','',50000],['Retained Earnings','',74300],["Owner's Draw",12000,''],['Sales','',412000],['Sales Returns',4000,''],['Cost of Goods Sold',198000,''],['Payroll Expenses',92000,''],['Rent & Lease',24000,''],['Utilities',8400,''],['Office Supplies & Software',5600,''],['Depreciation Expense',12000,''],['Interest Expense',3000,''],['Income Tax Expense',4500,''],['Interest Income','',1000]];
const total=balances.reduce((n,r)=>n+Math.round((r[1]||0)*100),0)/100;
const quickBooksOnline=(date='As of December 31, 2025',scale=1)=>[['Harbor Supply Co.'],['Trial Balance'],[date],[],['','Debit','Credit'],...balances.map(([n,d,c])=>[n,d===''?'':d*scale,c===''?'':c*scale]),['TOTAL',total*scale,total*scale],[],[],['Accrual Basis Monday, January 5, 2026 10:12 AM GMT-05:00']];

test('the fixture itself balances',()=>assert.equal(total,balances.reduce((n,r)=>n+Math.round((r[2]||0)*100),0)/100));

test('a QuickBooks Online trial balance imports without manual mapping',()=>{
 const result=read(workbookOf(quickBooksOnline()),'Harbor Supply Co._Trial Balance.xlsx');
 assert.equal(result.name,'Harbor Supply Co.');assert.equal(result.periods.length,1);
 const [p]=result.periods;
 assert.equal(p.start,'2025-01-01');assert.equal(p.end,'2025-12-31');assert.equal(p.rows.length,balances.length);
 assert.ok(!p.rows.some(r=>/basis|total/i.test(r.name)));
 assert.deepEqual(groupsOf(p),{'Checking':'Cash','Accounts Receivable (A/R)':'Accounts receivable','Inventory Asset':'Inventory','Prepaid Expenses':'Prepayments','Machinery & Equipment':'Non-current assets','Accumulated Depreciation':'Non-current assets','Accounts Payable (A/P)':'Accounts payable','Credit Card':'Other current liabilities','Payroll Liabilities':'Other current liabilities','Notes Payable':'Long-term debt','Common Stock':'Equity','Retained Earnings':'Equity',"Owner's Draw":'Equity','Sales':'Revenue','Sales Returns':'Revenue','Cost of Goods Sold':'Cost of sales','Payroll Expenses':'Operating expenses','Rent & Lease':'Operating expenses','Utilities':'Operating expenses','Office Supplies & Software':'Operating expenses','Depreciation Expense':'Depreciation & amortization','Interest Expense':'Interest expense','Income Tax Expense':'Tax expense','Interest Income':'Other income'});
 const f=financials(p);assert.equal(f.ready,true);assert.equal(f.base.balanced,true);assert.deepEqual(f.base.issues,[]);
 assert.equal(f.revenue,40800000);assert.equal(f.profit,6150000);
 const all=ratios(p,null);assert.ok(all.receivable>0&&all.inventory>0&&all.payable>0);
 assert.ok(p.importWarnings.some(w=>/Notes Payable: review maturity/.test(w)));assert.ok(p.importWarnings.some(w=>/report footer/.test(w)));
});
test('three QuickBooks files of one company share its name, so they become its three periods',()=>{
 const years=[2023,2024,2025].map((y,i)=>read(workbookOf(quickBooksOnline(`As of December 31, ${y}`,1+i)),`export (${i}).xlsx`));
 assert.deepEqual([...new Set(years.map(r=>r.name))],['Harbor Supply Co.']);assert.deepEqual(years.map(r=>r.periods[0].end),['2023-12-31','2024-12-31','2025-12-31']);assert.deepEqual(years.map(r=>r.periods[0].label),['FY2023','FY2024','FY2025']);
});
test('title rows are read in either order, and with a range or a named account column',()=>{
 const rows=quickBooksOnline('January - December 2025');[rows[0],rows[1]]=[rows[1],rows[0]];rows[4]=['Distribution account','Debit','Credit'];
 const result=read(workbookOf(rows),'tb.xlsx');assert.equal(result.name,'Harbor Supply Co.');assert.equal(result.periods[0].start,'2025-01-01');assert.equal(result.periods[0].end,'2025-12-31');assert.equal(result.periods[0].rows.length,balances.length);
});
test('a QuickBooks CSV keeps the account names, signs and cents',()=>{
 const csv=quickBooksOnline().map(r=>r.map(x=>typeof x==='number'?`"${x.toLocaleString('en-US',{minimumFractionDigits:2})}"`:`"${x}"`).join(',')).join('\r\n').replace('"Checking"','"10100 · Checking"');
 for(const bytes of [new TextEncoder().encode('\uFEFF'+csv),new TextEncoder().encode(csv),Uint8Array.from([...csv].map(c=>c.charCodeAt(0)))]){
  const [p]=read(bytes,'tb.csv').periods;assert.equal(p.rows[0].name,'10100 · Checking');assert.equal(p.rows[0].debit,8425075);assert.equal(p.rows[0].group,'Cash');assert.equal(financials(p).ready,true);assert.equal(financials(p).base.balanced,true);
 }
});
test('a QuickBooks Desktop sheet with a short date and spacer columns imports',()=>{
 const rows=[['','','Dec 31, 25','',''],['','','Debit','','Credit'],...balances.map(([n,d,c],i)=>['',`${10000+i*100} · ${n}`,d,'',c]),['TOTAL','',total,'',total]];
 const [p]=read(workbookOf(rows,'Sheet1'),'Harbor Supply.xlsx').periods;
 assert.equal(p.end,'2025-12-31');assert.equal(p.rows.length,balances.length);assert.equal(p.rows[5].group,'Non-current assets');assert.equal(financials(p).ready,true);assert.equal(financials(p).profit,6150000);
});
test('a Xero sheet uses the year to date columns and the account type',()=>{
 const type={'Checking':'Bank','Accounts Receivable (A/R)':'Current Asset','Inventory Asset':'Inventory','Prepaid Expenses':'Prepayment','Machinery & Equipment':'Fixed Asset','Accumulated Depreciation':'Fixed Asset','Accounts Payable (A/P)':'Current Liability','Credit Card':'Bank','Payroll Liabilities':'Current Liability','Notes Payable':'Non-current Liability','Common Stock':'Equity','Retained Earnings':'Equity',"Owner's Draw":'Equity','Sales':'Revenue','Sales Returns':'Revenue','Interest Income':'Other Income','Cost of Goods Sold':'Direct Costs','Depreciation Expense':'Depreciation'};
 const rows=[['Trial Balance'],['Harbor Supply Co.'],['As at 31 December 2025'],[],['Account Code','Account','Account Type','Debit','Credit','YTD Debit','YTD Credit'],...balances.map(([n,d,c],i)=>[String(100+i),n,type[n]||'Expense',d===''?'':1,c===''?'':1,d,c]),['','Total','',11,13,total,total]];
 const result=read(workbookOf(rows),'tb.xlsx'),[p]=result.periods;
 assert.equal(result.name,'Harbor Supply Co.');assert.equal(p.end,'2025-12-31');assert.equal(p.rows[0].debit,8425075);assert.equal(p.rows[0].code,'100');assert.equal(financials(p).ready,true);assert.equal(financials(p).profit,6150000);assert.equal(financials(p).base.balanced,true);
 const older=[['Trial Balance'],['Harbor Supply Co.'],['As at 31 December 2025'],[],['Account','Debit','Credit','YTD Debit','YTD Credit'],['Revenue'],['Sales','',5,'',100],['Assets'],['Checking',5,'',100,''],['Total',5,5,100,100]];
 const [q]=read(workbookOf(older),'tb.xlsx').periods;assert.deepEqual(q.rows.map(r=>[r.name,r.debit,r.credit]),[['Sales',0,10000],['Checking',10000,0]]);
});
test('amounts stored as formulas without a saved value are worked out or refused, never read as zero',async()=>{
 const patch=async change=>{const zip=await zipModule.exports.loadAsync(workbookOf([['Harbor Supply Co.'],['Trial Balance'],['As of December 31, 2025'],[],['','Debit','Credit'],['Checking',1,''],['Common Stock','',1],['TOTAL',1,1]]));const path='xl/worksheets/sheet1.xml';zip.file(path,change(await zip.file(path).async('string')));return new Uint8Array(await zip.generateAsync({type:'uint8array'}));};
 const put=(xml,cell,formula)=>xml.replace(new RegExp(`<c r="${cell}"[^>]*>.*?</c>`),`<c r="${cell}"><f>${formula}</f></c>`);
 const [p]=read(await patch(x=>put(put(x,'B6','1201.50'),'C7','1000+201.50')),'tb.xlsx').periods;
 assert.deepEqual(p.rows.map(r=>[r.debit,r.credit]),[[120150,0],[0,120150]]);
 const linked=await patch(x=>put(x,'B6','Other!A1'));assert.throws(()=>read(linked,'tb.xlsx'),/row 6: .*formula without a saved value/);
 const totalOnly=await patch(x=>put(x,'B8','SUM(B6:B7)'));assert.equal(read(totalOnly,'tb.xlsx').periods[0].rows.length,2);
});
test('closing dates are read in US and UK forms, and an unclear one is left alone',()=>{
 const day=t=>singleClosingDate(t)?.toISOString().slice(0,10)??null;
 for(const t of ['As of December 31, 2025','As of Dec 31, 2025','Dec 31, 25','As at 31 December 2025','12/31/2025','31/12/2025','2025-12-31'])assert.equal(day(t),'2025-12-31',t);
 for(const t of ['05/04/2025','January 1 - December 31, 2025, printed January 5, 2026','February 30, 2025','FY 2025',''])assert.equal(day(t),null,t);
});
test('a part-year closing date says that the opening date is assumed',()=>{
 const [p]=read(workbookOf(quickBooksOnline('As of June 30, 2025')),'tb.xlsx').periods;assert.equal(p.end,'2025-06-30');assert.match(p.importWarnings[0],/assumes a full year/);
});
test('an undated QuickBooks sheet goes to manual mapping with its columns found and its footer left out',()=>{
 const rows=quickBooksOnline();rows.splice(2,1);
 const book=readWorkbook(XLSX,workbookOf(rows),'tb.xlsx'),grid=sheetGrid(XLSX,book.Sheets['Trial Balance']);
 assert.equal(parseWorkbook([{name:'Trial Balance',grid}]),null);
 const found=findHeader(grid);assert.equal(found.header,3);assert.deepEqual([found.name,found.debit,found.credit],[0,1,2]);
 const mapped=mapRows(grid,{header:found.header,name:found.name,debit:found.debit,credit:found.credit,category:-1});
 assert.deepEqual(mapped.errors,[]);assert.equal(mapped.rows.length,balances.length);
});
