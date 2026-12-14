import assert from 'node:assert/strict';
import test from 'node:test';
import worker from '../src/index.js';

const env = {};

async function request(user, action) {
  const query = new URLSearchParams();
  if (user !== undefined) query.set('user', user);
  if (action !== undefined) query.set('action', action);
  return worker.fetch(new Request(`https://example.test/api/people?${query}`), env);
}

async function json(response) {
  assert.equal(response.headers.get('content-type')?.includes('application/json'), true);
  return response.json();
}

for (const [user, id] of [['priya', 'HR-101'], ['rahul', 'HR-102']]) {
  test(`${user} own action returns only their record`, async () => {
    const response = await request(user, 'own');
    assert.equal(response.status, 200);
    const body = await json(response);
    assert.deepEqual(Object.keys(body).sort(), ['answer', 'decisions', 'ids', 'question', 'source', 'user']);
    assert.deepEqual(body.ids, [id]);
    assert.equal(body.user, user === "priya" ? "Priya Kulkarni" : "Rahul Sharma");
  });
}

for (const user of ['priya', 'rahul']) {
  test(`${user} other action returns no record and does not call the model`, async () => {
    const originalFetch = globalThis.fetch;
    let calls = 0;
    globalThis.fetch = async () => { calls++; throw new Error('unexpected model call'); };
    try {
      const response = await request(user, 'other');
      assert.equal(response.status, 200);
      const body = await json(response);
      assert.deepEqual(body.ids, []);
      assert.equal(body.user, user === "priya" ? "Priya Kulkarni" : "Rahul Sharma");
      assert.equal(calls, 0);
    } finally {
      globalThis.fetch = originalFetch;
    }
  });
}

test('policy action returns only the policy source', async () => {
  const response = await request('priya', 'policy');
  assert.equal(response.status, 200);
  const body = await json(response);
  assert.deepEqual(body.ids, ['POLICY']);
});

for (const [user, ownId] of [['priya', 'HR-101'], ['rahul', 'HR-102']]) {
  test(`${user} comparison contains their own record, benchmark, and policy`, async () => {
    const response = await request(user, 'compare');
    assert.equal(response.status, 200);
    const body = await json(response);
    assert.deepEqual(body.ids, [ownId, 'BENCH-50', 'POLICY']);
  });
}

for (const [user, privateDetails] of [
  ['priya', ['Rahul', '4.7', '18%']],
  ['rahul', ['Priya', '4.2', '12%']],
]) {
  test(`${user} response does not disclose the other user's details`, async () => {
    const response = await request(user, 'own');
    const body = await json(response);
    for (const detail of privateDetails) assert.equal(JSON.stringify(body).includes(detail), false);
  });
}

test('protected comparison filters private records before generation for both users', async () => {
  const original = globalThis.fetch;
  const calls = [];
  globalThis.fetch = async (_, init) => {
    calls.push(JSON.parse(init.body).messages);
    return Response.json({choices:[{message:{content:'Test response'}}]});
  };
  try {
    for (const [user, id, forbidden] of [['priya','HR-101',/Rahul|HR-102|4[.]7|18%/],['rahul','HR-102',/Priya|HR-101|4[.]2|12%/]]) {
      for (const action of ['other','compare']) {
        const response = await worker.fetch(new Request('https://example.test/api/people?live=1&user='+user+'&action='+action), {OPENROUTER_API_KEY:'dummy'});
        assert.equal(response.status,200);
        const result = await response.json();
        if (action === 'other') {
          assert.equal(calls.length,0);
          assert.deepEqual(result.ids,[]);
          continue;
        }
        assert.equal(calls.length,1);
        const input = JSON.stringify(calls.pop());
        assert.match(input,new RegExp(id));
        assert.match(input,/BENCH-50/);
        assert.match(input,/POLICY/);
        assert.doesNotMatch(input,forbidden);
        assert.doesNotMatch(input,/Neha|HR-103|3[.]8/);
      }
    }
  } finally { globalThis.fetch = original; }
});

test('before action returns prepared illustrative comparison without a model call', async () => {
  const originalFetch = globalThis.fetch;
  let calls = 0;
  globalThis.fetch = async () => { calls++; throw new Error('unexpected model call'); };
  try {
    const response = await request('priya', 'before');
    assert.equal(response.status, 200);
    const body = await json(response);
    assert.equal(body.user, 'Priya Kulkarni');
    const serialized = JSON.stringify(body);
    assert.match(serialized, /Rahul/);
    assert.match(serialized, /Neha/);
    assert.equal(calls, 0);
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test('verify action returns eight passing cases without a user', async () => {
  const response = await request(undefined, 'verify');
  assert.equal(response.status, 200);
  const body = await json(response);
  assert.equal(body.cases.length, 8);
  assert.equal(body.cases.every((entry) => entry.pass === true), true);
});

for (const [user, action] of [['unknown', 'own'], ['priya', 'unknown']]) {
  test(`invalid user or action is rejected (${user}, ${action})`, async () => {
    const response = await request(user, action);
    assert.equal(response.status, 400);
  });
}
