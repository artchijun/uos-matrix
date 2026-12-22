/* 공통가치 보기 네 가지

   map     영역 지도   소속이 겹치는 모습 (12-value-graph.js가 그린다)
   years   학년별 흐름  어느 가치가 어느 학기에 비어 있는지
   fields  분야별 흐름  어느 분야가 어느 가치를 받치는지
   assign  눌러서 배정  과목마다 가치를 눌러 켜고 끈다 (편집 중일 때만)

   고른 과목은 graphState.node에 두어 네 보기가 함께 쓴다. */

const VALUE_VIEWS = [['map', '영역 지도'], ['years', '학년별 흐름'], ['fields', '분야별 흐름'], ['assign', '눌러서 배정']];
const VALUE_TERMS = [1, 2, 3, 4, 5].flatMap(y => [`${y}-1`, `${y}-2`]);
const VALUE_NONE = 'none';
const VALUE_SHORT = { value1: '환경', value2: '기술', value3: '창의' };
const valueView = { mode: 'map', pick: null, field: '설계' };
try { valueView.mode = localStorage.getItem('valueView') || 'map'; } catch (e) { /* 저장소를 못 쓰면 처음 보기로 */ }
if (!VALUE_VIEWS.some(([id]) => id === valueView.mode)) valueView.mode = 'map';

// 교양을 뺀 과목과 소속 가치
function getValueCourses() {
    return courses.filter(c => c.category !== '교양').map(course => ({
        course,
        field: course.subjectType || '미분류',
        term: String(course.yearSemester || '').replace('계절', '2').replace(/^(\d)-1\/2$/, '$1-1'),
        values: VALUE_KEYS.filter(key => Object.values(commonValuesCopiedBlocks || {}).some(cells => cells?.[key]?.includes(course.id)))
    }));
}

const valueName = key => key === VALUE_NONE ? '배정 안 됨' : VALUE_STYLE[key].name;
const valueColor = key => key === VALUE_NONE ? '#7b8592' : VALUE_STYLE[key].color;
const hasValue = (item, key) => key === VALUE_NONE ? !item.values.length : item.values.includes(key);
const sumCredits = items => items.reduce((n, i) => n + (Number(i.course.credits) || 0), 0);

function renderCommonValuesNetworkGraph() {
    const container = document.getElementById('commonValuesNetworkGraph');
    if (!container || !document.getElementById('commonValues')?.classList.contains('active')) return;
    container.style.display = 'block';
    if (!document.getElementById('valueMapBox')) {
        container.innerHTML = `
            <div class="value-view-bar" role="group" aria-label="보기">${VALUE_VIEWS.map(([id, label]) => `<button type="button" data-view="${id}">${label}</button>`).join('')}</div>
            <div id="valueMapBox"></div>
            <div id="valueViewBox"></div>`;
        container.querySelectorAll('[data-view]').forEach(button => { button.onclick = () => showValueView(button.dataset.view); });
        const box = document.getElementById('valueViewBox');
        box.addEventListener('click', handleValueViewClick);
        // 창 폭이 바뀌면 칸 너비에 맞춰 다시 그린다
        let width = 0;
        new ResizeObserver(() => {
            if (valueView.mode === 'map' || !box.clientWidth || Math.abs(box.clientWidth - width) < 2) return;
            width = box.clientWidth;
            drawValueView();
        }).observe(box);
    }
    container.querySelectorAll('[data-view]').forEach(button => button.setAttribute('aria-pressed', button.dataset.view === valueView.mode));
    const isMap = valueView.mode === 'map';
    document.getElementById('valueMapBox').hidden = !isMap;
    document.getElementById('valueViewBox').hidden = isMap;
    if (isMap) renderValueMap();
    else {
        destroyValueMap();
        drawValueView();
    }
}

function showValueView(mode) {
    valueView.mode = mode;
    valueView.pick = null;
    try { localStorage.setItem('valueView', mode); } catch (e) { /* 다음에 처음 보기로 열릴 뿐이다 */ }
    renderCommonValuesNetworkGraph();
}

function drawValueView() {
    const box = document.getElementById('valueViewBox');
    const items = getValueCourses();
    if (!items.some(i => i.course.id === graphState.node)) graphState.node = null;
    // 단추를 누른 뒤에도 키보드 자리를 잃지 않게
    const focused = box.contains(document.activeElement) ? document.activeElement.dataset.focus : null;
    box.innerHTML = ({ years: drawValueYears, fields: drawValueFields, assign: drawValueAssign })[valueView.mode](items, box.clientWidth || 1000);
    if (focused) [...box.querySelectorAll('[data-focus]')].find(e => e.dataset.focus === focused)?.focus({ preventScroll: true });
    if (valueView.mode === 'years') linkSelectedCourse(box);
}

