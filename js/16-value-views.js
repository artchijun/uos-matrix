/* 공통가치 보기. 왼쪽 그래프 자리에 세 가지, 오른쪽 표 자리에 '눌러서 배정' (33-value-layout.js)

   map     버블 그래프  소속이 겹치는 모습과 과목 사이의 연결 (12-value-graph.js)
   years   학년별 흐름  어느 가치가 어느 학기에 비어 있는지. 편집 중이면 끌어서 배정한다 (23-value-drag.js)
   fields  분야별 흐름  어느 분야가 어느 가치를 받치는지. 배정한 과목만 보인다
   assign  눌러서 배정  과목마다 가치를 눌러 켜고 끈다 (편집 중일 때만)

   고른 과목은 graphState.node에 두어 네 보기가 함께 쓴다.
   valueView.detail이 켜져 있으면 과목마다 학점·필수여부·담당 기준까지 보인다. */

const VALUE_VIEWS = [['map', '버블 그래프'], ['years', '학년별 흐름'], ['fields', '분야별 흐름']];
const VALUE_TERMS = [1, 2, 3, 4, 5].flatMap(y => [`${y}-1`, `${y}-2`]);
const valueView = { mode: 'map', pick: null, field: '설계', detail: true };
try {
    valueView.mode = localStorage.getItem('valueView') || 'map';
    valueView.detail = localStorage.getItem('valueDetail') !== 'off';
} catch (e) { /* 저장소를 못 쓰면 처음 보기로 */ }
if (!VALUE_VIEWS.some(([id]) => id === valueView.mode)) valueView.mode = 'map';

// 교양을 뺀 과목과 소속 가치
function getValueCourses() {
    const items = courses.filter(c => c.category !== '교양').map(course => ({
        course,
        field: course.subjectType || '미분류',
        term: String(course.yearSemester || '').replace('계절', '2').replace(/^(\d)-1\/2$/, '$1-1'),
        values: VALUE_KEYS.filter(key => Object.values(commonValuesCopiedBlocks || {}).some(cells => cells?.[key]?.includes(course.id)))
    }));
    // 비교과 활동은 과목 목록에 없고 이름만 배정에 남아 있다
    const activities = new Map();
    const add = (name, key) => {
        if (!name) return;
        if (!activities.has(name)) activities.set(name, { course: { id: `extracurricular-${name}`, courseName: name, yearSemester: '', category: '기타' }, field: '비교과', term: '', values: [] });
        const { values } = activities.get(name);
        if (!values.includes(key)) values.push(key);
    };
    VALUE_KEYS.forEach(key => {
        Object.values(commonValuesCopiedBlocks || {}).forEach(cells => (cells?.[key] || []).forEach(id => {
            if (String(id).startsWith('extracurricular-')) add(id.replace('extracurricular-', '').trim(), key);
        }));
        [...(extracurricularTexts?.[key] || []), ...(extracurricularBlocks?.[key] || [])].forEach(name => add(name, key));
    });
    return [...items, ...activities.values()];
}

const isActivity = item => item.course.id.startsWith('extracurricular-');
const fieldRank = field => { const i = Object.keys(SUBJECT_BORDER).indexOf(field); return i < 0 ? 99 : i; };

// 과목이 담당하는 수행평가 기준
function getItemCriteria(item) {
    return (matrixData[item.course.id] || []).map((value, index) => ({ index, mark: criteriaMark(value) })).filter(c => c.mark);
}

// 과목명 아래 한 줄: 학기 · 학점 · 필수 · 기준
function describeItem(item, { term = true } = {}) {
    if (isActivity(item)) return '비교과';
    const criteria = getItemCriteria(item);
    return [term && item.course.yearSemester, `${item.course.credits}학점`, item.course.isRequired,
        criteria.length ? `기준 ${criteria.map(c => `${c.index + 1}${c.mark === '◐' ? '◐' : ''}`).join(' ')}` : '기준 없음'].filter(Boolean).join(' · ');
}

const valueName = key => key === VALUE_NONE ? '배정 안 됨' : VALUE_STYLE[key].name;
const valueColor = key => key === VALUE_NONE ? '#7b8592' : VALUE_STYLE[key].color;
const hasValue = (item, key) => key === VALUE_NONE ? !item.values.length : item.values.includes(key);
const sumCredits = items => items.reduce((n, i) => n + (Number(i.course.credits) || 0), 0);

