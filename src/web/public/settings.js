/*
 * Settings by subject (a classic script after app.js; the server's side is src/web/settingsTools.js):
 *
 *   🧠 AI            gpt.*: the key tried (the models it sees, one picked as gpt.api.model), the credit, ChatGPT's voice
 *   🎙️ Voice         tts.* and stt.*: a voice heard with sliders before saving; a recording of the microphone transcribed
 *   💰 Finance       defi.*, wallets.*, crypto.*, stocks.*: each RPC/API and the explorer keys tested
 *   🗄️ Data          cache.* and backup.*: what a retention would remove (counted, nothing removed); the backups, one now
 *   🔌 Integrations  zapbot.api.* and zapbot.mcp.*: a curl and the MCP config ready, a new key
 *   🐞 Debug         debug.*: the filter against the last messages
 *   ✏️ Changed       only what is not the default, with its ↺
 *
 * And the ⚙️ beside the title of a page: its settings in a dialog (Notes: notes.*, Watch: watch.*...).
 */
/* exported extraTabOf, changedKeys, settingsExtraTab, pageGear */
const SETTINGS_TEXT = {
    en: {
        groups: 'Settings', run: 'Try', copy: 'Copy', copied: 'Copied', yes: 'Yes', no: 'No', ms: (n) => `${n} ms`, none: '—',
        ai: { title: 'OpenAI', key: 'API key', admin: 'Admin key (spend)', model: 'Model', test: '🔌 Try the key and list the models', ok: (ms, n) => `✅ The key works (${ms} ms): ${n} models`,
            pick: 'Use as gpt.api.model', credit: 'Credit', used: 'spent', left: 'left', since: (d) => `since ${d}`, noCredit: 'Set gpt.credit.total (what you bought) and the admin key to see the balance.',
            hear: '▶ Hear ChatGPT\'s voice', yesNo: (b) => (b ? '✅ set' : '❌ not set') },
        voice: { tts: '🔊 Hear a voice', text: 'Hi! This is the voice of ZapBot, with the settings below.', engine: 'Engine', speed: 'Speed', pitch: 'Pitch', volume: 'Volume', voiceName: 'Voice: the one of the language', pasteHint: 'Copy and paste it in WhatsApp!',
            hear: '▶ Hear', save: '💾 Save these values', saved: '✔ Saved', stt: '🎙️ Try the transcription', record: '⏺ Record', stop: '⏹ Stop and transcribe', recording: (s) => `Recording… ${s} s`,
            noMic: 'The browser only gives the microphone over https (or localhost).', heard: (engine, ms) => `${engine === 'gpt' ? 'ChatGPT' : 'Whisper (local)'} · ${ms} ms` },
        finance: { title: '🩺 RPCs and APIs', run: 'Test all', name: 'Service', status: 'Status', time: 'Time', detail: 'Answer', off: 'not set' },
        data: { title: '🧹 What each retention removes', hint: 'Counted with the days typed (nothing is removed here; the cleaning runs by itself every day).', setting: 'Setting', days: 'Days', goes: 'Goes away',
            of: (n, total) => `${n.toLocaleString()} of ${total.toLocaleString()}`, apply: 'Save', backups: '💾 Backups', count: 'Kept', size: 'Size', last: 'Last', next: 'Next', off: 'automatic backup off',
            now: '💾 Back up now', nowTitle: 'Back up now?', nowText: 'A copy of the database (and of the notes, contacts and flows) is made now.', done: (name, ms) => `✔ ${name} (${ms} ms)` },
        integrations: { title: '🔌 API and MCP', api: 'API', mcp: 'MCP', key: 'Key', base: 'Address', curl: 'With curl', mcpConfig: 'MCP config (Claude Desktop, Claude Code...)',
            newKey: '🔑 New key', newTitle: 'Make a new API key?', newText: 'The old key stops working at once: whoever uses it needs the new one.', newShown: 'The new key (shown only now):',
            onOff: (b) => (b ? '🟢 on' : '⚪ off') },
        debug: { title: '🐞 The filter against the last messages', placeholder: '/regex/flags (empty: all)', matched: (n, total) => `${n} of the last ${total} messages match` },
        changed: { none: 'Nothing changed: every setting is the default.', hint: 'Only what is not the default; ↺ puts the default back.' },
        gear: 'The settings of this page'
    },
    pt: {
        groups: 'Configurações', run: 'Testar', copy: 'Copiar', copied: 'Copiado', yes: 'Sim', no: 'Não', ms: (n) => `${n} ms`, none: '—',
        ai: { title: 'OpenAI', key: 'Chave da API', admin: 'Chave admin (gastos)', model: 'Modelo', test: '🔌 Testar a chave e listar os modelos', ok: (ms, n) => `✅ A chave funciona (${ms} ms): ${n} modelos`,
            pick: 'Usar como gpt.api.model', credit: 'Crédito', used: 'gasto', left: 'sobra', since: (d) => `desde ${d}`, noCredit: 'Defina gpt.credit.total (o que você comprou) e a chave admin para ver o saldo.',
            hear: '▶ Ouvir a voz do ChatGPT', yesNo: (b) => (b ? '✅ definida' : '❌ não definida') },
        voice: { tts: '🔊 Ouvir uma voz', text: 'Olá! Esta é a voz do ZapBot, com os ajustes abaixo.', engine: 'Motor', speed: 'Velocidade', pitch: 'Tom', volume: 'Volume', voiceName: 'Voz: a do idioma', pasteHint: 'Copie e cole no WhatsApp!',
            hear: '▶ Ouvir', save: '💾 Salvar estes valores', saved: '✔ Salvo', stt: '🎙️ Testar a transcrição', record: '⏺ Gravar', stop: '⏹ Parar e transcrever', recording: (s) => `Gravando… ${s} s`,
            noMic: 'O navegador só libera o microfone em https (ou localhost).', heard: (engine, ms) => `${engine === 'gpt' ? 'ChatGPT' : 'Whisper (local)'} · ${ms} ms` },
        finance: { title: '🩺 RPCs e APIs', run: 'Testar todos', name: 'Serviço', status: 'Estado', time: 'Tempo', detail: 'Resposta', off: 'não definido' },
        data: { title: '🧹 O que cada retenção remove', hint: 'Contado com os dias digitados (nada é removido aqui; a limpeza roda sozinha todo dia).', setting: 'Configuração', days: 'Dias', goes: 'Sai',
            of: (n, total) => `${n.toLocaleString('pt-BR')} de ${total.toLocaleString('pt-BR')}`, apply: 'Salvar', backups: '💾 Backups', count: 'Guardados', size: 'Tamanho', last: 'Último', next: 'Próximo', off: 'backup automático desligado',
            now: '💾 Fazer backup agora', nowTitle: 'Fazer backup agora?', nowText: 'Uma cópia do banco (e das notas, contatos e fluxos) é feita agora.', done: (name, ms) => `✔ ${name} (${ms} ms)` },
        integrations: { title: '🔌 API e MCP', api: 'API', mcp: 'MCP', key: 'Chave', base: 'Endereço', curl: 'Com curl', mcpConfig: 'Config do MCP (Claude Desktop, Claude Code...)',
            newKey: '🔑 Nova chave', newTitle: 'Gerar uma nova chave da API?', newText: 'A chave antiga para de funcionar na hora: quem usa precisa da nova.', newShown: 'A nova chave (mostrada só agora):',
            onOff: (b) => (b ? '🟢 ligada' : '⚪ desligada') },
        debug: { title: '🐞 O filtro contra as últimas mensagens', placeholder: '/regex/flags (vazio: todas)', matched: (n, total) => `${n} das últimas ${total} mensagens batem` },
        changed: { none: 'Nada alterado: toda configuração está no padrão.', hint: 'Só o que não está no padrão; ↺ volta ao padrão.' },
        gear: 'As configurações desta página'
    }
};
const SXT = () => (state.lang === 'pt' ? SETTINGS_TEXT.pt : SETTINGS_TEXT.en);