function getPickedItems(items) {
    if (!valueView.pick) return [];
    const [type, name, key] = valueView.pick.split('|');
    return items.filter(i => (type === 'term' ? i.term : i.field) === name && hasValue(i, key));
}

const courseChip = (item, key) => `<button type="button" class="value-chip${item.course.isRequired === '필수' ? ' required' : ''}" data-course="${escapeHtml(item.course.id)}" data-focus="c|${escapeHtml(item.course.id)}|${key}" aria-pressed="${graphState.node === item.course.id}" style="--value:${valueColor(key)}" title="${escapeHtml(`${item.course.yearSemester} · ${item.course.credits}학점 · ${item.course.isRequired} · ${item.values.map(valueName).join(', ') || '배정 안 됨'}`)}">${escapeHtml(item.course.courseName)}</button>`;

// 고른 과목이나 칸의 설명
function valueDetail(items, hint) {
    const item = items.find(i => i.course.id === graphState.node);
    const picked = getPickedItems(items);
    let text = hint;
    if (item) text = `${item.course.courseName}: ${item.values.map(valueName).join(', ') || '배정 안 됨'} (${item.course.yearSemester}, ${item.course.credits}학점, ${item.course.isRequired})`;
    else if (valueView.pick) {
        const [, name, key] = valueView.pick.split('|');
        text = `${name}, ${valueName(key)}: ${picked.length}과목 ${sumCredits(picked)}학점`;
    }
    const key = valueView.pick?.split('|')[2];
    return `<div class="value-detail"><p aria-live="polite">${escapeHtml(text)}</p>${picked.length ? `<div class="value-chips">${picked.map(i => courseChip(i, key)).join('')}</div>` : ''}</div>`;
}

/* ---------- 학년별 흐름 ---------- */
function drawValueYears(items, width) {
    const wide = width >= 900; // 넓으면 칸에 과목명을, 좁으면 점을 놓고 누르면 아래에 과목명을 보인다
    const rows = [...VALUE_KEYS, VALUE_NONE].map(key => {
        const members = items.filter(i => hasValue(i, key));
        if (key === VALUE_NONE && !members.length) return '';
        const cells = VALUE_TERMS.map(term => {
            const list = members.filter(i => i.term === term);
            if (wide) return `<div class="value-cell${list.length ? '' : ' empty'}">${list.map(i => courseChip(i, key)).join('')}</div>`;
            const pick = `term|${term}|${key}`;
            return `<button type="button" class="value-cell${list.length ? '' : ' empty'}" data-pick="${pick}" data-focus="${pick}" aria-pressed="${valueView.pick === pick}" aria-label="${term} ${valueName(key)} ${list.length}과목">${list.map(i => `<i class="${i.course.isRequired === '필수' ? 'required' : ''}${graphState.node === i.course.id ? ' selected' : ''}" data-dot="${escapeHtml(i.course.id)}" style="--value:${valueColor(key)}"></i>`).join('')}</button>`;
        }).join('');
        return `<div class="value-row-head" style="--value:${valueColor(key)}"><b>${valueName(key)}</b> <span>${members.length}과목 · ${sumCredits(members)}학점</span></div>${cells}`;
    }).join('');
    const other = items.filter(i => !VALUE_TERMS.includes(i.term));
    return `<div class="value-years${wide ? ' wide' : ''}${graphState.node ? ' has-selection' : ''}">
            <div class="value-row-head"></div>${VALUE_TERMS.map(t => `<div class="value-term">${t}</div>`).join('')}${rows}
            <svg class="value-link" aria-hidden="true"></svg>
        </div>
        ${valueDetail(items, `${wide ? '과목을 누르면 같은 과목이 함께 밝아집니다.' : '칸을 누르면 과목이 나옵니다.'} 채운 것은 필수, 빈 것은 선택이고 계절학기는 2학기에 넣었습니다.`)}
        ${other.length ? `<p class="value-note">학기를 정하지 못해 빠진 과목: ${other.map(i => escapeHtml(i.course.courseName)).join(', ')}</p>` : ''}`;
}

// 여러 가치에 속한 과목을 선으로 잇는다
function linkSelectedCourse(box) {
    const grid = box.querySelector('.value-years');
    const svg = grid?.querySelector('.value-link');
    if (!svg || !graphState.node) return;
    const base = grid.getBoundingClientRect();
    const points = [...grid.querySelectorAll('[data-dot], .value-chip')]
        .filter(e => (e.dataset.dot || e.dataset.course) === graphState.node)
        .map(e => { const r = e.getBoundingClientRect(); return `${r.left - base.left + r.width / 2},${r.top - base.top + r.height / 2}`; });
    if (points.length > 1) svg.innerHTML = `<polyline points="${points.join(' ')}"/>`;
}

