import {chromium,webkit,expect} from '@playwright/test';
import {mkdir,writeFile} from 'node:fs/promises';
const origin='https://www.glohaus.shop';
await mkdir('reports',{recursive:true});
const results=[];
for(const [engine,type] of [['chromium',chromium],['webkit',webkit]]){
 const browser=await type.launch({headless:true,...(engine==='chromium'?{executablePath:process.env.GLOHAUS_CHROMIUM_PATH||undefined,args:['--no-sandbox','--disable-dev-shm-usage']}: {})});
 try{
  for(const width of [320,1440])for(const theme of ['light','night']){
   const context=await browser.newContext({viewport:{width,height:1000},reducedMotion:'reduce'});
   const page=await context.newPage();
   await page.addInitScript(value=>localStorage.setItem('glohaus-theme',value),theme);
   const response=await page.goto(origin+'/shop',{waitUntil:'domcontentloaded'});
   expect(response.status()).toBe(200);
   const nav=page.getByRole('navigation',{name:'Main navigation',exact:true});
   for(const [label,icon] of [['Services','calendar-days'],['Products','shopping-bag'],['Academy','graduation-cap']]){
    const link=nav.getByRole('link',{name:label,exact:true});await expect(link).toBeVisible();
    await expect(link.locator('svg.lucide-'+icon)).toHaveCount(1);
   }
   await expect.poll(()=>page.evaluate(()=>document.documentElement.scrollWidth-innerWidth)).toBeLessThanOrEqual(1);
   if(width===320){
    await page.getByLabel('Website menu',{exact:true}).click();
    const menu=page.getByRole('navigation',{name:'Website menu links',exact:true});
    await expect(menu.getByRole('link',{name:'Marketplace',exact:true}).locator('svg.lucide-store')).toHaveCount(1);
    await expect(menu.getByRole('link',{name:'Academy',exact:true}).locator('svg.lucide-graduation-cap')).toHaveCount(1);
    await page.getByLabel('Website menu',{exact:true}).click();
   }
   await page.screenshot({path:'reports/live-navigation-'+engine+'-'+width+'-'+theme+'.png',fullPage:false});
   await nav.getByRole('link',{name:'Services',exact:true}).click();await expect(page).toHaveURL(origin+'/explore');await expect(page.locator('main')).toBeVisible();
   await page.getByRole('navigation',{name:'Main navigation',exact:true}).getByRole('link',{name:'Products',exact:true}).click();await expect(page).toHaveURL(origin+'/shop');
   await page.getByRole('navigation',{name:'Main navigation',exact:true}).getByRole('link',{name:'Academy',exact:true}).click();await expect(page).toHaveURL(origin+'/academy');await expect(page.getByRole('heading',{name:'Find Courses',exact:true})).toBeVisible();
   if(width===1440){
    await page.goto(origin+'/',{waitUntil:'domcontentloaded'});
    await expect(page.getByRole('navigation',{name:'Customer navigation',exact:true}).getByRole('link',{name:'Marketplace',exact:true}).locator('svg.lucide-store')).toHaveCount(1);
   }
   results.push({engine,width,theme,passed:true,scope:'genuine public production icons/routes/overflow; no signed-in or financial acceptance'});
   await context.close();
  }
 }finally{await browser.close();}
}
await writeFile('reports/live-navigation-results.json',JSON.stringify({origin,checkedAt:new Date().toISOString(),results},null,2));
console.log(JSON.stringify(results));