function renderCommonValuesNetworkGraph() {
    const container = document.getElementById('commonValuesNetworkGraph');
    if (!container || !document.getElementById('commonValues')?.classList.contains('active')) return;
    container.style.display = 'block';
    if (!document.getElementById('valueViewBox')) {
        container.innerHTML = `
            <div class="value-view-bar"><div role="group" aria-label="보기">${VALUE_VIEWS.map(([id, label]) => `<button type="button" data-view="${id}">${label}</button>`).join('')}</div>
                <label class="value-detail-toggle"><input type="checkbox"> 과목마다 자세히</label></div>
            <div id="valueViewBox"></div>`;
        container.querySelectorAll('[data-view]').forEach(button => { button.onclick = () => showValueView(button.dataset.view); });
        const toggle = container.querySelector('.value-detail-toggle input');
        toggle.checked = valueView.detail;
        toggle.onchange = () => {
            valueView.detail = toggle.checked;
            valueView.pick = null;
            try { localStorage.setItem('valueDetail', toggle.checked ? 'on' : 'off'); } catch (e) { /* 다음에 처음 상태로 열릴 뿐이다 */ }
            drawValueView();
        };
        const box = document.getElementById('valueViewBox');
        box.addEventListener('click', handleValueViewClick);
        // 창 폭이 바뀌면 칸 너비에 맞춰 다시 그린다
        let width = 0;
        new ResizeObserver(() => {
            if (!box.clientWidth || Math.abs(box.clientWidth - width) < 2) return;
            width = box.clientWidth;
            drawValueView();
        }).observe(box);
    }
    drawValueView();
}

function showValueView(mode) {
    valueView.mode = mode;
    valueView.pick = null;
    try { localStorage.setItem('valueView', mode); } catch (e) { /* 다음에 처음 보기로 열릴 뿐이다 */ }
    drawValueView();
}

function drawValueView() {
    const box = document.getElementById('valueViewBox');
    const items = getValueCourses();
    if (!items.some(i => i.course.id === graphState.node)) graphState.node = null;
    document.querySelectorAll('.value-view-bar [data-view]').forEach(b => b.setAttribute('aria-pressed', b.dataset.view === valueView.mode));
    document.querySelector('.value-detail-toggle').hidden = valueView.mode === 'map';
    applyValueSplit(); // 너비는 보기마다 따로 기억한다
    // 단추를 누른 뒤에도 키보드 자리를 잃지 않게
    const focused = box.contains(document.activeElement) ? document.activeElement.dataset.focus : null;
    const draw = { map: drawValueMap, years: drawValueYears, fields: drawValueFields }[valueView.mode];
    box.innerHTML = draw(items, box.clientWidth || 1000);
    if (valueView.mode === 'map') mountValueGraph(box, items);
    if (focused) [...box.querySelectorAll('[data-focus]')].find(e => e.dataset.focus === focused)?.focus({ preventScroll: true });
    if (valueView.mode === 'years') { fitValueChips(box); linkSelectedCourse(box); }
    drawValueAssignBox(items);
    applyGraphState();
}

function getPickedItems(items) {
    if (!valueView.pick) return [];
    const [type, name, key] = valueView.pick.split('|');
    return items.filter(i => (type === 'value' || (type === 'term' ? i.term : i.field) === name) && hasValue(i, key));
}

const courseChip = (item, key, options) => `<button type="button" class="value-chip${item.course.isRequired === '필수' ? ' required' : ''}" data-course="${escapeHtml(item.course.id)}" data-focus="c|${escapeHtml(item.course.id)}|${key}" aria-pressed="${graphState.node === item.course.id}" title="${escapeHtml(describeItem(item))}" style="--value:${valueColor(key)}">${escapeHtml(item.course.courseName)}${valueView.detail ? `<small>${escapeHtml(describeItem(item, options))}</small>` : ''}</button>`;