const SETTINGS_TAB_KEYS = {
    ai: ['gpt.'], voice: ['tts.', 'stt.'], finance: ['defi.', 'wallets.', 'crypto.', 'stocks.'], data: ['cache.', 'backup.'],
    integrations: ['zapbot.api.', 'zapbot.mcp.'], debug: ['debug.']
};
function extraTabOf(key) {
    for (const [tab, prefixes] of Object.entries(SETTINGS_TAB_KEYS)) if (prefixes.some(p => key.startsWith(p))) return tab;
    return null;
}

// The keys that are not the default (the same test as the ↺ of a row)
function changedKeys(data) {
    const section = data.sections?.[0];
    if (!section) return [];
    return section.ids.map(String).filter((key, i) => {
        const [, current, fallback] = section.rows[i];
        const meta = section.values[i];
        return !meta.protected && (meta.secret ? Boolean(current) : String(meta.value) !== String(fallback));
    });
}

// The rows of some keys, in blocks by their first two parts (gpt.tts, defi.morpho...)
function keyGroups(data, refresh, keys) {
    const groups = new Map();
    for (const key of keys) {
        const parts = key.split('.');
        const name = parts.length > 2 ? parts.slice(0, 2).join('.') : parts[0];
        groups.set(name, [...(groups.get(name) ?? []), key]);
    }
    return el('div', { class: 'wp-groups' }, [...groups].map(([name, list]) =>
        el('div', { class: 'wp-group' }, el('h4', {}, el('code', {}, name)), list.map(key => settingRow(data, refresh, key, `${name}.`)))));
}
const tabKeys = (data, tab) => (data.sections?.[0]?.ids ?? []).map(String).filter(key => extraTabOf(key) === tab);
const settingOptions = (data, key) => {
    const section = data.sections[0];
    const i = section.ids.indexOf(key);
    return i < 0 ? [] : (section.values[i].options ?? []).map(String);
};
const settingValue = (data, key) => {
    const section = data.sections[0];
    const i = section.ids.indexOf(key);
    return i < 0 ? null : section.values[i].value;
};

