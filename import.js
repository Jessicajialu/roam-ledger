'use strict';
function billDate(v){
 if(v instanceof Date)return v.toISOString().slice(0,10);
 if(typeof v==='number'){let d=XLSX.SSF.parse_date_code(v);return d.y+'-'+String(d.m).padStart(2,'0')+'-'+String(d.d).padStart(2,'0')}
 let m=String(v).trim().match(/^(\d{4})[-/年](\d{1,2})[-/月](\d{1,2})/);
 if(!m)throw Error('交易日期无法识别');
 let date=m[1]+'-'+m[2].padStart(2,'0')+'-'+m[3].padStart(2,'0');
 if(new Date(date+'T00:00:00Z').toISOString().slice(0,10)!==date)throw Error('交易日期无效');
 return date;
}
function normalizeBill(rows,fallbackCurrency){
 const aliases={date:['date','交易时间','交易日期','记账日期','入账时间'],desc:['description','交易对方','交易对方名称','商户名称','商户','摘要','描述'],amount:['amount','金额','金额(元)','交易金额','交易金额(元)'],direction:['direction','收/支','收支','收支类型'],currency:['currency','币种','货币'],status:['status','当前状态','交易状态'],product:['商品','商品名称','交易说明'],id:['交易单号','交易订单号','流水号']};
 const clean=v=>String(v??'').trim().replace(/（/g,'(').replace(/）/g,')').toLowerCase();
 let index=-1,columns;
 for(let i=0;i<Math.min(rows.length,100);i++){let h=rows[i].map(clean),c={};for(let k in aliases)c[k]=h.findIndex(x=>aliases[k].includes(x));if(c.date>=0&&c.desc>=0&&c.amount>=0){index=i;columns=c;break}}
 if(index<0)throw Error('未找到日期、交易对方/描述、金额三列。请使用银行或支付平台导出的明细表，或标准 CSV。');
 let records=[],skipped=0,issues=[],refunds=0,seenIds=new Set();
 for(let i=index+1;i<rows.length;i++){
  let r=rows[i];if(!r.some(v=>String(v??'').trim()))continue;
  let get=k=>columns[k]>=0?String(r[columns[k]]??'').trim():'';
  try{
   let direction=get('direction'),status=get('status');
   if(direction&& !['支出','expense','out','付款'].includes(direction.toLowerCase())){skipped++;continue}
   if(/关闭|失败|取消|未支付|等待/.test(status)){skipped++;continue}
   let date=billDate(r[columns.date]),desc=get('desc'),product=get('product');
   if(!desc)throw Error('缺少交易描述');
   if(product&&product!=='/'&&product!==desc)desc+=' · '+product;
   let v=get('amount').replace(/[,，\s¥￥$£€]/g,'');
   if(!/^-?\d+(\.\d{1,2})?$/.test(v))throw Error('金额无法识别');
   let cents=Math.round(Number(v)*100);
   if(!direction&&cents<0)cents=-cents;
   if(cents<=0||cents>99999999900)throw Error('支出金额应为正数');
   if(/已全额退款|对方已退还/.test(status)){refunds++;skipped++;continue}
   if(/已退款/.test(status)){let m=status.match(/已退款[^\d]*([\d]+(?:\.\d{1,2})?)/);if(!m)throw Error('请核对退款金额');let refund=Math.round(Number(m[1])*100);if(refund>cents)throw Error('退款超过原金额');cents-=refund;refunds++}
   if(cents===0){skipped++;continue}
   let currency=(get('currency')||fallbackCurrency).toUpperCase();currency=({'人民币':'CNY','RMB':'CNY','美元':'USD','港币':'HKD','英镑':'GBP','欧元':'EUR'})[currency]||currency;
   if(!Object.hasOwn(factors,currency))throw Error('不支持的币种 '+currency);
   let id=get('id');if(id&&seenIds.has(id)){skipped++;continue}if(id)seenIds.add(id);
   records.push({date,desc,amount:cents/100,currency,id});
  }catch(e){issues.push('第 '+(i+1)+' 行 '+e.message)}
 }
 if(issues.length)throw Error(issues.slice(0,4).join('；')+'。请核对原文件，本次尚未导入。');
 if(!records.length)throw Error('未找到可导入的有效支出。收入、全额退款及关闭交易会跳过。');
 return {records,skipped,refunds};
}
async function readBill(file,currency){
 if(file.size>15*1024*1024)throw Error('文件超过 15MB，请按月导出。');
 let bytes=new Uint8Array(await file.arrayBuffer()),rows;
 if((bytes[0]===80&&bytes[1]===75)||(bytes[0]===208&&bytes[1]===207)){
  if(typeof XLSX==='undefined')throw Error('Excel 解析组件尚未加载，请刷新网页。');
  let book=XLSX.read(bytes,{type:'array'}),found;
  for(let name of book.SheetNames){try{found=normalizeBill(XLSX.utils.sheet_to_json(book.Sheets[name],{header:1,defval:'',raw:true}),currency);break}catch(e){if(!e.message.startsWith('未找到日期'))throw e}}
  if(!found)throw Error('Excel 中未找到包含日期、描述、金额的流水表。');
  return found;
 }
 let text;try{text=new TextDecoder('utf-8',{fatal:true}).decode(bytes)}catch{text=new TextDecoder('gb18030').decode(bytes)}
 rows=parseCSV(text.replace(/^\uFEFF/,''));
 return normalizeBill(rows,currency);
}