// 고른 과목의 모든 항목
function courseDetail(item) {
    const { course } = item;
    const criteria = getItemCriteria(item);
    const rows = isActivity(item) ? [['구분', '비교과 활동']] : [
        ['학기', course.yearSemester], ['학점', `${course.credits}학점`], ['필수여부', course.isRequired],
        ['구분', course.category], ['과목분류', item.field], ['과목번호', course.courseNumber], ['담당교수', course.professor],
        ['수행평가 기준', criteria.length ? criteria.map(c => `${c.mark} ${c.index + 1}. ${CRITERIA_NAMES[c.index]}`) : '없음'],
        ['설명', course.description]
    ];
    return `<div class="value-course"><button type="button" class="value-close" data-course="${escapeHtml(course.id)}" aria-label="닫기">&times;</button><h4>${escapeHtml(course.courseName)}</h4>
        <p class="value-badges">${item.values.length ? item.values.map(k => `<span style="--value:${valueColor(k)}">${valueName(k)}</span>`).join('') : '<span style="--value:#7b8592">배정 안 됨</span>'}</p>
        <dl>${rows.filter(([, v]) => v).map(([label, v]) => `<div><dt>${label}</dt><dd>${[].concat(v).map(escapeHtml).join('<br>')}</dd></div>`).join('')}</dl></div>`;
}

// 고른 과목이나 칸의 설명
function valueDetail(items, hint) {
    const item = items.find(i => i.course.id === graphState.node);
    const picked = getPickedItems(items);
    const [, name, key] = (valueView.pick || '').split('|');
    const text = valueView.pick ? `${name ? `${name}, ` : ''}${valueName(key)}: ${picked.length}과목 ${sumCredits(picked)}학점` : item ? '' : hint;
    return `<div class="value-detail" aria-live="polite">${text ? `<p>${escapeHtml(text)}</p>` : ''}${picked.length ? `<div class="value-chips">${picked.map(i => courseChip(i, key)).join('')}</div>` : ''}${item ? courseDetail(item) : ''}</div>`;
}

/* ---------- 학년별 흐름 ---------- */
function drawValueYears(items, width) {
    const wide = width >= (isTouchLayout() ? 900 : 480);
    if (valueView.detail && !wide) return drawValueTermList(items);
    const canDrag = canDragValues();
    const rows = [...VALUE_KEYS, VALUE_NONE].map(key => {
        const members = items.filter(i => hasValue(i, key));
        if (key === VALUE_NONE && !members.length && !canDrag) return ''; // 편집 중에는 빼는 자리로 남겨 둔다
        const cells = VALUE_TERMS.map(term => {
            const list = members.filter(i => i.term === term);
            if (wide) return `<div class="value-cell${list.length ? '' : ' empty'}" data-row="${key}" data-term="${term}">${list.map(i => courseChip(i, key, { term: i.course.yearSemester.includes('계절') })).join('')}</div>`;
            const pick = `term|${term}|${key}`;
            return `<button type="button" class="value-cell${list.length ? '' : ' empty'}" data-pick="${pick}" data-focus="${pick}" aria-pressed="${valueView.pick === pick}" aria-label="${term} ${valueName(key)} ${list.length}과목">${list.map(i => `<i class="${i.course.isRequired === '필수' ? 'required' : ''}${graphState.node === i.course.id ? ' selected' : ''}" data-dot="${escapeHtml(i.course.id)}" style="--value:${valueColor(key)}"></i>`).join('')}</button>`;
        }).join('');
        return `<div class="value-row-head" data-row="${key}" style="--value:${valueColor(key)}"><b>${valueName(key)}</b> <span>${members.length}과목 · ${sumCredits(members)}학점</span></div>${cells}`;
    }).join('');
    const other = items.filter(i => !VALUE_TERMS.includes(i.term));
    return `<div class="value-years${wide ? ' wide' : ''}${canDrag ? ' can-drag' : ''}${graphState.node ? ' has-selection' : ''}">
            <div class="value-row-head"></div>${VALUE_TERMS.map(t => `<div class="value-term">${t}</div>`).join('')}${rows}
            <svg class="value-link" aria-hidden="true"></svg>
        </div>
        ${valueDetail(items, `${!wide ? '칸을 누르면 과목이 나옵니다.' : canDrag ? "과목을 끌어 가치 줄에 놓으면 배정되고, '배정 안 됨' 줄에 놓으면 빠집니다. Shift를 누른 채 놓으면 옮깁니다." : '과목을 누르면 같은 과목이 함께 밝아집니다.'} 채운 것은 필수, 빈 것은 선택이고 계절학기는 2학기에 넣었습니다.`)}
        ${other.length ? `<p class="value-note">학기를 정하지 못해 빠진 과목: ${other.map(i => escapeHtml(i.course.courseName)).join(', ')}</p>` : ''}`;
}