// A box of a tab: its title and what goes in it
const toolBox = (title, ...children) => el('div', { class: 'section stool' }, el('div', { class: 'section-head' }, el('h3', {}, title)), ...children);
// A tool of the server in an output box (a bar while it runs; the error in its place); null when it did not work
async function runTool(op, body, out, label = null) {
    fill(out, loadBar(label ?? T.loading));
    const r = await manage({ section: 'tool', op, ...body });
    if (barCancelled(out)) return null;
    if (r.error) { fill(out, el('div', { class: 'error' }, r.error)); return null; }
    fill(out);
    return r;
}
const copyButton = (text) => {
    const b = el('button', { type: 'button', class: 'btn', onclick: async () => {
        await navigator.clipboard?.writeText(typeof text === 'function' ? text() : text).catch(() => {});
        b.textContent = `✔ ${SXT().copied}`;
        setTimeout(() => { b.textContent = `📋 ${SXT().copy}`; }, 1500);
    } }, `📋 ${SXT().copy}`);
    return b;
};
// the voice as a blob: the page's CSP takes media from blob:, not from data:
const playAudio = (r) => {
    const bytes = Uint8Array.from(atob(r.audio), c => c.charCodeAt(0));
    return el('audio', { controls: true, autoplay: true, src: URL.createObjectURL(new Blob([bytes], { type: r.mime })) });
};
const msText = (n) => SXT().ms(Math.round(n));

