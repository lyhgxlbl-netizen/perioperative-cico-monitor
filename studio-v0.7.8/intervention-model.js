/* Learner selections are records, not prescriptions or a pharmacodynamic model. */
(function(scope){'use strict';
const groups={drugs:'治疗药物',resuscitation:'复苏与除颤',blood:'输血与止血',airway:'气道与评估',surgery:'手术协同与交接'};
const catalog=[
 ['norepinephrine','去甲肾上腺素','drugs','drug'],['epinephrine','肾上腺素','drugs','drug'],['ephedrine','麻黄碱','drugs','drug'],['amiodarone','胺碘酮','drugs','drug'],['salbutamol','沙丁胺醇气雾剂','drugs','drug'],
 ['cpr-start','开始心肺复苏','resuscitation','operation'],['cpr-stop','停止／短暂停顿CPR','resuscitation','operation'],['cpr-resume','立即恢复CPR','resuscitation','operation'],['rhythm-check','节律检查','resuscitation','operation'],['assess-circulation','评估脉搏与循环','resuscitation','operation'],['defib-charge','除颤充电','resuscitation','operation'],['clear-defib','目视确认除颤清场','resuscitation','operation'],['defibrillation','电除颤（非同步）','resuscitation','shock'],
 ['red-cells','输红细胞','blood','transfusion'],['plasma','输血浆','blood','transfusion'],['platelets','输血小板','blood','transfusion'],['cryoprecipitate','输冷沉淀','blood','transfusion'],['fibrinogen','纤维蛋白原','blood','drug'],['pcc','凝血酶原复合物','blood','drug'],['tranexamic-acid','氨甲环酸','blood','drug'],
 ['call-help','呼叫帮助','airway','operation'],['oxygen-manual','给氧与手控通气','airway','operation'],['check-airway','核查导管与回路','airway','operation'],['auscultate','胸部听诊','airway','operation'],['deepen-anaesthesia','加深麻醉','airway','operation'],['adjust-ventilation','调整通气','airway','operation'],['assess-causes','评估过敏、误吸及其他原因','airway','operation'],['recognize-anaphylaxis','报告疑似过敏性休克','airway','operation'],['reassess-response','复评通气、氧合与循环','airway','operation'],
 ['stop-co2','要求外科停止CO₂充气','surgery','operation'],['release-pneumoperitoneum','解除气腹','surgery','operation'],['control-vein','控制开放静脉入口','surgery','operation'],['circulatory-support','实施循环支持措施','surgery','operation'],['surgical-plan','沟通暂停／终止手术与最小必要操作','surgery','operation'],['stop-suspected-infusion','停止疑似致敏药输注','surgery','operation'],['crystalloid-bolus','开始晶体液复苏','surgery','operation'],['sbar-handover','完成SBAR交接','surgery','operation']
].map(([id,label,group,type])=>Object.freeze({id,label,group,type}));
const units=['μg','mg','g','mL','U','喷','成人治疗量','μg/min','μg/kg/min','mg/h','mL/h'];
const phases={request:'申请',start:'开始输注',complete:'完成输注'};
function text(x,max=200){if(typeof x!=='string'||x.length>max)throw Error('操作文字格式或长度不正确');return x;}
function payload(raw){if(!raw||typeof raw!=='object')throw Error('操作格式错误');const item=catalog.find(x=>x.id===raw.actionId);if(!item)throw Error('未识别的操作');const amount=raw.amount??null,unit=raw.unit??'',route=raw.route??'',note=text(raw.note??'',200);text(unit,30);text(route,80);if(amount!==null&&(typeof amount!=='number'||!Number.isFinite(amount)||amount<=0||!units.includes(unit)))throw Error('填写数量时，请同时选择单位并使用大于0的数值');if(amount===null&&unit)throw Error('已选单位，请填写数量或清除单位');
 const energy=raw.energy??null,phase=raw.phase??'';if(item.type==='shock'){if(!Number.isInteger(energy)||energy<=0||energy>9999)throw Error('请填写本次演练选择的整数能量（J）');}else if(energy!==null)throw Error('此操作不接受除颤能量');if(item.type==='transfusion'&&!Object.hasOwn(phases,phase))throw Error('请选择申请、开始或完成输注');if(item.type!=='transfusion'&&phase)throw Error('此操作不接受输血阶段');if(!['drug','transfusion'].includes(item.type)&&(amount!==null||unit||route))throw Error('此操作不接受药物或数量字段');
 return {actionId:item.id,label:item.label,group:item.group,type:item.type,amount,unit,route,note,energy,phase};
}
function describe(r){return r.label+(r.phase?' · '+phases[r.phase]:'')+(r.energy!==null?' · '+r.energy+' J':'')+(r.amount!==null?' · '+r.amount+' '+r.unit:'')+(r.route?' · '+r.route:'')+(r.note?' · '+r.note:'');}
function validateRecords(records,c,visits){if(records===undefined)return [];if(!Array.isArray(records)||records.length>500)throw Error('操作记录最多500条');const ids=new Set();return records.map(raw=>{const p=payload(raw);const id=text(raw.id,100);if(!id||ids.has(id))throw Error('操作记录编号为空或重复');ids.add(id);for(const k of ['eventIndex','nodeIndex','visitIndex'])if(!Number.isInteger(raw[k])||raw[k]<0)throw Error('操作记录位置无效');if(!c.events[raw.eventIndex]?.nodes[raw.nodeIndex]||visits[raw.visitIndex]?.eventIndex!==raw.eventIndex)throw Error('操作记录与病例或事件不匹配');if(!Number.isFinite(raw.at)||raw.at<0||raw.at<visits[raw.visitIndex].at)throw Error('操作记录时间无效');if(!['recorded','auto_matched','requested','confirmed','declined'].includes(raw.status))throw Error('操作记录状态无效');const note=text(raw.reviewNote??'',200);if(['recorded','auto_matched','requested'].includes(raw.status)&&(raw.reviewedAt!==null||note))throw Error('待确认操作不能含审核结果');if(['confirmed','declined'].includes(raw.status)&&(!Number.isFinite(raw.reviewedAt)||raw.reviewedAt<raw.at))throw Error('操作审核时间无效');if(raw.status==='declined'&&!note.trim())throw Error('未采纳操作需要原因');const autoRuleLabel=text(raw.autoRuleLabel??'',200),matchedAt=raw.matchedAt??null;if(raw.status==='auto_matched'&&(!autoRuleLabel||!Number.isFinite(matchedAt)||matchedAt<raw.at))throw Error('自动触发记录缺少条件或时间');if(raw.status!=='auto_matched'&&(autoRuleLabel||matchedAt!==null))throw Error('未匹配操作不能含自动匹配结果');return {...p,autoRuleLabel,matchedAt,id,eventIndex:raw.eventIndex,nodeIndex:raw.nodeIndex,visitIndex:raw.visitIndex,at:raw.at,status:raw.status,reviewedAt:raw.reviewedAt,reviewNote:note};});}
function conditionMatches(c,r){return r.status!=='declined'&&[c.actionId,...c.alternatives||[]].includes(r.actionId)&&(!c.energyRequired||Number.isInteger(r.energy)&&r.energy>0)&&(!c.unit||r.unit===c.unit)&&(!c.routes?.length||c.routes.some(route=>route.toLowerCase()===r.route.trim().toLowerCase()))&&(!c.amountRequired||r.amount!==null&&r.amount>0)&&(c.minAmount==null||r.amount!==null&&r.amount>=c.minAmount)&&(c.maxAmount==null||r.amount!==null&&r.amount<=c.maxAmount);}
function matchingRecords(rule,records,eventIndex,visitIndex,visits=[]){
  let firstVisit=visitIndex;
  let previousEvent=eventIndex;
  const eligible=rule.carryFromEvents||[];
  while(firstVisit>0){
    const earlier=visits[firstVisit-1]?.eventIndex;
    if(!eligible.includes(earlier)||earlier>=previousEvent)break;
    firstVisit--;
    previousEvent=earlier;
  }
  const candidates=records.filter(r=>r.visitIndex>=firstVisit&&r.visitIndex<=visitIndex&&(r.visitIndex!==visitIndex||r.eventIndex===eventIndex));
  const matches=(condition,record)=>(!condition.currentVisitOnly||record.visitIndex===visitIndex)&&conditionMatches(condition,record);
  const found=[];
  let cursor=0;
  for(const condition of rule.allOf){
    let index=-1;
    if(rule.ordered){
      index=candidates.findIndex((record,i)=>i>=cursor&&matches(condition,record));
      if(index<0)break;
    }else{
      if(condition.afterOtherConditions&&found.length!==rule.allOf.length-1)break;
      const lowerBound=condition.afterOtherConditions?cursor:0;
      for(let i=candidates.length-1;i>=lowerBound;i--){
        if(matches(condition,candidates[i])){index=i;break;}
      }
      if(index<0)continue;
    }
    found.push(candidates[index]);
    cursor=Math.max(cursor,index+1);
  }
  return found;
}
function cprActive(records){const last=records.filter(r=>r.status!=='declined'&&['cpr-start','cpr-stop','cpr-resume'].includes(r.actionId)).at(-1);return !!last&&last.actionId!=='cpr-stop';}
function cprSeconds(records,start,now){const events=records.filter(r=>r.status!=='declined'&&Number.isFinite(r.at)&&r.at<=now&&['cpr-start','cpr-stop','cpr-resume'].includes(r.actionId));let active=false,previous=start,total=0;for(const r of events){if(r.at<=start){active=r.actionId!=='cpr-stop';continue;}if(active)total+=r.at-previous;previous=r.at;active=r.actionId!=='cpr-stop';}return Math.max(0,total+(active?now-previous:0));}
function matchedTransition(rules,records,eventIndex,visitIndex,elapsed,cprElapsed=elapsed,visits=[]){return (rules||[]).find(rule=>rule.fromEvents.includes(eventIndex)&&elapsed>=rule.afterSeconds&&(!rule.requiresCPR||cprActive(records)&&cprElapsed>=rule.afterSeconds)&&matchingRecords(rule,records,eventIndex,visitIndex,visits).length===rule.allOf.length);}
scope.InterventionModel={catalog,groups,units,phases,payload,describe,validateRecords,matchedTransition,matchingRecords,cprActive,cprSeconds};if(typeof module!=='undefined')module.exports=scope.InterventionModel;
})(typeof window!=='undefined'?window:globalThis);