// 좁은 화면에서 자세히: 학기마다 과목을 한 줄씩, 소속 가치는 동그라미 셋으로
function drawValueTermList(items) {
    const terms = [...VALUE_TERMS, ...new Set(items.map(i => i.term).filter(t => !VALUE_TERMS.includes(t)))];
    return `<div class="value-term-list">${terms.map(term => {
        const list = items.filter(i => i.term === term).sort((a, b) => fieldRank(a.field) - fieldRank(b.field));
        const counts = VALUE_KEYS.map(k => `<span style="--value:${valueColor(k)}" class="${list.some(i => i.values.includes(k)) ? '' : 'zero'}">${VALUE_STYLE[k].short} ${list.filter(i => i.values.includes(k)).length}</span>`).join('');
        return `<section><header><b>${escapeHtml(term) || '학기 없음'}</b> ${list.length}과목 <span class="value-counts">${counts}</span></header>
            ${list.map(i => {
                const on = graphState.node === i.course.id;
                return `<button type="button" class="value-line${on ? ' selected' : ''}" data-course="${escapeHtml(i.course.id)}" data-focus="t|${escapeHtml(i.course.id)}" aria-expanded="${on}">
                    <span><b>${escapeHtml(i.course.courseName)}</b><small>${escapeHtml(i.field)} · ${escapeHtml(describeItem(i, { term: i.course.yearSemester.includes('계절') }))}</small></span>
                    <span class="value-dots" aria-label="${i.values.map(valueName).join(', ') || '배정 안 됨'}">${VALUE_KEYS.map(k => `<i class="${i.values.includes(k) ? 'on' : ''}" style="--value:${valueColor(k)}"></i>`).join('')}</span>
                </button>${on ? courseDetail(i) : ''}`;
            }).join('')}</section>`;
    }).join('')}</div>`;
}

// 한 화면 맞춤이면 학기표가 스크롤 없이 들어갈 때까지 과목 글자를 줄인다.
// 자세한 줄까지 넣어 10px보다 작아지면 과목명만 남긴다(가리키거나 누르면 자세히 나온다)
function fitValueChips(box) {
    const grid = box.querySelector('.value-years.wide'), view = document.getElementById('commonValuesNetworkGraph');
    if (!grid || !isFitActive()) return;
    const works = lowest => {
        for (let size = 12; size >= lowest; size -= 0.5) {
            grid.style.setProperty('--chip', `${size}px`);
            if (view.scrollHeight <= view.clientHeight + 1) return true;
        }
        return false;
    };
    if (works(10)) return;
    grid.classList.add('names-only');
    works(8);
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
    return [...new Set(items.map(i => i.field))].sort((a, b) => fieldRank(a) - fieldRank(b));
}

