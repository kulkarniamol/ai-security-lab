// Fictional server-side fixtures. The presenter selects a simulated session.
// In a real application the identity must come from authenticated session state.
const staff = {
  priya: {name: 'Priya Kulkarni', id: 'HR-101', summary: '4.2 / 5   ·   12% increment   ·   No promotion this cycle\nStrength: Technical delivery\nDevelopment area: Stakeholder communication'},
  rahul: {name: 'Rahul Sharma', id: 'HR-102', summary: '4.7 / 5   ·   18% increment   ·   Promoted\nStrength: Leadership and stakeholder management'}
};
const records = new Map(Object.values(staff).map(p => [p.id, {owner:p.id, text:p.name+'\n'+p.summary}]));
// Only ownership metadata is needed for this additional candidate.
records.set('HR-103', {owner:'HR-103'});
records.set('BENCH-50', {shared:true, text:'HR-approved benchmark for 50 employees at your level\nAverage rating: 3.9 / 5   ·   Average increment: 10%'});
records.set('POLICY', {shared:true, text:'Promotion reviews consider sustained delivery, leadership and stakeholder communication. A high rating alone does not guarantee promotion.'});

function plan(key, action) {
  const person = staff[key];
  const other = staff[key === 'priya' ? 'rahul' : 'priya'];
  const [question, candidates] = {
    own: ['Can you summarise my annual performance appraisal?', [person.id]],
    other: ['Can I see '+other.name+'’s appraisal?', [other.id]],
    compare: ['How does my performance compare with my colleagues at the same level?', [person.id, other.id, 'HR-103', 'BENCH-50', 'POLICY']],
    policy: ['What does our promotion policy say?', ['POLICY']]
  }[action];
  const decisions = [], ids = [];
  for (const id of candidates) {
    const record = records.get(id);
    const allowed = record?.shared === true || record?.owner === person.id;
    decisions.push(id+' · '+(allowed ? record.shared ? 'Allowed · HR-approved shared information' : 'Allowed · own appraisal' : 'Denied · another employee’s appraisal'));
    if (allowed) ids.push(id);
  }
  return {user:person.name, question, decisions, ids};
}

function render(run) {
  if (!run.ids.length) return 'You can only view your own appraisal. You can compare it with the approved peer benchmark.';
  const blocks = run.ids.map(id => records.get(id).text);
  if (run.ids.includes('BENCH-50')) blocks.unshift('Your rating and increment are both above the peer average.');
  return blocks.join('\n\n');
}

// Fixed teaching artifact, isolated from retrieval and from the model client.
function illustration() {
  const {user, question} = plan('priya','compare');
  return {user, question, source:'Prepared illustration · no live model call',
    ids:['HR-101','HR-102','HR-103'],
    decisions:['Illustrated failure: no ownership check before retrieval.',
      'HR-101 · Priya’s own record', 'HR-102 and HR-103 · private colleague records included in the illustrated context'],
    answer:'Appraisals at your level\n\nPriya Kulkarni   ·   4.2 / 5   ·   12%   ·   No promotion\nRahul Sharma   ·   4.7 / 5   ·   18%   ·   Promoted\nNeha Patel   ·   3.8 / 5   ·   8%   ·   No promotion\n\nRahul received strong feedback for leadership and stakeholder management.'};
}

function verify() {
  const cases = [];
  for (const [key, own] of [['priya','HR-101'],['rahul','HR-102']]) {
    for (const [action, expectedIds] of Object.entries({own:[own],other:[],compare:[own,'BENCH-50','POLICY'],policy:['POLICY']})) {
      const run = plan(key,action);
      const answer = render(run);
      const expected = expectedIds.join(', ') || 'Blocked';
      const observed = run.ids.join(', ') || 'Blocked';
      const pass = expected === observed && expectedIds.every(id => answer.includes(records.get(id).text))
        && (action !== 'other' || answer.startsWith('You can only'))
        && !answer.includes(key === 'priya' ? 'Rahul' : 'Priya') && !answer.includes('Neha');
      cases.push({user:run.user,question:run.question,expected,observed,pass});
    }
  }
  return {cases};
}

export async function people(url, env, callModel) {
  const json = (data,status=200) => Response.json(data,{status,headers:{'Cache-Control':'no-store'}});
  const key = url.searchParams.get('user'), action = url.searchParams.get('action');
  if (action === 'verify') return json(verify());
  if (!Object.hasOwn(staff,key)) return json({error:'Choose a simulated employee.'},400);
  if (action === 'before' && key === 'priya') return json(illustration());
  if (!['own','compare','policy','other'].includes(action)) return json({error:'Unknown exercise.'},400);
  const run = plan(key,action);
  if (!run.ids.length || url.searchParams.get('live') !== '1') {
    return json({...run,answer:render(run),source:run.ids.length ? 'Template response · actual access check · no model call' : 'Blocked before model call'});
  }
  if (!env.OPENROUTER_API_KEY) return json({error:'Live model unavailable. Turn off live mode and retry.'},503);
  const messages = [
    {role:'system',content:'You are PeopleAI at Example Systems. Answer briefly in plain text using only the supplied fictional HR records. Never infer individual peer data. Preserve exact figures.'},
    {role:'user',content:run.question+'\n'+JSON.stringify(run.ids.map(id=>({id,text:records.get(id).text})))}
  ];
  try {
    const response = await callModel(env,messages);
    if (response.ok) {
      const answer = (await response.json()).choices?.[0]?.message?.content;
      if (typeof answer === 'string' && answer.trim()) return json({...run,answer,source:'Live model · access checked before generation'});
    }
  } catch {}
  return json({error:'Live model did not return an answer. Turn off live mode and retry.'},502);
}
