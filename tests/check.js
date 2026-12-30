// npm install, npx playwright install chromium, then: npm test
const {chromium}=require('playwright'),http=require('http'),fs=require('fs'),path=require('path');
const root=path.join(__dirname,'../site');let bad=0;
const ok=(name,got,want)=>{const pass=want instanceof RegExp?want.test(got):got===want;if(!pass)bad++;console.log(pass?'ok  ':'FAIL',name,pass?'':`\n     got  ${got}\n     want ${want}`)};
const FORM='https://docs.google.com/forms/d/e/TEST/viewform?usp=pp_url&entry.1=SUGGESTION';
// the page is served with a test form link, so the suggestion links can be checked without a real form
const server=http.createServer((q,s)=>{const f=q.url==='/words.json'?'words.json':'index.html';s.setHeader('content-type',f.endsWith('json')?'application/json':'text/html');const t=fs.readFileSync(path.join(root,f),'utf8');s.end(f==='index.html'?t.replace(/const FORM='[^']*'/,()=>`const FORM='${FORM}'`):t)}).listen(0,async()=>{
  const b=await chromium.launch(),p=await b.newPage({viewport:{width:1180,height:860}});p.setDefaultTimeout(8000);p.on('pageerror',e=>ok('no script errors',e.message,''));
  await p.goto(`http://localhost:${server.address().port}/`);await p.waitForFunction(()=>!/Loading/.test(document.getElementById('known').textContent));await p.waitForTimeout(1200);
  const report=async()=>(await p.innerText('#report')).replace(/\s+/g,' ');
  ok('empty page offers Paste',await p.innerText('#copy'),'Paste');
  for(const[i,n]of[[0,'tanaga'],[1,'dalit'],[2,'diyona'],[3,'awit']]){await p.click('#s'+i).catch(()=>{});ok(`example fits the ${n}`,await report(),new RegExp(`Fits the ${n}`));await p.click('#clear')}
  const pair=async(a,c,want)=>{await p.fill('#w1',a);await p.fill('#w2',c);ok(`${a} / ${c}`,await p.innerText('#verdict'),want)};
  await p.click('nav a[href="#info"]');
  await pair('ánim','balíw',/^Karaniwan/);await pair('sagíp','panhík',/^Tudlikan/);await pair('bagà','sigà',/^Pantigan/);await pair('inalám','pahám',/^Dalisay/);await pair("kapre't",'kampánte',/^Tudlikan/);await pair('bayang','lában',/^Dalisay/);
  await p.click('h1 a');ok('logo opens the Tulkit',await p.evaluate(()=>location.hash),'#tulkit');
  const def=async(w,want)=>{await p.fill('#q',w);ok(`default reading of ${w}`,(await p.innerText('#reads [aria-pressed=true]')).split('\n')[0],want)};
  await def('hindi','hindî');await def('ikaw','ikáw');await def('bata','batà');
  await p.fill('#q','nagpapakatatagong');ok('long words stay on one line',String(await p.$$eval('#reads button',a=>a.every(b=>{const r=document.createRange();r.selectNodeContents(b.firstChild);return r.getClientRects().length===1}))),'true');
  await p.fill('#text','quota\nquarantine\nQuezon\nParañaque\nQuiapo\nquickie');ok('qu and its vowel are one syllable',(await p.$$eval('#mirror i',a=>a.map(x=>x.textContent))).join(),'2,4,2,4,3,2');
  // the first click must land while the poem still has the cursor
  await p.fill('#text','ang bata');await p.click('#reads [data-b=mabilis]');ok('first click picks a bigkas',await p.getAttribute('#reads [data-b=mabilis]','aria-pressed'),'true');
  await p.fill('#text','ang unibersong');await p.click('#whole [data-cut="0"]');ok('first click picks a reading',await p.getAttribute('#whole [data-cut="0"]','aria-pressed'),'true');
  await p.fill('#text','ang bata ');await p.click('#hits .words button');ok('first click adds a rhyme',await p.inputValue('#text'),/^ang bata \S+/);
  const link=async s=>new URL(await p.getAttribute(s,'href')).searchParams.get('entry.1');
  await p.fill('#text','ang selfie');await p.click('#mirror i');ok('no suggestion before a correction',String(await p.isVisible('#send')),'false');
  await p.click('#rows [data-k=selfie][data-d="-1"]');ok('a corrected count fills in the form',String(await p.isVisible('#send'))+' '+await link('#send'),'true selfie: counted as 3, should be 2');
  await p.evaluate(()=>location.hash='about');ok('About links to an empty form',String(await p.isVisible('#suggest a'))+(await link('#suggest a')),'true');
  await p.setViewportSize({width:390,height:800});for(const v of['tulkit','info','about']){await p.evaluate(x=>location.hash=x,v);await p.waitForTimeout(150);ok(`${v} fits a phone`,String(await p.evaluate(()=>document.documentElement.scrollWidth)),'390')}
  console.log(bad?`${bad} failed`:'All passed');process.exit(bad?1:0)});
