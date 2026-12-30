import {amount,analyse} from './engine.js';
import {classifyAccount,groupNamed,groups,isReportFooter,isTotalRow,sideOf} from './accounts.js';
import {detectLayout,importDetected,periodDates} from './importer.js';

const filled=v=>String(v??'').trim()!=='';
const numeric=v=>typeof v==='number'||/^[-+(]?[$£€₹]?\s*[\d,]*\.?\d+\)?$/.test(String(v??'').trim());
// QuickBooks prints its trial balance with "Debit" and "Credit" headings and
// nothing above the account names. The names are the text column whose rows
// carry the amounts; desktop exports may have empty spacer columns around it.
function unnamedAccountColumn(grid,header,h,debit,credit){
 const counts=h.map(()=>0);
 for(const row of grid.slice(header+1))if(filled(row[debit])||filled(row[credit]))h.forEach((text,c)=>{
  if(c!==debit&&c!==credit&&(!text||/^(distribution account|full name|name)$/i.test(text))&&filled(row[c])&&!numeric(row[c]))counts[c]++;
 });
 const most=Math.max(...counts);return most>=2?counts.indexOf(most):-1;
}
export function findHeader(grid){
 for(let i=0;i<Math.min(grid.length,30);i++){
  // A row read from Excel can be shorter than the rows below it, or have holes.
  const width=Math.max(...grid.slice(i,i+50).map(row=>row.length));
  const h=Array.from({length:width},(_,c)=>String(grid[i][c]??'').trim().replace(/[_\n\r]+/g,' ').replace(/\s+/g,' '));
  if(h.some(x=>/^journal id$/i.test(x)))continue; // Transaction journals are not closing trial balances.
  const column=(...patterns)=>{for(const p of patterns){const c=h.findIndex(x=>p.test(x));if(c>=0)return c;}return -1;};
  const preDebit=column(/^pre[- ]closing debit$/i),preCredit=column(/^pre[- ]closing credit$/i);
  // Xero prints the month beside the year to date; the year to date is the trial balance.
  const debit=preDebit>=0?preDebit:column(/^(ytd debit|debit\s*[-–]\s*year to date)$/i,/^(?:debit|dr)\b/i),credit=preDebit>=0?preCredit:column(/^(ytd credit|credit\s*[-–]\s*year to date)$/i,/^(?:credit|cr)\b/i);
  const signed=column(/signed balance|net dr|closing signed/i);
  let name=column(/description|particular|narration|healthcare account|account name|^account$/i,/^ledger(?: name)?$/i),report=false;
  if(name<0&&debit>=0&&credit>=0){name=unnamedAccountColumn(grid,i,h,debit,credit);report=name>=0;}
  if(name<0||(debit<0&&signed<0))continue;
  return {header:i,h,name,debit,credit,signed,report,preClosing:preDebit>=0,accountClass:column(/^account (class|type)$/i),group:column(/^ratio group$|^group$/i),statement:column(/^(fs|statement|mapping)$/i),code:column(/^(gl (number|ref|code)|account (id|code)|ledger)$/i),department:column(/^(department|cost centre|segment|property|site)$/i)};
 }
 return null;
}
// Only a unique, valid calendar date in the title is used as a closing date.
// Multiple dates need an explicit range rule or human review.
export function singleClosingDate(text){
 const months=['jan','feb','mar','apr','may','jun','jul','aug','sep','oct','nov','dec'];
 const found=[];
 const add=(year,month,day)=>{const y=Number(year)<100?2000+Number(year):Number(year),date=new Date(Date.UTC(y,month,Number(day)));if(y<2100&&date.getUTCMonth()===month&&date.getUTCDate()===Number(day))found.push(date);};
 const month='(Jan(?:uary)?|Feb(?:ruary)?|Mar(?:ch)?|Apr(?:il)?|May|June?|July?|Aug(?:ust)?|Sept?(?:ember)?|Oct(?:ober)?|Nov(?:ember)?|Dec(?:ember)?)\\.?';
 const index=name=>months.indexOf(name.slice(0,3).toLowerCase());
 // "December 31, 2025", and "Dec 31, 25" as QuickBooks Desktop prints it.
 for(const m of text.matchAll(new RegExp(`\\b${month}\\s+(\\d{1,2})(?:,\\s*(20\\d{2}|\\d{2})|\\s+(20\\d{2}))\\b`,'gi')))add(m[3]||m[4],index(m[1]),m[2]);
 // "31 December 2025", as Xero prints it outside the US.
 for(const m of text.matchAll(new RegExp(`\\b(\\d{1,2})\\s+${month}\\s+(20\\d{2})\\b`,'gi')))add(m[3],index(m[2]),m[1]);
 for(const m of text.matchAll(/\b(20\d{2})-(\d{2})-(\d{2})\b/g))add(m[1],Number(m[2])-1,m[3]);
 // "12/31/2025" is read only when the day and month cannot be confused.
 for(const m of text.matchAll(/\b(\d{1,2})\/(\d{1,2})\/(20\d{2})\b/g)){const [a,b]=[Number(m[1]),Number(m[2])];if(b>12&&a<=12)add(m[3],a-1,b);else if(a>12&&b<=12)add(m[3],b-1,a);}
 const unique=[...new Map(found.map(d=>[d.toISOString(),d])).values()];return unique.length===1?unique[0]:null;
}
// The company line of an accounting-software report. The other title lines are
// "Trial Balance", the date and the basis, in either order.
function reportCompany(rows){
 const lines=rows.map(row=>row.filter(filled)).filter(cells=>cells.length===1).map(cells=>String(cells[0]).trim());
 if(!lines.some(x=>/^(unadjusted |adjusted )?trial balance$/i.test(x)))return '';
 const rest=lines.filter(x=>!/^(unadjusted |adjusted )?trial balance$/i.test(x)&&!/^(as (of|at)|for the|from|period)\b/i.test(x)&&!singleClosingDate(x)&&!isReportFooter(x)&&!/^(fy\s*)?20\d{2}$/i.test(x)&&!/^(january|february|march|april|may|june|july|august|september|october|november|december)\b.*20\d{2}$/i.test(x));
 return rest.length===1?rest[0]:'';
}
function readMetadata(sheets){const meta={};for(const {grid} of sheets)for(const row of grid.slice(0,30)){const key=String(row[0]??'').trim().toLowerCase();if(['entity','company','industry','currency','fiscal year start'].includes(key))meta[key]=String(row[1]??'').trim();}return meta;}
function yearLabel(text){const m=String(text).match(/(?:FY\s*)?(20\d{2})/i);return m?'FY'+m[1]:null;}
export function parseWorkbook(sheets,{source='',currency=null,startMonth=1}={}){
 const meta=readMetadata(sheets),periods=[],notes=[];let company='';
 for(const {name:sheet,grid} of sheets){
  const wide=detectLayout(grid);
  if(wide){periods.push(...importDetected(grid,wide,{source,sheet,startMonth}));continue;}
  const h=findHeader(grid);if(!h)continue;
  const yearColumns=h.h.map((text,index)=>({label:yearLabel(text),index})).filter(x=>x.label&&/signed/i.test(h.h[x.index]));
  const heading=grid.slice(0,h.header).flat().filter(filled).join(' | ');company=company||reportCompany(grid.slice(0,h.header));
  const headingDate=singleClosingDate(heading);
  const sheetYear=yearLabel(sheet)||(headingDate?'FY'+headingDate.getUTCFullYear():yearLabel(heading));
  const definitions=yearColumns.length?yearColumns:[{label:sheetYear,index:h.signed}];
  // Let the UI collect explicit dates instead of rejecting a perfectly valid,
  // undated single-period TB. Do not partially import a mixed dated workbook.
  if(definitions.some(x=>!x.label))return null;
  if(h.debit>=0&&h.credit<0&&!yearColumns.length)throw Error(`${sheet}: a Debit column requires a Credit column.`);
  for(const def of definitions){
   const rows=[];let afterTotal=false;
   for(let i=h.header+1;i<grid.length;i++){
    const row=grid[i],name=String(row[h.name]??'').trim();
    if(!row.some(x=>String(x??'').trim()))continue;
    if(name&&name===h.h[h.name]&&row[h.code]===h.h[h.code]){notes.push(`${sheet}: repeated header at row ${i+1} excluded.`);continue;}
    if(isTotalRow(row,h.name)){afterTotal=true;if(h.preClosing||h.report){if(grid.slice(i+1).some(x=>x.some(filled)))notes.push(`${sheet}: account table ends at total row ${i+1}; ${h.report?'the report footer below it is':'summary checks and notes'} excluded.`);break;}continue;}
    if(isReportFooter(name)&&!row.some((x,c)=>c!==h.name&&filled(x))){notes.push(`${sheet}: report footer at row ${i+1} excluded.`);continue;}
    if(afterTotal&&!String(row[h.code]??'').trim()&&/^(?:debit\s*(?:less|minus|[-−])\s*credit|credit\s*(?:less|minus|[-−])\s*debit|(?:trial balance|tb|balance)\s*(?:difference|check)|net (?:income|profit)|total (?:expenses|revenue))\b/i.test(name)){notes.push(`${sheet}: summary/check row ${i+1} excluded: ${name}.`);continue;}
    if(/^(less )?((other |current |fixed |non-current )?(assets|liabilities)|equity|revenue|(other )?income|(operating )?expenses|cost of (sales|goods sold))$/i.test(name)&&!row.some((x,c)=>c!==h.name&&filled(x))){notes.push(`${sheet}: section heading at row ${i+1} excluded: ${name}.`);continue;}
    if(!name)throw Error(`${sheet}, row ${i+1}: missing account name.`);
    try{
     let debit,credit;
     if(yearColumns.length||h.debit<0){const signed=amount(row[def.index]);debit=Math.max(signed,0);credit=Math.max(-signed,0);}
     else{debit=amount(row[h.debit]);credit=amount(row[h.credit]);if(debit<0||credit<0)throw Error('Negative debit/credit amount; signed balances need a signed column.');}
     // One account keeps one group across the year columns of a sheet.
     const net={debit:yearColumns.length?definitions.reduce((n,x)=>n+amount(row[x.index]),0):debit,credit:yearColumns.length?0:credit};
     const statement=String(row[h.statement]??''),supplied=String(row[h.group]??'').trim();
     const group=groupNamed(supplied)||classifyAccount(name,statement,String(row[h.accountClass]??''),sideOf(net));
     rows.push({name,debit,credit,group,category:groups[group],sourceRow:i+1,code:String(row[h.code]??''),department:String(row[h.department]??''),statement});
    }catch(e){throw Error(`${sheet}, row ${i+1}: ${e.message}`);}
   }
   if(rows.length){
    const calendar=heading.match(/January\s+(?:1\s*)?[-–—]\s*December\s+(?:31,?\s*)?(20\d{2})/i);
    const explicit=calendar&&def.label.endsWith(calendar[1]);
    const closingCandidate=explicit?null:headingDate;
    const asOf=definitions.length===1&&closingCandidate&&def.label.endsWith(String(closingCandidate.getUTCFullYear()))?closingCandidate:null;
    const endDates=asOf?{start:new Date(Date.UTC(asOf.getUTCFullYear()-1,asOf.getUTCMonth()+(asOf.getUTCDate()===new Date(Date.UTC(asOf.getUTCFullYear(),asOf.getUTCMonth()+1,0)).getUTCDate()?1:0),asOf.getUTCDate()===new Date(Date.UTC(asOf.getUTCFullYear(),asOf.getUTCMonth()+1,0)).getUTCDate()?1:asOf.getUTCDate()+1)).toISOString().slice(0,10),end:asOf.toISOString().slice(0,10)}:null;
    periods.push({label:def.label,...(explicit?{start:calendar[1]+'-01-01',end:calendar[1]+'-12-31'}:endDates||periodDates(def.label,startMonth)),dateAssumption:endDates?'Closing date detected from the worksheet; the opening date assumes a full year. Review dates for a shorter reporting period.':null,datesExplicit:!!(explicit||endDates),rows,source,sheet,confirmed:false,cfo:null,cfoSource:'',sample:false,preClosing:h.preClosing});
   }
  }
 }
 if(!periods.length)return null;
 if(periods.length>3)throw Error('More than three periods were found. Split the workbook into the intended three-period analysis.');
 if(new Set(periods.map(p=>p.end)).size!==periods.length)throw Error('Multiple sheets cover the same year. Consolidate them or use manual mapping; they were not silently combined.');
 for(const p of periods){
  for(const row of p.rows)if(row.group==='Unmapped'){row.group=classifyAccount(row.name,row.statement,'',sideOf(row));row.category=groups[row.group];}
  p.autoMapped=true;p.importWarnings=[...(p.dateAssumption?[p.dateAssumption]:p.datesExplicit?['Reporting dates detected from the explicit January–December period in the worksheet.']:[`Fiscal-year start assumed from workspace setting: month ${startMonth}.`]), 'Classifications are suggestions, not reviewed financial statements.',...notes.filter(n=>n.startsWith(p.sheet+':')),...(p.preClosing?['Pre-closing balances selected; closing transfers and post-closing balances are excluded to retain period revenue and expenses.']:[])];
  for(const r of p.rows)if(/restricted|escrow|lease liability|bank borrowing|notes? payable|loan payable|mortgage payable|security deposit|development wip|capitalised development|capital improvements/i.test(r.name))p.importWarnings.push(`${r.name}: review maturity, restrictions, and accounting policy for the suggested ${r.group} grouping.`);
  analyse(p.rows);
 }
 return {name:meta.entity||meta.company||company||source.replace(/\.[^.]+$/,''),industry:meta.industry||'',currency:currency||meta.currency||null,periods:periods.sort((a,b)=>a.end.localeCompare(b.end)),notes:[...new Set(notes)]};
}

