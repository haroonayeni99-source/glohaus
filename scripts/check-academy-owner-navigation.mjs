// Synthetic browser fixture. Does not authenticate or contact application APIs.
import { build } from 'esbuild';
import { mkdtemp, readFile, writeFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { createServer } from 'node:http';
import { chromium } from '@playwright/test';
const directory=await mkdtemp(join(tmpdir(),'glohaus-academy-ui-'));
let browser,server;
try {
 const link=join(directory,'link.tsx');
 await writeFile(link,`import React from ${JSON.stringify(resolve('node_modules/react/index.js'))}; export default function Link({prefetch,children,...props}){return <a {...props}>{children}</a>}`);
 await build({stdin:{contents:`import React from 'react';import {createRoot} from 'react-dom/client';import {OwnerVisualPreview} from './src/components/academy/owner-visual-preview';createRoot(document.getElementById('root')).render(<OwnerVisualPreview integrated />);`,loader:'tsx',resolveDir:process.cwd()},bundle:true,format:'esm',jsx:'automatic',outfile:join(directory,'app.js'),alias:{'react/jsx-runtime':resolve('node_modules/react/jsx-runtime.js'),'@':resolve('src'),'next/link':link,'@/components/branded-link':link},logLevel:'silent'});
 server=createServer(async(req,res)=>{try{if(req.url==='/app.js'||req.url==='/app.css'){res.setHeader('Content-Type',req.url.endsWith('.css')?'text/css':'application/javascript');res.end(await readFile(join(directory,req.url.slice(1))));}else{res.setHeader('Content-Type','text/html');res.end('<!doctype html><html><head><meta name="viewport" content="width=device-width,initial-scale=1"><link rel="stylesheet" href="/app.css"><style>:root{--ui-text:#151515;--ui-muted:#444;--ui-surface:white;--ui-border:#ddd;--ui-accent:#d82472;--ui-on-accent:white;--ui-radius:16px}body{margin:0;font-family:Arial}</style></head><body><div id="root"></div><script type="module" src="/app.js"></script></body></html>');}}catch{res.statusCode=404;res.end();}});
 await new Promise(r=>server.listen(0,'127.0.0.1',r));
 browser=await chromium.launch({executablePath:process.env.GLOHAUS_TEST_BROWSER||undefined,args:['--no-sandbox']});
 const results=[];
 for(const width of [390,768,1440]){
  const page=await browser.newPage({viewport:{width,height:900}});const calls=[];page.on('request',r=>{if(r.url().includes('/api/'))calls.push(r.url());});
  await page.goto(`http://127.0.0.1:${server.address().port}`);
  await page.getByRole('heading',{name:'Find Courses',exact:true}).waitFor();
  if(await page.getByRole('link',{name:'My Learning',exact:true}).getAttribute('href')!=='/academy/bookings')throw new Error('Learning destination mismatch');
  await page.getByLabel('Search courses, venues or trainers').fill('no-such-course-fixture');
  await page.getByText('No courses match your search.').waitFor();
  await page.getByLabel('Search courses, venues or trainers').fill('');
  const overflow=await page.evaluate(()=>document.documentElement.scrollWidth>window.innerWidth+1);
  if(overflow||calls.length)throw new Error('Academy fixture overflow or API side effect');
  results.push({width,search:true,learningLink:true,overflow:false,apiCalls:calls.length});await page.close();
 }
 console.log(JSON.stringify({scope:'fictional browser fixture, no authentication or payments',results}));
}finally{await browser?.close();if(server)await new Promise(r=>server.close(r));await rm(directory,{recursive:true,force:true});}
