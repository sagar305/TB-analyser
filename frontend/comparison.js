import {analyse} from './engine.js';
import {groups,suggest,sideOf} from './accounts.js';

export {groups};
/** The ratio group for a row whose category is already chosen. */
export function suggestGroup(row){return suggest(row.name,{category:row.category,side:sideOf(row)});}
export function days(p){return Math.round((Date.parse(p.end+'T00:00:00Z')-Date.parse(p.start+'T00:00:00Z'))/86400000)+1;}
export function comparable(a,b){return !!a&&!!b&&Math.abs(days(a)-days(b))<=1;}
export function contiguous(a,b){return !!a&&!!b&&Date.parse(b.start+'T00:00:00Z')-Date.parse(a.end+'T00:00:00Z')===86400000;}
export function validatePeriod(p,others=[]){
 if(!p.label.trim())throw Error('Enter a reporting period label.');
 if(!Number.isFinite(days(p))||days(p)<=0||days(p)>366)throw Error('Use a valid reporting period of 1–366 days.');
 if(others.some(o=>o&&p.start<=o.end&&p.end>=o.start))throw Error('Reporting periods for the same company must not overlap.');
}
export function financials(p){
 const base=analyse(p.rows),t=Object.fromEntries(Object.keys(groups).map(k=>[k,0]));
 for(const r of p.rows){const g=r.group||'Unmapped';t[g]+=(['Income','Liabilities','Equity'].includes(groups[g])?-1:1)*(r.debit-r.credit);}
 const sum=names=>names.reduce((v,k)=>v+t[k],0);
 const revenue=t.Revenue,cogs=t['Cost of sales'],ebitda=revenue+t['Other income']-cogs-t['Operating expenses'];
 const ebit=ebitda-t['Depreciation & amortization'],profit=ebit-t['Interest expense']-t['Tax expense'];
 const currentAssets=sum(['Cash','Accounts receivable','Inventory','Prepayments','Other current assets']);
 const currentLiabilities=sum(['Accounts payable','Short-term debt','Other current liabilities']);
 const ready=(p.confirmed||p.autoMapped)&&p.rows.every(r=>r.group&&r.group!=='Unmapped');
 return {base,t,ready,revenue,cogs,ebitda,ebit,profit,currentAssets,currentLiabilities,assets:currentAssets+t['Non-current assets'],debt:t['Short-term debt']+t['Long-term debt'],equity:t.Equity};
}
const fraction=(a,b)=>b>0?a/b:null;
export const ratioReasoning={
 growth:'Shows whether sales are expanding or contracting. Compare the pace across similar periods; growth alone does not show whether those extra sales are profitable or collected in cash.',
 gross:'Shows how much sales income remains after the cost of goods sold. A falling margin can reflect pricing pressure, a different sales mix, or higher direct costs; review those items before concluding why it changed.',
 ebitda:'Shows earnings retained from revenue before depreciation, interest, and tax. A higher margin can indicate better cost control or pricing, but other income can also lift this measure and it does not represent cash flow.',
 net:'Shows how much of each dollar of revenue remains as net income after interest and tax. If this falls while EBITDA margin holds steady, review depreciation, borrowing costs, and tax charges.',
 current:'Indicates the short-term asset cover available for near-term obligations. More cover can provide a cushion, but slow-moving inventory or overdue receivables may not turn into cash when bills fall due.',
 quick:'Tests near-term payment capacity without relying on inventory or prepayments. A large gap from the current ratio means liquidity depends more heavily on those less readily available assets.',
 debt:'Shows reliance on borrowings relative to shareholders’ equity. A rise means more debt for each unit of equity, which can increase repayment pressure; consider cash generation and loan maturities as well.',
 coverage:'Shows the earnings cushion available to meet interest costs. A declining figure leaves less room for weaker earnings or higher borrowing costs. It does not measure the ability to repay loan principal.',
 roe:'Shows the net income generated relative to closing shareholders’ equity. A rise may reflect stronger earnings, but can also result from lower equity or higher borrowing, so review those changes together.',
 cfo:'Checks how reported net income translates into operating cash. Above one means operating cash exceeds net income for that period; below one can reflect cash tied up in working capital or other timing differences.',
 roa:'Shows the net income generated from the assets employed during the period. A change can reflect earnings performance or a change in the asset base. Compare similar durations because this measure is not annualized.',
 receivable:'Estimates how much sales activity is tied up in unpaid customer balances. More days can signal slower collection or different credit terms; check the AR aging and seasonal sales before drawing a conclusion.',
 inventory:'Estimates how long inventory is held relative to the cost of sales. Rising days can tie up cash or indicate slow-moving items, but may also reflect a planned build-up for future demand.',
 payable:'Estimates how long supplier balances remain outstanding. More days can support cash availability, but may also indicate overdue payments; review agreed terms. Cost of sales is used as a proxy for purchases.',
 cycle:'Estimates how long cash is tied up between holding inventory, collecting customer balances, and paying suppliers. A shorter cycle generally releases working capital; inspect the three components to understand the change.'
};
export const ratioDefinitions=[
 ['growth','Revenue growth','%','(Revenue − prior revenue) / prior revenue × 100. Requires comparable duration.'],
 ['gross','Gross margin','%','(Revenue − cost of sales) / revenue × 100. Cost of sales must include inventory adjustments.'],
 ['ebitda','EBITDA margin','%','(Revenue + other income − cost of sales − operating expenses) / revenue × 100.'],
 ['net','Net margin','%','Provisional net income after mapped interest and tax / revenue × 100.'],
 ['current','Current ratio','×','Current assets / current liabilities.'],
 ['quick','Quick ratio','×','(Current assets − inventory − prepayments) / current liabilities.'],
 ['debt','Debt / equity','×','(Short-term debt + long-term debt) / total closing equity including unclosed net income.'],
 ['coverage','Interest coverage','×','EBIT / interest expense.'],
 ['roe','Return on equity','%','Net income / closing equity including unclosed net income × 100.'],
 ['cfo','Operating cash flow / net income','×','Entered operating cash flow / net income. Requires a cash flow source note.'],
 ['roa','Return on average assets','%','Net income / average opening and closing total assets × 100. Not annualized.'],
 ['receivable','Receivable days (DSO)','days','Closing accounts receivable / revenue × period days. Total revenue is a proxy for credit sales.'],
 ['inventory','Inventory days (DIO)','days','Closing inventory / cost of sales × period days.'],
 ['payable','Payable days (DPO)','days','Closing accounts payable / cost of sales × period days. COGS is a proxy for credit purchases.'],
 ['cycle','Cash conversion cycle','days','DSO + DIO − DPO.']
];
export function ratios(p,previous){
 const f=financials(p),old=previous?financials(previous):null;
 const result=Object.fromEntries(ratioDefinitions.map(([id])=>[id,null]));
 if(!f.ready)return result;
 const pct=(a,b)=>{const v=fraction(a,b);return v===null?null:v*100;};
 const closingEquity=f.equity+f.profit;
 Object.assign(result,{gross:pct(f.revenue-f.cogs,f.revenue),ebitda:pct(f.ebitda,f.revenue),net:pct(f.profit,f.revenue),current:fraction(f.currentAssets,f.currentLiabilities),quick:fraction(f.currentAssets-f.t.Inventory-f.t.Prepayments,f.currentLiabilities),debt:fraction(f.debt,closingEquity),coverage:fraction(f.ebit,f.t['Interest expense'])});
 if(old?.ready&&comparable(previous,p))result.growth=pct(f.revenue-old.revenue,old.revenue);
 result.roe=pct(f.profit,closingEquity);
 result.cfo=Number.isSafeInteger(p.cfo)&&p.cfoSource?.trim()?fraction(p.cfo,f.profit):null;
 for(const [key,g,den] of [['receivable','Accounts receivable',f.revenue],['inventory','Inventory',f.cogs],['payable','Accounts payable',f.cogs]]){
  const v=fraction(f.t[g],den);result[key]=v===null?null:v*days(p);
 }
 if(['receivable','inventory','payable'].every(k=>result[k]!==null))result.cycle=result.receivable+result.inventory-result.payable;
 if(old?.ready&&contiguous(previous,p)){
  result.roa=pct(f.profit,(f.assets+old.assets)/2);
 }
 return result;
}
export function accountMovements(current,prior){
 if(!prior)return [];
 const data=new Map();
 for(const [p,field] of [[prior,'prior'],[current,'current']])for(const row of p.rows){const key=row.name.trim().toLowerCase();if(!data.has(key))data.set(key,{name:row.name,prior:0,current:0});data.get(key)[field]+=row.debit-row.credit;}
 return [...data.values()].map(r=>({...r,change:r.current-r.prior})).sort((a,b)=>Math.abs(b.change)-Math.abs(a.change));
}
// The company behind "Analyze the sample": three calendar years of a small US business.
export const sampleNames={company:'Harbor Supply Co. (sample)',peer:'Sample peer'};
export function samplePeriods(peer=false){
 return [2023,2024,2025].map((year,i)=>{
  const scale=(peer?0.8:1)*(1+i*0.15),r=(name,dr,cr,group)=>({name,debit:Math.round(dr*scale*100),credit:Math.round(cr*scale*100),category:groups[group],group,sourceRow:0});
  const rows=[r('Checking',420000,0,'Cash'),r('Accounts receivable',680000,0,'Accounts receivable'),r('Inventory',350000,0,'Inventory'),r('Machinery & equipment',900000,0,'Non-current assets'),r('Accounts payable',0,450000,'Accounts payable'),r('Term loan',0,600000,'Long-term debt'),r('Common stock',0,1000000,'Equity'),r('Retained earnings',0,100000,'Equity'),r('Sales',0,1800000,'Revenue'),r('Cost of goods sold',1100000,0,'Cost of sales'),r('Salaries & wages',240000,0,'Operating expenses'),r('Rent',120000,0,'Operating expenses'),r('Utilities',80000,0,'Operating expenses'),r('Depreciation expense',30000,0,'Depreciation & amortization'),r('Interest expense',20000,0,'Interest expense'),r('Income tax expense',10000,0,'Tax expense')];
  rows.forEach((x,j)=>x.sourceRow=j+2);
  const closing=rows[0].debit,opening=Math.round((i?420000*(1+(i-1)*0.15):400000)*(peer?0.8:1)*100),cfo=Math.round(300000*scale*100),investing=-Math.round(250000*scale*100);
  return {label:`FY ${year}`,start:`${year}-01-01`,end:`${year}-12-31`,rows,confirmed:true,cfo,cashFlow:{opening,closing,investing,financing:closing-opening-cfo-investing,fx:0},cfoSource:'Illustrative cash flow statement',source:'Illustrative trial balance',sheet:`FY ${year}`,sample:true};
 });
}
