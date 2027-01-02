// Isolated interface regression. All mutations use explicitly fictional local
// records; this script cannot send email/push or access production accounts.
import {chromium,expect} from '@playwright/test';
import {createServer} from 'node:http';
import{writeFile}from'node:fs/promises';
process.env.GLOHAUS_UI_AUDIT_ENTRY='tests/fixtures/professional-notifications.tsx';
const{server}=await import('./ui-audit.mjs');
const browser=await chromium.launch({executablePath:process.env.GLOHAUS_CHROMIUM_PATH||undefined,headless:true,args:['--no-sandbox','--disable-dev-shm-usage']});
const results=[];let streamServer;
try{
 for(const theme of ['light','night'])for(const width of [320,390,820,1440]){
  const context=await browser.newContext({viewport:{width,height:1000}});const page=await context.newPage();const errors=[];page.on('pageerror',e=>errors.push(e.message));
  await page.goto(`http://127.0.0.1:3004/?theme=${theme}`);
  await expect(page.getByRole('heading',{name:'Notifications',exact:true})).toBeVisible();
  await expect(page.getByLabel('New bookings email',{exact:true})).toBeChecked();await expect(page.getByLabel('New bookings email',{exact:true})).toBeDisabled();
  await expect(page.getByRole('button',{name:'Enable this device',exact:true})).toBeDisabled();await expect(page.getByText('Phone push is awaiting secure server configuration.')).toBeVisible();
  await page.getByLabel('Customer messages push',{exact:true}).click();await expect(page.getByRole('status').filter({hasText:'Notification preferences saved.'})).toBeVisible();
  await page.getByLabel('Customer messages email',{exact:true}).click();await expect(page.getByLabel('Customer messages email',{exact:true})).not.toBeChecked();
  await page.reload();await expect(page.getByLabel('Customer messages push',{exact:true})).toBeChecked();await expect(page.getByLabel('Customer messages email',{exact:true})).not.toBeChecked();
  await page.getByRole('button',{name:'Disable device',exact:true}).click();await expect(page.getByText('Disabled',{exact:true})).toBeVisible();
  await page.getByRole('button',{name:'Mark New customer message as read',exact:true}).click();await expect(page.locator('article[data-read="true"]')).toHaveCount(1);
  await expect(page.getByRole('link',{name:'Notifications',exact:true})).toBeVisible();
  if(theme==='light'){
   const contrasts=await page.locator('.pro-notification-list article').evaluateAll(cards=>{
    const rgba=value=>{const parts=value.match(/[0-9.]+/g).map(Number);return [parts[0],parts[1],parts[2],parts[3]??1];};
    const blend=(top,bottom)=>top.slice(0,3).map((v,i)=>v*top[3]+bottom[i]*(1-top[3]));
    const luminance=rgb=>rgb.map(v=>{const s=v/255;return s<=.04045?s/12.92:((s+.055)/1.055)**2.4;}).reduce((sum,v,i)=>sum+v*[.2126,.7152,.0722][i],0);
    return cards.flatMap(card=>Array.from(card.querySelectorAll('strong,small,time')).map(text=>{
     const ancestors=[];for(let el=text;el;el=el.parentElement)ancestors.unshift(el);
     const background=ancestors.reduce((base,el)=>blend(rgba(getComputedStyle(el).backgroundColor),base),[255,255,255]);
     const foreground=blend(rgba(getComputedStyle(text).color),background);const a=luminance(foreground),b=luminance(background);
     return (Math.max(a,b)+.05)/(Math.min(a,b)+.05);
    }));
   });
   expect(contrasts.length).toBeGreaterThan(0);for(const contrast of contrasts)expect(contrast).toBeGreaterThanOrEqual(4.5);
  }
  expect(await page.evaluate(()=>document.documentElement.scrollWidth-innerWidth)).toBeLessThanOrEqual(1);expect(errors).toEqual([]);
  await page.screenshot({path:`reports/professional-notifications-${theme}-${width}.png`,fullPage:true});results.push({theme,width,passed:true,checks:['essential email locked','separate preferences','saved after reload','device revoke','mark read','mobile bell','no overflow']});await context.close();
 }
 const streamContext=await browser.newContext();
 const streamPage=await streamContext.newPage();let reconnects=0;const receivedIds=[];
 // Use a real loopback HTTP server, not request interception: browser-generated
 // reconnect headers are added after the routing interception point.
 streamServer=createServer((request,response)=>{
  if(request.url!=='/stream'){response.writeHead(200,{'Content-Type':'text/html'});response.end('<!doctype html><title>Isolated EventSource acceptance</title>');return;}
  reconnects++;receivedIds.push(request.headers['last-event-id']||'');
  response.writeHead(200,{'Content-Type':'text/event-stream','Cache-Control':'private, no-store, no-transform'});
  response.end(reconnects===1?'retry: 5000\nid: fixture-first\nevent: notifications\ndata: {"unread":1}\n\n':'retry: 5000\nid: fixture-next\nevent: notifications\ndata: {"unread":2}\n\n');
 });
 await new Promise(resolve=>streamServer.listen(0,'127.0.0.1',resolve));
 await streamPage.goto(`http://127.0.0.1:${streamServer.address().port}/`);
 await streamPage.evaluate(()=>{window.nativeSnapshots=[];window.nativeStream=new EventSource('/stream');window.nativeStream.addEventListener('notifications',event=>window.nativeSnapshots.push(JSON.parse(event.data)));});
 await expect.poll(()=>streamPage.evaluate(()=>window.nativeSnapshots),{timeout:10000}).toEqual([{unread:1},{unread:2}]);
 expect(receivedIds).toEqual(['','fixture-first']);
 await streamPage.evaluate(()=>window.nativeStream.close());
 results.push({name:'native browser reconnects finite SSE after five seconds with Last-Event-ID',passed:true});await streamContext.close();
 await new Promise(resolve=>streamServer.close(resolve));streamServer=undefined;
 const live=await browser.newPage();await live.goto('http://127.0.0.1:3004/');
 await live.evaluate(()=>{const original=window.fetch;window.fetch=(url,options)=>String(url)==='/api/v1/notifications'&&options?.method==='PATCH'?new Promise(resolve=>{window.finishRead=resolve;}):original(url,options);});
 await live.getByRole('button',{name:'Mark all as read',exact:true}).click();
 await expect(live.getByRole('button',{name:'Mark all as read',exact:false})).toBeDisabled();
 await live.evaluate(()=>{const item=(id,title)=>({id,booking_id:null,product_order_id:null,kind:'customer_message',title,body:'Fictional live inbox fixture',href:'/messages',read_at:null,created_at:new Date().toISOString()});window.dispatchEvent(new CustomEvent('glohaus:notifications',{detail:{notifications:[item('notification','New customer message'),item('arrived-during-save','New during save')]}}));window.finishRead(Response.json({saved:true}));});
 await expect(live.locator('article[data-read="true"]')).toHaveCount(1);await expect(live.locator('article[data-read="false"]')).toContainText('New during save');
 results.push({name:'live arrivals remain unread during mark-all save',passed:true});await live.close();
 const page=await browser.newPage();await page.goto('http://127.0.0.1:3004/?fail=1');await page.getByLabel('Customer messages push',{exact:true}).click();await expect(page.getByRole('alert')).toContainText('Could not save');await expect(page.getByLabel('Customer messages push',{exact:true})).not.toBeChecked();results.push({name:'failed save retains preference',passed:true});
 await writeFile('reports/professional-notifications-results.json',JSON.stringify(results,null,2));console.log(JSON.stringify(results,null,2));
}catch(error){
 for(const [i,context] of browser.contexts().entries())for(const [j,page] of context.pages().entries())await page.screenshot({path:`reports/professional-notifications-failed-${i}-${j}.png`,fullPage:true}).catch(()=>{});
 throw error;
}finally{await browser.close();if(streamServer)await new Promise(resolve=>streamServer.close(resolve));await new Promise(resolve=>server.close(resolve));}
