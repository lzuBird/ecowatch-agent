// Chromium integration test using DevTools pipe and the real local server.
const assert=require('node:assert/strict');
const {spawn}=require('node:child_process');
const fs=require('node:fs/promises');
const path=require('node:path');
const os=require('node:os');
const {setTimeout:wait}=require('node:timers/promises');
const root=path.join(__dirname,'..');

async function main(){
  const profile=await fs.mkdtemp(path.join(os.tmpdir(),'ecowatch-agent-browser-'));
  const executable=process.env.CHROMIUM||'C:/Program Files/Google/Chrome/Application/chrome.exe';
  const flags=['--headless=new','--disable-gpu','--disable-background-networking','--remote-debugging-pipe','--user-data-dir='+profile,'about:blank'];
  if(process.env.ISOLATED_BROWSER_TEST==='1')flags.unshift('--no-sandbox','--disable-breakpad');
  const server=spawn(process.execPath,[path.join(root,'serve.cjs')],{env:{...process.env,PORT:'0'},windowsHide:true});
  const chrome=spawn(executable,flags,{stdio:['ignore','ignore','ignore','pipe','pipe'],windowsHide:true});
  const pending=new Map(), exceptions=[];
  let seq=0, buf='';
  chrome.stdio[4].setEncoding('utf8');
  chrome.stdio[4].on('data',chunk=>{
    buf+=chunk;
    let stop;
    while((stop=buf.indexOf('\0'))>=0){
      const msg=JSON.parse(buf.slice(0,stop));
      buf=buf.slice(stop+1);
      if(msg.method==='Runtime.exceptionThrown')exceptions.push(msg.params.exceptionDetails.text);
      pending.get(msg.id)?.(msg);
    }
  });
  function command(method,params={},sessionId){
    return new Promise((resolve,reject)=>{
      const id=++seq;
      const timer=setTimeout(()=>{pending.delete(id);reject(Error('DevTools timed out: '+method));},9000);
      pending.set(id,msg=>{
        clearTimeout(timer);pending.delete(id);
        if(msg.error)reject(Error(msg.error.message));else resolve(msg.result);
      });
      chrome.stdio[3].write(JSON.stringify({id,method,params,sessionId})+'\0');
    });
  }
  try {
    const url=await new Promise((resolve,reject)=>{
      const timer=setTimeout(()=>reject(Error('Local server did not start')),6000);
      server.stdout.once('data',buf=>{clearTimeout(timer);resolve(buf.toString().match(/http:\/\/[^\s]+/)?.[0]);});
      server.stderr.once('data',buf=>{clearTimeout(timer);reject(Error(buf.toString()));});
    });
    assert.ok(url);
    const version=(await command('Browser.getVersion')).product;
    const {targetId}=await command('Target.createTarget',{url:'about:blank'});
    const {sessionId}=await command('Target.attachToTarget',{targetId,flatten:true});
    const send=(m,p)=>command(m,p,sessionId);
    const js=async expression=>{
      const {result,exceptionDetails}=await send('Runtime.evaluate',{expression,returnByValue:true});
      if (exceptionDetails) throw Error(exceptionDetails.text);
      return result.value;
    };
    const recording=process.env.ECOWATCH_RECORD_DIR;
    let recordingStarted=0, videoFrames=[], cues=[], captureActive=false, captureTask;
    const clock=()=>performance.now()-recordingStarted;
    async function capture(){
      const shot=await send('Page.captureScreenshot',{format:'png'});
      const file='frame-'+String(videoFrames.length+1).padStart(5,'0')+'.png';
      videoFrames.push({file,at:clock()});
      await fs.writeFile(path.join(recording,file),Buffer.from(shot.data,'base64'));
    }
    async function caption(text,seconds){
      if(!recording)return;
      const at=clock();
      await wait(seconds*1000);
      cues.push({at,end:clock(),text});
    }
    const srtTime=value=>{
      const ms=Math.max(0,Math.round(value));
      const pad=(v,n=2)=>String(v).padStart(n,'0');
      return pad(Math.floor(ms/3600000))+':'+pad(Math.floor(ms/60000)%60)+':'+pad(Math.floor(ms/1000)%60)+','+pad(ms%1000,3);
    };
    const until=async expr=>{
      for(let i=0;i<180;i++){if(await js(expr))return;await wait(35);}
      const state=await js('({url:location.href, title:document.title, status:document.querySelector("#status")?.textContent, text:document.body?.innerText.slice(0,160)})');
      throw Error('Condition not reached: '+expr+' '+JSON.stringify({state,exceptions}));
    };
    await send('Runtime.enable');
    await send('Page.enable');
    await send('Emulation.setDeviceMetricsOverride',{width:1410,height:960,deviceScaleFactor:1,mobile:false});
    await send('Page.navigate',{url});
    await until('document.getElementById("scenario")?.value==="bad-analysis"');
    if(recording){
      await fs.mkdir(recording,{recursive:true});
      recordingStarted=performance.now();
      captureActive=true;
      captureTask=(async()=>{while(captureActive){await capture();await wait(330);}})();
    }
    await caption('ECOWatch Agent screens historical precipitation.\nEvery decision remains inspectable and waits for human review.',12);
    await caption('This synthetic test intentionally corrupts the first Analysis result.\nWe will pause just before independent verification.',10);
    await js('document.querySelector("#demo").click()');
    await until('!document.querySelector("#resume").hidden');
    await caption('The workflow has checkpointed after Data and Analysis.\nThe newest dispatch and tool results appear on the right.',12);
    await send('Page.reload');
    await until('document.querySelector("#status")?.textContent.includes("Restored verification")');
    await caption('Reloading restores the verification checkpoint.\nThe source panel and first analysis survive a browser refresh.',12);
    await js('document.querySelector("#resume").click()');
    await until('!document.querySelector("#review").hidden');
    assert.match(await js('document.querySelector("#events").textContent'),/Signal or citation mismatch at ridge/);
    assert.match(await js('document.querySelector("#report").textContent'),/WATCH · verified/);
    if(recording)await js('document.querySelector("#evidence details:last-child").open=true;document.querySelector("#evidence").scrollIntoView({block:"end"})');
    await caption('Verification found a mismatch at the ridge site.\nThe Orchestrator rerouted the task and the second analysis passed.',14);
    if(recording)await js('document.querySelector("#review").scrollIntoView({block:"center"})');
    await caption('The decision proposes WATCH and shows measurements and caveats.\nThe reviewer checks the evidence and records a disposition.',12);
    await js('document.querySelector("#note").value="QA approved after checking retained evidence.";document.querySelector("#review button[value=approve]").click()');
    await until('document.querySelector("#state").textContent==="APPROVED"');
    await caption('Approval is now tied to the reviewer note in the trace.\nExport trace JSON includes source rows, messages and rejected evidence.',10);
    await send('Page.reload');
    await until('document.querySelector("#state")?.textContent==="APPROVED"');
    assert.match(await js('document.querySelector("#report").textContent'),/QA approved/);
    if(recording||process.env.ECOWATCH_TEST_LIVE==='1'){
      await js('window.scrollTo(0,0);document.querySelector("#scenario").value="custom";document.querySelector("#scenario").dispatchEvent(new Event("change"));');
      await js('document.querySelector("#mode").value="llm";document.querySelector("#mode").dispatchEvent(new Event("change"));');
      await caption('This natural-language task gives dates, coordinates and a rainfall threshold.\nThe planner chooses from the allowed analytical tools.',14);
      await js('document.querySelector("#run").click()');
      for(let i=0;i<300;i++){
        if(await js('["REVIEW","FAILED","BLOCKED"].includes(document.querySelector("#state").textContent)&&!document.querySelector("#run").disabled'))break;
        await wait(180);
      }
      assert.equal(await js('document.querySelector("#state").textContent'),'REVIEW');
      const planText=await js('document.querySelector("#plan").textContent');
      if(process.env.ECOWATCH_EXPECT_LLM==='1')assert.equal(await js('document.querySelector("#plan b")?.textContent'),'llm');
      else assert.match(planText,/rules-fallback|\bllm\b/);
      assert.match(await js('document.querySelector("#evidence").textContent'),/Open-Meteo/);
      if(recording)await js('document.querySelector("#plan details").open=true;document.querySelector("#planning-card").scrollIntoView({block:"center"})');
      await caption(planText.includes('rules-fallback')
        ?'This run used the explicitly labelled rule fallback.\nThe application still retrieved and verified real historical precipitation.'
        :'The applied plan came from a real model call.\nThe structured result and measured token usage are recorded in the plan.',16);
      if(recording)await js('document.querySelector("#evidence").scrollIntoView({block:"end"})');
      await caption('The archive provenance identifies the request for each site.\nThe verified report is historical screening, with human approval still required.',14);
    }
    if(process.argv[2]){
      const shot=await send('Page.captureScreenshot',{format:'png'});
      await fs.writeFile(process.argv[2],Buffer.from(shot.data,'base64'));
    }
    await send('Emulation.setDeviceMetricsOverride',{width:390,height:844,deviceScaleFactor:1,mobile:true});
    assert.equal(await js('document.documentElement.scrollWidth<=innerWidth+1'),true);
    assert.deepEqual(exceptions,[]);
    if(recording){
      captureActive=false;await captureTask;
      const manifest=videoFrames.flatMap((frame,i)=>["file '"+frame.file+"'",'duration '+((i<videoFrames.length-1?Math.max(30,videoFrames[i+1].at-frame.at):800)/1000)]).join('\n');
      await fs.writeFile(path.join(recording,'frames.txt'),manifest+"\nfile '"+videoFrames.at(-1).file+"'\n");
      await fs.writeFile(path.join(recording,'demo.en.srt'),cues.map((c,i)=>(i+1)+'\n'+srtTime(c.at)+' --> '+srtTime(c.end)+'\n'+c.text+'\n').join('\n'));
    }
    console.log(version+' PASS: real UI run, checkpoint reload and resume, verification reroute, approval persistence, mobile layout, zero JS exceptions.'+
      (recording||process.env.ECOWATCH_TEST_LIVE==='1'?' Custom-task planning and live evidence passed.':''));
  } finally {
    server.kill();
    await command('Browser.close').catch(()=>chrome.kill());
  }
}
main().catch(e=>{console.error(e);process.exitCode=1;});
