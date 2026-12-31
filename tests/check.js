// npm install, npx playwright install chromium, then: npm test
const {chromium}=require('playwright'),http=require('http'),fs=require('fs'),path=require('path');
const root=path.join(__dirname,'../site');let bad=0;
const ok=(name,got,want)=>{const pass=want instanceof RegExp?want.test(got):got===want;if(!pass)bad++;console.log(pass?'ok  ':'FAIL',name,pass?'':`\n     got  ${got}\n     want ${want}`)};
const FORM='https://docs.google.com/forms/d/e/TEST/viewform?usp=pp_url&entry.1=SUGGESTION';
// the page is served with a test form link, so the suggestion links can be checked without a real form
const server=http.createServer((q,s)=>{const f=['/words.json','/kwf.json','/multi.html'].includes(q.url)?q.url.slice(1):'index.html';s.setHeader('content-type',f.endsWith('json')?'application/json':'text/html');const t=fs.readFileSync(path.join(root,f),'utf8');s.end(f==='index.html'?t.replace(/const FORM='[^']*'/,()=>`const FORM='${FORM}'`):t)}).listen(0,async()=>{
  const b=await chromium.launch(),p=await b.newPage({viewport:{width:1180,height:860}});p.setDefaultTimeout(8000);p.on('pageerror',e=>ok('no script errors',e.message,''));
  await p.goto(`http://localhost:${server.address().port}/`);await p.waitForFunction(()=>!/Loading/.test(document.getElementById('known').textContent));await p.waitForTimeout(1200);
  const fresh=async()=>{if(!await p.isVisible('#clear'))return;await p.click('#clear');await p.click('#sure')};
  const report=async()=>(await p.innerText('#report')).replace(/\s+/g,' ');
  ok('empty page offers Paste',await p.innerText('#copy'),'Paste');
  for(const[i,n]of[[0,'tanaga'],[1,'dalit'],[2,'diyona'],[3,'awit']]){await p.click('#s'+i).catch(()=>{});ok(`example fits the ${n}`,await report(),new RegExp(`Fits the ${n}`));await fresh()}
  const pair=async(a,c,want)=>{await p.fill('#text',a+'\n'+c);ok(`${a} / ${c}`,await report(),new RegExp('^Stanza 1: aa,.*? '+want))};
  await pair('ánim','balíw','karaniwan');await pair('sagíp','panhík','tudlikan');await pair('bagà','sigà','pantigan');await pair('inalám','pahám','dalisay');await pair("kapre't",'kampánte','tudlikan');await pair('bayang','lában','dalisay');await fresh();
  await p.fill('#text','aswang');await p.click('#clear');await p.click('#stay');ok('New poem asks first',await p.inputValue('#text'),'aswang');await p.click('#clear');await p.click('#sure');ok('and clears once confirmed',await p.inputValue('#text'),'');await p.click('#undo');ok('and can still be undone',await p.inputValue('#text'),'aswang');await fresh();
  await p.click('nav a[href="#info"]');
  await p.click('h1 a');ok('four tabs',(await p.innerText('nav')).trim().split(/\s+/).join(),'Tulkit,Hanap-Tugma,Gabay,About');ok('logo opens the Tulkit',await p.evaluate(()=>location.hash),'#tulkit');
  const def=async(w,want)=>{await p.fill('#q',w);ok(`default reading of ${w}`,(await p.innerText('#reads [aria-pressed=true]')).split('\n')[0],want)};
  await def('hindi','hindî');await def('ikaw','ikáw');await def('bata','batà');await def('inasal','inasál');
  await p.fill('#q','nagpapakatatagong');ok('long words stay on one line',String(await p.$$eval('#reads button',a=>a.every(b=>{const r=document.createRange();r.selectNodeContents(b.firstChild);return r.getClientRects().length===1}))),'true');
  await p.fill('#text','quota\nquarantine\nQuezon\nParañaque\nQuiapo\nquickie');ok('qu and its vowel are one syllable',(await p.$$eval('#mirror i',a=>a.map(x=>x.textContent))).join(),'2,4,2,4,3,2');
  await p.fill('#text','selfie\nnag-selfie\nselfieng\nMichael\nheaven');ok('English words count as spoken',(await p.$$eval('#mirror i',a=>a.map(x=>x.textContent))).join(),'2,3,2,2,2');
  await p.fill('#q','pusò');ok('a rhyme links to its definition',await p.getAttribute('#hits .words a','href'),/^https:\/\/diksiyonaryo\.ph\/search\/[a-z-]+#./);
  await p.fill('#q','bata');await p.click('#reads .ask');ok('the question mark opens the types of bigkas',String(await p.evaluate(()=>{const t=document.getElementById('types').getBoundingClientRect().top;return location.hash+(t>=0&&t<innerHeight)})),'#typestrue');await p.click('h1 a');
  for(const[h,at]of[['Antas ng tugmaan','antas'],['Sukat at Sesura','sukat'],['Hanap-Tugma','tugma']]){await p.locator('aside h2',{hasText:h}).locator('.ask').click();ok(`the question mark beside ${h} opens Info`,String(await p.evaluate(x=>{const t=document.getElementById(x).getBoundingClientRect().top;return location.hash+(t>=-1&&t<innerHeight)},at)),`#${at}true`);await p.click('h1 a')}
  await p.fill('#text','ang matapang');ok('the panel shows how the last word sounds',(await p.innerText('#reads')).replace(/\s+/g,' '),/matápang ma TA pang \(malumay\) meaning/);await fresh();
  await p.fill('#q','bata');ok('impit is named',(await p.innerText('#reads')).replace(/\s+/g,' '),/batà BA ta \+ impit \(malumi\) meaning batâ ba TA \+ impit \(maragsa\)/);
  await p.fill('#q','kita');ok('a listed word offers its listed readings, by name and sound',(await p.innerText('#reads')).replace(/\s+/g,' '),/kíta KI tah \(malumay\) meaning kitá ki TAH \(mabilis\) meaning Other bigkas$/);await p.click('#reads [data-all]');ok('and the others when asked',String(await p.locator('#reads [data-b]').count()),'4');
  await p.fill('#q','baka');ok('each bigkas links to its own meaning',(await p.$$eval('#reads .rd a',a=>a.map(x=>decodeURIComponent(x.href.split('/').pop())))).join(' '),/baka#bá•ka .*baka#ba•kâ/);
  await p.context().grantPermissions(['clipboard-read','clipboard-write']);await p.fill('#title','Pusò & <Diwa>');await p.fill('#text','Una\nIkalawa\n\nIkatlo');await p.click('#copy');await p.waitForSelector('#msg:not([hidden])');
  const clip=await p.evaluate(async()=>{const[i]=await navigator.clipboard.read(),get=async t=>(await i.getType(t)).text();return{html:await get('text/html'),text:(await get('text/plain')).replace(/\r/g,'')}});
  ok('the copied title is bold',clip.html,/<b[^>]*>Pusò &amp; &lt;Diwa&gt;<\/b><br><br>Una<br>Ikalawa<br><br>Ikatlo/);ok('plain text is copied too',clip.text,'Pusò & <Diwa>\n\nUna\nIkalawa\n\nIkatlo');
  // sukat and sesura, typed in, with and without an anyo
  const verse=async()=>(await p.innerText('#verse')).replace(/\s+/g,' ');
  await fresh();await p.fill('#text','Doon po sa amin, bayan ng San Roque\nMay apat na pulubi');await p.fill('#size','12');await p.click('#apply');
  ok('sukat is checked on its own',await verse(),/Line 2 has 7 syllables, needs 12/);
  await p.fill('#text','Doon po sa amin, bayan ng San Roque');await p.fill('#pause','6/6');await p.click('#apply');ok('a good sesura passes',await verse(),/Every line has 12 syllables\. 6\/6 falls between words in every line/);
  await p.fill('#pause','4/4/4');await p.click('#apply');ok('a sesura only has to fall between words',await verse(),/4\/4\/4 falls between words in every line/);
  await p.fill('#pause','5 - 7');await p.click('#apply');ok('a sesura inside a word is named',await verse(),/Line 1: 5\/7 divides “amin”/);ok('the break inside a word is drawn',await p.$$eval('#mirror s.in',a=>a.map(x=>x.previousSibling.textContent.slice(-2)+'|'+x.nextSibling.textContent.slice(0,3)).join()),' a|min');
  await p.fill('#pause','6/4');await p.click('#apply');ok('a sesura must add up',await p.innerText('#sum2'),'6/4 adds up to 10, not 12.');
  await p.fill('#pause','6/a');await p.click('#apply');ok('invalid characters are named',await p.innerText('#sum2'),/^Invalid characters/);
  await p.fill('#size','');await p.fill('#pause','6/6');await p.click('#apply');ok('the message clears',await p.textContent('#sum2'),'');ok('a sesura alone sets the sukat',await verse(),/12 syllables\. 6\/6 falls/);
  await p.fill('#pause','4/8');ok('nothing changes before Apply',await verse(),/6\/6 falls/);await p.press('#pause','Enter');ok('Enter applies too',await verse(),/4\/8/);
  await p.click('#wipe');ok('Delete turns the checks off',(await p.inputValue('#pause'))+/line/i.test(await verse())+await p.isVisible('#wipe'),'falsefalse');
  await p.fill('#size','1x');await p.click('#apply');ok('a sukat must be a number',await p.innerText('#sum2'),/^Invalid characters/);
  await fresh();ok('a new poem turns the checks off',await p.inputValue('#size')+await p.inputValue('#pause'),'');
  await p.click('#s3');ok('no sesura lines until one is applied',String(await p.locator('#mirror s').count()),'0');await p.fill('#pause','6/6');await p.click('#apply');
  ok('the sesura is drawn between words',(await p.$$eval('#mirror s',a=>a.map(x=>x.previousSibling.textContent.trim().split(' ').at(-1)))).join(' '),'hatinggabi, eskinita’y dayong order');
ok('the awit example is 6/6',await verse(),/6\/6 falls between words in every line/);ok('the awit shows its own sukat',await p.inputValue('#size')+await p.evaluate(()=>document.getElementById('size').readOnly),'12true');await p.click('#wipe');ok('Delete keeps the sukat of the awit',await p.inputValue('#size')+await p.isVisible('#wipe'),'12false');
  await p.click('#f-awit');await p.fill('#size','8');await p.click('#apply');await p.click('#f-awit');const during=await p.inputValue('#size');await p.click('#f-awit');ok('a typed sukat comes back after an anyo',during+' '+await p.inputValue('#size'),'12 8');await fresh();
  await p.fill('#text','aswang');if(!await p.isVisible('#f-shakespearean'))await p.click('#an');for(const[f,n]of[['shakespearean','Sonetong Shakespearean'],['petrarchan','Sonetong Petrarchan']]){await p.click('#f-'+f);ok(`${n} has its own button`,await p.innerText('#forms [aria-pressed=true]')+' | '+await p.innerText('#an'),`${n} | Check the anyo`)}await fresh();
  await p.hover('#lv3');ok('hovering an antas defines it',await p.innerText('#tip'),/^Pantigan, plus/);await p.fill('#text','aswang');if(!await p.isVisible('#f-dalit'))await p.click('#an');
  await p.hover('#f-dalit');ok('hovering an anyo defines it',await p.innerText('#tip'),/^Four lines of eight syllables/);await p.hover('#title');ok('the definition goes away',String(await p.isVisible('#tip')),'false');
  await fresh();await p.click('#s3');const open=await p.innerText('#forms [aria-pressed=true]');await p.click('#an');await p.waitForTimeout(100);ok('closing the anyo turns it off',open+' > '+await p.locator('#forms [aria-pressed=true]').count()+/awit/i.test(await report())+await p.inputValue('#size'),'Awit > 0false');
  await p.evaluate(()=>location.hash='about');for(const[i,k]of[[0,'@misc{deleon2026tulatulkit,']]){await p.locator('.cite button').nth(i).click();await p.waitForFunction(async k=>(await navigator.clipboard.readText()).startsWith(k),k);const t=(await p.evaluate(()=>navigator.clipboard.readText())).replace(/\r/g,'');ok('BibTeX copies whole: '+k,String(t.endsWith('\n}')&&(t.match(/\{/g).length===t.match(/\}/g).length)),'true')}await p.evaluate(()=>location.hash='tulkit');
  await p.fill('#text','isa\ndalawa');if(!await p.isVisible('#f-sestina'))await p.click('#an');await p.click('#f-sestina');ok('sestina words have capital letters',(await p.$$eval('#mirror b',a=>a.map(x=>x.textContent))).join('')+(await report()).match(/: (\w+)/)[1],'ABAB');await p.click('#f-sestina');ok('rhymes have small letters',(await p.$$eval('#mirror b',a=>a.map(x=>x.textContent))).join(''),'aa');
  await p.fill('#text','aso pusa ko\nmahal ko ang bayan ko\naso pusa ka\n\naso pusa ko');if(!await p.isVisible('#f-haiku'))await p.click('#an');await p.click('#f-haiku');
  ok('haiku needs no rhyme',await report(),/^Stanza 1: 5\/7\/5 Fits the haiku\. Stanza 2: 5 1 line here, the form needs 3\.$/);ok('haiku shows its sukat, not rhymes',await p.inputValue('#size')+await p.locator('#mirror b').count()+await p.isDisabled('#pause'),'5/7/50true');
  await p.click('#f-tanka');ok('tanka needs five lines',await report(),/3 lines here, the form needs 5/);await p.fill('#text','aso pusa ko\nmahal ko ang bayan ko\naso pusa ka\nmahal ko ang bayan ko\nmahal ko ang bayan');ok('tanka counts each line',await report(),/Line 5 has 6 syllables, needs 7/);await p.click('#f-tanka');ok('rhymes come back after a tanka',String(await p.locator('#mirror b').count())+await p.isDisabled('#pause'),'5false');
  // the first click must land while the poem still has the cursor
  await p.fill('#text','ang bata');await p.click('#reads [data-b=mabilis]');ok('first click picks a bigkas',await p.getAttribute('#reads [data-b=mabilis]','aria-pressed'),'true');
  const caps=async()=>[await p.innerText('#mirror i'),(await p.$$eval('#whole button',a=>a.map(b=>b.firstChild.textContent+(b.getAttribute('aria-pressed')==='true'?'*':'')))).join(' ')].join(' | ');
  await p.fill('#text','sa GMA');ok('a word can be initials',await caps(),'2 | GMA* G.M.A.');
  await p.click('#whole [data-ini]');ok('initials are read by letter',await caps(),'4 | GMA G.M.A.*');ok('and the poem keeps its word',await p.inputValue('#text'),'sa GMA');
  await p.fill('#text',"sa GMA't");ok("initials keep their reading with 't",(await caps()).slice(0,1),'4');
  await p.fill('#text','sa gma');ok('small letters work too',await caps(),'4 | gma G.M.A.*');await p.click('#whole [data-cut="0"]');ok('initials can be turned off',await caps(),'2 | gma* G.M.A.');
  await p.fill('#text','ang saging');await p.click('#whole [data-ini]');ok('a word in -ng can be initials',(await caps()).split(' | ')[1],'saging sagin sagi S.A.G.I.N.G.*');await p.click('#whole [data-cut="0"]');ok('and a whole word again',(await caps()).split(' | ')[1],'saging* sagin sagi S.A.G.I.N.G.');
  for(const[t,root,joined]of[["ang kapre't","kapreKAP reh (+ 't)","kapretKAP ret (contraction)"],["ang hindi'y","hindihin DI + impit (+ 'y)","hindiyhin DIY (contraction)"],["ang ba't","baBA + impit (+ 't)","batBAT (contraction)"]]){
    const on=()=>p.$$eval('#whole button',a=>a.filter(b=>b.getAttribute('aria-pressed')==='true').map(b=>b.textContent).join());
    await p.fill('#text',t);ok('default variation of '+t,await on(),t==="ang ba't"?joined:root);await p.click('#whole [data-cut="9"]');ok('its contraction',await on(),joined);await p.click('#whole [data-cut="0"]');ok('and its root',await on(),root)}
  await p.fill('#q','arkipelago');ok('arkipelago is stressed at the end',(await p.innerText('#reads [aria-pressed=true]')).replace(/\s+/g,' '),'arkipelagó ar ki pe la GOH (mabilis)');
  await p.fill('#text','sa BGC');ok('initials are said by letter',(await p.innerText('#reads')).replace(/\s+/g,' '),/bi dyi SIH \(mabilis\)/);ok('no vowels means initials',await caps(),'4 | B.G.C.*');
  await p.fill('#text','Ang gma ay bata');await p.click('#mirror i');ok('every word gets the option',(await p.$$eval('#rows [data-ini]',a=>a.map(x=>x.textContent))).join(),'A.N.G.,G.M.A.,A.Y.,B.A.T.A.');
  await p.click('#rows [data-ini=gma]');ok('a word inside the line can be initials',await p.innerText('#mirror i'),'7');await p.click('#rows [data-ini=gma]');ok('and back',await p.innerText('#mirror i'),'5');
  await p.fill('#text','sa GMA');{const m=await p.locator('#mirror mark').boundingBox();await p.mouse.click(m.x+m.width/2,m.y+m.height/2)}
  ok('variation buttons line up with bigkas',String(await p.evaluate(()=>{const x=s=>[...document.querySelectorAll(s)].slice(0,2).map(e=>{const r=e.getBoundingClientRect();return Math.round(r.left)+'-'+Math.round(r.right)}).join();const l=s=>Math.round(document.querySelector(s).getBoundingClientRect().left),r=s=>Math.round(Math.max(...[...document.querySelectorAll(s)].map(e=>e.getBoundingClientRect().right)));return l('#picks button')===l('#link button')&&r('#picks .rd')===r('#link button')})),'true');
  await p.click('#link [data-ini]');ok('the last word gets the option where it is tapped',await p.innerText('#mirror i')+' '+await p.getAttribute('#link [data-ini]','aria-pressed'),'4 true');await p.click('#link [data-cut="0"]');ok('and it turns off there',await p.innerText('#mirror i'),'2');await p.keyboard.press('Escape');
  await p.fill('#q','SSS');await p.click('#whole [data-ini]');ok('initials work in a typed word',await p.getAttribute('#whole [data-ini]','aria-pressed'),'true');
  await p.fill('#text','ang unibersong');await p.click('#whole [data-cut="0"]');ok('first click picks a reading',await p.getAttribute('#whole [data-cut="0"]','aria-pressed'),'true');
  await p.fill('#text','ang bata');const[dict]=await Promise.all([p.context().waitForEvent('page'),p.click('#hits .words a')]);ok('a rhyme opens the dictionary',dict.url()||'',/^(about:blank|https:\/\/diksiyonaryo\.ph)/);await dict.close();ok('and leaves the poem alone',await p.inputValue('#text'),'ang bata');
  const many=await p.locator('#hits .words a').count();await p.click('#hits .more');ok('Show more works',String(await p.locator('#hits .words a').count()>many),'true');
  const link=async s=>new URL(await p.getAttribute(s,'href')).searchParams.get('entry.1');
  ok('feedback link below the sheet',String(await p.isVisible('#early a'))+(await link('#early a')),'true');
  await p.fill('#text','ang movie');await p.click('#mirror i');ok('no suggestion before a correction',String(await p.isVisible('#send')),'false');
  await p.click('#rows [data-k=movie][data-d="-1"]');ok('a corrected count fills in the form',String(await p.isVisible('#send'))+' '+await link('#send'),'true movie: counted as 3, should be 2');
  await p.evaluate(()=>location.hash='about');ok('About links to an empty form',String(await p.isVisible('#suggest a'))+(await link('#suggest a')),'true');
  await p.evaluate(()=>location.hash='tulkit');await p.fill('#text','ang bata');
  const sorted=async s=>String(await p.$$eval(s+' .words',a=>a.length>0&&a.every(d=>{const w=[...d.querySelectorAll('a')].map(x=>x.textContent.normalize('NFD').toLowerCase().replace(/[^a-z]/g,''));return w.join()===[...w].sort().join()})));
  ok('rhymes are alphabetical',await sorted('#hits'),'true');await p.click('#hits .more >> nth=0');ok('and stay so after Show more',await sorted('#hits'),'true');
  await p.click('nav a[href="#hanap-tugma"]');await p.fill('#fq','bayang');ok('the page finds rhymes',await sorted('#fhits'),'true');
  const lit=s=>p.$$eval(s+' [aria-pressed=true]',a=>a.map(x=>x.textContent).join());ok('with its variations',await lit('#fwhole'),'bayanBA yan (+ g)');
  await p.click('#fwhole [data-ini]');ok('which can be changed',await lit('#fwhole'),'B.A.Y.A.N.G.bi ey way ey en dyi (initialism)');await p.fill('#fq','bata');await p.click('#freads [data-b=mabilis]');ok('and its bigkas',await lit('#freads'),'batába TAH (mabilis)');
  const few=await p.locator('#fhits a').count();await p.click('#fhits .more >> nth=0');ok('and it shows more',String(await p.locator('#fhits a').count()>few),'true');ok('without touching the poem',await p.inputValue('#text'),'ang bata');
  await p.fill('#fq','kahoy');ok('a word only KWF has opens there',decodeURIComponent(await p.getAttribute('#freads .rd a','href')),'https://kwfdiksiyonaryo.ph/?query=káhoy');await p.fill('#fq','bahay');ok('any other opens diksiyonaryo.ph',await p.getAttribute('#freads .rd a','href'),/^https:\/\/diksiyonaryo\.ph\/search\/bahay/);
  await p.click('nav a[href="#tulkit"]');await fresh();await p.fill('#text','aswang');if(!await p.isVisible('#f-terza'))await p.click('#an');await p.click('#f-terza');
  const tz=async(name,t,want)=>{await p.fill('#text',t);ok('terza rima '+name,await report(),want)};
  const t1='bayan\npusò\nharáyan\n\nbukò\nbundok\ntukò'; // aba bcb
  await tz('waits for its next line',t1,/^Terza Rima: aba bcb.*6 lines\. Line 7 rhymes with line 5\. It can also be the last line\.$/);
  await tz('closes with one line',t1+'\n\nlundok',/^Terza Rima: aba bcb c.*Fits the Terza Rima\.$/);
  await tz('closes with a couplet',t1+'\n\nlundok\nusok',/^Terza Rima: aba bcb cc.*Fits the Terza Rima\.$/);
  await tz('catches a broken link','bayan\npusò\nharáyan\n\nbundok\nulan\nusok',/Line 4 should rhyme with line 2\./);
  await tz('needs stanzas of three','bayan\npusò\n\nharáyan\nbukò',/Stanza 1 has 2 lines, needs 3\./);
  await p.click('#f-terza');await fresh();await p.click('nav a[href="#hanap-tugma"]');
  // Tugmaang Pa-rap: patinigan is two or more matching vowels with the same bigkas; other long matches are assonance
  const under=w=>p.$$eval('#fhits h3',(a,w)=>a.filter(h=>[...h.nextElementSibling.querySelectorAll('a span')].some(x=>x.textContent===w)).map(h=>h.textContent).join(),w);
  const basis=async()=>(await p.innerText('#basis')).trim()+' '+await p.getAttribute('#basis a','href');ok('the page says whose rules it follows',await basis(),/Almario\. \? #tugma$/);ok('and how to type foreign words',await p.innerText('#spell'),'Respell foreign words in Filipino for best results: cellphone → selfon');await p.click('#mode [data-m=rap]');ok('and that pa-rap follows rap',await basis(),/battle rap\. \? #multi$/);await p.fill('#fq','buhay');await p.click('#rap [data-s="0"]');ok('pa-rap finds patinigan',await under('úlam'),'Patinigan: 2 syllables match');ok('and keeps a different bigkas apart',await under('buwán'),'Assonance, different bigkas: 2 syllables match');
  await p.fill('#fq','kahapon');ok('and longer matches come first',await p.innerText('#fhits h3 >> nth=0'),'Patinigan: 3 syllables match');await p.click('#mode [data-m=tula]');await p.fill('#fq','buhay');ok('the traditional rhymes are still there',await p.innerText('#fhits h3 >> nth=0'),'Dalisay');
  await p.click('h1 a');await fresh();await p.fill('#text','bayan\nbuhay\ntahanan\nkulay');ok('with no antas selected, the highest names the padron',await report(),/^Stanza 1: abab, salitan, dalisay/);
  for(const[n,want]of[[0,/^Stanza 1: aaaa, isahan, tudlikan/],[1,/^Stanza 1: aaaa, isahan, tudlikan/],[2,/^Stanza 1: abab, salitan, dalisay/],[3,/^Stanza 1: abab, salitan, dalisay/]]){await p.click('#lv'+n);ok(`the selected antas names the padron (${n})`,await report(),want)}await p.click('#lv3');await fresh();
  ok('no empty box under the sheet',String(await p.isVisible('#puna')),'false');await p.fill('#text','bayan\nbuhay');ok('the comments sit right under the sheet',String(await p.evaluate(()=>{const r=x=>document.getElementById(x).getBoundingClientRect(),d=r('puna').top-r('page').bottom;return d>=0&&d<20&&r('hint').top>=r('puna').bottom})),'true');await fresh();
  await p.evaluate(()=>location.hash='multi');await p.waitForTimeout(150);ok('the pa-rap page loads its text',await p.innerText('#multitext h2'),'Tugmaang Pa-rap');ok('under Gabay',await p.innerText('nav [aria-current]'),'Gabay');
  await p.evaluate(()=>location.hash='hanap-tugma');for(const w of[390,1180]){await p.setViewportSize({width:w,height:800});const y=[];for(const m of['tula','rap']){await p.click(`#mode [data-m=${m}]`);y.push((await p.locator('#fq').boundingBox()).y)}ok(`the word box stays in place at ${w}`,String(y[1]),String(y[0]))}
  await p.setViewportSize({width:390,height:800});for(const v of['tulkit','hanap-tugma','info','multi','about']){await p.evaluate(x=>location.hash=x,v);await p.waitForTimeout(150);ok(`${v} fits a phone`,String(await p.evaluate(()=>document.documentElement.scrollWidth)),'390')}
  console.log(bad?`${bad} failed`:'All passed');process.exit(bad?1:0)});