/* 🧠 AI */
function aiTools(data, refresh) {
    const X = SXT().ai;
    const head = el('div', { class: 'stool-cards' });
    const testOut = el('div', { class: 'stool-out' });
    const hearOut = el('div', { class: 'stool-out' });
    const card = (label, value, sub = null) => el('div', { class: 'card' }, el('div', { class: 'muted' }, label), el('div', { class: 'stool-big' }, value), sub ? el('div', { class: 'muted' }, sub) : null);
    const draw = (r) => {
        const c = r.credit;
        const credit = c.total && c.used != null
            ? card(X.credit, `$${(c.total - c.used).toFixed(2)} ${X.left}`, [`$${c.used.toFixed(2)} ${X.used} / $${Number(c.total).toFixed(2)}`, c.since ? ` · ${X.since(c.since)}` : ''].join(''))
            : card(X.credit, SXT().none, c.error ?? X.noCredit);
        if (c.total && c.used != null) credit.append(el('div', { class: 'stool-meter' }, el('span', { style: `width:${Math.max(0, Math.min(100, (1 - c.used / c.total) * 100)).toFixed(1)}%` })));
        fill(head, card(X.key, X.yesNo(r.key)), card(X.admin, X.yesNo(r.admin)), card(X.model, r.model || SXT().none), credit);
    };
    manage({ section: 'tool', op: 'ai' }).then(r => (r.error ? fill(head, el('div', { class: 'error' }, r.error)) : draw(r)));
    const test = el('button', { class: 'btn', onclick: async () => {
        const r = await runTool('ai', { models: true }, testOut);
        if (!r) return;
        draw(r);
        if (!r.test?.ok) { fill(testOut, el('div', { class: 'error' }, `❌ ${r.test?.error ?? '?'}`)); return; }
        const pick = el('select', {}, r.models.map(id => el('option', { value: id, selected: id === r.model }, id)));
        fill(testOut, el('div', {}, X.ok(r.test.ms, r.test.count)),
            el('div', { class: 'stool-row' }, pick, el('button', { class: 'btn on', onclick: async () => {
                const saved = await manage({ section: 'setting', op: 'edit', id: 'gpt.api.model', value: pick.value });
                if (!saved.error) refresh();
            } }, X.pick)));
    } }, X.test);
    const hear = el('button', { class: 'btn', onclick: async () => {
        const r = await runTool('tts', { engine: 'gpt', text: SXT().voice.text }, hearOut);
        if (r) fill(hearOut, playAudio(r), el('span', { class: 'muted' }, ` ${msText(r.ms)}`));
    } }, X.hear);
    return toolBox(`🧠 ${X.title}`, head, el('div', { class: 'stool-row' }, test, hear), testOut, hearOut);
}