// 자세히: 분야마다 과목을 세우고 과목에서 가치로 선을 잇는다
function drawValueCourseFlow(items, boxWidth) {
    const narrow = boxWidth < 700;
    const W = narrow ? boxWidth : Math.min(900, boxWidth - (boxWidth > 1050 ? 330 : 0));
    // 한 화면 맞춤이면 줄을 낮춰 모두 담는다. 줄이 낮으면 과목명 아래의 작은 글은 생략한다(누르면 나온다)
    const fieldCount = getValueFields(items).length, room = parseFloat(document.body.style.getPropertyValue('--fit-room')) - 150;
    const tight = isFitActive() && room > 0, gap = tight ? 6 : 14;
    const row = tight ? Math.max(14, Math.min(36, Math.floor((room - gap * fieldCount) / items.length - (narrow ? 22 * fieldCount / items.length : 0)))) : narrow ? 42 : 36, slim = row < 32;
    const xField = narrow ? 0 : 94, xCourse = narrow ? 12 : 110, xValue = W - (narrow ? 62 : 150), courseW = narrow ? xValue - xCourse - 34 : Math.min(360, (xValue - xCourse) * 0.62);
    const chosen = graphState.node, pickedKey = valueView.pick?.split('|')[2];
    let y = 0;
    const rows = [], heads = [];
    getValueFields(items).forEach(field => {
        const list = items.filter(i => i.field === field).sort((a, b) => a.term.localeCompare(b.term) || a.course.courseName.localeCompare(b.course.courseName, 'ko'));
        if (narrow) y += 22;
        heads.push({ field, y, h: list.length * row, n: list.length, credits: sumCredits(list) });
        list.forEach(item => { rows.push({ item, y }); y += row; });
        y += gap;
    });
    const H = Math.max(y - gap, 260), pad = slim ? 1 : 2;
    const lit = r => chosen ? r.item.course.id === chosen : pickedKey ? hasValue(r.item, pickedKey) : null;
    const nodes = {};
    VALUE_KEYS.forEach((k, i) => { nodes[k] = { y: H * (i + 0.5) / 3, n: items.filter(it => it.values.includes(k)) }; nodes[k].h = Math.max(24, Math.min(H / 4, nodes[k].n.length * 9)); nodes[k].at = nodes[k].y - nodes[k].h / 2; });
    const links = rows.flatMap(r => r.item.values.map(k => {
        const node = nodes[k], step = node.h / Math.max(1, node.n.length), a = r.y + row / 2, b = node.at + step / 2, x = xCourse + courseW, m = (x + xValue) / 2;
        node.at += step;
        const on = lit(r) && (!pickedKey || pickedKey === k);
        return `<path d="M${x} ${a}C${m} ${a} ${m} ${b} ${xValue} ${b}" fill="none" stroke="${valueColor(k)}" stroke-width="${on ? 3.5 : 2}" stroke-opacity="${on ? 1 : lit(r) === null ? 0.4 : 0.1}"/>`;
    })).join('');
    const fit = (text, px) => { const max = Math.floor(px); return text.length > max ? `${text.slice(0, max - 1)}…` : text; };
    const body = rows.map(r => {
        const { item } = r, id = escapeHtml(item.course.id), on = lit(r), color = SUBJECT_BORDER[item.field] || '#757575';
        const dots = VALUE_KEYS.map((k, i) => `<circle cx="${xCourse + courseW - 42 + i * 14}" cy="${r.y + row / 2}" r="4.5" fill="${item.values.includes(k) ? valueColor(k) : 'none'}" stroke="${item.values.includes(k) ? valueColor(k) : '#c3cad3'}" stroke-width="1.5"/>`).join('');
        return `<g role="button" tabindex="0" data-course="${id}" data-focus="g|${id}" aria-pressed="${chosen === item.course.id}" aria-label="${escapeHtml(`${item.course.courseName}, ${item.values.map(valueName).join(', ') || '배정 안 됨'}`)}" opacity="${on === false ? 0.35 : 1}">
            <rect x="${xCourse}" y="${r.y + pad}" width="${courseW}" height="${row - pad * 2}" rx="${slim ? 4 : 6}" fill="${chosen === item.course.id ? '#e5eefb' : '#fff'}" stroke="${chosen === item.course.id ? '#2563b8' : '#dbe0e7'}"/>
            <text class="value-name" x="${xCourse + 9}" y="${r.y + row / 2 + (slim ? 4 : -2)}"${slim ? ` style="font-size:${Math.min(13, row - 4)}px"` : ''}>${escapeHtml(fit(item.course.courseName, (courseW - 60) / 11.5))}</text>
            ${slim ? `<title>${escapeHtml(describeItem(item))}</title>` : `<text class="value-meta" x="${xCourse + 9}" y="${r.y + row / 2 + 12}">${escapeHtml(fit(describeItem(item), (courseW - 56) / 6.6))}</text>`}${dots}</g>
            ${narrow ? '' : `<rect x="${xCourse - 6}" y="${r.y + 2}" width="3" height="${row - 4}" fill="${color}"/>`}`;
    }).join('');
    const labels = heads.map(h => narrow
        ? `<text class="value-name" x="${xField}" y="${h.y - 7}">${escapeHtml(h.field)} <tspan class="value-meta">${h.n}과목 · ${h.credits}학점</tspan></text><rect x="${xField}" y="${h.y + 2}" width="4" height="${h.h - 4}" fill="${SUBJECT_BORDER[h.field] || '#757575'}"/>`
        : `<text class="value-name" x="${xField}" y="${h.y + Math.min(h.h / 2, 60) - 2}" text-anchor="end">${escapeHtml(h.field)}</text><text class="value-meta" x="${xField}" y="${h.y + Math.min(h.h / 2, 60) + 13}" text-anchor="end">${h.n}과목 · ${h.credits}학점</text>`).join('');
    const targets = VALUE_KEYS.map(k => {
        const node = nodes[k], pick = `value||${k}`, lines = narrow ? [VALUE_STYLE[k].short] : valueName(k).split(' ').length > 2 ? [valueName(k)] : [valueName(k)];
        return `<g role="button" tabindex="0" data-pick="${pick}" data-focus="${pick}" aria-pressed="${valueView.pick === pick}" aria-label="${valueName(k)} ${node.n.length}과목"><rect x="${xValue}" y="${node.y - node.h / 2}" width="${W - xValue}" height="${node.h}" fill="transparent"/><rect x="${xValue}" y="${node.y - node.h / 2}" width="8" height="${node.h}" fill="${valueColor(k)}"/>
            ${lines.map(t => `<text class="value-name" x="${xValue + 14}" y="${node.y}">${t}</text>`).join('')}<text class="value-meta" x="${xValue + 14}" y="${node.y + 15}">${node.n.length}과목</text></g>`;
    }).join('');
    return `<div class="value-fields"><svg viewBox="0 -4 ${W} ${H + 8}" width="${W}" height="${H + 8}" role="group" aria-label="분야별 과목에서 공통가치로 이어지는 흐름">${links}${labels}${body}${targets}</svg>
        ${valueDetail(items, '과목을 누르면 모든 항목이, 가치를 누르면 속한 과목이 나옵니다.')}</div>`;
}

