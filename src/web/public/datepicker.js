/*
 * The date and time picker of the whole page (a classic script after app.js): any input of type datetime-local, date
 * or time opens it on a click, wherever it is (the forms, the filters, the flows), now or created later. The input
 * keeps its value format (YYYY-MM-DDTHH:MM, YYYY-MM-DD, HH:MM) and still takes typing; OK sets it and fires
 * input/change, as typing does.
 *
 *   the month   ‹ › to move, today marked, the chosen day highlighted (min/max of the input respected)
 *   the time    hour and minute with ▲▼ (the wheel too) and the minutes 00 15 30 45
 *   shortcuts   now, +1 h, today 18:00, tomorrow 09:00, Monday 09:00
 */

const PICKER_TEXT = {
    en: { now: 'Now', plusHour: '+1 h', today18: 'Today 18:00', tomorrow9: 'Tomorrow 09:00', monday9: 'Monday 09:00', clear: 'Clear', cancel: 'Cancel', ok: 'OK',
        hour: 'Hour', minute: 'Minute', prev: 'Previous month', next: 'Next month' },
    pt: { now: 'Agora', plusHour: '+1 h', today18: 'Hoje 18:00', tomorrow9: 'Amanhã 09:00', monday9: 'Segunda 09:00', clear: 'Limpar', cancel: 'Cancelar', ok: 'OK',
        hour: 'Hora', minute: 'Minuto', prev: 'Mês anterior', next: 'Próximo mês' }
};
const PXT = () => (state.lang === 'pt' ? PICKER_TEXT.pt : PICKER_TEXT.en);
const PICKER_TYPES = new Set(['datetime-local', 'date', 'time']);