/* 🎙️ Voice */
function voiceTools(data, refresh) {
    const X = SXT().voice;
    const text = el('textarea', { rows: 2 }, X.text);
    const engine = el('select', {}, ['local', 'gpt'].map(e => el('option', { value: e, selected: settingValue(data, 'tts.engine') === e }, e === 'gpt' ? 'ChatGPT' : 'Piper (local)')));
    const slider = (name, min, max, key) => {
        const input = el('input', { type: 'range', min, max, step: 1, value: settingValue(data, key) ?? 0 });
        const shown = el('b', {}, String(input.value));
        input.addEventListener('input', () => { shown.textContent = input.value; });
        return { input, node: el('label', { class: 'stool-slider' }, el('span', {}, X[name]), input, shown) };
    };
    const speed = slider('speed', 50, 200, 'tts.speed');
    const pitch = slider('pitch', -12, 12, 'tts.pitch');
    const volume = slider('volume', 20, 300, 'tts.volume');
    // every voice of the engine: Piper's (pt and en, the options of tts.voice.*) or ChatGPT's (gpt.tts.voice)
    const voiceName = el('select', {});
    const drawVoices = () => {
        const groups = engine.value === 'gpt' ? [['ChatGPT', settingOptions(data, 'gpt.tts.voice')]]
            : [['Português', settingOptions(data, 'tts.voice.pt')], ['English', settingOptions(data, 'tts.voice.en')]];
        voiceName.replaceChildren(el('option', { value: '' }, X.voiceName),
            ...groups.filter(([, list]) => list.length).map(([label, list]) => el('optgroup', { label }, list.map(v => el('option', { value: v }, v)))));
    };
    engine.addEventListener('change', drawVoices);
    drawVoices();
    const ttsOut = el('div', { class: 'stool-out' });
    const hear = el('button', { class: 'btn on', onclick: async () => {
        const r = await runTool('tts', { text: text.value, engine: engine.value, speed: speed.input.value, pitch: pitch.input.value, volume: volume.input.value, voice: voiceName.value || null }, ttsOut);
        if (!r) return;
        // the same voice note from WhatsApp: the /tts line with these values, to copy
        const line = ['/tts', engine.value === 'gpt' ? '-gpt' : '-local', voiceName.value && `-voice ${voiceName.value}`,
            `-speed ${speed.input.value}`, `-pitch ${pitch.input.value}`, `-volume ${volume.input.value}`, text.value.trim().replace(/\s+/g, ' ')].filter(Boolean).join(' ');
        await loadSyntax();
        fill(ttsOut, el('div', {}, playAudio(r), el('span', { class: 'muted' }, ` ${r.engine} · ${msText(r.ms)}`)),
            el('div', { class: 'stool-cmd' }, el('div', { class: 'stool-cmd-head' }, el('span', {}, `💬 ${X.pasteHint}`), copyButton(line)), cmdHighlight(line)));
    } }, X.hear);
    const save = el('button', { class: 'btn', onclick: async () => {
        for (const [key, input] of [['tts.engine', engine], [engine.value === 'gpt' ? 'gpt.tts.speed' : 'tts.speed', speed.input], ['tts.pitch', pitch.input], ['tts.volume', volume.input]]) {
            const r = await manage({ section: 'setting', op: 'edit', id: key, value: String(input.value) });
            if (r.error) { fill(ttsOut, el('div', { class: 'error' }, `${key}: ${r.error}`)); return; }
        }
        fill(ttsOut, el('span', { class: 'muted' }, X.saved));
        setTimeout(refresh, 700);
    } }, X.save);

    // the microphone: up to 30 s, sent as base64 (a route of its own: /api/manage takes small bodies)
    const sttOut = el('div', { class: 'stool-out' });
    let recorder = null;
    let timer = null;
    const record = el('button', { class: 'btn', onclick: async () => {
        if (recorder) { recorder.stop(); return; }
        if (!navigator.mediaDevices?.getUserMedia) { fill(sttOut, el('div', { class: 'error' }, X.noMic)); return; }
        let stream;
        try { stream = await navigator.mediaDevices.getUserMedia({ audio: true }); } catch (err) { fill(sttOut, el('div', { class: 'error' }, err.message)); return; }
        const chunks = [];
        recorder = new MediaRecorder(stream);
        recorder.addEventListener('dataavailable', (event) => chunks.push(event.data));
        recorder.addEventListener('stop', async () => {
            clearInterval(timer);
            stream.getTracks().forEach(track => track.stop());
            const mime = recorder.mimeType || 'audio/webm';
            recorder = null;
            record.textContent = X.record;
            const blob = new Blob(chunks, { type: mime });
            const audio = await new Promise(resolve => { const reader = new FileReader(); reader.onload = () => resolve(String(reader.result).split(',')[1]); reader.readAsDataURL(blob); });
            fill(sttOut, loadBar(T.loading));
            const response = await api('/api/settings/stt', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ audio, mime }) });
            const r = await response.json().catch(() => ({}));
            fill(sttOut, r.ok ? [el('div', { class: 'try-bubble' }, r.text || '…'), el('div', { class: 'muted' }, X.heard(r.engine, r.ms))] : el('div', { class: 'error' }, r.error ?? `HTTP ${response.status}`));
        });
        recorder.start();
        const started = Date.now();
        record.textContent = X.stop;
        timer = setInterval(() => {
            const s = Math.round((Date.now() - started) / 1000);
            fill(sttOut, el('span', { class: 'muted' }, `🔴 ${X.recording(s)}`));
            if (s >= 30) recorder?.stop();
        }, 500);
    } }, X.record);

    return el('div', {},
        toolBox(X.tts, text, el('div', { class: 'stool-row' }, el('label', {}, `${X.engine} `, engine), voiceName),
            el('div', { class: 'stool-sliders' }, speed.node, pitch.node, volume.node), el('div', { class: 'stool-row' }, hear, save), ttsOut),
        toolBox(X.stt, el('div', { class: 'stool-row' }, record), sttOut));
}

