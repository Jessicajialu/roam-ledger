'use strict';
const names=['财务概览','预计支出','交易记账','预算分析','保险试算'];
const oldCats=['住宿','餐饮','交通','学习','娱乐','保险','其他','待确认'];
const cats=['住宿','餐饮','交通','学习','娱乐','保险','其他','服装','转账','生活服务','待确认'];
const presets=[800,350,100,80,120,0,50,0,0,0,0];
const factors={CNY:8,GBP:1,USD:1.3,HKD:10,EUR:1.2,SGD:1.7,AUD:2,CAD:1.8};
const sample=[['Student Rent',800],['Campus Cafe',18],['Metro Pass',40],['Bookshop',36],['Cinema',22],['Fresh Market',63],['Mobile Pay',12]];
const rules=[
 {category:'转账',pattern:/微信转账|转账备注|转账|transfer|红包/i},
 {category:'住宿',pattern:/rent|房租|租金/i},
 {category:'餐饮',pattern:/cafe|fresh market|食堂|餐饮|餐厅|早餐|午餐|晚餐|美食|鲜焖|云贵肴|麦当劳|金拱门|肯德基|汉堡|披萨|咖啡|奶茶|凉茶|茶饮|面馆|米线|麻辣烫|饺子|寿司|烤肉|烧烤|饭店|餐坊|餐叙/i},
 {category:'交通',pattern:/metro|bus pass|交通|地铁|公交|滴滴|打车|高铁|火车票/i},
 {category:'学习',pattern:/bookshop|书店|教材|文具|打印费|复印费/i},
 {category:'娱乐',pattern:/cinema|电影|影城|游戏充值|演唱会/i},
 {category:'保险',pattern:/insurance|保险|保费/i},
 {category:'服装',pattern:/优衣库|uniqlo|zara|h&m|服饰|服装|鞋靴|女装|男装|内衣|运动鞋|羽绒服/i},
 {category:'生活服务',pattern:/洗衣|干洗|理发|美发|水费|电费|话费/i}
];
const round=n=>Math.round((n+Number.EPSILON)*100)/100;
function classification(text){return rules.find(rule=>rule.pattern.test(text))}
function classify(text){return classification(text)?.category||'待确认'}
function classificationReason(row){
 if(row.manual)return '用户手动确认';
 const match=classification(row.desc);
 return match?'命中 '+row.desc.match(match.pattern)[0]:'未识别，保留待确认';
}
function seed(c){let f=factors[c];return {income:2200*f,goal:400*f,plan:presets.map(v=>round(v*f)),premium:100*f,rows:sample.map(([desc,v],i)=>({date:'2026-12-0'+(1+i%2),desc,amount:round(v*f),cat:classify(desc),source:'模拟流水'}))}}
let month;
const key='roam-ledger-v1';let saved=JSON.parse(localStorage.getItem(key)||'{}'),code=saved.currency||'CNY',page=0;
month=saved.month||'2026-12';
const accounts=saved.accounts||{};
for(const currency of Object.keys(factors)){if(accounts[currency]){accounts[currency+'|2026-12']=accounts[currency];delete accounts[currency]}}
function account(){let k=code+'|'+month;if(!accounts[k]){accounts[k]=seed(code);if(month!=='2026-12')accounts[k].rows=[]}return accounts[k]}
for(const savedAccount of Object.values(accounts)){
 if(savedAccount.plan.length===oldCats.length){
  savedAccount.plan=cats.map(category=>savedAccount.plan[oldCats.indexOf(category)]||0);
 }
 for(const row of savedAccount.rows){if(!row.manual)row.cat=classify(row.desc)}
}
let s=account();
function save(){localStorage.setItem(key,JSON.stringify({currency:code,month,accounts}))}
function calc(s){let actual=cats.map(c=>round(s.rows.filter(r=>r.cat===c).reduce((a,r)=>a+r.amount,0)));let spent=round(actual.reduce((a,b)=>a+b,0)),pending=round(s.plan.reduce((a,b,i)=>a+Math.max(0,b-actual[i]),0)),closing=round(s.income-spent-pending);return {actual,spent,pending,closing,free:round(closing-s.goal)}}
const esc=v=>String(v).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const money=n=>new Intl.NumberFormat('zh-CN',{style:'currency',currency:code}).format(n);
const field=(title,id,v,min=0)=>'<label>'+title+'<input type="number" required min="'+min+'" max="999999999" step=".01" id="'+id+'" value="'+v+'"></label>';
const num=id=>Number(document.getElementById(id).value);
const card=(title,v)=>'<div class="card">'+title+'<strong>'+money(v)+'</strong></div>';
const btn=(label,p)=>'<button data-page="'+p+'">'+label+'</button>';
const curr=document.getElementById('currency'),main=document.getElementById('main'),nav=document.getElementById('nav');
curr.innerHTML=Object.keys(factors).map(c=>'<option>'+c+'</option>').join('');curr.value=code;
curr.onchange=()=>{code=curr.value;s=account();save();render()};
const monthInput=document.getElementById('month');monthInput.value=month;monthInput.onchange=()=>{if(!/^\d{4}-\d{2}$/.test(monthInput.value))return;month=monthInput.value;s=account();save();render()};
function breakdown(a){return '<div class="scroll"><table><tr><th>支出类别</th><th>整月预计</th><th>已记账</th><th>预算进度</th></tr>'+cats.map((c,i)=>'<tr><td>'+c+'</td><td>'+money(s.plan[i])+'</td><td>'+money(a.actual[i])+'</td><td>'+(a.actual[i]>s.plan[i]?'<span class="warn">超出 '+money(a.actual[i]-s.plan[i])+'</span>':'<progress max="'+(s.plan[i]||1)+'" value="'+a.actual[i]+'"></progress>')+'</td></tr>').join('')+'</table></div>'}
function groupedTransactions(){
 const groups=cats.map(category=>({
  category,
  rows:s.rows.map((row,index)=>({row,index})).filter(item=>item.row.cat===category)
 })).filter(group=>group.rows.length);
 return '<section><h2>分类支出汇总</h2><p>'+s.rows.length+' 笔交易，总支出 '+money(calc(s).spent)+'。展开类别可查看明细和修改分类。</p>'+
 groups.map(group=>{
  const total=round(group.rows.reduce((sum,item)=>sum+item.row.amount,0));
  return '<details class="transaction-group"><summary><strong>'+group.category+'</strong><span>'+group.rows.length+' 笔</span><b>'+money(total)+'</b></summary>'+
  '<div class="scroll"><table class="transactions"><tr><th>日期</th><th>描述</th><th>金额</th><th>分类</th><th>分类依据</th></tr>'+
  group.rows.map(({row,index})=>'<tr><td>'+esc(row.date)+'</td><td class="description">'+esc(row.desc)+'</td><td>'+money(row.amount)+'</td><td><select aria-label="修改分类" data-row="'+index+'">'+cats.map(c=>'<option '+(c===row.cat?'selected':'')+'>'+c+'</option>').join('')+'</select></td><td>'+esc(classificationReason(row))+'</td></tr>').join('')+
  '</table></div></details>';
 }).join('')+(s.rows.length?'':'<p>导入流水后，这里会显示各类别的总支出。</p>')+'</section>';
}
function render(){
let a=calc(s);nav.innerHTML=names.map((n,i)=>'<button class="'+(i===page?'on':'')+'" data-page="'+i+'">'+n+'</button>').join('');
let html='<small>'+month+'　/　'+code+' 独立账本</small><h1>'+names[page]+'</h1>';
if(page===0)html+='<div class="hero">本月可自由安排<b>'+money(a.free)+'</b><small>已预留剩余计划支出及目标结余</small></div><div class="grid">'+card('月初可用资金及本月收入',s.income)+card('本月已支出',a.spent)+card('预计月底结余',a.closing)+'</div><section><h2>本月消费分布</h2>'+breakdown(a)+'</section>'+btn('调整预计支出',1)+' '+btn('记一笔支出',2);
if(page===1)html+='<form id="plan"><section><h2>资金与储蓄目标</h2>'+field('本月可用资金（含收入）','income',s.income)+field('希望月底保留','goal',s.goal)+'</section><section><h2>选择预计支出</h2><p>勾选本月会发生的类别，填写整月总额。已记账的同类支出会抵扣相应计划。</p>'+cats.map((c,i)=>'<div><label><span><input type="checkbox" id="check'+i+'" '+(s.plan[i]?'checked':'')+'> '+c+'</span></label>'+field('预计金额','p'+i,s.plan[i])+'</div>').join('')+'</section><button class="primary">保存并分析预算</button></form>';
if(page===2)html+='<section><h2>记一笔支出</h2><form id="entry"><label>日期<input id="date" type="date" min="'+month+'-01" max="'+month+'-'+new Date(Number(month.slice(0,4)),Number(month.slice(5)),0).getDate()+'" value="'+month+'-01" required></label><label>商户或描述<input id="desc" required maxlength="150" placeholder="例如 Campus Cafe"></label>'+field('支出金额','amount','',0.01)+'<button class="primary">记入账本</button></form></section><section><h2>导入账单流水</h2><p>支持微信、支付宝及具有日期、描述、金额字段的 CSV、Excel。自动识别月份，确认预览后导入；无币种字段时采用页顶币种。</p><button id="clearDemo">清除本月模拟流水</button> <button id="template">下载示例 CSV</button> <label>选择流水文件<input type="file" id="csv" accept=".csv,.xlsx,.xls,text/csv"></label><p id="msg" role="status"></p></section>'+groupedTransactions();
if(page===3)html+='<div class="hero">预计月底结余<b>'+money(a.closing)+'</b><small>可用资金 − 已记账 − 尚待支付</small></div><div class="grid">'+card('尚待支付',a.pending)+card('目标结余',s.goal)+card('距目标的余量',a.free)+'</div><section><h2>计划与实际</h2>'+breakdown(a)+'<p>'+ (a.free<0?'若要达成结余目标，还需减少支出或增加资金 '+money(-a.free)+'。':'在维持结余目标的前提下，本月还可安排 '+money(a.free)+'。')+'</p></section>'+btn('试算一笔保费',4);
if(page===4)html+='<section><h2>新增保费对预算的影响</h2><p>输入 B 模块提供的报价。本次试算按计划之外的一次性保费计算。</p><form id="quote">'+field('新增保费 · '+code,'premium',s.premium)+'<button class="primary">更新试算</button></form></section><div class="grid">'+card('投保前预计结余',a.closing)+card('投保后预计结余',round(a.closing-s.premium))+card('投保后目标余量',round(a.free-s.premium))+'</div><section><h2>'+(a.free>=s.premium?'投保后仍可达成结余目标':'投保后距结余目标还差 '+money(s.premium-a.free))+'</h2><p>试算不会新增交易。可将本次结果交给保险与客服模块继续解释。</p><button id="export">导出保险模块数据（JSON）</button></section>';
main.innerHTML=html;bind();}
function go(p){page=p;render();window.scrollTo(0,0)}
document.addEventListener('click',e=>{if(e.target.hasAttribute('data-page'))go(+e.target.dataset.page)});
function download(name,type,data){let u=URL.createObjectURL(new Blob([data],{type})),a=document.createElement('a');a.href=u;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(u),1000)}
function parseCSV(text){let rows=[],row=[],v='',quoted=false;for(let i=0;i<text.length;i++){let c=text[i];if(c==='"'){if(quoted&&text[i+1]==='"'){v+='"';i++}else quoted=!quoted}else if(!quoted&&c===','){row.push(v);v=''}else if(!quoted&&c==='\n'){row.push(v.trim());rows.push(row);row=[];v=''}else v+=c}if(quoted)throw Error('CSV 引号不完整');if(row.length||v.trim()){row.push(v.trim());rows.push(row)}return rows.filter(r=>r.some(Boolean))}
function bind(){let el=id=>document.getElementById(id);
if(page===1){cats.forEach((_,i)=>{let box=el('check'+i),input=el('p'+i);input.disabled=!box.checked;box.onchange=()=>{input.disabled=!box.checked;if(box.checked)input.focus()}});el('plan').onsubmit=e=>{e.preventDefault();s.income=num('income');s.goal=num('goal');s.plan=cats.map((_,i)=>el('check'+i).checked?num('p'+i):0);save();go(3)}}
if(page===2){el('entry').onsubmit=e=>{e.preventDefault();let desc=el('desc').value.trim();if(!desc)return;s.rows.push({date:el('date').value,desc,amount:num('amount'),cat:classify(desc),source:'手动记账'});save();render()};main.querySelectorAll('[data-row]').forEach(x=>x.onchange=()=>{Object.assign(s.rows[x.dataset.row],{cat:x.value,manual:true});save();render()});
el('clearDemo').onclick=()=>{s.rows=s.rows.filter(r=>r.source!=='模拟流水');save();render();el('msg').textContent='本月模拟流水已清除。'};
el('template').onclick=()=>download('模拟流水-'+code+'.csv','text/csv','\uFEFFdate,description,amount,currency\n'+month+'-02,Campus Cafe,15,'+code+'\n'+month+'-02,Metro Pass,8,'+code+'\n');
el('csv').onchange=async e=>{
 let file=e.target.files[0];if(!file)return;
 let currency=code;
 try{
  let result=await readBill(file,currency),groups=new Map();
  for(let r of result.records){let k=r.currency+'|'+r.date.slice(0,7);groups.set(k,(groups.get(k)||0)+r.amount)}
  el('msg').innerHTML='<strong>已识别 '+result.records.length+' 笔支出</strong><br>'+[...groups].map(([k,v])=>esc(k)+'　'+v.toFixed(2)).join('<br>')+'<br>跳过收入等记录 '+result.skipped+' 笔，处理退款 '+result.refunds+' 笔。<br><button id="confirmImport" class="primary">确认导入</button>';
  el('confirmImport').onclick=()=>{
   let added=0,duplicates=0;
   let occurrences=new Map();
   for(let r of result.records){
    let base=JSON.stringify([r.date,r.desc,r.amount,r.currency]),n=(occurrences.get(base)||0)+1;occurrences.set(base,n);
    let k=r.currency+'|'+r.date.slice(0,7);
    if(!accounts[k]){accounts[k]=seed(r.currency);accounts[k].rows=[]}
    let target=accounts[k],importKey=base+n;
    if(target.rows.some(x=>x.importKey===importKey||(r.id&&x.externalId===r.id))){duplicates++;continue}
    target.rows.push({date:r.date,desc:r.desc,amount:r.amount,cat:classify(r.desc),importKey,externalId:r.id,source:'CSV'});added++;
   }
   code=result.records[0].currency;month=result.records[0].date.slice(0,7);s=account();curr.value=code;monthInput.value=month;save();render();
   el('msg').textContent='已导入 '+added+' 笔，跳过 '+duplicates+' 笔重复交易。已切换到 '+month+' '+code+'。';
  };
 }catch(err){el('msg').textContent=err.message}
 e.target.value='';
};}

if(page===4){el('quote').onsubmit=e=>{e.preventDefault();s.premium=num('premium');save();render()};el('export').onclick=()=>{let a=calc(s);download('insurance-budget.json','application/json',JSON.stringify({version:1,month,currency:code,premium:s.premium,targetBalance:s.goal,balanceBefore:a.closing,balanceAfter:round(a.closing-s.premium),surplusAfter:round(a.free-s.premium),meetsTarget:a.free>=s.premium},null,2))}}}
render();