/* ---------- 분야별 흐름 ---------- */
function getValueFields(items) {
    const known = Object.keys(SUBJECT_BORDER);
    const rank = f => known.indexOf(f) < 0 ? 99 : known.indexOf(f);
    return [...new Set(items.map(i => i.field))].sort((a, b) => rank(a) - rank(b));
}

function drawValueFields(items, boxWidth) {
    const W = Math.min(820, Math.max(300, boxWidth)), H = 460, narrow = W < 560;
    const x1 = narrow ? 62 : 110, x2 = W - (narrow ? 96 : 190), bar = 8;
    const fields = getValueFields(items), keys = [...VALUE_KEYS, VALUE_NONE];
    const links = fields.flatMap(field => keys.map(key => ({ field, key, n: items.filter(i => i.field === field && hasValue(i, key)).length }))).filter(l => l.n);
    const total = links.reduce((n, l) => n + l.n, 0) || 1;
    const count = test => links.filter(test).reduce((n, l) => n + l.n, 0);
    const shownKeys = keys.filter(key => key !== VALUE_NONE || count(l => l.key === key));
    const leftScale = (H - (fields.length - 1) * 14) / total, rightScale = (H - (shownKeys.length - 1) * 24) / total;
    const left = {}, right = {};
    let y = 0;
    fields.forEach(f => { left[f] = { y, at: y, h: count(l => l.field === f) * leftScale }; y += left[f].h + 14; });
    y = 0;
    shownKeys.forEach(k => { right[k] = { y, at: y, h: count(l => l.key === k) * rightScale }; y += right[k].h + 24; });
    const chosen = items.find(i => i.course.id === graphState.node);
    const active = l => valueView.pick === `field|${l.field}|${l.key}` || (chosen && chosen.field === l.field && hasValue(chosen, l.key));
    const dimmed = valueView.pick || chosen;
    const ribbons = links.map(l => {
        const a = left[l.field].at, h = l.n * leftScale, b = right[l.key].at, g = l.n * rightScale, m = (x1 + x2) / 2;
        left[l.field].at += h;
        right[l.key].at += g;
        const pick = escapeHtml(`field|${l.field}|${l.key}`);
        return `<g role="button" tabindex="0" data-pick="${pick}" data-focus="${pick}" aria-label="${escapeHtml(l.field)}, ${valueName(l.key)} ${l.n}과목"><title>${escapeHtml(l.field)} → ${valueName(l.key)} ${l.n}과목</title>
            <path d="M${x1 + bar} ${a}C${m} ${a} ${m} ${b} ${x2} ${b}V${b + g}C${m} ${b + g} ${m} ${a + h} ${x1 + bar} ${a + h}Z" fill="${valueColor(l.key)}" fill-opacity="${active(l) ? 0.75 : dimmed ? 0.12 : 0.34}"/></g>`;
    }).join('');
    const labels = fields.map(f => `<rect x="${x1}" y="${left[f].y}" width="${bar}" height="${left[f].h}" fill="#56606e"/><text x="${x1 - 7}" y="${left[f].y + left[f].h / 2 + 4}" text-anchor="end">${escapeHtml(f)} ${items.filter(i => i.field === f).length}</text>`).join('')
        + shownKeys.filter(k => right[k].h || k !== VALUE_NONE).map(k => {
            const lines = narrow && k !== VALUE_NONE ? valueName(k).split(' ') : [valueName(k)];
            const mid = right[k].y + right[k].h / 2 - (lines.length - 1) * 8;
            return `<rect x="${x2}" y="${right[k].y}" width="${bar}" height="${Math.max(2, right[k].h)}" fill="${valueColor(k)}"/>` +
                lines.map((t, i) => `<text class="value-name" x="${x2 + bar + 7}" y="${mid + i * 16}">${t}</text>`).join('') +
                `<text x="${x2 + bar + 7}" y="${mid + lines.length * 16}">${count(l => l.key === k)}과목</text>`;
        }).join('');
    return `<div class="value-fields"><svg viewBox="0 -6 ${W} ${H + 24}" width="${W}" height="${H + 24}" role="group" aria-label="분야에서 공통가치로 이어지는 과목 수">${ribbons}${labels}</svg>
        ${valueDetail(items, '띠를 누르면 과목이 나옵니다. 두 가치에 속한 과목은 양쪽에 모두 셉니다.')}</div>`;
}

