import { useEffect, useRef, useState, type FormEvent } from 'react';
import { ArrowUpRight } from 'lucide-react';
import { Button } from './ui/button';
import { enabled as configured, workerOrigin, siteKey } from '../data/contact';
import { content } from '../data/content';

// Turnstile and Worker CORS are restricted to the published portfolio origin.
const canVerify = configured && window.location.origin === 'https://nate-zm.github.io';

type Widget = {
  render: (el: HTMLElement, options: Record<string,unknown>) => string;
  remove: (id:string) => void;
};
declare global { interface Window { turnstile?: Widget } }

export default function InquiryForm({notify}:{notify:(message:string)=>void}) {
  const host=useRef<HTMLDivElement>(null);
  const widget=useRef<string>();
  const [active,setActive]=useState(false);
  const [fallback,setFallback]=useState(false);
  const enabled=canVerify && !fallback;
  const [token,setToken]=useState('');
  const [sending,setSending]=useState(false);
  const [status,setStatus]=useState('');
  useEffect(()=>{
    if(!enabled || !active || token || sending) return;
    const timer=window.setTimeout(()=>{
      setStatus('Verification timed out. Continue in your email app to send your message.');
      setFallback(true);
    },20000);
    return ()=>window.clearTimeout(timer);
  },[enabled,active,token,sending]);
  useEffect(()=>{
    if(!enabled || !active || !host.current) return;
    let disposed=false;
    const fail=()=>{
      if(disposed) return;
      setToken('');
      setStatus('Verification unavailable. Continue in your email app to send your message.');
      setFallback(true);
    };
    const mount=()=>{
      if(!host.current || !window.turnstile) return fail();
      try {
        widget.current=window.turnstile.render(host.current,{
          sitekey:siteKey,action:'contact',size:'flexible',
          retry:'never','refresh-expired':'never','refresh-timeout':'never',
          callback:(value:string)=>{if(!disposed) setToken(value);},
          'expired-callback':()=>{
            if(disposed) return;
            setToken('');
            setActive(false);
            setStatus('Verification expired. Select Verify to send when ready.');
          },
          'timeout-callback':fail,'error-callback':fail
        });
      } catch { fail(); }
    };
    const script=document.createElement('script');
    if(window.turnstile) mount();
    else {
      script.src='https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';
      script.onload=mount;
      script.onerror=fail;
      document.head.append(script);
    }
    return ()=>{
      disposed=true;
      script.onload=script.onerror=null;
      script.remove();
      if(widget.current) window.turnstile?.remove(widget.current);
      widget.current=undefined;
    };
  },[active,enabled]);

  async function submit(event:FormEvent<HTMLFormElement>){
    event.preventDefault();
    const form=event.currentTarget;
    const data=new FormData(form);
    const name=String(data.get('name')).trim();
    const email=String(data.get('email')).trim();
    const message=String(data.get('message')).trim();
    if(!name || message.length<10) return setStatus('Enter your name and at least 10 characters of message text.');
    if(!enabled){
      setStatus('Send the draft in your email app. If it did not open, email '+content.email+' directly.');
      window.location.href='mailto:'+content.email+'?subject='+encodeURIComponent('Portfolio inquiry from '+name)+'&body='+encodeURIComponent(message+'\n\nReply to: '+email);
      notify('Opening your email app. Send the message there.');
      return;
    }
    if(sending) return;
    if(!active){
      setStatus('');
      setActive(true);
      return;
    }
    if(!token) return;
    setActive(false);
    setToken('');
    setSending(true);
    setStatus('Sending your message…');
    const controller=new AbortController();
    const timeout=window.setTimeout(()=>controller.abort(),30000);
    try {
      const response=await fetch(workerOrigin+'/contact',{
        method:'POST',credentials:'omit',redirect:'error',signal:controller.signal,
        headers:{'Content-Type':'application/json'},
        body:JSON.stringify({name,email,message,token,website:data.get('website')})
      });
      const result=await response.json();
      if(response.ok && result.ok===true){
        form.reset();
        setStatus('Message sent. Thank you for getting in touch.');
      } else if(response.status===429) {
        const minutes=Math.ceil(result.wait/60);
        setStatus('Please wait '+minutes+(minutes===1?' minute':' minutes')+' before sending another message.');
      } else if(response.status===400) setStatus('Check your name, email address and message.');
      else throw new Error('Unconfirmed');
    } catch {
      setFallback(true);
      setStatus('Delivery unconfirmed. Your message is still here. You can continue in your email app.');
    } finally {
      window.clearTimeout(timeout);
      setSending(false);
    }
  }
  return <form className="contact-form" onSubmit={submit}>
    <div className="form-row">
      <label>Your name<input name="name" required maxLength={100} placeholder="Alex Morgan" autoComplete="name" readOnly={sending}/></label>
      <label>Email address<input name="email" type="email" required maxLength={200} placeholder="alex@company.com" autoComplete="email" readOnly={sending}/></label>
    </div>
    <label>What do you have in mind?<textarea name="message" required minLength={10} maxLength={3000} placeholder="A little about your project…" rows={3} readOnly={sending}/></label>
    {enabled && <><div hidden><input name="website" tabIndex={-1} autoComplete="off" aria-label="Leave blank"/></div><div ref={host}/></>}
    <Button variant="outline" type="submit" disabled={sending || (enabled && active && !token)}>
      {!enabled?'Continue in email':sending?'Sending…':!active?'Verify to send':token?'Send message':'Verifying…'} <ArrowUpRight size={16}/>
    </Button>
    <span className="small muted" role="status">{status || (!enabled ? 'Review and send your message in your email app.' : token?'Ready to send.':active?'Complete verification to send your message.':'Verify when your message is ready.')}</span>
  </form>;
}