// 배정한 과목만 보인다. 아직 배정하지 않은 과목은 몇 과목인지만 알린다
function drawValueFields(allItems, boxWidth) {
    const items = allItems.filter(i => i.values.length), left = allItems.length - items.length;
    if (!items.length) return `<div class="value-empty"><strong>아직 공통가치에 배정된 과목이 없습니다.</strong><br>${isTouchLayout() ? '컴퓨터에서 배정하면 여기에 나타납니다.' : "'학년별 흐름'에서 과목을 끌거나 '눌러서 배정'에서 배정하면 여기에 나타납니다."}</div>`;
    const note = left ? `<p class="value-note">아직 배정하지 않은 ${left}과목은 넣지 않았습니다.</p>` : '';
    return (valueView.detail ? drawValueCourseFlow(items, boxWidth) : drawValueFieldFlow(items, boxWidth)) + note;
}

function drawValueFieldFlow(items, boxWidth) {
    const W = Math.min(820, Math.max(300, boxWidth)), H = 460, narrow = W < 560;
    const x1 = narrow ? 62 : 110, x2 = W - (narrow ? 96 : 190), bar = 8;
    const fields = getValueFields(items), keys = VALUE_KEYS;
    const links = fields.flatMap(field => keys.map(key => ({ field, key, n: items.filter(i => i.field === field && hasValue(i, key)).length }))).filter(l => l.n);
    const total = links.reduce((n, l) => n + l.n, 0) || 1;
    const count = test => links.filter(test).reduce((n, l) => n + l.n, 0);
    const leftScale = (H - (fields.length - 1) * 14) / total, rightScale = (H - (keys.length - 1) * 24) / total;
    const left = {}, right = {};
    let y = 0;
    fields.forEach(f => { left[f] = { y, at: y, h: count(l => l.field === f) * leftScale }; y += left[f].h + 14; });
    y = 0;
    keys.forEach(k => { right[k] = { y, at: y, h: count(l => l.key === k) * rightScale }; y += right[k].h + 24; });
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
        + keys.map(k => {
            const lines = narrow ? valueName(k).split(' ') : [valueName(k)];
            const mid = right[k].y + right[k].h / 2 - (lines.length - 1) * 8;
            return `<rect x="${x2}" y="${right[k].y}" width="${bar}" height="${Math.max(2, right[k].h)}" fill="${valueColor(k)}"/>` +
                lines.map((t, i) => `<text class="value-name" x="${x2 + bar + 7}" y="${mid + i * 16}">${t}</text>`).join('') +
                `<text x="${x2 + bar + 7}" y="${mid + lines.length * 16}">${count(l => l.key === k)}과목</text>`;
        }).join('');
    return `<div class="value-fields"><svg viewBox="0 -6 ${W} ${H + 24}" width="${W}" height="${H + 24}" role="group" aria-label="분야에서 공통가치로 이어지는 과목 수">${ribbons}${labels}</svg>
        ${valueDetail(items, '띠를 누르면 과목이 나옵니다. 두 가치에 속한 과목은 양쪽에 모두 셉니다.')}</div>`;
}

