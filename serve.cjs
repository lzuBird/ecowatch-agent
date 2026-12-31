const http=require('node:http');
const fs=require('node:fs/promises');
const path=require('node:path');
const publicFiles=new Set(['index.html','src/ui.mjs','src/engine.mjs','src/agents.mjs','src/sources.mjs','src/plan.mjs','src/style.css']);
const mime={'.html':'text/html','.mjs':'text/javascript','.css':'text/css'};
const port=Number(process.env.PORT||8787);
const host=process.env.ECOWATCH_HOST||'127.0.0.1';
const modelModule=import('./src/model-server.mjs');
function json(res,status,value){
  res.writeHead(status,{'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store'});
  res.end(JSON.stringify(value));
}
const server=http.createServer(async(req,res)=>{
  let url;
  try{url=new URL(req.url,'http://localhost');}catch{return json(res,400,{error:'Invalid request target.'});}
  if(url.pathname==='/api/plan'){
    if(req.method!=='POST'||!/^application\/json(?:;|$)/i.test(req.headers['content-type']||''))return json(res,405,{error:'JSON POST required.'});
    const localNames=['localhost','127.0.0.1','[::1]'];
    const origin=req.headers.origin;
    const incoming = req.headers.host??'';
    const hostName = incoming.replace(/:\d+$/,'');
    if(process.env.ECOWATCH_PUBLIC_LLM!=='1'&&!localNames.includes(hostName))return json(res,403,{error:'Public planner is disabled.'});
    if(origin&&!['http://'+incoming,'https://'+incoming].includes(origin))return json(res,403,{error:'Same-origin requests only.'});
    const client=new AbortController();
    res.on('close',()=>client.abort());
    try{
      let bytes=0;const parts=[];
      for await(const part of req){
        bytes+=part.length;
        if(bytes>4096)return json(res,413,{error:'Planner request too large.'});
        parts.push(part);
      }
      let request;
      try{request=JSON.parse(Buffer.concat(parts));}catch{return json(res,400,{error:'Malformed request JSON.'});}
      const model=await modelModule;
      if(!model.available())return json(res,503,{error:'No language model is configured on this deployment.'});
      const result=await model.generatePlan(request?.task,client.signal);
      return json(res,200,result);
    }catch(error){
      if(!res.destroyed)return json(res,422,{error:error.telemetry?error.message:'Planner rejected the request.',telemetry:error.telemetry??null});
      return;
    }
  }
  const file=url.pathname==='/'?'index.html':url.pathname.slice(1);
  if(req.method!=='GET'||!publicFiles.has(file)){res.writeHead(404).end('Not found');return;}
  try{
    const bytes=await fs.readFile(path.join(__dirname,file));
    res.writeHead(200,{'Content-Type':mime[path.extname(file)]+'; charset=utf-8','X-Content-Type-Options':'nosniff'});
    res.end(bytes);
  } catch {res.writeHead(500).end('Unable to read asset');}
});
modelModule.then(()=>server.listen(port,host,()=>console.log('ECOWatch Agent listening at http://'+host+':'+server.address().port)))
  .catch(()=>{console.error('Invalid server model configuration. Check the environment values.');process.exitCode=1;});
