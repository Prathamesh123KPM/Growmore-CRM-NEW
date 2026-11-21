import {test} from 'node:test';
import assert from 'node:assert/strict';
import {fetchLiveLeadsFromForm,fetchLiveMetaLeadForms} from '../src/services/metaApiService';
import {applyAutomaticLeadRouting,getUserScopedLeads,type LeadRoutingRule} from '../src/leadRouting';
import type {Lead,Staff} from '../src/types';
test('mocked Meta form -> parsed campaign -> configured route -> branch/team visibility',async()=>{
 const original=globalThis.fetch;
 globalThis.fetch=async()=>new Response(JSON.stringify({data:[{id:'synthetic_meta',campaign_name:'Decent',created_time:'2026-10-05T06:00:00Z',field_data:[{name:'full_name',values:['Synthetic']},{name:'phone_number',values:['+919999000001']},{name:'city',values:['Palghar']}]}]}),{status:200});
 try{
 const parsed=await fetchLiveLeadsFromForm('synthetic_form','Decent','mock-token');
 assert.equal(parsed.length,1);assert.equal(parsed[0].campaignName,'Decent');assert.equal(parsed[0].phone,'+919999000001');
 const rule:LeadRoutingRule={id:'synthetic_rule',routeName:'Decent',campaignOrProject:'Decent',leadSource:'Facebook',location:'Palghar',assignedStaffId:'emp_12',assignedStaffName:'Tanvi Jadhav',status:'Active'};
 const lead=applyAutomaticLeadRouting({id:parsed[0].id,name:parsed[0].name,phone:parsed[0].phone,campaign:parsed[0].campaignName,city:parsed[0].city,source:'Facebook',status:'New Lead',assignedStaffId:'unassigned',assignedTo:'Unassigned'} as Lead,[rule]);
 assert.equal(lead.assignedStaffId,'emp_12');assert.equal(lead.branch,'Palghar');
 const tanvi={id:'emp_12',name:'Tanvi Jadhav',role:'Sales Executive',location:'Palghar'} as Staff;
 const yogesh={id:'emp_7',name:'Yogesh Sharma',role:'Sales Executive',location:'Boisar'} as Staff;
 assert.equal(getUserScopedLeads([lead],tanvi).length,1);assert.equal(getUserScopedLeads([lead],yogesh).length,0);
 }finally{globalThis.fetch=original;}
});
test('owner sees all four branches; branch heads see their branch team leads',()=>{
 const branches=['Palghar','Boisar','Saphale','Virar'];
 const leads=branches.map((branch,i)=>({id:'synthetic_'+i,name:'Synthetic',branch,assignedStaffId:'employee_'+i,assignedTo:'Employee '+i,status:'New Lead'} as Lead));
 const owner={id:'emp_1',name:'Sandeep Sharma',role:'Super Admin'} as Staff;
 assert.equal(getUserScopedLeads(leads,owner).length,4);
 for(const [i,branch] of branches.entries()){
 const head={id:['emp_5','emp_3','emp_6','emp_4'][i],name:['Shubham Pandey','Pooja Pandey','Nandani Yadav','Arvind Sharma'][i],designation:'Branch Head '+branch,role:'Sales Manager',location:branch} as Staff;
 assert.deepEqual(getUserScopedLeads(leads,head).map(l=>l.branch),[branch]);
 }
});

test('missing Meta phone remains missing instead of creating a fabricated contact',async()=>{
 const original=globalThis.fetch;
 globalThis.fetch=async()=>new Response(JSON.stringify({data:[{id:'synthetic_missing_phone',field_data:[]}]}),{status:200});
 try{assert.equal((await fetchLiveLeadsFromForm('mock','mock','mock-token'))[0].phone,'');}finally{globalThis.fetch=original;}
});
test('form listing supplies an abort signal and propagates failure for fetch status',async()=>{
 const original=globalThis.fetch;let signal:AbortSignal|null|undefined;
 globalThis.fetch=async(_url,options)=>{signal=options?.signal;throw new Error('synthetic timeout');};
 const originalError=console.error;console.error=()=>{};
 try{await assert.rejects(fetchLiveMetaLeadForms('mock-token','mock-page'),/synthetic timeout/);assert.ok(signal instanceof AbortSignal);}finally{globalThis.fetch=original;console.error=originalError;}
});
