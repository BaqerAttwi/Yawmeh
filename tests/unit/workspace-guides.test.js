import assert from 'node:assert/strict';
import test from 'node:test';
import {canUseWorkspaceGuide,guideGroups,matchWorkspaceGuide,requestsWorkspaceGuides,workspaceGuides} from '../../client/src/features/demo/workspace-guides.js';

test('workspace guides have unique IDs, bilingual steps, and permission checks',()=>{
 const ids=new Set();
 for(const guide of workspaceGuides){
  assert.equal(ids.has(guide.id),false,guide.id);
  ids.add(guide.id);
  assert.ok(guideGroups[guide.group],guide.id);
  assert.ok(guide.steps.length>=2,guide.id);
  for(const text of [guide.title,...guide.steps]){
   assert.ok(text[0]&&/\p{Script=Arabic}/u.test(text[1]),guide.id);
  }
 }
 const member={role:'user',permissions:['tasks']};
 assert.equal(canUseWorkspaceGuide(matchWorkspaceGuide('How do I scan a receipt?'),member),false);
 assert.equal(canUseWorkspaceGuide(matchWorkspaceGuide('How do I add a task?'),member),true);
 assert.equal(canUseWorkspaceGuide(matchWorkspaceGuide('How do I activate a user account?'),member),false);
});

test('help questions identify the workflow while financial questions and draft commands stay available',()=>{
 for(const [question,id] of [
  ['How do I scan a receipt?','receipt'],['كيف عدّل بند بإيصال؟','receipt-edit'],
  ['Where are my receipt drafts?','review'],['How do I record an expense?','expense'],
  ['How do I fix a wrong amount on a transaction?','reverse'],
  ['How do I log an expense offline?','offline'],['How do I export data as JSON?','security'],
  ['How do I reset my password?','account'],['وين التقارير؟','reports'],
 ]){
  assert.equal(matchWorkspaceGuide(question)?.id,id,question);
 }
 for(const question of ['I spent $20 on a receipt printer','Add an expense','What is my income?','How much income did I receive?','Can I afford a receipt printer?']){
  assert.equal(matchWorkspaceGuide(question),null,question);
 }
 assert.equal(requestsWorkspaceGuides('Show me step by step'),true);
 assert.equal(requestsWorkspaceGuides('فرجيني خطوة بخطوة'),true);
 assert.equal(requestsWorkspaceGuides('Add an expense named guide'),false);
});