const pad2 = (n) => String(n).padStart(2, '0');
const dayValue = (d) => `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
const timeValue = (d) => `${pad2(d.getHours())}:${pad2(d.getMinutes())}`;
const sameDay = (a, b) => a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate();

// The input's value as a Date (a time alone: today at that time); empty or invalid: null
function pickerRead(input) {
    const v = input.value;
    if (!v) return null;
    const d = input.type === 'time' ? new Date(`${dayValue(new Date())}T${v}`) : new Date(input.type === 'date' ? `${v}T00:00` : v);
    return Number.isNaN(d.getTime()) ? null : d;
}

function pickerWrite(input, d) {
    input.value = d === null ? '' : input.type === 'date' ? dayValue(d) : input.type === 'time' ? timeValue(d) : `${dayValue(d)}T${timeValue(d)}`;
    input.dispatchEvent(new Event('input', { bubbles: true }));
    input.dispatchEvent(new Event('change', { bubbles: true }));
}

let pickerOpen = null;
function pickerClose() {
    pickerOpen?.remove();
    pickerOpen = null;
}

function openPicker(input) {
    pickerClose();
    const X = PXT();
    const hasDay = input.type !== 'time';
    const hasTime = input.type !== 'date';
    const min = input.min ? new Date(input.type === 'date' ? `${input.min}T00:00` : input.min) : null;
    const max = input.max ? new Date(input.type === 'date' ? `${input.max}T23:59` : input.max) : null;
    const start = pickerRead(input) ?? (() => {
        const d = new Date();
        d.setMinutes(Math.ceil(d.getMinutes() / 5) * 5, 0, 0);
        return d;
    })();
    let chosen = new Date(start);
    let month = new Date(chosen.getFullYear(), chosen.getMonth(), 1);

    const box = el('div', { class: 'dtp', role: 'dialog' });
    const monthBox = el('div', { class: 'dtp-month' });
    const hour = el('input', { type: 'number', class: 'dtp-num', min: 0, max: 23, 'aria-label': X.hour });
    const minute = el('input', { type: 'number', class: 'dtp-num', min: 0, max: 59, 'aria-label': X.minute });
    const preview = el('div', { class: 'dtp-preview' });

    const describe = () => {
        const options = { ...(hasDay ? { weekday: 'short', day: '2-digit', month: 'short', year: 'numeric' } : {}), ...(hasTime ? { hour: '2-digit', minute: '2-digit' } : {}) };
        preview.textContent = chosen.toLocaleString(locale, options);
    };
    const drawTime = () => {
        hour.value = pad2(chosen.getHours());
        minute.value = pad2(chosen.getMinutes());
        describe();
    };
    const drawMonth = () => {
        const title = month.toLocaleDateString(locale, { month: 'long', year: 'numeric' });
        const first = (month.getDay() + 6) % 7; // the week starts on Monday
        const days = new Date(month.getFullYear(), month.getMonth() + 1, 0).getDate();
        const names = [...Array(7)].map((_, i) => new Date(2024, 0, 1 + i).toLocaleDateString(locale, { weekday: 'narrow' }));
        const today = new Date();
        const cells = [...Array(first)].map(() => el('span', {}));
        for (let n = 1; n <= days; n++) {
            const day = new Date(month.getFullYear(), month.getMonth(), n, chosen.getHours(), chosen.getMinutes());
            const off = (min && dayValue(day) < dayValue(min)) || (max && dayValue(day) > dayValue(max));
            cells.push(el('button', {
                type: 'button', class: `dtp-day${sameDay(day, today) ? ' today' : ''}${sameDay(day, chosen) ? ' on' : ''}`, disabled: off || null,
                onclick: () => {
                    chosen = day;
                    drawMonth();
                    describe();
                }
            }, String(n)));
        }
        const move = (delta) => {
            month = new Date(month.getFullYear(), month.getMonth() + delta, 1);
            drawMonth();
        };
        monthBox.replaceChildren(
            el('div', { class: 'dtp-head' },
                el('button', { type: 'button', class: 'dtp-nav', title: X.prev, onclick: () => move(-1) }, '‹'),
                el('b', {}, title.charAt(0).toUpperCase() + title.slice(1)),
                el('button', { type: 'button', class: 'dtp-nav', title: X.next, onclick: () => move(1) }, '›')),
            el('div', { class: 'dtp-grid' }, names.map(w => el('span', { class: 'dtp-wd' }, w)), cells));
    };
    const setTime = (h, m) => {
        chosen = new Date(chosen);
        chosen.setHours(((h % 24) + 24) % 24, ((m % 60) + 60) % 60, 0, 0);
        drawTime();
    };
    const step = (which, delta) => (which === 'h' ? setTime(chosen.getHours() + delta, chosen.getMinutes()) : setTime(chosen.getHours(), chosen.getMinutes() + delta));
    const spinner = (which, input, label) => el('div', { class: 'dtp-spin' },
        el('span', { class: 'muted' }, label),
        el('button', { type: 'button', class: 'dtp-step', onclick: () => step(which, 1) }, '▲'), input,
        el('button', { type: 'button', class: 'dtp-step', onclick: () => step(which, -1) }, '▼'));
    for (const [which, input] of [['h', hour], ['m', minute]]) {
        input.addEventListener('change', () => setTime(Number(hour.value) || 0, Number(minute.value) || 0));
        input.addEventListener('wheel', (event) => {
            event.preventDefault();
            step(which, event.deltaY < 0 ? 1 : -1);
        }, { passive: false });
    }

    const jump = (fn) => {
        const d = new Date();
        d.setSeconds(0, 0);
        fn(d);
        chosen = d;
        month = new Date(d.getFullYear(), d.getMonth(), 1);
        if (hasDay) drawMonth();
        drawTime();
    };
    const shortcuts = el('div', { class: 'dtp-quick' }, [
        [X.now, () => {}],
        [X.plusHour, (d) => d.setHours(d.getHours() + 1)],
        hasDay ? [X.today18, (d) => d.setHours(18, 0)] : null,
        hasDay ? [X.tomorrow9, (d) => { d.setDate(d.getDate() + 1); d.setHours(9, 0); }] : null,
        hasDay ? [X.monday9, (d) => { d.setDate(d.getDate() + (((8 - d.getDay()) % 7) || 7)); d.setHours(9, 0); }] : null
    ].filter(Boolean).map(([label, fn]) => el('button', { type: 'button', class: 'chip', onclick: () => jump(fn) }, label)));

    const done = (value) => {
        pickerWrite(input, value);
        pickerClose();
        input.focus();
    };
    // (append writes a null as the text "null": only what this kind of input has)
    box.append(...[
        hasTime ? shortcuts : null,
        hasDay ? monthBox : null,
        hasTime ? el('div', { class: 'dtp-time' }, spinner('h', hour, X.hour), el('b', { class: 'dtp-colon' }, ':'), spinner('m', minute, X.minute),
            el('div', { class: 'dtp-mins' }, [0, 15, 30, 45].map(m => el('button', { type: 'button', class: 'chip', onclick: () => setTime(chosen.getHours(), m) }, `:${pad2(m)}`)))) : null,
        preview,
        el('div', { class: 'dtp-actions' },
            input.required ? null : el('button', { type: 'button', class: 'btn', onclick: () => done(null) }, X.clear),
            el('span', { class: 'dtp-gap' }),
            el('button', { type: 'button', class: 'btn', onclick: () => { pickerClose(); input.focus(); } }, X.cancel),
            el('button', { type: 'button', class: 'btn on', onclick: () => done(chosen) }, X.ok))
    ].filter(Boolean));
    if (hasDay) drawMonth();
    drawTime();

    document.body.append(box);
    pickerOpen = box;
    // below the input (above it when there is no room), inside the screen
    const r = input.getBoundingClientRect();
    const w = box.offsetWidth;
    const h = box.offsetHeight;
    const top = r.bottom + 6 + h > window.innerHeight && r.top - 6 - h > 0 ? r.top - 6 - h : Math.min(r.bottom + 6, window.innerHeight - h - 6);
    box.style.top = `${Math.max(6, top)}px`;
    box.style.left = `${Math.max(6, Math.min(r.left, window.innerWidth - w - 6))}px`;
}

// One listener for the whole page: the inputs of the forms that open later too
document.addEventListener('click', (event) => {
    const input = event.target.closest?.('input');
    if (input && PICKER_TYPES.has(input.type) && !input.disabled && !input.readOnly) {
        event.preventDefault();
        openPicker(input);
        return;
    }
    if (pickerOpen && !pickerOpen.contains(event.target)) pickerClose();
}, true);
document.addEventListener('keydown', (event) => {
    if (event.key === 'Escape' && pickerOpen) {
        event.stopPropagation();
        pickerClose();
    }
}, true);
window.addEventListener('resize', pickerClose);
document.addEventListener('scroll', (event) => {
    if (pickerOpen && !pickerOpen.contains(event.target)) pickerClose();
}, true);