/* ---------- 눌러서 배정 ---------- */
function drawValueAssign(items, width) {
    const narrow = width < 700;
    const fields = getValueFields(items);
    if (!fields.includes(valueView.field)) valueView.field = fields[0];
    const done = list => list.filter(i => i.values.length).length;
    const canEdit = isEditor && !isTouchLayout();
    const block = field => {
        const list = items.filter(i => i.field === field).sort((a, b) => a.term.localeCompare(b.term) || a.course.courseName.localeCompare(b.course.courseName, 'ko'));
        const fixed = !canEdit || field === '미분류';
        return `<section class="value-assign-group">
            <div class="value-assign-row head"><b>${escapeHtml(field)} <span>${done(list)}/${list.length}</span></b>${VALUE_KEYS.map(k => `<span title="${valueName(k)}" style="color:${valueColor(k)}">${VALUE_SHORT[k]}</span>`).join('')}</div>
            ${field === '미분류' ? '<p class="value-note">과목분류를 정하면 배정할 수 있습니다.</p>' : ''}
            ${list.map(i => `<div class="value-assign-row${graphState.node === i.course.id ? ' selected' : ''}">
                <button type="button" class="value-assign-name" data-course="${escapeHtml(i.course.id)}" data-focus="n|${escapeHtml(i.course.id)}" aria-pressed="${graphState.node === i.course.id}">${escapeHtml(i.course.courseName)}<small>${escapeHtml(i.course.yearSemester)} · ${i.course.credits}학점 · ${escapeHtml(i.course.isRequired)}</small></button>
                ${VALUE_KEYS.map(k => `<button type="button" class="value-dot" data-assign="${escapeHtml(i.course.id)}" data-value="${k}" data-focus="a|${escapeHtml(i.course.id)}|${k}" aria-pressed="${i.values.includes(k)}" aria-label="${escapeHtml(i.course.courseName)}, ${valueName(k)}" style="--value:${valueColor(k)}" ${fixed ? 'disabled' : ''}><i></i></button>`).join('')}
            </div>`).join('')}
        </section>`;
    };
    const guide = canEdit ? '동그라미를 누르면 배정되고 다시 누르면 빠집니다. 저장해야 반영됩니다.' : isTouchLayout() ? '배정은 컴퓨터에서 할 수 있습니다.' : "배정하려면 '편집 시작'을 누르세요.";
    return `<div class="value-detail"><p aria-live="polite">배정한 과목 ${done(items)} / ${items.length}. ${guide}</p></div>
        ${narrow ? `<div class="value-chips value-field-tabs">${fields.map(f => `<button type="button" class="value-chip" data-field="${escapeHtml(f)}" data-focus="f|${escapeHtml(f)}" aria-pressed="${f === valueView.field}" style="--value:#2563b8">${escapeHtml(f)} ${done(items.filter(i => i.field === f))}/${items.filter(i => i.field === f).length}</button>`).join('')}</div>${block(valueView.field)}`
            : `<div class="value-assign">${fields.map(block).join('')}</div>`}`;
}

function toggleCourseValue(courseId, key) {
    if (!requireEditor()) return;
    const course = courses.find(c => c.id === courseId);
    if (!course) return;
    // 과목분류를 바꾼 과목은 예전 분류 칸에 남아 있을 수 있어 모든 칸에서 찾는다
    const holders = Object.values(commonValuesCopiedBlocks).filter(cells => cells?.[key]?.includes(courseId));
    if (holders.length) holders.forEach(cells => { cells[key] = cells[key].filter(id => id !== courseId); });
    else {
        const cells = commonValuesCopiedBlocks[course.subjectType] = commonValuesCopiedBlocks[course.subjectType] || {};
        cells[key] = [...(cells[key] || []), courseId];
    }
    renderCommonValuesTable();
}

function handleValueViewClick(event) {
    const target = event.target.closest('[data-assign], [data-field], [data-course], [data-pick]');
    if (!target) return;
    const { assign, value, field, course, pick } = target.dataset;
    if (assign) return toggleCourseValue(assign, value);
    if (field) valueView.field = field;
    else if (course) graphState.node = graphState.node === course ? null : course;
    else {
        valueView.pick = valueView.pick === pick ? null : pick;
        graphState.node = null;
    }
    drawValueView();
}

document.addEventListener('keydown', event => {
    const ribbon = event.target.closest?.('#valueViewBox g[data-pick]');
    if (!ribbon || (event.key !== 'Enter' && event.key !== ' ')) return;
    event.preventDefault();
    ribbon.dispatchEvent(new MouseEvent('click', { bubbles: true }));
});