/**
 * Read a file with the bundled SheetJS library, without losing any amount.
 *
 * Some accounting exports store amounts as formulas with no saved value, which
 * a reader sees as empty cells: the whole trial balance would import as zeros
 * and still balance. A formula that is only numbers is worked out here. Any
 * other one becomes text that the amount check rejects by row.
 */
export function readWorkbook(XLSX,bytes,filename=''){
 const options={cellDates:false,cellNF:true,sheetStubs:true};let book;
 if(/\.csv$/i.test(filename)){
  let text;try{text=new TextDecoder('utf-8',{fatal:true}).decode(bytes);}catch{text=new TextDecoder('windows-1252').decode(bytes);}
  book=XLSX.read(text.replace(/^\uFEFF/,''),{...options,type:'string',raw:true});
 }else book=XLSX.read(bytes,{...options,type:'array'});
 for(const sheet of Object.values(book.Sheets))for(const [address,cell] of Object.entries(sheet)){
  if(address.startsWith('!'))continue;
  if(cell.f&&(cell.t==='z'||cell.v===undefined||cell.v===0)){
   const literal=String(cell.f).replace(/^=|\s/g,'').replace(/^\((.*)\)$/,'$1');
   if(/^[+-]?\d+(\.\d+)?([+-]\d+(\.\d+)?)*$/.test(literal))Object.assign(cell,{t:'n',v:Math.round(literal.match(/[+-]?\d+(\.\d+)?/g).reduce((n,x)=>n+Number(x),0)*1e6)/1e6});
   else if(cell.t==='z'||cell.v===undefined)Object.assign(cell,{t:'s',v:'formula without a saved value. Open the file in Excel, save it, then import it again'});
  }else if(cell.t==='z')delete sheet[address];
  // A real date in the title rows is read as the day it shows, not as a day count.
  else if(cell.t==='n'&&cell.v>=36526&&cell.v<=54789&&Number(address.replace(/\D/g,''))<=12&&XLSX.SSF.is_date(cell.z||''))Object.assign(cell,{t:'s',v:new Date(Date.UTC(1899,11,30)+Math.floor(cell.v)*86400000).toISOString().slice(0,10)});
 }
 return book;
}
export const sheetGrid=(XLSX,sheet)=>XLSX.utils.sheet_to_json(sheet,{header:1,defval:'',raw:true});
