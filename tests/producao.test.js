// Testes da aba Produção (modo local). Uso: node tests/producao.test.js   (SHOT=pasta salva imagens)
const {chromium}=require('playwright');
const abrirAdd=async p=>{await p.evaluate(()=>document.querySelectorAll('.cfgAddOff').forEach(x=>x.classList.remove('cfgAddOff')))};
const FILE='http://127.0.0.1:8765/index.html';
const R=[];const ok=(c,m)=>{if(!c)throw new Error(m)};
const HJ=(()=>{const d=new Date();return d.getFullYear()+"-"+String(d.getMonth()+1).padStart(2,"0")+"-"+String(d.getDate()).padStart(2,"0")})();
const base=(o={})=>Object.assign({cfg:{lim:{"Vários":1000,"Múltiplos":1000,"Itens Únicos":100,"Maiores/Pesados":10},and:true,gap:30,tol:15,turnos:{1:{ini:7,fim:16},2:{ini:16,fim:23}}},
 gals:["RC","G2"],metasDia:{},ops:[{m:"CL001",n:"Coleta Um",t:1,g:"RC"},{m:"CL009",n:"Zé Coleta",t:1,g:"RC"}],
 prodPes:[{id:"p1",m:"PR001",n:"Ana Souza",g:"RC"},{id:"p2",m:"PR002",n:"Bruno Lima",g:"RC"},{id:"p3",m:"PR003",n:"Carla Dias",g:"RC"}],
 ges:[],waves:[],gal:"RC",off:false,man:{log:[]}},o);
async function page(b,state,vp){const ctx=await b.newContext({viewport:vp||{width:1366,height:900}});const p=await ctx.newPage();p.errors=[];p.on('pageerror',e=>p.errors.push(e.message));
 await p.addInitScript(()=>{window.__semFesta=1});
 await ctx.addInitScript(([s])=>{if(!sessionStorage.__seeded){sessionStorage.__seeded=1;localStorage.clear();if(s)localStorage.setItem("rcondas.v2",s)}},[state?JSON.stringify(state):null]);
 await p.route(/fonts\.(googleapis|gstatic)\.com/,r=>r.abort());await p.goto(FILE);await p.waitForTimeout(200);return p}
const st=p=>p.evaluate(()=>JSON.parse(localStorage.getItem("rcondas.v2")));
async function T(name,fn){if(process.env.ONLY&&!process.env.ONLY.split(",").some(k=>name.startsWith(k+" ")))return;const t0=Date.now();try{await fn();R.push(["PASS",name,Date.now()-t0])}catch(e){R.push(["FALHA",name,e.message.slice(0,1500)])}}
async function dis(p,c){await p.evaluate(c=>{go('cfg');document.querySelector('#csub [data-c="'+c+'"]').click()},c||'cpd');await p.evaluate(()=>{document.getElementById('cpdTu').open=true});await p.waitForTimeout(120)}
async function emb(p,v){await p.evaluate(v=>{go('ind');document.querySelector('#gsub [data-gs="pd"]').click()},v);await p.waitForTimeout(150)}
async function posto(p,nome,andar,at,extra){await dis(p);await p.fill('#pdDq',nome);await p.waitForTimeout(80);
 await p.locator('#pdDl [data-pded]').first().click();await p.check(`.pdEd input[name="pdAn"][value="${andar}"]`);await p.check(`.pdEd input[name="pdAt"][value="${at}"]`);
 if(extra)await extra();await p.click('.pdEd [type="submit"]');await p.waitForTimeout(120)}
async function bipar(p,cod,wns){await p.click('.tab[data-t="prod"]');await p.evaluate(()=>pdSubPr('bip'));const cur=await p.inputValue('#pdP');if(cur!==cod){await p.fill('#pdP',cod);await p.waitForTimeout(80)}
 for(const w of wns){await p.fill('#pdW',String(w));await p.press('#pdW','Enter');await p.waitForTimeout(60)}}
