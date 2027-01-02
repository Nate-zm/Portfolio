import {test,expect} from '@playwright/test';

for(const scenario of ['timeout','unavailable']) {
  test('inquiry preserves draft on '+scenario,async({page,baseURL})=>{
    const origin='https://nate-zm.github.io';
    await page.route('**/*',async route=>{
      const url=new URL(route.request().url());
      if(url.origin===origin){
        const response=await route.fetch({url:new URL(url.pathname,baseURL).href});
        return route.fulfill({response});
      }
      if(url.hostname==='challenges.cloudflare.com'){
        const result=scenario==='timeout'?'':'options.callback("mock");';
        return route.fulfill({contentType:'application/javascript',body:
          'window.turnstile={render(el,options){'+result+'return "widget"},remove(){},reset(){}}'});
      }
      if(url.pathname==='/contact') return route.fulfill({
        status:503,headers:{'Access-Control-Allow-Origin':origin},json:{ok:false}
      });
      return route.abort();
    });
    await page.goto(origin);
    const form=page.locator('.contact-form');
    await form.locator('[name=name]').fill('Example');
    await form.locator('[name=email]').fill('visitor@example.com');
    await form.locator('textarea').fill('Keep this draft');
    if(scenario==='unavailable') await form.getByRole('button',{name:'Send message'}).click();
    await expect(form.getByRole('button',{name:'Continue in email'})).toBeEnabled({timeout:30000});
    await expect(form.locator('textarea')).toHaveValue('Keep this draft');
    await expect(form.getByRole('status')).toContainText(scenario==='timeout'?'timed out':'Delivery unconfirmed');
  });
}
