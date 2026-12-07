(function(scope){'use strict';
const fields={hr:[0,300],sbp:[1,350],dbp:[0,250],spo:[0,100],temp:[20,45.5],et:[0,150],rr:[0,100],perf:[0,1.5],wide:[0,1]};
const clone=x=>JSON.parse(JSON.stringify(x)),plain=o=>o&&typeof o==='object'&&!Array.isArray(o),clamp=x=>Math.max(0,Math.min(1,x)),smooth=x=>x*x*(3-2*x);
function text(v,max=4000){if(v===undefined||v===null)return '';if(typeof v!=='string'||v.length>max)throw Error('文字字段超长或格式不正确');return v;}
function number(v,min,max,label){if(typeof v!=='number'||!Number.isFinite(v)||v<min||v>max)throw Error(label+'必须在'+min+'—'+max+'之间');return v;}
function boolean(v,d=false){if(v===undefined)return d;if(typeof v!=='boolean')throw Error('开关字段必须为true或false');return v;}
function vital(v){if(!plain(v))throw Error('缺少生命体征对象');const n={};for(const [k,r]of Object.entries(fields))n[k]=number(v[k]??(k==='perf'?1:k==='wide'?0:NaN),...r,k);if(n.sbp<=n.dbp)throw Error('收缩压必须大于舒张压');return n;}
function list(v,max,label){if(!Array.isArray(v)||v.length>max)throw Error(label+'数量或格式不正确');return v;}
function one(v,options,d){if(v===undefined)return d;if(!options.includes(v))throw Error('不支持的设置值：'+String(v));return v;}
function validateCase(raw){if(!plain(raw)||raw.schemaVersion!==1)throw Error('病例格式错误或版本不支持（需要schemaVersion: 1）');
const c={schemaVersion:1,id:text(raw.id,100),title:text(raw.title,100),patient:text(raw.patient,250),version:text(raw.version||'0.1-draft',50),reviewStatus:'draft',sources:text(raw.sources,6000),notes:text(raw.notes,4000),base:vital(raw.base)};if(!c.id||!c.title)throw Error('病例ID与名称不能为空');
const s=raw.settings||{};c.settings={co2Scale:number(s.co2Scale??80,20,160,'CO₂刻度'),artScale:number(s.artScale??160,80,350,'ART刻度'),ecgGain:number(s.ecgGain??.75,.2,1.5,'ECG幅度'),ecgSpeed:number(s.ecgSpeed??75,25,150,'ECG走速'),variation:boolean(s.variation)};
c.events=list(raw.events,40,'事件').map((e,ei)=>{if(!plain(e))throw Error('事件格式错误');const r={title:text(e.title,100),time:text(e.time,200),hint:text(e.hint,200),brief:text(e.brief,4000),recognitionStart:boolean(e.recognitionStart),timeout:null,actions:list(e.actions||[],30,'关键动作').map(x=>text(x,200)),nodes:[]};
r.nodes=list(e.nodes,30,'节点').map(n=>{if(!plain(n))throw Error('节点格式错误');const x={label:text(n.label,100),v:vital(n.v),duration:number(n.duration,0,3600,'过渡时间'),curve:one(n.curve,['linear','smooth'],'smooth'),airwayPressureCurve:one(n.airwayPressureCurve,['node','linear','smooth','easeOut','easeIn'],'node'),scenarioAlarm:n.scenarioAlarm==null?null:{label:text(n.scenarioAlarm.label,100),level:one(n.scenarioAlarm.level,[1,2],2)},rhythm:one(n.rhythm,['sinus','pea','vf'],'sinus'),circulation:one(n.circulation,['spontaneous','pulseless','cpr'],'spontaneous'),stoppedEtco2:n.stoppedEtco2==null?null:number(n.stoppedEtco2,0,150,'停止按压时的EtCO₂教学值'),co2Shape:one(n.co2Shape,['trapezoid','obstructive'],'trapezoid'),airwayPressure:n.airwayPressure===undefined||n.airwayPressure===null?null:number(n.airwayPressure,0,200,'气道峰压'),bpMode:one(n.bpMode,['nibp','art','scenario','trend'],'nibp'),bpFirst:number(n.bpFirst??8,0,600,'首次袖带等待'),bpInterval:number(n.bpInterval??30,1,600,'袖带间隔'),co2:boolean(n.co2,true),co2Expected:boolean(n.co2Expected,true),co2Instant:boolean(n.co2Instant),spoValid:boolean(n.spoValid,true),tempOn:boolean(n.tempOn,true),tempMode:one(n.tempMode,['step','interpolate'],'interpolate'),autoNext:boolean(n.autoNext),vent:text(n.vent,200),provenance:text(n.provenance,1000),ranges:{}};
x.temperatureDuration=n.temperatureDuration==null?null:number(n.temperatureDuration,0,3600,'核心温过渡时间');
x.airwayPressureSwing=number(n.airwayPressureSwing??0,0,10,'气道峰压波动');
if(n.ranges){for(const k of Object.keys(fields)){if(n.ranges[k]!==undefined){const a=list(n.ranges[k],2,'波动范围');if(a.length!==2)throw Error('波动范围必须为两个数');x.ranges[k]=a.map(z=>number(z,...fields[k],k+'范围'));if(a[0]>a[1]||x.v[k]<a[0]||x.v[k]>a[1])throw Error(k+'目标值必须位于波动范围内');}}}return x;});
if(!r.title||!r.nodes.length)throw Error('事件名称不能为空且至少需要一个节点');for(let ni=0;ni<r.nodes.length;ni++){const a=text(e.nodes[ni].nextOnAction,200);r.nodes[ni].nextOnAction=a;if(a&&!r.actions.includes(a))throw Error('动作触发条件必须匹配本事件关键动作清单中的一项');}if(r.nodes.at(-1).autoNext||r.nodes.at(-1).nextOnAction)throw Error('末节点不能触发进入下一节点');
if(e.timeout!=null){
 const target=number(e.timeout.toEvent,ei+1,raw.events.length-1,'计时目标阶段');
 if(!Number.isInteger(target))throw Error('计时目标阶段须整数');
 r.timeout={toEvent:target,afterSeconds:number(e.timeout.afterSeconds,1,3600,'阶段计时秒数')};
}
r.cards=list(e.cards||[],40,'结果卡').map(z=>({text:text(z.text,6000),minNode:number(z.minNode??0,0,r.nodes.length-1,'结果卡最低节点')}));if(r.cards.some(z=>!Number.isInteger(z.minNode)))throw Error('最低节点必须是整数');if(r.cards[0]?.minNode>0)throw Error('首张卡进入事件即显示，最低节点须为1；晚点释放的资料请放入后续卡');return r;});if(!c.events.length)throw Error('至少需要一个事件');
c.alarmRules=list(raw.alarmRules||[],50,'报警条件').map(r=>{const k=one(r.field,[...Object.keys(fields),'spoValid','co2'],'hr'),bool=k==='spoValid'||k==='co2';if(bool&&typeof r.value!=='boolean')throw Error('信号报警条件需要布尔值');const x={field:k,op:one(r.op,['lt','gt','eq'],'gt'),value:bool?r.value:number(r.value,...fields[k],k+'报警值'),label:text(r.label,100),level:number(r.level,1,2,'报警等级')};if(![1,2].includes(x.level))throw Error('报警等级仅支持1或2');if(r.color)x.color=one(r.color,['red','yellow'],'yellow');if(r.events)x.events=list(r.events,40,'报警事件').map(v=>{number(v,0,c.events.length-1,'报警事件');if(!Number.isInteger(v))throw Error('报警事件索引须整数');return v;});return x;});
if(raw.action){const a=raw.action;c.action={label:text(a.label,100),mode:one(a.mode,['record','jump'],'record'),event:number(a.event??0,0,c.events.length-1,'处置分支事件')};if(a.fromEvent!==undefined){c.action.fromEvent=number(a.fromEvent,0,c.events.length-1,'快捷动作来源阶段');if(!Number.isInteger(c.action.fromEvent))throw Error('快捷动作来源阶段须整数');}if(!Number.isInteger(c.action.event))throw Error('处置分支事件须整数');}if(raw.migration)c.migration={sourceFile:text(raw.migration.sourceFile,1000),sourceSha256:text(raw.migration.sourceSha256,100),date:text(raw.migration.date,30)};c.learnerTransitions=transitions(raw.learnerTransitions,c.events.length);return c;}
function fluctuate(target,range,t,period){if(t<=0||!range)return target;const[lo,hi]=range,amp=(hi-lo)/2;if(!amp)return lo;const mid=(lo+hi)/2,phase=Math.asin(Math.max(-1,Math.min(1,(target-mid)/amp))),w=t*2*Math.PI/period;return Math.max(lo,Math.min(hi,mid+amp*Math.sin(phase+w+.17*Math.sin(w*.43))));}
function values(from,n,t,variation){
  const v={};
  for(const k of Object.keys(fields)){
    const duration=k==='temp'?(n.temperatureDuration??n.duration):n.duration;
    let progress=clamp(duration===0?1:t/duration);
    if(n.curve==='smooth')progress=smooth(progress);
    v[k]=from[k]+(n.v[k]-from[k])*progress;
    if(variation&&t>duration&&n.ranges[k]){
      const period={hr:13,sbp:17,dbp:17,spo:23,et:19,temp:100}[k]||19;
      v[k]=fluctuate(n.v[k],n.ranges[k],t-duration,period);
    }
  }
  if(n.tempMode==='step')v.temp=variation?fluctuate(n.v.temp,n.ranges.temp,t,100):n.v.temp;
  if(n.co2Instant)v.et=n.v.et;
  return v;
}
function alarms(c,n,v,eventIndex,spoValid,bp){const vals={...v,sbp:bp.sbp,dbp:bp.dbp,spoValid,co2:n.co2};const matches=c.alarmRules.filter(r=>{if(r.events&&!r.events.includes(eventIndex))return false;if(['sbp','dbp'].includes(r.field)&&!Number.isFinite(bp[r.field])||r.field==='hr'&&n.rhythm==='vf')return false;if(r.field==='spo'&&!spoValid||r.field==='et'&&!n.co2||r.field==='temp'&&!n.tempOn||r.field==='co2'&&!n.co2Expected)return false;const a=vals[r.field];return r.op==='gt'?a>r.value:r.op==='lt'?a<r.value:a===r.value;});if(n.scenarioAlarm)matches.push({field:'scenario',...n.scenarioAlarm});return {level:matches.reduce((m,r)=>Math.max(m,r.level),0),rules:matches};}
function capnogram(p,shape='trapezoid'){if(shape==='obstructive'){if(p<.1)return 0;if(p<.35)return .55*(p-.1)/.25;if(p<.78)return .55+.45*(p-.35)/.43;if(p<.83)return 1-smooth((p-.78)/.05);return 0;}if(p<.15)return 0;if(p<.2)return .94*smooth((p-.15)/.05);if(p<.65)return .94+.06*(p-.2)/.45;if(p<.69)return 1-smooth((p-.65)/.04);return 0;}
function transitions(raw,count){return list(raw||[],30,'学员触发条件').map(rule=>{const from=list(rule.fromEvents,40,'来源阶段').map(i=>number(i,0,count-1,'来源阶段'));const target=number(rule.toEvent,0,count-1,'目标阶段');if(!from.length||!Number.isInteger(target)||from.some(i=>!Number.isInteger(i)||i>=target))throw Error('自动好转只允许指向后续阶段');const ordered=boolean(rule.ordered),requiresCPR=boolean(rule.requiresCPR);
const carryFromEvents=list(rule.carryFromEvents||[],40,'继承操作的阶段').map(i=>number(i,0,count-1,'继承操作的阶段'));
if(carryFromEvents.some(i=>!Number.isInteger(i)||from.some(j=>i>=j)))throw Error('只能继承更早阶段的操作');const conditions=list(rule.allOf||[],20,'组合条件').map(x=>{const c={actionId:text(x.actionId,100),alternatives:list(x.alternatives||[],10,'等价操作').map(id=>text(id,100)),energyRequired:boolean(x.energyRequired),currentVisitOnly:boolean(x.currentVisitOnly),afterOtherConditions:boolean(x.afterOtherConditions),unit:text(x.unit,30),routes:list(x.routes||[],10,'途径').map(s=>text(s,80)),amountRequired:boolean(x.amountRequired),minAmount:x.minAmount==null?null:number(x.minAmount,0,1e9,'数量下限'),maxAmount:x.maxAmount==null?null:number(x.maxAmount,0,1e9,'数量上限')};if(!c.actionId||c.minAmount!==null&&c.maxAmount!==null&&c.minAmount>c.maxAmount)throw Error('操作条件或数量范围不正确');return c;});if(conditions.some((condition,index)=>condition.afterOtherConditions&&(ordered||index!==conditions.length-1||index===0)))throw Error('复评条件须位于无序组合的末尾');if((!conditions.length&&!(requiresCPR&&rule.afterSeconds>0))||!ordered&&new Set(conditions.map(c=>c.actionId)).size!==conditions.length)throw Error('组合条件不能为空或重复');return {ordered,requiresCPR,carryFromEvents,label:text(rule.label,200),fromEvents:from,toEvent:target,afterSeconds:number(rule.afterSeconds??0,0,3600,'触发等待时间'),allOf:conditions};});}
function pressure(from,n,t,variation=false){const target=n.airwayPressure;if(target===null||target===undefined)return null;
const swing=variation?n.airwayPressureSwing:0;
if(swing&&t>n.duration)return fluctuate(target,[Math.max(0,target-swing),Math.min(200,target+swing)],t-n.duration,18);
if(from===null||from===undefined)return target;let p=clamp(n.duration===0?1:t/n.duration);const curve=n.airwayPressureCurve==='node'||!n.airwayPressureCurve?n.curve:n.airwayPressureCurve;if(curve==='smooth')p=smooth(p);else if(curve==='easeOut')p=1-(1-p)*(1-p);else if(curve==='easeIn')p=p*p;return from+(target-from)*p;}
function vfTrace(t){return .35+.25*Math.sin(2*Math.PI*7*t)+.16*Math.sin(2*Math.PI*11.3*t+.4)+.09*Math.sin(2*Math.PI*17.7*t+1.1);}
function missing(visit){return visit.actions.filter((_,i)=>!visit.done[i]);}
// Paw starts at the beginning of inspiration, before the expiratory CO₂ plateau.
function airwayWave(phase, peak) {
  const baseline=Math.min(5,peak);
  const inspiration=(phase+.17)%1;
  const rise=smooth(clamp(inspiration/.09));
  const fall=Math.exp(-24*Math.max(0,inspiration-.09));
  return baseline+(peak-baseline)*rise*fall;
}
function respiratoryScales(c) {
  let capnography=c.settings.co2Scale;
  let airway=50;
  for(const {nodes} of c.events){
    for(const n of nodes){
      const et=n.ranges.et?.[1]??n.v.et;
      if(n.co2)capnography=Math.max(capnography,Math.ceil(et*1.35/10)*10);
      if(n.airwayPressure!==null){
        const peak=n.airwayPressure+n.airwayPressureSwing;
        airway=Math.max(airway,Math.ceil(Math.max(0,peak-5)*1.35/10)*10);
      }
    }
  }
  return {capnography,airway};
}
scope.MonitorModel={fields,clone,validateCase,values,capnogram,vfTrace,pressure,airwayWave,respiratoryScales,alarms,clamp,smooth,missing};
if(typeof module!=='undefined')module.exports=scope.MonitorModel;
})(typeof window!=='undefined'?window:globalThis);