(async()=>{const b=await chromium.launch();const SHOT=process.env.SHOT;

await T("P01 Abas: Operação virou Coleta e Produção aparece com Bipar e Distribuição",async()=>{const p=await page(b,base());
 const tabs=await p.$$eval('.tab[data-t]',x=>x.map(e=>e.textContent.trim()));ok(tabs.includes("Coleta")&&tabs.includes("Embalagem")&&!tabs.includes("Operação"),"abas: "+tabs);
 await p.click('.tab[data-t="prod"]');ok(await p.isVisible('#pdP'),'campo do operador');ok((await p.textContent('#ttl')).includes('Embalagem'),'título');ok(!(await p.isVisible('#pdDisV')),'Produção não deveria mostrar o cadastro');
 await dis(p);ok(await p.isVisible('#cpd'),'cadastro da embalagem na Config');ok(!(await p.evaluate(()=>document.getElementById('gsPd').classList.contains('hide'))),'subaba escondida');
 ok(!p.errors.length,p.errors.join(';'))});

await T("P24 Excluir bipagem e volta automática da ausência ao bipar",async()=>{const now=Date.now();const p=await page(b,base({prodAus:[{id:"pa1",oid:"p1",mot:"Reunião",ini:now-20*6e4,fim:null,g:"RC"}]}));
 await p.click('.tab[data-t="prod"]');await posto(p,'Ana','terreo','mesa');
 await p.evaluate(()=>{PAUS=(S.prodAus||[]).map(a=>({...a}))});
 await bipar(p,'PR001',['8001']);ok((await p.textContent('#pdMsg')).includes('voltou da ausência'),'aviso de volta: '+await p.textContent('#pdMsg'));
 await bipar(p,'PR001',['8002']);let s=await st(p);
 ok(s.prodB.length===2,'bipagens '+s.prodB.length);ok(s.prodAus[0].fim,'a ausência continuou aberta depois de bipar');
 ok(await p.locator('#pdL [data-pdbx]').count()===2,'botão Excluir');
 await p.locator('#pdL [data-pdbx]').first().click();await p.waitForTimeout(60);ok((await p.textContent('#pdL')).includes('Confirmar'),'pede confirmação');
 s=await st(p);ok(s.prodB.length===2,'excluiu sem confirmar');
 await p.locator('#pdL [data-pdbx]').first().click();await p.waitForTimeout(80);s=await st(p);
 ok(s.prodB.length===1,'não excluiu: '+s.prodB.length);ok(await p.locator('#pdL [data-pdbx]').count()===1,'lista');ok(!p.errors.length,p.errors.join(';'))});

await T("P02 Sem posto: a pessoa não consegue bipar e vê o aviso",async()=>{const p=await page(b,base());await p.click('.tab[data-t="prod"]');
 await p.fill('#pdP','Ana');await p.waitForTimeout(80);await p.locator('#pdSug [data-pdsug]').first().click();await p.waitForTimeout(60);
 ok((await p.textContent('#pdWho')).includes('ainda não tem posto'),'sem aviso');ok(!(await p.isVisible('#pdW')),'campo de onda visível sem posto');
 const s=await st(p);ok(!(s.prodB||[]).length,'gravou')});

await T("P03 Distribuição + primeira bipagem registra presença; a segunda não duplica",async()=>{const p=await page(b,base({waves:[{id:"w1",wn:"5001",op:"CL002",opn:"Bruno Lima",gal:"RC",ty:"Vários",qty:3,st:0,ts:Date.now()-36e5,fin:Date.now()-36e5,sync:1}]}));
 await p.click('.tab[data-t="prod"]');await posto(p,'Ana','terreo','mesa');
 ok((await p.textContent('#pdDl')).includes('Térreo'),'posto não aparece na lista');
 await bipar(p,'PR001',['0005001','7002']);const s=await st(p);
 ok(s.prodB.length===2,'bipagens '+s.prodB.length);ok(Object.keys(s.prodP).length===1,'presenças '+Object.keys(s.prodP).length);
 const L=await p.textContent('#pdL');ok(L.includes('Coletada')&&L.includes('Não coletada'),'status de coleta: '+L);
 ok((await p.textContent('#pdN')).includes('2 ondas'),'contador');
 if(SHOT){await p.fill('#pdW','7003');await p.press('#pdW','Enter');await p.waitForTimeout(80);await p.screenshot({path:SHOT+'/p_bipar.png'})}});

await T("P04 Mesma onda: repetida na Mesa é recusada; na Máquina é aceita",async()=>{const p=await page(b,base());await p.click('.tab[data-t="prod"]');
 await posto(p,'Ana','terreo','mesa');await posto(p,'Bruno','mezanino','maquina');
 await bipar(p,'PR001',['900']);await bipar(p,'PR001',['900']);ok((await p.textContent('#pdMsg')).includes('já embalada'),'sem aviso de repetida');
 await p.click('#pdTroca');await bipar(p,'PR002',['900']);const s=await st(p);
 ok(s.prodB.length===2,'bipagens '+s.prodB.length);ok(s.prodB.map(x=>x.at).sort().join()==='maquina,mesa','atividades')});

await T("P05 Troca de posto preserva o histórico das ondas anteriores",async()=>{const p=await page(b,base());await p.click('.tab[data-t="prod"]');
 await posto(p,'Ana','terreo','mesa');await bipar(p,'PR001',['100']);
 await p.evaluate(()=>{S.prodA.forEach(a=>a.ini-=36e5);S.prodB.forEach(x=>x.em-=30*6e4);save()});
 await posto(p,'Ana','mezanino','maquina');await bipar(p,'PR001',['101']);const s=await st(p);
 const a=s.prodB.find(x=>x.wn==='100'),c=s.prodB.find(x=>x.wn==='101');ok(a.andar==='terreo'&&a.at==='mesa','antiga mudou: '+JSON.stringify(a));ok(c.andar==='mezanino'&&c.at==='maquina','nova: '+JSON.stringify(c));
 ok(s.prodA.length===2&&s.prodA.filter(x=>!x.fim).length===1,'histórico de postos '+JSON.stringify(s.prodA));
 await dis(p);await p.fill('#pdDq','Ana');await p.locator('#pdDl [data-pded]').first().click();ok((await p.textContent('.pdHist')).includes('Térreo'),'histórico não aparece')});

await T("P06 Turnos: editar horários (digitados) e criar turno que passa da meia-noite",async()=>{const p=await page(b,base());await p.click('.tab[data-t="prod"]');await dis(p,'cho');
 const f='[data-pdt="1"]';await p.fill(f+' [name="s"]','15:00');await p.fill(f+' [name="ii"]','11:00');await p.fill(f+' [name="if"]','12:00');await p.click(f+' [type="submit"]');await p.waitForTimeout(80);
 let s=await st(p);ok(s.prodT[0].sai==='15:00'&&s.prodT[0].ii==='11:00','turno 1 '+JSON.stringify(s.prodT[0]));
 await p.fill(f+' [name="ii"]','16:00');await p.fill(f+' [name="if"]','17:00');await p.click(f+' [type="submit"]');await p.waitForTimeout(60);s=await st(p);ok(s.prodT[0].ii==='11:00','aceitou intervalo fora do turno');
 await p.click('[data-pdtn]');await p.fill('[data-pdt="novo"] [name="n"]','Noite');await p.fill('[data-pdt="novo"] [name="e"]','22:00');await p.fill('[data-pdt="novo"] [name="s"]','06:00');await p.click('[data-pdt="novo"] [type="submit"]');await p.waitForTimeout(80);
 s=await st(p);ok(s.prodT.length===3&&s.prodT[2].nome==='Noite','novo turno');
 const dia=await p.evaluate(()=>{const d=new Date();d.setHours(2,0,0,0);return pdDia(d.getTime(),{tu:3,ent:"",sai:""})});
 const ontem=await p.evaluate(()=>dk(Date.now()-864e5));ok(dia===ontem,'madrugada no dia errado: '+dia);
 if(SHOT)await p.screenshot({path:SHOT+'/p_dist.png',fullPage:true})});

await T("P07 Horário individual exige entrada e saída e fica salvo no posto",async()=>{const p=await page(b,base());await p.click('.tab[data-t="prod"]');
 await posto(p,'Carla','mezanino','mesa',async()=>{await p.fill('.pdEd [name="pdE"]','08:00')});let s=await st(p);ok(!(s.prodA||[]).length,'salvou só com entrada');
 await p.fill('.pdEd [name="pdS"]','17:00');await p.click('.pdEd [type="submit"]');await p.waitForTimeout(80);s=await st(p);ok(s.prodA[0].ent==='08:00'&&s.prodA[0].sai==='17:00','horário individual');
 ok((await p.textContent('#pdDl')).includes('08:00 às 17:00 (individual)'),'lista')});

await T("P08 Pessoas da Coleta não aparecem na Produção (nem na busca, nem na distribuição, nem pelo código)",async()=>{const p=await page(b,base());await p.click('.tab[data-t="prod"]');
 await p.fill('#pdP','Zé');await p.waitForTimeout(80);ok(!(await p.locator('#pdSug [data-pdsug]').count()),'apareceu pessoa da Coleta na busca');
 await p.fill('#pdP','CL001');await p.waitForTimeout(80);ok(!(await p.isVisible('#pdW')),'código da Coleta abriu a bipagem');
 await dis(p);const t=await p.textContent('#pdDl');ok(!t.includes('Coleta Um')&&!t.includes('Zé Coleta')&&t.includes('Ana Souza'),'distribuição: '+t);
 await p.click('.tab[data-t="op"]');await p.fill('#opIn','Ana');await p.waitForTimeout(80);ok(!(await p.locator('#opSug [data-sug]').count()),'pessoa da Produção apareceu na Coleta')});

await T("P11 Cadastro da produção: cadastrar, código repetido recusado, editar e remover mantendo o histórico",async()=>{const p=await page(b,base({prodPes:[]}));await p.click('.tab[data-t="prod"]');await dis(p);
 ok((await p.textContent('#pdDl')).includes('Nenhuma pessoa cadastrada'),'estado vazio');
 ok((await p.inputValue('#pdNovaF [name="c"]'))==='PR001','código sugerido');await abrirAdd(p);await p.fill('#pdNovaF [name="n"]','Diego Ramos');await p.click('#pdNovaF [type="submit"]');await p.waitForTimeout(80);
 ok(!((await st(p)).prodPes||[]).length,'cadastrou sem posto');ok((await p.$$('#pdNovaF input[name="pdAn"]')).length===2&&(await p.$$('#pdNovaF input[name="pdAt"]')).length===2,'andar e atividade, duas marcações');
 await p.check('#pdNovaF input[name="pdAn"][value="mezanino"]');await p.click('#pdNovaF [type="submit"]');await p.waitForTimeout(80);ok(!((await st(p)).prodPes||[]).length,'cadastrou só com o andar');
 await p.check('#pdNovaF input[name="pdAn"][value="mezanino"]');await p.check('#pdNovaF input[name="pdAt"][value="maquina"]');await p.click('#pdNovaF [type="submit"]');await p.waitForTimeout(80);
 ok((await st(p)).prodA.some(a=>a.andar==='mezanino'&&a.at==='maquina'&&!a.fim),'posto do cadastro');
 let s=await st(p);ok(s.prodPes.length===1&&s.prodPes[0].m==='PR001'&&s.prodPes[0].n==='Diego Ramos','cadastro '+JSON.stringify(s.prodPes));ok(s.ops.length===2,'mexeu na Coleta');
 await abrirAdd(p);await p.fill('#pdNovaF [name="n"]','Elisa');await p.check('#pdNovaF input[name="pdAn"][value="terreo"]');await p.check('#pdNovaF input[name="pdAt"][value="mesa"]');await abrirAdd(p);await p.fill('#pdNovaF [name="c"]','pr001');await p.click('#pdNovaF [type="submit"]');await p.waitForTimeout(80);
 s=await st(p);ok(s.prodPes.length===1,'aceitou código repetido');await abrirAdd(p);await p.fill('#pdNovaF [name="c"]','PR002');await p.click('#pdNovaF [type="submit"]');await p.waitForTimeout(80);s=await st(p);ok(s.prodPes.length===2,'segunda pessoa');
 await p.fill('#pdDq','Diego');await p.locator('#pdDl [data-pded]').first().click();await p.check('.pdEd input[name="pdAn"][value="terreo"]');await p.check('.pdEd input[name="pdAt"][value="mesa"]');await p.click('.pdEd [type="submit"]');await p.waitForTimeout(80);
 await p.locator('#pdDl [data-pded]').first().click();await p.fill('.pdEd [name="n"]','Diego R. Ramos');await p.click('.pdEd [data-pdcad]');await p.waitForTimeout(80);s=await st(p);ok(s.prodPes[0].n==='Diego R. Ramos','editar nome');
 await bipar(p,'PR001',['555']);await dis(p);if(SHOT)await (await p.$('#cpd')).screenshot({path:SHOT+'/cpd.png'});await p.fill('#pdDq','Diego');if(!(await p.isVisible('.pdEd [data-pdrm]')))await p.locator('#pdDl [data-pded]').first().click();
 await p.click('.pdEd [data-pdrm]');await p.click('.pdEd [data-pdrm]');await p.waitForTimeout(80);s=await st(p);
 ok(s.prodPes.length===1&&!s.prodPes.some(x=>x.m==='PR001'),'não removeu');ok(s.prodB.length===1,'apagou bipagem');ok(s.prodA.filter(a=>!s.prodPes.some(x=>x.id===a.oid)).every(a=>a.fim),'posto ficou aberto');
 if(SHOT){await abrirAdd(p);await p.fill('#pdNovaF [name="n"]','Fabiana Costa');await p.screenshot({path:SHOT+'/p_cad.png'})}});

await T("P09 Gestor sem permissão de configuração não vê Distribuição",async()=>{const p=await page(b,base({ges:[{n:"Gil",u:"gil@x",g:"RC",adm:false,pC:false,pI:true,pR:true}]}));await p.click('.tab[data-t="prod"]');
 ok(!(await p.evaluate(()=>pdGestor())),'gestor sem permissão');ok(!(await p.$('#prod #pdDisV')),'distribuição dentro da Produção');ok(await p.isVisible('#pdP'),'bipar deveria continuar público')});

await T("P20 Meta individual da embalagem para uma ou mais pessoas e voltar à do posto",async()=>{const p=await page(b,base());await p.click('.tab[data-t="prod"]');await dis(p);
 await abrirAdd(p);await p.fill('#pdNovaF [name="n"]','Rita Lima');await p.check('#pdNovaF input[name="pdAn"][value="terreo"]');await p.check('#pdNovaF input[name="pdAt"][value="mesa"]');await p.click('#pdNovaF [type="submit"]');await p.waitForTimeout(120);
 const ks=await p.$$eval('#pdDl [data-psel]',a=>a.map(x=>x.dataset.psel));ok(ks.length>=2,'pessoas na lista: '+ks.length);
 await p.check('[data-psel="'+ks[0]+'"]');await p.check('[data-psel="'+ks[1]+'"]');await p.waitForTimeout(80);await p.fill('#mleQ','1.500');await p.click('[data-mlok="emb"]');await p.waitForTimeout(150);
 let s=await st(p);ok(s.prodPes.filter(o=>o.md===1500).length===2,'meta própria em 2: '+JSON.stringify(s.prodPes));ok((await p.textContent('#pdDl')).includes('meta própria: 1.500'),'mostra na lista');
 await p.check('[data-psel="'+ks[0]+'"]');await p.click('[data-mlvolta="emb"]');await p.waitForTimeout(120);s=await st(p);ok(s.prodPes.filter(o=>o.md===1500).length===1,'voltou à do posto');
 ok(await p.evaluate(k=>{const o=pdOp(k);return Math.abs(pdMetaPesH(o,"mesa",hoje(),"terreo")-1500/8)<0.01||o.md===0},ks[1]),'meta por hora da pessoa');ok(!p.errors.length,p.errors.join(';'))});

await T("P21 Galpão só com Mesa e Máquina: sem Térreo e Mezanino na embalagem",async()=>{const p=await page(b,base());await p.click('.tab[data-t="prod"]');const mt=()=>dis(p,'cme');await mt();
 ok(await p.isVisible('#pdMt [data-pdsa="1"][data-g="G2"]'),'opção por galpão');await p.click('#pdMt [data-pdsa="1"][data-g="G2"]');await p.waitForTimeout(120);
 let s=await st(p);ok(s.galH&&s.galH.G2&&s.galH.G2.pdSA===true,'salvou G2: '+JSON.stringify(s.galH));
 let th=await p.$$eval('#pdMt table.pdMtT',T=>T.map(t=>[...t.querySelectorAll('th')].map(x=>x.textContent.trim()).join('|')));ok(th.length===2&&th[1]==='Galpão|Mesa|Máquina'&&th[0].includes('Mezanino'),'tabelas de metas: '+th);
 await p.click('#pdMt [data-pdsa="1"][data-g="RC"]');await p.waitForTimeout(120);
 await dis(p);await abrirAdd(p);ok(!(await p.$('#pdNovaF legend >> text=Andar')),'sem andar no cadastro');await p.fill('#pdNovaF [name="n"]','Mara Reis');await p.check('#pdNovaF input[name="pdAt"][value="maquina"]');await p.click('#pdNovaF [type="submit"]');await p.waitForTimeout(150);
 s=await st(p);const o=s.prodPes.find(x=>x.n==='Mara Reis');ok(o,'cadastrou');const a=s.prodA.find(x=>x.oid===o.id);ok(a&&a.andar==='terreo'&&a.at==='maquina','posto guardado: '+JSON.stringify(a));
 const f=await p.$$eval('#pdDf [data-pdf]',x=>x.map(e=>e.textContent.replace(/\s*\d+$/,'').trim()));ok(f.join('|')==='Todos|Mesa|Máquina|Sem posto','filtros: '+f);
 await p.fill('#pdDq','Mara');await p.waitForTimeout(80);ok((await p.textContent('#pdDl')).includes('Máquina')&&!(await p.textContent('#pdDl')).includes('Térreo'),'lista sem andar');
 await p.locator('#pdDl [data-pded]').first().click();ok(!(await p.$('.pdEd input[name="pdAn"]:not([hidden])')),'editor sem andar');
 await mt();await p.click('#pdMt [data-pdsa="0"][data-g="RC"]');await p.waitForTimeout(120);s=await st(p);ok(!s.galH.RC.pdSA,'voltou com andares');await dis(p);await abrirAdd(p);ok(await p.$('#pdNovaF input[name="pdAn"][value="mezanino"]'),'mezanino de volta');
 ok(!p.errors.length,p.errors.join(';'))});

await T("P22 Pessoas em teste: cadastro, produção soma no total, aprovar, reprovar e aviso de reprovado",async()=>{const p=await page(b,base({ops:[{m:"CL001",n:"Coleta Um",t:1,g:"RC"}],waves:[{id:"w0",wn:"WN1",op:"CL001",gal:"RC",ty:"Vários",qty:10,st:0,ts:Date.now()-60000,fin:Date.now()-60000,sync:1}]}));
 const kp=()=>p.evaluate(()=>{go("painel");return document.getElementById("kpis").textContent.replace(/\s+/g," ")});const k0=await kp();
 await dis(p,'cte');ok(await p.isVisible('#cte'),'aba Teste visível');ok(await p.isVisible('#csTe')||await p.isVisible('#cfgNav [data-c="cte"]'),'botão Teste');
 await p.click('[data-add="teAdd"]');await p.fill('#teF [name="n"]','Paula Nova');await p.click('#teB');await p.waitForTimeout(150);
 let s=await st(p);let o=s.ops.find(x=>x.n==='Paula Nova');ok(o&&o.m==='T001'&&o.tst,'coleta em teste: '+JSON.stringify(o));
 ok((await p.textContent('#teL')).includes('Paula Nova'),'na lista de teste');
 await p.evaluate(()=>{go('cfg');document.querySelector('#csub [data-c="cus"]').click();uAll=true;cfgUsers()});ok(!(await p.textContent('#uL')).includes('Paula Nova'),'fora da lista da Coleta');
 await p.evaluate(()=>{S.waves.push({id:"wt",wn:"WN2",op:"T001",gal:"RC",ty:"Vários",qty:77,st:0,ts:Date.now()-30000,fin:Date.now()-30000,sync:1});save();renderAll()});
 ok(await kp()!==k0,'produção do teste soma no painel: '+k0+' / '+await kp());
 await dis(p,'cte');ok((await p.textContent('#teL')).includes('77'),'estatística do teste: '+await p.textContent('#teL'));
 await p.click('[data-teap^="coleta|"]');await p.waitForTimeout(150);s=await st(p);o=s.ops.find(x=>x.n==='Paula Nova');ok(o&&o.m==='CL002'&&!o.tst,'aprovada: '+JSON.stringify(o));
 ok(await p.evaluate(()=>S.waves.find(w=>w.id==='wt').op)==='CL002','onda do teste passou para o código novo');
 await dis(p,'cte');await p.evaluate(()=>document.getElementById('teAdd').classList.remove('cfgAddOff'));await p.click('#teF [data-tens="embalagem"]');await p.fill('#teF [name="n"]','Rita Prova');await p.check('#teF input[name="pdAn"][value="terreo"]');await p.check('#teF input[name="pdAt"][value="mesa"]');await p.click('#teB');await p.waitForTimeout(150);
 s=await st(p);const e=s.prodPes.find(x=>x.n==='Rita Prova');ok(e&&e.m==='T001'&&e.tst,'embalagem em teste: '+JSON.stringify(e));ok(s.prodA.some(a=>a.oid===e.id&&a.at==='mesa'),'posto definido');
 await p.click('[data-terp^="embalagem|"]');await p.waitForTimeout(80);ok((await p.textContent('#teL')).includes('Confirmar reprovação'),'pede confirmação');
 await p.click('[data-terp^="embalagem|"]');await p.waitForTimeout(150);s=await st(p);ok(!s.prodPes.some(x=>x.n==='Rita Prova')&&s.testeRep.some(r=>r.n==='Rita Prova'),'reprovada');
 await p.click('[data-tea="rep"]');ok((await p.textContent('#teL')).includes('Rita Prova'),'em Reprovados');
 await p.evaluate(()=>{go('cfg');document.querySelector('#csub [data-c="cus"]').click()});await p.evaluate(()=>document.getElementById('uAdd').classList.remove('cfgAddOff'));await p.fill('#uN','rita prova');await p.click('#uB');await p.waitForTimeout(100);
 ok((await p.textContent('#toast')).includes('já foi reprovado(a) uma vez'),'aviso de reprovado: '+await p.textContent('#toast'));
 await p.waitForTimeout(3300);ok((await p.textContent('#toast')).includes('criado'),'cadastro seguiu depois do aviso: '+await p.textContent('#toast'));
 ok(!p.errors.length,p.errors.join(';'))});

await T("P23 Cadastro: nome igual sem acento em outro galpão pede confirmação",async()=>{const p=await page(b,base({ops:[{m:"CL031",n:"Kátia",t:1,g:"G2"}]}));
 await dis(p,'cte');await p.evaluate(()=>document.getElementById('teAdd').classList.remove('cfgAddOff'));await p.fill('#teF [name="n"]','katia');await p.click('#teB');await p.waitForTimeout(120);
 let s=await st(p);ok(!s.ops.some(o=>o.n==='katia'),'cadastrou sem confirmar');ok((await p.textContent('#toast')).includes('Kátia (CL031, G2)'),'aviso: '+await p.textContent('#toast'));
 await p.click('#teB');await p.waitForTimeout(120);s=await st(p);ok(s.ops.some(o=>o.n==='katia'&&o.tst),'não cadastrou ao confirmar');ok(!p.errors.length,p.errors.join(';'))});

await T("P10 Celular: sem rolagem horizontal na Produção",async()=>{const p=await page(b,base(),{width:390,height:844});await p.click('.tab[data-t="prod"]');
 await posto(p,'Ana','terreo','mesa');await bipar(p,'PR001',['123456789']);let w=await p.evaluate(()=>document.documentElement.scrollWidth);ok(w<=391,'bipar '+w);
 if(SHOT)await p.screenshot({path:SHOT+'/p_cel.png'});
 await dis(p);await p.locator('#pdDl [data-pded]').first().click();w=await p.evaluate(()=>document.documentElement.scrollWidth);const ov=await p.evaluate(()=>[...document.querySelectorAll('#pdDisV *')].filter(e=>e.getBoundingClientRect().right>392).slice(0,3).map(e=>{let o=[],x=e;for(let i=0;i<7&&x;i++,x=x.parentElement){const r=x.getBoundingClientRect();o.push(x.tagName+'.'+(x.className||'')+'['+(x.getAttribute('name')||x.getAttribute('type')||'')+'] '+Math.round(r.left)+'-'+Math.round(r.right))}return o.join(' < ')}).join(' || '));ok(w<=391,'distribuição '+w+' '+ov)});

await T("P12 Equipe › Pessoas da produção: filtro Térreo Mesa, Térreo Máquina, Mezanino Mesa, Mezanino Máquina",async()=>{const p=await page(b,base());
 await posto(p,'Ana','terreo','mesa');await posto(p,'Bruno','terreo','maquina');await posto(p,'Carla','mezanino','maquina');await p.fill('#pdDq','');await p.waitForTimeout(60);
 const chips=await p.$$eval('#pdDf button',x=>x.map(e=>e.textContent.replace(/\s+/g,' ').trim()));
 ok(JSON.stringify(chips)===JSON.stringify(["Todos 3","Térreo Mesa 1","Térreo Máquina 1","Mezanino Mesa 0","Mezanino Máquina 1","Sem posto 0"]),'chips '+chips);
 await p.click('#pdDf [data-pdf="terreo-maquina"]');let t=await p.textContent('#pdDl');ok(t.includes('Bruno')&&!t.includes('Ana')&&!t.includes('Carla'),'filtro: '+t);
 await p.click('#pdDf [data-pdf="mezanino-mesa"]');ok((await p.textContent('#pdDl')).includes('Ninguém neste filtro'),'vazio');
 ok(await p.isChecked('#pdNovaF input[name="pdAn"][value="mezanino"]')&&await p.isChecked('#pdNovaF input[name="pdAt"][value="mesa"]'),'cadastro herda o filtro');
 if(SHOT)await p.screenshot({path:SHOT+'/p_eq.png'});ok(!p.errors.length,p.errors.join(';'))});

await T("P13 Metas por hora (Mesa e Máquina), Equipe e Individual com meta; Produção sem painel",async()=>{const p=await page(b,base());
 await posto(p,'Ana','terreo','mesa');await posto(p,'Bruno','terreo','maquina');await bipar(p,'PR001',['201','202','203']);await bipar(p,'PR002',['301','302']);
 await dis(p,'cme');ok(await p.isVisible('#pdMetaF')&&(await p.textContent('#pdMt')).includes('Metas de embalagens'),'form de metas na Config');
 await p.fill('#pdMetaF [name="hd"]','8');await p.fill('#pdMetaF [name="m|RC|terreo-mesa"]','80');await p.fill('#pdMetaF [name="m|RC|terreo-maquina"]','164');ok((await p.textContent('#pdMetaPv')).includes('20,5'),'prévia por hora');await p.fill('#pdMetaF [name="m|G2|mezanino-mesa"]','1.500');await p.click('#pdMetaF [type="submit"]');await p.waitForTimeout(120);
 let s=await st(p);ok(s.prodMetas.length===3&&s.prodMetas.find(m=>m.at==='maquina').h===20.5&&s.prodMetas.find(m=>m.at==='maquina').d===164&&s.prodMetas.find(m=>m.at==='maquina').an==='terreo'&&s.prodMetas[0].ini===HJ&&s.prodMetas.some(m=>m.an==='mezanino'&&m.d===1500),'metas '+JSON.stringify(s.prodMetas));
 if(SHOT)await (await p.$('#pdMt')).screenshot({path:SHOT+'/pdmt.png'});let t=await p.textContent('#pdMt');ok(t.includes('164 por dia')||t.includes('164,0 por dia'),'histórico de metas '+t.slice(-200));
 await p.fill('#pdMetaF [name="ini"]',await p.evaluate(()=>dk(Date.now()-864e5)));await p.fill('#pdMetaF [name="m|RC|terreo-mesa"]','12');await p.click('#pdMetaF [type="submit"]');await p.waitForTimeout(100);s=await st(p);ok(s.prodMetas.length===3&&s.prodMetas.find(m=>m.at==='mesa').d===80,'aceitou meta retroativa');
 const calc=await p.evaluate(()=>{const h=Math.floor(Date.now()/36e5)*36e5-2*36e5,B=[{oid:'x',nm:'X',andar:'terreo',at:'mesa',em:h+60000,dia:hoje()},{oid:'x',nm:'X',andar:'terreo',at:'mesa',em:h+120000,dia:hoje()},{oid:'y',nm:'Y',andar:'terreo',at:'maquina',em:h+36e5+5000,dia:hoje()}];const r=pdStats(B);return[r.meta,r.hrs,r.n]});
 ok(Math.abs(calc[0]-30.5)<1e-9&&calc[1]===2&&calc[2]===3,'cálculo da meta '+calc);
 await emb(p,'ind');t=await p.textContent('#pdDesV');ok(t.includes('Ana Souza')&&t.includes('Bruno Lima')&&t.includes('Produção individual'),'individual '+t.slice(0,200));ok((await p.$$('#pdDesV svg rect')).length===2,'barras por pessoa');
 await p.selectOption('#pdPs',{label:'Ana Souza'});await p.waitForTimeout(100);t=await p.textContent('#pdDesV');ok(t.includes('Produção de Ana Souza')&&t.includes('Terreo Mesa'.replace('Terreo','Térreo')),'pessoa '+t.slice(0,200));
 if(SHOT)await p.screenshot({path:SHOT+'/p_ind.png',fullPage:true});
 await p.selectOption('#pdPs','');if(SHOT)await p.screenshot({path:SHOT+'/p_equipe.png',fullPage:true});
 await p.click('.tab[data-t="prod"]');ok(!(await p.$('#prsub'))&&!(await p.$('#pdPnV'))&&await p.isVisible('#pdP'),'Produção deveria ter só a bipagem');
 ok(!p.errors.length,p.errors.join(';'))});

await T("P14 Celular: embalagem sem rolagem horizontal",async()=>{const p=await page(b,base(),{width:390,height:844});
 await posto(p,'Ana','terreo','mesa');await bipar(p,'PR001',['201','202']);let w;
 for(const v of ['dis','emb']){if(v==='dis')await dis(p);else await emb(p,'ind');w=await p.evaluate(()=>document.documentElement.scrollWidth);ok(w<=391,v+' '+w)}ok(!p.errors.length,p.errors.join(';'))});

await T("P15 Painel: Coleta e Embalagem visão geral só com os gráficos novos; Coleta e Embalagem em separado",async()=>{
 const t0=Math.max(Date.now()-90*60000,new Date(HJ+'T00:01:00').getTime()),W=[1,2,3,4,5].map(i=>({id:'w'+i,wn:'20'+i,op:'CL001',opn:'Coleta Um',gal:'RC',ty:'Vários artigos',qty:100,st:0,ts:t0+i*60000,fin:t0+i*60000,sync:1}));
 const p=await page(b,base({waves:W}));await posto(p,'Ana','terreo','mesa');await bipar(p,'PR001',['201','202','203']);
 await p.evaluate(()=>go('painel'));await p.waitForTimeout(500);
 ok(await p.isVisible('#pnSeg'),'seletor do painel');ok(await p.isVisible('#pnDuo')&&!(await p.isVisible('#pnColW')),'abre na visão geral');
 ok(await p.isVisible('#pnVis')&&!(await p.$('#pnDuo .pnSide'))&&!(await p.$('#pnDuo .pnRk'))&&!(await p.$('#pnDuo .pnFlux')),'visão geral sem os blocos antigos');
 await p.click('#pnSeg [data-pnv="emb"]');await p.waitForTimeout(150);let t=(await p.textContent('#pnDuo')).replace(/\s+/g,' ');
 ok(t.includes('Fila entre Coleta e Embalagem')&&/Aguardando embalagem2/.test(t)&&/Embaladas3/.test(t)&&/Coletadas no dia5/.test(t),'fila '+t.slice(t.indexOf('Fila'),t.indexOf('Fila')+240));
 ok((await p.$$('#pnDuo .pnRk')).length===2,'ranking Mesa e Máquina');const rk=(await p.textContent('#pnDuo .pnRkC')).replace(/\s+/g,' ');
 ok(/Mesa 1 pessoa/.test(rk)&&/1ºAna Souza/.test(rk)&&/3 ondas/.test(rk)&&/Máquina 0 pessoas/.test(rk)&&/Ninguém embalou na Máquina/.test(rk),'ranking '+rk.slice(0,260));
 ok(/300unidades embaladas|300 unidades embaladas/.test(t.replace(/\s+/g,' '))&&t.includes('Unidades por hora')&&t.includes('Unidades por pessoa por hora')&&/300 unidades \(3 ondas\)/.test(rk),'unidades por hora e por pessoa na Embalagem: '+rk.slice(0,200));
 await p.click('#pnDuo [data-pnu="o"]');await p.waitForTimeout(100);t=(await p.textContent('#pnDuo')).replace(/\s+/g,' ');ok(t.includes('Ondas por hora')&&t.includes('Ondas por pessoa por hora')&&await p.evaluate(()=>localStorage.getItem('rcondas.pnu')==='o'),'alterna para ondas');
 await p.click('#pnDuo [data-pnu="u"]');await p.waitForTimeout(100);
 await p.click('#pnSeg [data-pnv="col"]');ok(await p.isVisible('#pnColW')&&!(await p.isVisible('#pnDuo')),'só Coleta');ok(await p.isVisible('#pGar'),'gargalo da Coleta');
 ok(!(await p.isVisible('#pFun'))&&!(await p.isVisible('#pRank')),'Coleta mostra só o essencial');
 await p.click('#pnSeg [data-pnv="pes"]');await p.waitForTimeout(100);ok(await p.isVisible('#pRank')&&await p.isVisible('#pHeat')&&!(await p.isVisible('#pGar')),'aba Pessoas');
 await p.click('#pnSeg [data-pnv="ond"]');await p.waitForTimeout(100);ok(await p.isVisible('#pFun')&&await p.isVisible('#pTip')&&!(await p.isVisible('#pRank')),'aba Ondas e tipos');
 await p.click('#pnSeg [data-pnv="emb"]');await p.waitForTimeout(150);t=(await p.textContent('#pnDuo')).replace(/\s+/g,' ');ok(await p.isVisible('#pnDuo')&&(await p.$$('#pnDuo .pnSide')).length===1&&t.includes('Postos'),'só Embalagem');
 await p.click('#pnSeg [data-pnv="duo"]');if(SHOT)await p.screenshot({path:SHOT+'/p_duo.png',fullPage:true});
 ok(!p.errors.length,p.errors.join(';'))});

await T("P16 Turnos: sábado e domingo com horário próprio (em branco = semana)",async()=>{const p=await page(b,base());await dis(p,'cho');
 const f='[data-pdt="1"]';await p.fill(f+' [name="s"]','15:00');
 await p.fill(f+' [name="ss"]','12:00');await p.click(f+' [type="submit"]');await p.waitForTimeout(80);let s=await st(p);ok(!((s.prodT||[{}])[0]).ss,'aceitou saída de sábado sem entrada');
 await p.fill(f+' [name="de"]','08:00');await p.fill(f+' [name="ds"]','13:00');await p.click(f+' [type="submit"]');await p.waitForTimeout(80);s=await st(p);ok(!((s.prodT||[{}])[0]).de,'aceitou domingo sem marcar o dia D');
 await p.fill(f+' [name="se"]','07:00');await p.click(f+' .pdDias label:first-child');await p.fill(f+' [name="de"]','08:00');await p.fill(f+' [name="ds"]','13:00');await p.click(f+' [type="submit"]');await p.waitForTimeout(80);s=await st(p);
 ok(s.prodT[0].se==='07:00'&&s.prodT[0].ss==='12:00'&&s.prodT[0].de==='08:00'&&s.prodT[0].ds==='13:00'&&s.prodT[0].dias.includes(0),'horários de sábado e domingo '+JSON.stringify(s.prodT[0]));
 const h=await p.evaluate(()=>{const sab=new Date(2026,10,21,10,0).getTime(),dom=new Date(2026,10,22,10,0).getTime(),seg=new Date(2026,10,23,10,0).getTime(),a={tu:1,ent:"",sai:""};return[pdHorario(a,sab),pdHorario(a,dom),pdHorario(a,seg),pdHorario({tu:1,ent:"09:00",sai:"10:00"},sab),pdHorario({tu:2},sab)]});
 ok(h[0]==='07:00 às 12:00'&&h[1]==='08:00 às 13:00'&&h[2]==='06:00 às 15:00'&&h[3]==='09:00 às 10:00'&&h[4]==='a partir de 09:00',"horário por dia "+h);
 await p.fill(f+' [name="se"]','');await p.fill(f+' [name="ss"]','');await p.click(f+' [type="submit"]');await p.waitForTimeout(80);s=await st(p);ok(!s.prodT[0].se&&s.prodT[0].de==='08:00','limpar sábado volta ao da semana');
 if(SHOT)await p.screenshot({path:SHOT+'/p_turno_fds.png',fullPage:true});ok(!p.errors.length,p.errors.join(';'))});

await T("P17 Só a quantidade: lança quantas embalagens a pessoa fez, com confirmação, e entra nas contas",async()=>{const p=await page(b,base());
 await posto(p,'Ana','terreo','mesa');await bipar(p,'PR001',['201','202']);
 await p.click('.tab[data-t="prod"]');await p.fill('#pdP','PR001');await p.waitForTimeout(150);if(await p.isVisible('#pdSug [data-pdsug]'))await p.locator('#pdSug [data-pdsug]').first().click();
 ok(await p.isVisible('#pdMode'),'alternância de modo');await p.click('#pdMode [data-pdq="q"]');ok(await p.isVisible('#pdQn')&&!(await p.isVisible('#pdW')),'campo de quantidade');
 for(const v of ['0','abc','5001','']){await p.fill('#pdQn',v);await p.click('#pdQb');ok(!(await p.isVisible('#pdQc .pdConf')),'aceitou quantidade inválida '+v)}
 await p.fill('#pdQn','40');await p.fill('#pdQh','23:59');await p.click('#pdQb');const fut=await p.evaluate(()=>new Date().getHours()*60+new Date().getMinutes()<23*60+57);
 if(fut)ok(!(await p.isVisible('#pdQc .pdConf')),'aceitou horário no futuro');await p.fill('#pdQh','');
 await p.click('#pdQb');ok((await p.textContent('#pdQc')).includes('40 embalagens')&&(await p.textContent('#pdQc')).includes('Ana Souza'),'pede confirmação');
 let s=await st(p);ok(!(s.prodB||[]).some(b=>b.q),'gravou antes de confirmar');
 await p.click('#pdQc [data-pdqc="x"]');ok(!(await p.isVisible('#pdQc .pdConf')),'corrigir fecha a confirmação');
 await p.fill('#pdQn','40');await p.click('#pdQb');await p.click('#pdQok');await p.waitForTimeout(150);s=await st(p);const q=(s.prodB||[]).find(b=>b.q);
 ok(q&&q.q===40&&q.oid==='p1'&&q.andar==='terreo'&&q.at==='mesa'&&q.dia===HJ,'lançamento '+JSON.stringify(q));
 ok((await p.textContent('#pdMsg')).includes('40 embalagens registradas'),'mensagem '+await p.textContent('#pdMsg'));ok((await p.textContent('#pdL')).includes('40 embalagens')&&(await p.textContent('#pdL')).includes('Quantidade'),'lista de hoje');
 ok((await p.textContent('#pdN')).includes('2 ondas')&&(await p.textContent('#pdN')).includes('40 embalagens'),'total de hoje '+await p.textContent('#pdN'));
 const t=await p.evaluate(()=>{const r=pdStats(pdLocalB().map(b=>Object.assign({},b,{nm:'x',dia:b.dia||hoje()})));return[r.n,r.P[0].n,r.col]});ok(t[0]===42&&t[1]===42,'contas '+t);
 await emb(p,'ind');await p.waitForTimeout(150);ok((await p.textContent('#pdDesV')).includes('42'),'individual com a quantidade');
 await p.evaluate(()=>go('painel'));await p.waitForTimeout(500);const pt=(await p.textContent('#pnDuo')).replace(/\s+/g,' ');ok(pt.includes('40 un.'),'quantidade conta 1 unidade por embalagem '+pt.slice(0,300));
 if(SHOT){await p.click('.tab[data-t="prod"]');await p.click('#pdMode [data-pdq="q"]');await p.fill('#pdQn','15');await p.click('#pdQb');await p.screenshot({path:SHOT+'/p_qtd.png'})}ok(!p.errors.length,p.errors.join(';'))});

await T("P18 Ausência da embalagem: registra, volta, motivos próprios e aba de gestão",async()=>{const p=await page(b,base());
 await p.click('.tab[data-t="prod"]');await p.waitForTimeout(150);ok((await p.$$eval('.ssub button',x=>x.map(e=>e.textContent))).includes('Ausente'),'mini aba na lateral');await p.click('.ssub button:has-text("Ausente")');ok(await p.isVisible('#paF')&&!(await p.isVisible('#pdP')),'formulário de ausência');
 const mots=await p.$$eval('#paMot .ausC',x=>x.map(e=>e.textContent));ok(mots.includes('Reunião')&&!mots.includes('Embalando'),'motivos próprios '+mots);
 await p.click('#paB');ok(await p.evaluate(()=>!(S.prodAus||[]).length),'registrou sem escolher');
 await p.fill('#paP','PR001');await p.waitForTimeout(120);if(await p.isVisible('#paSug [data-pasug]'))await p.locator('#paSug [data-pasug]').first().click();
 await p.click('#paMot [data-pam="Reunião"]');await p.click('#paB');await p.waitForTimeout(150);
 let s=await st(p);ok((s.prodAus||[]).length===1&&s.prodAus[0].oid==='p1'&&s.prodAus[0].mot==='Reunião'&&!s.prodAus[0].fim,'ausência '+JSON.stringify(s.prodAus));
 ok((await p.textContent('#paL')).includes('Ana Souza')&&(await p.textContent('#paN')).includes('1 fora'),'lista');ok(!(s.aus||[]).length,'não misturou com a Coleta');
 await p.fill('#paP','PR001');await p.waitForTimeout(120);if(await p.isVisible('#paSug [data-pasug]'))await p.locator('#paSug [data-pasug]').first().click();await p.click('#paMot [data-pam="Treinamento"]');await p.click('#paB');
 ok((await st(p)).prodAus.length===1,'duplicou ausência aberta');
 await p.click('#paL [data-pav]');await p.waitForTimeout(150);s=await st(p);ok(s.prodAus[0].fim>s.prodAus[0].ini,'volta');
 await p.evaluate(()=>{go('his');HS='paus';hsShow()});await p.waitForTimeout(200);const h=await p.textContent('#hPaus');ok(h.includes('Ana Souza')&&h.includes('Reunião'),'relatório de gestão');
 await p.evaluate(()=>{go('cfg');document.querySelector('#csub [data-c="cmo"]').click()});await p.waitForTimeout(150);await p.fill('#paMotN','Atestado');await p.press('#paMotN','Enter');await p.waitForTimeout(100);
 ok((await st(p)).cfg.motP.includes('Atestado'),'novo motivo');ok(!((await st(p)).cfg.motA||[]).includes('Atestado'),'misturou com motivos da Coleta');
 if(SHOT){await p.click('.tab[data-t="prod"]');await p.click('.ssub button:has-text("Ausente")');await p.screenshot({path:SHOT+'/p_aus.png'})}ok(!p.errors.length,p.errors.join(';'))});

await T("P19 Painel geral: barras Coleta e Embalagem com linha de pessoas, rosca com pizza e radar individual",async()=>{
 const now=Date.now(),t0=now-3*36e5,W=[0,1,2,3,4,5].map(i=>({id:"w"+i,wn:"W"+i,op:i%2?"CL001":"CL009",gal:"RC",ty:"Vários",qty:10+i,st:0,ts:t0+i*9e5,fin:t0+i*9e5+6e4}));
 const p=await page(b,base({waves:W,metasInd:{RC:{q:30}}}));await posto(p,'Ana','terreo','mesa');await bipar(p,'PR001',['W0','W1']);
 await p.evaluate(()=>go('painel'));await p.waitForTimeout(400);ok(await p.isVisible('#pnVis'),'bloco geral');
 const k=await p.textContent('#pnVis .pnVk');ok(k.includes('75 un.')&&k.includes('21 un.'),'cartões '+k);
 ok(await p.$$eval('#pnVis .pnMain svg rect[fill="var(--g)"]',x=>x.length)>=1&&await p.$$eval('#pnVis .pnMain svg rect[fill="var(--k)"]',x=>x.length)>=1,'barras das duas áreas');ok(await p.$('#pnVis .pnMain svg path[stroke="var(--o)"]'),'linha de pessoas');
 ok((await p.textContent('#pnRoscaB')).includes('Coleta')&&(await p.textContent('#pnRoscaB')).includes('Mesa / Térreo'),'rosca com setores');ok((await p.textContent('#pnRoscaB')).includes('un. por onda'),'unidades por onda da coleta');
 for(const m of ['m','p','f']){await p.selectOption('#pnRm',m);await p.waitForTimeout(60)}{const r=await p.textContent('#pnRoscaB');ok(/faltam|meta batida|sem meta/.test(r)&&r.includes('Quanto falta'),'filtro falta '+r.slice(0,200))}
 const ops=await p.$$eval('#pnRp option',x=>x.map(o=>o.textContent));ok(ops.length===3&&ops.some(o=>o.includes('Ana Souza')),'pessoas do radar '+ops);
 await p.selectOption('#pnRs','terreo-mesa');await p.waitForTimeout(80);ok((await p.$$eval('#pnRp option',x=>x.length))===1&&(await p.textContent('#pnRadB')).includes('Presença 30 dias'),'radar por setor');
 ok(await p.$('#pnRadB svg polygon[stroke="var(--g)"]'),'polígono da pessoa');
 if(SHOT)await (await p.$('#pnVis')).screenshot({path:SHOT+'/p_painel.png'});ok(!p.errors.length,p.errors.join(';'))});

await b.close();let f=0;R.forEach(([s,n,i])=>{if(s!=="PASS")f++;console.log((s==="PASS"?"✅ ":"❌ ")+n+"  "+(s==="PASS"?"("+i+"ms)":i))});console.log("\n"+(R.length-f)+"/"+R.length+" passaram");process.exit(f?1:0)})();
