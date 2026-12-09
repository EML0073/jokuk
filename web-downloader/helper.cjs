#!/usr/bin/env node
'use strict';
const http=require('http'),fs=require('fs'),path=require('path'),os=require('os');
const { chromium }=require('playwright');
const archiver=require('archiver');
const PORT=38471,HOST='127.0.0.1',VERSION='1.0.0';
const send=(res,status,obj)=>{res.writeHead(status,{'Content-Type':'application/json','Access-Control-Allow-Origin':'*','Access-Control-Allow-Headers':'Content-Type','Access-Control-Allow-Methods':'GET,POST,OPTIONS'});res.end(JSON.stringify(obj))};
function safeName(s){return s.replace(/[^a-z0-9._-]/gi,'_').slice(0,100)||'resource'}
function localPath(raw,base){let u;try{u=new URL(raw,base)}catch{return null}if(!/^https?:$/.test(u.protocol))return null;let p=decodeURIComponent(u.pathname).split('/').filter(Boolean).map(safeName);if(!p.length||u.pathname.endsWith('/'))p.push('index');let ext=path.extname(p[p.length-1]);if(!ext){const type=(u.searchParams.get('type')||'').toLowerCase();p[p.length-1]+=(type==='module'?'.js':'.bin')}return path.posix.join('assets',safeName(u.hostname),...p)}
function relativeTarget(fromFile,target){return path.posix.relative(path.posix.dirname(fromFile),target)||path.posix.basename(target)}
function rewriteCss(css,base,map,cssFile){return css.replace(/url\\(\\s*(['"]?)([^'")]+)\\1\\s*\\)/gi,(all,q,v)=>{const u=v.trim();if(/^(data:|blob:|#)/i.test(u))return all;let abs;try{abs=new URL(u,base).href}catch{return all}return map.has(abs)?'url("'+relativeTarget(cssFile,map.get(abs))+'")':all})}
function rewriteHtml(html,base,map,htmlFile){return html.replace(/\\b(src|href|poster|action|data-src|srcset)\\s*=\\s*(["'])(.*?)\\2/gi,(all,attr,q,value)=>{if(attr.toLowerCase()==='srcset'){const v=value.split(',').map(part=>{const bits=part.trim().split(/\\s+/);try{const u=new URL(bits[0],base).href;if(map.has(u))bits[0]=relativeTarget(htmlFile,map.get(u))}catch{}return bits.join(' ')}).join(', ');return attr+'='+q+v+q}try{const u=new URL(value,base).href;if(map.has(u))return attr+'='+q+relativeTarget(htmlFile,map.get(u))+q}catch{}return all})}
async function runDownload(opts,res){
 let browser;const records=new Map(),failures=[],started=Date.now();
 const record=(url,body,headers,status)=>{if(!body||records.has(url))return;const type=(headers['content-type']||'').split(';')[0].toLowerCase();if(type.includes('text/html')||type.includes('application/xhtml'))return;records.set(url,{url,body:Buffer.from(body),headers,type,status})};
 try{
 browser=await chromium.launch({headless:true,args:['--disable-dev-shm-usage','--no-sandbox']});
 const context=await browser.newContext({ignoreHTTPSErrors:true,acceptDownloads:true,viewport:{width:1440,height:1000}});
 const page=await context.newPage();page.setDefaultNavigationTimeout(90000);page.setDefaultTimeout(20000);
 page.on('requestfailed',r=>failures.push({url:r.url(),error:r.failure()?.errorText||'request failed'}));
 page.on('response',async response=>{try{const u=new URL(response.url());if(!['http:','https:'].includes(u.protocol))return;if(!opts.includeThirdParty&&u.hostname!==new URL(opts.url).hostname)return;const req=response.request();if(req.method()!=='GET')return;const body=await response.body();record(response.url(),body,response.headers(),response.status())}catch{}});
 await page.goto(opts.url,{waitUntil:'domcontentloaded',timeout:90000});
 if(opts.waitForLoad){try{await page.waitForLoadState('networkidle',{timeout:12000})}catch{}await page.waitForTimeout(2500)}
 // Trigger lazy-loaded images and scroll through the document.
 await page.evaluate(async()=>{const step=Math.max(500,innerHeight*.8);for(let y=0;y<document.body.scrollHeight;y+=step){scrollTo(0,y);await new Promise(r=>setTimeout(r,120))}scrollTo(0,0)});
 await page.waitForTimeout(1800);
 const finalUrl=page.url(),html=await page.content();
 // Give late response bodies a moment to settle.
 await page.waitForTimeout(1200);
 const originPath='site/index.html';
 const map=new Map();for(const [url] of records){const target=localPath(url,finalUrl);if(target)map.set(url,target)}
 const htmlOut=rewriteHtml(html,finalUrl,map,originPath);
 const files=[{name:originPath,body:Buffer.from(htmlOut),type:'text/html'}];
 for(const [url,item] of records){const name=map.get(url);if(!name)continue;let body=item.body;if(item.type==='text/css')body=Buffer.from(rewriteCss(body.toString('utf8'),url,map,name));files.push({name,body,type:item.type})}
 const manifest={requestedUrl:opts.url,finalUrl,capturedAt:new Date().toISOString(),capturedResources:files.length-1,failedRequests:failures.slice(0,500),notes:['The saved HTML is an offline snapshot. JavaScript may still attempt to contact original APIs.','POST responses, service-worker caches, authenticated sessions and browser-internal resources may not be reproducible.']};
 files.push({name:'DOWNLOAD-REPORT.json',body:Buffer.from(JSON.stringify(manifest,null,2)),type:'application/json'});
 res.writeHead(200,{'Content-Type':'application/zip','Content-Disposition':'attachment; filename="web-download.zip"','Access-Control-Allow-Origin':'*','Access-Control-Expose-Headers':'Content-Disposition'});
 const archive=archiver('zip',{zlib:{level:6}});archive.on('error',e=>{console.error(e);res.destroy(e)});archive.pipe(res);for(const f of files)archive.append(f.body,{name:f.name});await archive.finalize();
 console.log('Captured',files.length,'files from',finalUrl,'in',Math.round((Date.now()-started)/1000),'s');
 }catch(e){console.error(e);if(!res.headersSent)send(res,500,{error:e.message||'Download failed'});else res.destroy(e)}
 finally{if(browser)await browser.close().catch(()=>{})}
}
const server=http.createServer((req,res)=>{if(req.method==='OPTIONS'){res.writeHead(204,{'Access-Control-Allow-Origin':'*','Access-Control-Allow-Headers':'Content-Type','Access-Control-Allow-Methods':'GET,POST,OPTIONS'});return res.end()}
 if(req.url==='/health'&&req.method==='GET')return send(res,200,{ok:true,version:VERSION});
 if(req.url==='/download'&&req.method==='POST'){let data='';req.on('data',c=>{data+=c;if(data.length>100000)req.destroy()});req.on('end',()=>{let opts;try{opts=JSON.parse(data);const u=new URL(opts.url);if(!['http:','https:'].includes(u.protocol))throw Error('Solo se admiten direcciones HTTP y HTTPS');}catch(e){return send(res,400,{error:e.message})}runDownload(opts,res)});return}
 send(res,404,{error:'Not found'});
});
server.listen(PORT,HOST,()=>{console.log('Web Downloader local helper '+VERSION);console.log('Listening on http://'+HOST+':'+PORT);console.log('Keep this window open while using index.html.');});