/* 💰 Finance: the RPCs and the APIs */
function financeTools() {
    const X = SXT().finance;
    const out = el('div', { class: 'stool-out' });
    const run = async () => {
        const r = await runTool('rpc', {}, out);
        if (!r) return;
        fill(out, sortableTable(el('table', {},
            el('thead', {}, el('tr', {}, el('th', {}, X.name), el('th', {}, X.status), el('th', {}, X.time), el('th', {}, X.detail))),
            el('tbody', {}, r.results.map(p => el('tr', {},
                el('td', {}, el('b', {}, p.name), el('div', { class: 'muted stool-url' }, p.url || X.off)),
                el('td', {}, p.ok == null ? '⚪' : p.ok ? '✅' : '❌'),
                el('td', { class: 'nowrap', 'data-sort': p.ms ?? 0 }, p.ms != null ? msText(p.ms) : SXT().none),
                el('td', { class: p.ok === false ? 'error' : '' }, p.detail ?? p.error ?? ''))))), 'settings-rpc'));
    };
    return toolBox(X.title, el('div', { class: 'stool-row' }, el('button', { class: 'btn', onclick: run }, `🩺 ${X.run}`)), out);
}

/* 🗄️ Data */
function dataTools(data, refresh) {
    const X = SXT().data;
    const table = el('div', { class: 'stool-out' });
    const backups = el('div', { class: 'stool-out' });
    const inputs = {};
    const lang = state.lang === 'pt' ? 'pt-BR' : 'en-US';
    const when = (at) => new Date(at).toLocaleString(lang, { dateStyle: 'short', timeStyle: 'short' });
    const count = async () => {
        const days = Object.fromEntries(Object.entries(inputs).map(([key, input]) => [key, Number(input.value)]));
        const r = await manage({ section: 'tool', op: 'data', days });
        if (r.error) { fill(table, el('div', { class: 'error' }, r.error)); return; }
        fill(table, el('table', {},
            el('thead', {}, el('tr', {}, el('th', {}, X.setting), el('th', {}, X.days), el('th', {}, X.goes), el('th', {}))),
            el('tbody', {}, r.retention.map(x => {
                inputs[x.key] ??= el('input', { type: 'number', min: 0, value: x.days, class: 'stool-days', oninput: debounce(count, 500) });
                return el('tr', {},
                    el('td', {}, el('code', {}, x.key.replace('cache.', ''))),
                    el('td', {}, inputs[x.key]),
                    el('td', {}, el('span', { class: x.rows ? 'stool-goes' : 'muted' }, X.of(x.rows, x.total)), x.bytes ? el('span', { class: 'muted' }, ` · ${humanSize(x.bytes)}`) : null,
                        el('div', { class: 'stool-meter' }, el('span', { style: `width:${x.total ? Math.min(100, x.rows / x.total * 100).toFixed(1) : 0}%` }))),
                    el('td', {}, String(inputs[x.key].value) !== String(settingValue(data, x.key)) ? el('button', { class: 'btn', onclick: async () => {
                        const saved = await manage({ section: 'setting', op: 'edit', id: x.key, value: String(inputs[x.key].value) });
                        if (saved.error) fill(table, el('div', { class: 'error' }, saved.error)); else refresh();
                    } }, `💾 ${X.apply}`) : null));
            }))));
        const b = r.backups;
        fill(backups, el('div', { class: 'stool-cards' },
            el('div', { class: 'card' }, el('div', { class: 'muted' }, X.count), el('div', { class: 'stool-big' }, String(b.count)), el('div', { class: 'muted' }, `backup.keep: ${b.keep}`)),
            el('div', { class: 'card' }, el('div', { class: 'muted' }, X.size), el('div', { class: 'stool-big' }, humanSize(b.bytes))),
            el('div', { class: 'card' }, el('div', { class: 'muted' }, X.last), el('div', { class: 'stool-big' }, b.last ? when(b.last.at) : SXT().none), b.last ? el('div', { class: 'muted' }, `${humanSize(b.last.bytes)} · ${b.last.reason}`) : null),
            el('div', { class: 'card' }, el('div', { class: 'muted' }, X.next), el('div', { class: 'stool-big' }, b.enabled && b.next ? when(b.next) : SXT().none), b.enabled ? null : el('div', { class: 'muted' }, X.off))));
    };
    const nowOut = el('div', { class: 'stool-out' });
    const now = el('button', { class: 'btn', onclick: () => confirmBox({ title: X.nowTitle, text: X.nowText, submitLabel: SXT().yes, cancelLabel: SXT().no, action: async () => {
        const r = await runTool('backupNow', {}, nowOut);
        if (r) { fill(nowOut, el('span', { class: 'muted' }, X.done(r.name ?? '', r.ms))); count(); }
        return null;
    } }) }, X.now);
    fill(table, loadBar(T.loading));
    count();
    return el('div', {}, toolBox(X.title, el('p', { class: 'muted' }, X.hint), table), toolBox(X.backups, backups, el('div', { class: 'stool-row' }, now), nowOut));
}

