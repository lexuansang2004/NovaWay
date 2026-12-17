import { resolveTrafficSign, type SignDefinition } from './trafficSignDictionary';
import { JourneyVoiceArbiter } from './journeyVoice';
export interface TrafficSignPayload { signs: string[]; speed: number; turn_signal: 'left'|'right'|'none'; mode?: 'standard'|'beginner' }
export type SignDecisionStatus = 'READY'|'IGNORED / SILENT'|'COOLDOWN_SKIPPED'|'INVALID_INPUT';
export interface SpokenSign { code: string; text: string; urgent: boolean; level: number }
export interface SignDecision { status: SignDecisionStatus; text: string|null; signs: SpokenSign[]; ignored: number; cooldown: number }
const nothing=(status:SignDecisionStatus,ignored=0,cooldown=0):SignDecision=>({status,text:null,signs:[],ignored,cooldown});
export const signCooldownMs=45000;
export class TrafficSignFilter {
  private spoken=new Map<string,number>();
  private pending=new Map<string,{until:number;token:number}>();
  evaluate(input: unknown,now:number):SignDecision {
    const p=input as TrafficSignPayload;
    if(!p||!Number.isFinite(now)||now<0||!Array.isArray(p.signs)||p.signs.length>64||p.signs.some(s=>typeof s!=='string'||s.length>64)||!Number.isFinite(p.speed)||p.speed<0||p.speed>300||!['left','right','none'].includes(p.turn_signal)||!['standard','beginner'].includes(p.mode===undefined?'standard':p.mode))return nothing('INVALID_INPUT');
    for(const [code,at] of this.spoken)if(now-at>=signCooldownMs)this.spoken.delete(code);
    for(const [code,r] of this.pending)if(now>=r.until)this.pending.delete(code);
    const candidates:SpokenSign[]=[],seen=new Set<string>(),texts=new Set<string>();let ignored=0,cooldown=0;
    for(const raw of p.signs){
      const d=resolveTrafficSign(raw);if(!d){ignored++;continue;}if(seen.has(d.code))continue;seen.add(d.code);
      const matching=(d.code==='P.123a'&&p.turn_signal==='left')||(d.code==='P.123b'&&p.turn_signal==='right');
      if(!d.text||(p.speed<15&&d.code!=='P.102'&&!matching)||(d.level===3&&(p.mode??'standard')!=='beginner')||(d.level===2&&p.speed>=40&&p.turn_signal==='none')){ignored++;continue;}
      const at=this.spoken.get(d.code);if((at!==undefined&&now-at<signCooldownMs)||this.pending.has(d.code)){cooldown++;continue;}
      const text=matching?`Cảnh báo! Phía trước cấm rẽ ${p.turn_signal==='left'?'trái':'phải'}, tắt xi-nhan.`:d.text;
      if(texts.has(text))continue;texts.add(text);
      candidates.push({code:d.code,text,urgent:matching||d.level===1,level:matching?1:d.level});
    }
    const family=(s:SpokenSign)=>s.code.startsWith('P.')?0:s.code.startsWith('W.')?1:2;
    const signs=candidates.sort((a,b)=>a.level-b.level||family(a)-family(b)).slice(0,2);
    return signs.length?{status:'READY',text:signs.map(s=>s.text).join(' '),signs,ignored,cooldown}:nothing(cooldown?'COOLDOWN_SKIPPED':'IGNORED / SILENT',ignored,cooldown);
  }
  reserve(signs:SpokenSign[],token:number,now:number){for(const s of signs)this.pending.set(s.code,{token,until:now+15000});}
  release(signs:SpokenSign[],token:number){for(const s of signs)if(this.pending.get(s.code)?.token===token)this.pending.delete(s.code);}
  acknowledge(signs:SpokenSign[],token:number,now:number){this.release(signs,token);for(const s of signs)this.spoken.set(s.code,now);while(this.spoken.size>512)this.spoken.delete(this.spoken.keys().next().value!);}
  remaining(code:string,now:number){const d=resolveTrafficSign(code);if(!d)return 0;const at=this.spoken.get(d.code);return at===undefined?0:Math.max(0,signCooldownMs-(now-at));}
}
export type SignVoiceEvent={id:number;type:'DECISION'|'AUDIO_STARTED'|'AUDIO_ENDED'|'AUDIO_ERROR'|'AUDIO_UNAVAILABLE'|'AUDIO_DISCARDED';decision:SignDecision};
export class TrafficSignVoiceAlert {
  readonly filter=new TrafficSignFilter();private sequence=0;private closed=false;
  private arbiter:JourneyVoiceArbiter;private emit:(event:SignVoiceEvent)=>void;private now:()=>number;
  constructor(arbiter:JourneyVoiceArbiter,emit:(event:SignVoiceEvent)=>void,now:()=>number=Date.now){this.arbiter=arbiter;this.emit=emit;this.now=now;}
  process(input:TrafficSignPayload,context?:{valid:(codes:string[])=>boolean;prefix?:string}){
    const id=++this.sequence,decision=this.closed?nothing('INVALID_INPUT'):this.filter.evaluate(input,this.now());
    this.emit({id,type:'DECISION',decision});if(decision.status!=='READY')return decision;
    let started=false;const signs=decision.signs,expires=this.now()+15000;
    this.filter.reserve(signs,id,this.now());
    const accepted=this.arbiter.submit({key:'sign:'+id,kind:signs.some(s=>s.urgent)?'sign-urgent':'sign',text:(context?.prefix??'')+decision.text!,expires,valid:()=>!this.closed&&(context?.valid(signs.map(s=>s.code))??true),
      onStart:()=>{if(started)return;started=true;this.filter.acknowledge(signs,id,this.now());this.emit({id,type:'AUDIO_STARTED',decision});},
      onComplete:()=>{this.filter.release(signs,id);this.emit({id,type:started?'AUDIO_ENDED':'AUDIO_ERROR',decision});},
      onError:()=>{this.filter.release(signs,id);this.emit({id,type:'AUDIO_ERROR',decision});},
      onDiscard:()=>{this.filter.release(signs,id);this.emit({id,type:'AUDIO_DISCARDED',decision});},
    });
    if(!accepted){this.filter.release(signs,id);this.emit({id,type:'AUDIO_UNAVAILABLE',decision});}return decision;
  }
  close(){this.closed=true;this.arbiter.cancel('sign-urgent');this.arbiter.cancel('sign');}
}
export type {SignDefinition};