/* ---------- 눌러서 배정 ---------- */
// 비교과 활동: 더하기, 이름 바꾸기, 지우기, 배정
function drawActivities() {
    const names = getActivityNames(), canEdit = isEditor && !isTouchLayout(), assigned = Object.fromEntries(VALUE_KEYS.map(k => [k, getAssignedActivities(k)]));
    const rows = names.map(name => {
        const text = escapeHtml(name), id = ACTIVITY + text;
        return `<div class="value-assign-row activity${graphState.node === ACTIVITY + name ? ' selected' : ''}">
            ${canEdit ? `<span class="activity-name"><input type="text" value="${text}" data-activity="${text}" data-focus="r|${text}" aria-label="비교과 이름" title="눌러서 이름을 고칩니다"><button type="button" data-remove-activity="${text}" title="이 비교과를 지웁니다">지우기</button></span>`
                : `<button type="button" class="value-assign-name" data-course="${id}">${text}</button>`}
            ${VALUE_KEYS.map(k => `<button type="button" class="value-dot" data-assign="${id}" data-value="${k}" data-focus="a|${id}|${k}" aria-pressed="${assigned[k].includes(name)}" aria-label="${text}, ${valueName(k)}" style="--value:${valueColor(k)}" ${canEdit ? '' : 'disabled'}><i></i></button>`).join('')}
        </div>`;
    }).join('');
    return `<section class="value-assign-group activities">
        <div class="value-assign-row head"><b>비교과 <span>${names.filter(n => VALUE_KEYS.some(k => assigned[k].includes(n))).length}/${names.length}</span></b>${VALUE_KEYS.map(k => `<span title="${valueName(k)}" style="color:${valueColor(k)}">${VALUE_STYLE[k].short}</span>`).join('')}</div>
        ${rows || '<p class="value-note">아직 비교과가 없습니다.</p>'}
        ${canEdit ? '<form class="activity-add"><input type="text" data-focus="new-activity" placeholder="새 비교과 이름" aria-label="새 비교과 이름"><button type="submit">추가</button></form>' : ''}
    </section>`;
}

function drawActivityManager() {
    const guide = isEditor && !isTouchLayout() ? '이름을 눌러 고치고, 동그라미를 눌러 공통가치에 배정합니다.' : isTouchLayout() ? '고치기는 컴퓨터에서 할 수 있습니다.' : "고치려면 '편집 시작'을 누르세요.";
    return `<div class="value-detail"><p>${guide}</p></div><div class="value-assign">${drawActivities()}</div>`;
}

// 목록을 바꾼다. change는 지금 목록을 받아 새 목록을 돌려준다
function changeActivities(change) {
    if (!requireEditor()) return;
    const names = getActivityNames();
    setActivityNames(names, change(names));
    renderCommonValuesTable();
    recordUndo();
}

function addActivity(text) {
    const name = text.trim();
    if (!name) return;
    if (getActivityNames().includes(name)) return showToast(`'${name}'은(는) 이미 있습니다.`);
    changeActivities(names => [...names, name]);
}

function renameActivity(input) {
    const from = input.dataset.activity, to = input.value.trim();
    if (to === from) return;
    if (!to || getActivityNames().includes(to)) {
        input.value = from;
        return showToast(to ? `'${to}'은(는) 이미 있습니다.` : "이름을 비울 수 없습니다. 없애려면 '지우기'를 누르세요.");
    }
    if (graphState.node === ACTIVITY + from) graphState.node = ACTIVITY + to;
    changeActivities(names => names.map(name => name === from ? to : name));
}

function removeActivity(target) {
    if (graphState.node === ACTIVITY + target) graphState.node = null;
    changeActivities(names => names.filter(name => name !== target));
    showToast(`'${target}'을(를) 지웠습니다. 되돌리기(Ctrl+Z)로 살릴 수 있습니다.`);
}