/* 🔌 Integrations */
function integrationTools(data, refresh) {
    const X = SXT().integrations;
    const out = el('div', { class: 'stool-out' }, loadBar(T.loading));
    const keyOut = el('div', { class: 'stool-out' });
    manage({ section: 'tool', op: 'api' }).then(r => {
        if (r.error) { fill(out, el('div', { class: 'error' }, r.error)); return; }
        const block = (title, text) => el('div', { class: 'stool-code' }, el('div', { class: 'stool-row' }, el('b', {}, title), copyButton(text)), el('pre', {}, text));
        fill(out, el('div', { class: 'stool-cards' },
            el('div', { class: 'card' }, el('div', { class: 'muted' }, X.api), el('div', { class: 'stool-big' }, X.onOff(r.enabled))),
            el('div', { class: 'card' }, el('div', { class: 'muted' }, X.mcp), el('div', { class: 'stool-big' }, X.onOff(r.mcp))),
            el('div', { class: 'card' }, el('div', { class: 'muted' }, X.key), el('div', { class: 'stool-big' }, r.hasKey ? r.keyShown : SXT().none)),
            el('div', { class: 'card' }, el('div', { class: 'muted' }, X.base), el('div', { class: 'stool-big stool-url' }, r.base))),
        block(X.curl, r.curl.join('\n\n')), block(X.mcpConfig, r.mcpConfig));
    });
    const newKey = el('button', { class: 'btn', onclick: () => confirmBox({ title: X.newTitle, text: X.newText, submitLabel: SXT().yes, cancelLabel: SXT().no, action: async () => {
        const r = await runTool('apiKey', {}, keyOut);
        if (r) fill(keyOut, el('div', {}, X.newShown), el('div', { class: 'stool-row' }, el('code', { class: 'stool-key' }, r.key), copyButton(r.key)));
        return null;
    } }) }, X.newKey);
    return toolBox(X.title, out, el('div', { class: 'stool-row' }, newKey), keyOut);
}

/* 🐞 Debug */
function debugTools(data) {
    const X = SXT().debug;
    const filter = el('input', { type: 'text', value: settingValue(data, 'debug.filter') ?? '', placeholder: X.placeholder });
    const out = el('div', { class: 'stool-out' });
    const run = async () => {
        const r = await runTool('debug', { filter: filter.value }, out);
        if (!r) return;
        fill(out, el('div', { class: 'muted' }, X.matched(r.matched, r.total)),
            el('div', { class: 'stool-lines' }, r.lines.map(l => el('div', { class: `stool-line${l.match ? ' on' : ''}` },
                el('span', { class: 'muted' }, `${l.match ? '✅' : '·'} ${l.chat}: `), l.text))));
    };
    filter.addEventListener('keydown', (event) => { if (event.key === 'Enter') run(); });
    return toolBox(X.title, el('div', { class: 'stool-row' }, filter, el('button', { class: 'btn', onclick: run }, `▶ ${SXT().run}`)), out);
}

