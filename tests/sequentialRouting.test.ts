import {test} from 'node:test';
import assert from 'node:assert/strict';
import {applyAutomaticLeadRouting, processSequentialLeadEscalations, type LeadRoutingRule} from '../src/leadRouting';
import type {Lead} from '../src/types';
const start = Date.UTC(2026,9,5,6);
const rule:LeadRoutingRule = {id:'hourly',routeName:'Decent',campaignOrProject:'Decent',leadSource:'Facebook',assignedStaffId:'emp_5',assignedStaffName:'Shubham Pandey',assignedStaffIds:['emp_5','emp_12','emp_15'],assignedStaffNames:['Shubham Pandey','Tanvi Jadhav','Pinki Sahani'],intervalMinutes:60,status:'Active'};
const incoming = {id:'synthetic_hourly',name:'Synthetic',campaign:'Decent',projectInterested:'Decent',source:'Facebook',status:'New Lead',assignedStaffId:'unassigned',assignedTo:'Unassigned'} as Lead;
const initial = ()=>applyAutomaticLeadRouting(incoming,[rule],start) as Lead;
const cycle=(lead:Lead,minutes:number,rules=[rule])=>{
 const real=Date.now;Date.now=()=>start+minutes*60000;
 try{return processSequentialLeadEscalations([lead],rules);}finally{Date.now=real;}
};
test('initial, 59m, 60m, 119m, 120m and last-person boundaries',()=>{
 const first=initial();assert.equal(first.assignedStaffId,'emp_5');
 for(const [minutes,id] of [[59,'emp_5'],[60,'emp_12'],[119,'emp_12'],[120,'emp_15'],[240,'emp_15']] as const)assert.equal(cycle(first,minutes).updatedLeads[0].assignedStaffId,id);
 const second=cycle(first,60).updatedLeads[0];assert.equal(cycle(second,60).hasChanges,false);
});
test('manual transfer and transfer lock remain protected even with routing metadata',()=>{
 for(const flags of [{isManuallyAssigned:true},{transferLocked:true}]){
 const lead={...initial(),...flags};assert.equal(cycle(lead,60).hasChanges,false);
 }
});
test('WhatsApp outreach prevents escalation',()=>{
 assert.equal(cycle({...initial(),whatsappConnected:true},60).hasChanges,false);
});
test('timer stays bound to original rule instead of first overlapping rule',()=>{
 const other={...rule,id:'other',assignedStaffIds:['emp_3','emp_7'],assignedStaffNames:['Pooja Pandey','Yogesh Sharma']};
 assert.equal(cycle(initial(),60,[other,rule]).updatedLeads[0].assignedStaffId,'emp_12');
});
test('round-robin without explicit interval is not a timed sequence',()=>{
 assert.equal(cycle({...initial(),routedRuleId:'round' },60,[{...rule,id:'round',intervalMinutes:undefined}]).hasChanges,false);
});
test('disabled original rule cannot silently switch to another matching sequence',()=>{
 assert.equal(cycle(initial(),60,[{...rule,status:'Inactive'},{...rule,id:'other'}]).hasChanges,false);
});
