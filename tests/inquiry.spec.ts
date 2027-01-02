import {test,expect} from '@playwright/test';

for(const scenario of ['timeout','unavailable','expiry']) {
  test('inquiry preserves draft on '+scenario,async({page,baseURL})=>{
    const origin='https://nate-zm.github.io';
    let loads=0;
    await page.route('**/*',async route=>{
      const url=new URL(route.request().url());
      if(url.origin===origin){
        const response=await route.fetch({url:new URL(url.pathname,baseURL).href});
        return route.fulfill({response});
      }
      if(url.hostname==='challenges.cloudflare.com'){
        loads++;
        const result=scenario==='timeout'?'':'options.callback("mock");';
        return route.fulfill({contentType:'application/javascript',body:
          'window.turnstile={count:0,render(el,options){this.count++;this.options=options;'+result+'return "widget"},remove(){}}'});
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
    expect(loads).toBe(0);
    await form.getByRole('button',{name:'Verify to send'}).click();
    if(scenario==='expiry'){
      await expect(form.getByRole('button',{name:'Send message'})).toBeEnabled();
      const settings=await page.evaluate(()=>{
        const {options}=window.turnstile as unknown as {options:Record<string,()=>void>};
        options['expired-callback']();
        return [options.retry,options['refresh-expired'],options['refresh-timeout']];
      });
      expect(settings).toEqual(['never','never','never']);
      await form.locator('textarea').focus();
      const verify=form.getByRole('button',{name:'Verify to send'});
      await expect(verify).toBeEnabled();
      await expect(form.locator('textarea')).toHaveValue('Keep this draft');
      expect(await page.evaluate(()=>Reflect.get(window.turnstile!,'count'))).toBe(1);
      await verify.click();
      await expect(form.getByRole('button',{name:'Send message'})).toBeEnabled();
      expect(await page.evaluate(()=>Reflect.get(window.turnstile!,'count'))).toBe(2);
      return;
    }
    if(scenario==='unavailable') await form.getByRole('button',{name:'Send message'}).click();
    await expect(form.getByRole('button',{name:'Continue in email'})).toBeEnabled({timeout:30000});
    await expect(form.locator('textarea')).toHaveValue('Keep this draft');
    await expect(form.getByRole('status')).toContainText(scenario==='timeout'?'timed out':'Delivery unconfirmed');
  });
}
