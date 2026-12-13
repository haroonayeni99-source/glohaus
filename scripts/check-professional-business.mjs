// Real components; fictional records and intercepted writes are UI regression evidence only.
import {chromium,webkit,expect} from "@playwright/test";
process.env.GLOHAUS_UI_AUDIT_ENTRY="tests/fixtures/professional-business-entry.tsx";
const {server}=await import("./ui-audit.mjs");
try{for(const[engine,implementation]of[["chromium",chromium],["webkit",webkit]]){
 const browser=await implementation.launch(engine==="chromium"?{args:["--no-sandbox"],executablePath:process.env.GLOHAUS_TEST_BROWSER||undefined}:{});
 try{for(const width of[320,390,768,1440])for(const theme of["light","night"]){
 const page=await browser.newPage({viewport:{width,height:1000}}),errors=[],writes=[];page.on("pageerror",e=>errors.push(e.message));let fail=true;
 await page.route("**/api/v1/**",async route=>{const body=route.request().postDataJSON();writes.push({url:route.request().url(),body});return route.fulfill({status:fail?503:200,json:fail?{error:{code:"UNAVAILABLE"}}:{saved:true,version:1,id:body.id||"fixture"}});});
 await page.goto(`http://127.0.0.1:3004/?theme=${theme}`);await page.addStyleTag({path:"src/components/professional-business/business.css"});
 await expect(page.getByRole("heading",{name:"Professional business tools · fictional UI fixture",exact:true})).toBeVisible();expect(errors).toEqual([]);
 const note=page.getByLabel("Private business note",{exact:true});await note.fill("Keep this private note after a failed save");await page.getByRole("button",{name:"Save private note",exact:true}).click();await expect(page.getByRole("status").first()).toContainText("Could not save");await expect(note).toHaveValue("Keep this private note after a failed save");
 fail=false;await page.getByRole("button",{name:"Save private note",exact:true}).click();await expect(page.getByRole("status").first()).toContainText("Private note saved");
 await page.getByLabel("Description",{exact:true}).fill("Fictional training materials");await page.getByLabel("Amount (£)",{exact:true}).fill("12.34");await page.getByRole("button",{name:"Record expense",exact:true}).click();await expect(page.getByText("Expense recorded. This creates a bookkeeping record and does not make a payment.",{exact:true})).toBeVisible();
 const expense=writes.find(w=>w.url.includes("/expenses"));expect(expense.body.amountPence).toBe(1234);expect(expense.body.id).toMatch(/^[a-f0-9-]{36}$/);
 await page.getByRole("checkbox").check();await page.getByRole("button",{name:"Join or update waiting list",exact:true}).click();await expect(page.getByText(/You are on the waiting list/)).toBeVisible();expect(writes.find(w=>w.url.endsWith("/waiting-list")).body.consent).toBe(true);
 await expect(page.getByRole("link",{name:"Download booking QR code",exact:true})).toHaveAttribute("href","/api/v1/professional/business/booking-qr");
 expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);expect(errors).toEqual([]);await page.screenshot({path:`reports/professional-business-${engine}-${width}-${theme}.png`,fullPage:true});console.log(JSON.stringify({engine,width,theme,retainedInput:true,expensePence:true,consent:true,noOverflow:true}));await page.close();
 }}finally{await browser.close();}
}}finally{await new Promise(resolve=>server.close(resolve));}
