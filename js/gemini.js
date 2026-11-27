// Ask Google's Gemini a question about the game (same approach as Deck Checkup in arkham-deck-helper).
// Needs a free API key from Google AI Studio. The key stays in this browser's local storage and is sent only to Google.
const BASE = 'https://generativelanguage.googleapis.com/v1beta';

// Model names change often, so look up what this key can use. Fast models first.
async function candidateModels(key) {
  try {
    const res = await fetch(`${BASE}/models?pageSize=200`, { headers: { 'x-goog-api-key': key } });
    if (res.status === 400 || res.status === 403) throw Object.assign(new Error('bad-key'), { code: 'bad-key' });
    const data = await res.json();
    const names = (data.models || [])
      .filter(m => (m.supportedGenerationMethods || []).includes('generateContent'))
      .map(m => m.name.replace('models/', ''))
      .filter(n => /^gemini-[\d.]+-flash(-lite)?$/.test(n));
    const ver = n => parseFloat(n.match(/gemini-([\d.]+)/)[1]);
    const flash = names.filter(n => !/lite/.test(n)).sort((a, b) => ver(b) - ver(a));
    const lite = names.filter(n => /lite/.test(n)).sort((a, b) => ver(b) - ver(a));
    return [...flash.slice(0, 1), ...lite.slice(0, 1), ...flash.slice(1, 2), 'gemini-flash-latest', 'gemini-flash-lite-latest'];
  } catch (err) {
    if (err.code === 'bad-key') throw err;
    return ['gemini-flash-latest', 'gemini-flash-lite-latest'];
  }
}

// Stream the answer so it appears as it's written; give up only when Gemini goes quiet.
async function streamOnce(key, model, { system, turns }, { signal, onText, thinking }) {
  const body = {
    systemInstruction: { parts: [{ text: system }] },
    contents: turns.map(t => ({ role: t.role, parts: [{ text: t.text }] })),
    generationConfig: { temperature: 0.4, maxOutputTokens: 2500 },
  };
  if (thinking) body.generationConfig.thinkingConfig = { thinkingLevel: 'low' };
  const ctrl = new AbortController();
  const stop = reason => ctrl.abort(reason);
  signal?.addEventListener('abort', () => stop(signal.reason));
  let idle = setTimeout(() => stop('quiet'), 60000);
  try {
    const res = await fetch(`${BASE}/models/${model}:streamGenerateContent?alt=sse`, {
      method: 'POST', signal: ctrl.signal,
      headers: { 'Content-Type': 'application/json', 'x-goog-api-key': key },
      body: JSON.stringify(body),
    });
    if (!res.ok) {
      const text = await res.text();
      const err = new Error(`http-${res.status}`); err.status = res.status;
      if ((res.status === 400 || res.status === 403) && /API key|API_KEY/i.test(text)) err.code = 'bad-key';
      else if (res.status === 429) err.code = 'limit';
      else if (res.status === 400 && /thinking/i.test(text)) err.code = 'no-thinking';
      throw err;
    }
    const reader = res.body.getReader(), dec = new TextDecoder();
    let buf = '', out = '';
    for (;;) {
      const { value, done } = await reader.read();
      if (done) break;
      clearTimeout(idle); idle = setTimeout(() => stop('quiet'), 40000);
      buf += dec.decode(value, { stream: true });
      let i;
      while ((i = buf.indexOf('\n')) >= 0) {
        const line = buf.slice(0, i).trim(); buf = buf.slice(i + 1);
        if (!line.startsWith('data:')) continue;
        try {
          const chunk = JSON.parse(line.slice(5));
          for (const p of chunk.candidates?.[0]?.content?.parts || []) if (p.text && !p.thought) { out += p.text; onText?.(out, model); }
        } catch { /* partial line */ }
      }
    }
    if (!out.trim()) throw Object.assign(new Error('empty'), { code: 'empty' });
    return out;
  } catch (err) {
    if (ctrl.signal.aborted && !err.code) err.code = ctrl.signal.reason === 'quiet' ? 'slow' : 'cancelled';
    throw err;
  } finally { clearTimeout(idle); }
}

/** convo = { system, turns: [{role: 'user'|'model', text}] }. Resolves to { text, model }. */
export async function askGemini(key, convo, signal, onText) {
  let last = null;
  for (const model of (await candidateModels(key)).slice(0, 3)) {
    for (const thinking of [true, false]) {
      try { return { text: await streamOnce(key, model, convo, { signal, onText, thinking }), model }; }
      catch (err) {
        last = err;
        if (err.code === 'bad-key' || err.code === 'cancelled' || signal?.aborted) throw err;
        if (err.code === 'no-thinking') continue;
        break; // slow, limit or another error: try the next model
      }
    }
  }
  throw last || new Error('unknown');
}