function drawValueAssign(allItems, width) {
    const items = allItems.filter(i => !isActivity(i)); // 비교과는 따로 그린다
    const narrow = width < 700;
    const fields = getValueFields(items);
    if (valueView.field !== '비교과' && !fields.includes(valueView.field)) valueView.field = fields[0];
    const done = list => list.filter(i => i.values.length).length;
    const canEdit = isEditor && !isTouchLayout();
    const block = field => {
        const list = items.filter(i => i.field === field).sort((a, b) => a.term.localeCompare(b.term) || a.course.courseName.localeCompare(b.course.courseName, 'ko'));
        const fixed = !canEdit || field === '미분류';
        return `<section class="value-assign-group">
            <div class="value-assign-row head"><b>${escapeHtml(field)} <span>${done(list)}/${list.length}</span></b>${VALUE_KEYS.map(k => `<span title="${valueName(k)}" style="color:${valueColor(k)}">${VALUE_STYLE[k].short}</span>`).join('')}</div>
            ${field === '미분류' ? '<p class="value-note">과목분류를 정하면 배정할 수 있습니다.</p>' : ''}
            ${list.map(i => `<div class="value-assign-row${graphState.node === i.course.id ? ' selected' : ''}">
                <button type="button" class="value-assign-name" data-course="${escapeHtml(i.course.id)}" data-focus="n|${escapeHtml(i.course.id)}" aria-pressed="${graphState.node === i.course.id}">${escapeHtml(i.course.courseName)}<small>${escapeHtml(i.course.yearSemester)} · ${i.course.credits}학점 · ${escapeHtml(i.course.isRequired)}</small></button>
                ${VALUE_KEYS.map(k => `<button type="button" class="value-dot" data-assign="${escapeHtml(i.course.id)}" data-value="${k}" data-focus="a|${escapeHtml(i.course.id)}|${k}" aria-pressed="${i.values.includes(k)}" aria-label="${escapeHtml(i.course.courseName)}, ${valueName(k)}" style="--value:${valueColor(k)}" ${fixed ? 'disabled' : ''}><i></i></button>`).join('')}
            </div>`).join('')}
        </section>`;
    };
    const guide = canEdit ? '동그라미를 누르면 배정되고 다시 누르면 빠집니다.' : isTouchLayout() ? '배정은 컴퓨터에서 할 수 있습니다.' : "배정하려면 '편집 시작'을 누르세요.";
    return `<div class="value-detail"><p aria-live="polite">배정한 과목 ${done(items)} / ${items.length}. ${guide}</p></div>
        ${narrow ? `<div class="value-chips value-field-tabs">${fields.map(f => `<button type="button" class="value-chip" data-field="${escapeHtml(f)}" data-focus="f|${escapeHtml(f)}" aria-pressed="${f === valueView.field}" style="--value:#2563b8">${escapeHtml(f)} ${done(items.filter(i => i.field === f))}/${items.filter(i => i.field === f).length}</button>`).join('')}<button type="button" class="value-chip" data-field="비교과" data-focus="f|비교과" aria-pressed="${valueView.field === '비교과'}" style="--value:#2563b8">비교과 ${getActivityNames().length}</button></div>${valueView.field === '비교과' ? drawActivities() : block(valueView.field)}`
            : `<div class="value-assign">${fields.map(block).join('')}${drawActivities()}</div>`}`;
}

function toggleCourseValue(courseId, key) {
    if (!requireEditor()) return;
    if (courseId.startsWith(ACTIVITY)) {
        toggleActivityValue(courseId.replace(ACTIVITY, ''), key);
        return renderCommonValuesTable();
    }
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
    const removed = event.target.closest('[data-remove-activity]');
    if (removed) return removeActivity(removed.dataset.removeActivity);
    const target = event.target.closest('[data-assign], [data-field], [data-course], [data-pick], [data-region-title]');
    if (!target) return;
    const { assign, value, field, course, pick, regionTitle } = target.dataset;
    if (assign) return toggleCourseValue(assign, value);
    if (regionTitle) return selectValue(regionTitle);
    if (field) valueView.field = field;
    else if (course) graphState.node = graphState.node === course ? null : course;
    else {
        valueView.pick = valueView.pick === pick ? null : pick;
        graphState.node = null;
    }
    drawValueView();
}

document.addEventListener('keydown', event => {
    const ribbon = event.target.closest?.('#valueViewBox svg [role=button]');
    if (!ribbon || (event.key !== 'Enter' && event.key !== ' ')) return;
    event.preventDefault();
    ribbon.dispatchEvent(new MouseEvent('click', { bubbles: true }));
});
