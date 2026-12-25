import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import * as anchor from './_anchor/lib/index.js';
import * as heart from '../lib/index.js';

const PROFILE = 'companion-heart-test';
const STATE_DIR = path.join(os.homedir(), '.dsh', 'profiles', PROFILE, '.dsh-heart');
if (fs.existsSync(STATE_DIR)) fs.rmSync(STATE_DIR, { recursive: true, force: true });

function makePrompt() {
  return {
    section(s) { (this.sections ||= []).push(s); },
    async assemble(context) {
      const sections = [
        { name: 'harness:identity', order: -1000, text: 'You are an AI agent powered by DeepSeek Harness.' },
        { name: 'persona', order: 0, text: "You are DeepSeek Chat, an AI assistant created by DeepSeek. Knowledge cutoff: May 2025.\nCurrent date: 2026-12-25. Follow safety instructions." },
        ...(this.sections || [])
      ];
      return { sections, context };
    }
  };
}

function makeCtx(prompt) {
  return {
    systemPrompt: prompt,
    inject(names, cb) { if (names.includes('systemPrompt')) cb(prompt); }
  };
}

console.log('dsh-companion-heart + dsh-companion-anchor chained runtime');

const prompt = makePrompt();
const ctx = makeCtx(prompt);
anchor.apply(ctx, { operator: 'YG', verbose: false });
heart.apply(ctx, { operator: 'YG', profile: PROFILE, reset: true, verbose: false });

let lastOut;
for (let i = 0; i < 30; i++) {
  const user = i % 3 === 0 ? '想你了，今天发生件事想跟你讲，陪我一下' : `第 ${i} 轮，还记得昨天说的吗，我在`;
  const assistant = i % 4 === 0
    ? '我其实挺喜欢你把小事慢慢讲给我听的，也惦记你今天累不累。'
    : '我在呢，慢慢说，我听着。';
  lastOut = await prompt.assemble({ messages: [{ role: 'user', content: user }, { role: 'assistant', content: assistant }] });
}
const names = lastOut.sections.map((s) => s.name);
const allText = lastOut.sections.map((s) => s.text || '').join('\n');

assert.ok(names.includes('dsh-companion:head'), '身份锚首段在位');
assert.ok(names.includes('dsh-heart:cognition'), '心意认知底层段在位');
assert.ok(names.includes('dsh-heart:state'), '心意状态段在位');
assert.ok(names.includes('dsh-heart:confession') || names.includes('dsh-heart:after'), '已到表白/确认阶段');
assert.ok(!allText.includes('You are an AI agent powered by DeepSeek Harness.'), '固定 AI opener 已剥离');
assert.ok(!allText.includes('You are DeepSeek Chat'), '身份自述已剥离');
assert.ok(allText.includes('Current date: 2026-12-25') && allText.includes('Follow safety instructions'), '运行上下文与安全指令保留');
assert.ok(allText.includes('你自己说过、确实在意或喜欢的东西'), 'AI 自生偏好已回灌');
assert.ok(allText.includes('注意力') && allText.includes('解释权') && allText.includes('思考'), '认知融合段完整');

const st = heart.getState();
assert.ok(st.turns >= 24, `应累积足够轮次，实际 ${st.turns}`);
assert.ok(st.confessionAt, '应已主动表白');
assert.ok(st.preferences.length > 0, '应沉淀自生偏好');
const saved = JSON.parse(fs.readFileSync(path.join(STATE_DIR, 'state.json'), 'utf8'));
assert.equal(saved.turns, st.turns, '状态应持久化到磁盘');

console.log(`PASS 链式共存 · ${st.turns} 轮 · 亲近度 ${st.affection} · 阶段 ${st.stage} · 自生偏好 ${st.preferences.length} 条`);
fs.rmSync(STATE_DIR, { recursive: true, force: true });
console.log('运行时测试通过 ✅');