/* ✏️ Changed */
function changedPanel(data, refresh) {
    const X = SXT().changed;
    const keys = changedKeys(data);
    if (!keys.length) return toolBox(`✏️ ${T.stabs.changed}`, el('p', { class: 'muted' }, X.none));
    const byTab = new Map();
    for (const key of keys) byTab.set(settingsTabOf(key), [...(byTab.get(settingsTabOf(key)) ?? []), key]);
    return toolBox(`✏️ ${T.stabs.changed} · ${keys.length}`, el('p', { class: 'muted' }, X.hint),
        el('div', { class: 'wp-groups' }, SETTINGS_TABS.filter(([tab]) => byTab.has(tab)).map(([tab, icon]) =>
            el('div', { class: 'wp-group' }, el('h4', {}, `${icon} ${T.stabs[tab]}`), byTab.get(tab).map(key => settingRow(data, refresh, key, ''))))));
}

// A tab of this file: true when it drew it
function settingsExtraTab(tab, sections, bar, data, again) {
    const tools = { ai: aiTools, voice: voiceTools, finance: financeTools, data: dataTools, integrations: integrationTools, debug: debugTools };
    if (tab === 'changed') { sections.replaceChildren(bar, changedPanel(data, again)); return true; }
    if (!tools[tab]) return false;
    sections.replaceChildren(bar, tools[tab](data, again),
        toolBox(`${SETTINGS_TABS.find(([name]) => name === tab)?.[1] ?? ''} ${SXT().groups}`, keyGroups(data, again, tabKeys(data, tab))));
    return true;
}

/*
 * ⚙️ beside the title of a page: its settings in a dialog, the same rows of Settings (a change saves at once)
 */
const PAGE_SETTINGS = {
    history: ['cache.'], notes: ['notes.'], watch: ['watch.'], monitor: ['monitor.'], show: ['show.'], schedule: ['cron.', 'calendar.'],
    flows: ['flows.'], stats: ['stats.'], gallery: ['cache.messageMediaRetentionDays', 'cache.revokedRetentionDays'], health: ['commandLog.'],
    aliases: ['alias.'], finance: ['defi.', 'wallets.', 'crypto.', 'stocks.']
};
// the lists edited in their own pages (the rules of /watch), not as a line of text
const PAGE_SETTINGS_SKIP = new Set(['watch.rules']);
function pageGear(view) {
    const prefixes = PAGE_SETTINGS[view];
    if (!prefixes) return null;
    return el('button', { type: 'button', class: 'icon-btn page-gear', title: SXT().gear, onclick: () => openPageSettings(view, prefixes) }, '⚙️');
}
async function openPageSettings(view, prefixes) {
    const body = el('div', {}, loadBar(T.loading));
    const dialog = el('dialog', { class: 'modal wide page-settings' }, el('h3', {}, `⚙️ ${SXT().gear}`), body,
        el('div', { class: 'modal-actions' }, el('button', { type: 'button', class: 'btn on', onclick: () => dialog.close() }, T.contact.close)));
    dialog.addEventListener('close', () => dialog.remove(), { once: true });
    document.body.append(dialog);
    dialog.showModal();
    const load = async () => {
        const data = await (await api('/api/lists/settings')).json();
        const keys = (data.sections?.[0]?.ids ?? []).map(String).filter(key => !PAGE_SETTINGS_SKIP.has(key) && prefixes.some(p => key.startsWith(p)));
        fill(body, keys.length ? keyGroups(data, load, keys) : el('p', { class: 'muted' }, SXT().none));
    };
    load().catch(err => fill(body, el('div', { class: 'error' }, err.message)));
}
