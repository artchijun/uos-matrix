/* 새 보기 (임시 탭): 같은 자료를 보는 세 가지 시안
   입면도(학기별 학점 쌓기), 과목 색인(찾기), 기준 직조(기준 × 학기).
   보기만 하고 자료는 바꾸지 않는다. 고치는 일은 기존 과목 수정 창에 맡긴다.
   탭을 없애려면 이 파일, index.html의 #drafts와 탭 단추, style.css의 "새 보기" 구역을 지우면 된다. */

const DRAFT_VIEWS = { tower: '입면도', index: '과목 색인', weave: '기준 직조' };
const DRAFT_COLORS = { ...generateColorLegend().subjectTypeColors, 미분류: '#f6f6f6' };
const DRAFT_STRONG = { 0: '#3b78c2', 1: '#c2577a', 2: '#c98a2b', 3: '#4c9a5b' }; // 기준 네 묶음
const draft = { view: 'tower', id: null, criterion: 0, query: '' };
try { draft.view = DRAFT_VIEWS[localStorage.getItem('draftView')] ? localStorage.getItem('draftView') : 'tower'; } catch (e) { /* 처음 보기 */ }

const draftMarks = c => (matrixData[c.id] || []).map((v, i) => [i, Number(v)]).filter(([, v]) => v > 0);
const draftField = c => (c.category === '교양' ? '교양' : c.subjectType || '미분류');
const draftGroup = i => (i < 4 ? 0 : i < 11 ? 1 : i < 16 ? 2 : 3);
const draftAttrs = c => `data-draft="${escapeHtml(c.id)}" data-field="${escapeHtml(c.subjectType || '')}" data-category="${escapeHtml(c.category || '')}" aria-pressed="${c.id === draft.id}"`;
const byTerm = (a, b) => String(a.yearSemester).localeCompare(String(b.yearSemester));
const sumDraft = list => list.reduce((n, c) => n + (Number(c.credits) || 0), 0);

/* ---------- 입면도 ---------- */
function drawTowers(room) {
    const terms = PLAN_TERMS.map(term => ({ term, list: courses.filter(c => c.yearSemester === term && !(c.category === '교양' && Number(c.credits) > 9)) }));
    const rest = courses.filter(c => !terms.some(t => t.list.includes(c)));
    const limit = getTermCreditLimit() || 22, top = Math.max(limit + 1, ...terms.map(t => sumDraft(t.list)));
    const unit = Math.max(17, Math.floor((room - 112) / top));
    const order = ['교양', '실무', '기술', '건축적사고', '설계'];
    const block = (c, size) => `<button type="button" class="draft-item${c.isRequired === '필수' ? '' : ' elective'}${Number(c.credits) < 2 ? ' one' : Number(c.credits) < 3 ? ' two' : ''}" ${draftAttrs(c)} title="${escapeHtml(`${c.courseName}, ${c.credits}학점 ${c.isRequired || ''}`)}" style="${size};background:${DRAFT_COLORS[c.subjectType] || '#f6f6f6'}"><span>${escapeHtml(c.courseName)}</span><i>${escapeHtml(c.credits)}</i></button>`;
    return `<div class="tower-scroll"><div class="towers" style="height:${unit * top}px">
        <div class="tower-limit" style="bottom:${unit * limit}px"><span>한 학기 최대 ${limit}학점</span></div>
        ${terms.map(t => `<div>${[...t.list].sort((a, b) => (a.isRequired === '필수') - (b.isRequired === '필수') || order.indexOf(a.category) - order.indexOf(b.category)).map(c => block(c, `height:${unit * (Number(c.credits) || 1)}px`)).join('')}</div>`).join('')}</div>
        <div class="tower-feet">${terms.map(t => { const n = sumDraft(t.list); return `<div class="${n > limit ? 'over' : ''}"><b>${t.term}</b>${n}학점${n > limit ? `, ${n - limit} 초과` : ''}</div>`; }).join('')}</div>
        ${rest.length ? `<div class="tower-rest"><b>학기 밖</b>${rest.map(c => block({ ...c, courseName: `${c.courseName}${/계절/.test(c.yearSemester) ? ` (${c.yearSemester})` : ''}` }, `flex:${Math.min(8, Number(c.credits) || 1)} 1 130px`)).join('')}</div>` : ''}</div>`;
}

/* ---------- 과목 색인 ---------- */
function draftHit(c) {
    const marks = draftMarks(c), values = getValueCourses().find(i => i.course.id === c.id)?.values || [];
    const text = [c.courseName, c.category, c.subjectType, c.yearSemester, `${String(c.yearSemester)[0]}학년`, c.isRequired, `${c.credits}학점`, c.courseNumber, c.professor,
        ...marks.map(([i]) => `${CRITERIA_NAMES[i]} ${i + 1}번`), marks.length ? '' : '기준없음', ...values.map(k => VALUE_STYLE[k].name)].join(' ');
    return draft.query.trim().split(/\s+/).every(w => text.includes(w));
}
function drawIndexList() {
    const groups = groupCourses(courses, draftField), names = [...Object.keys(DRAFT_COLORS).filter(n => n !== '미분류'), '교양', '미분류'].filter(n => groups.has(n));
    const hits = new Set(courses.filter(draftHit)), searching = !!draft.query.trim();
    return `<p class="index-count">${searching ? `${hits.size}과목 찾음` : `전체 ${courses.length}과목`}</p><div class="index-list">${names.map(name => `<section><h4><i style="background:${DRAFT_COLORS[name] || '#e9ecef'}"></i>${escapeHtml(name)}</h4>
        ${groups.get(name).sort(byTerm).map(c => `<button type="button" class="draft-item ${searching ? (hits.has(c) ? 'hit' : 'miss') : ''}" ${draftAttrs(c)}><span>${escapeHtml(c.courseName)}</span><i>${escapeHtml(c.yearSemester || '')}</i></button>`).join('')}</section>`).join('')}</div>`;
}
const drawIndex = () => `<div class="index-find"><input id="draftQuery" type="search" value="${escapeHtml(draft.query)}" placeholder="과목, 학년, 분야, 기준으로 찾기" aria-label="과목 찾기" autocomplete="off">
    ${['3학년 필수', '디지털', '구조', '필수 기준없음'].map(q => `<button type="button" data-query="${q}">${q}</button>`).join('')}</div><div id="draftIndex">${drawIndexList()}</div>`;

/* ---------- 기준 직조 ---------- */
function drawWeave(room) {
    const marked = courses.filter(c => draftMarks(c).length);
    const terms = [...new Set([...PLAN_TERMS, ...marked.map(c => c.yearSemester)])].sort(), row = Math.max(34, Math.floor((room - 178) / terms.length));
    const y = term => (terms.indexOf(term) + 0.5) * row, chosen = courses.find(c => c.id === draft.id), own = chosen ? draftMarks(chosen).map(([i]) => i) : [];
    const columns = getCriteriaCoverage(courses, matrixData).map((k, i) => {
        const list = marked.filter(c => matrixData[c.id][i] > 0), at = list.map(c => y(c.yearSemester)), color = DRAFT_STRONG[draftGroup(i)], width = 2 + Math.min(list.length, 8);
        const note = { empty: '담당 없음', half: '◐만', elective: '선택만' }[k.status] || '';
        return { head: `<button type="button" data-criterion="${i}" aria-pressed="${draft.criterion === i}"><b style="color:${color}">${i + 1}</b><span>${escapeHtml(CRITERIA_NAMES[i])}</span></button>`,
            lane: `<div class="${draft.criterion === i ? 'on' : ''}">${at.length ? `<i style="top:${Math.min(...at)}px;height:${Math.max(...at) - Math.min(...at)}px;width:${width}px;margin-left:${-width / 2}px;background:${color}"></i>` : ''}
                ${terms.map(t => `<p style="height:${row}px">${list.filter(c => c.yearSemester === t).map(c => `<button type="button" class="draft-item knot${c.isRequired === '필수' ? '' : ' elective'}${matrixData[c.id][i] < 1 ? ' half' : ''}" ${draftAttrs(c)} data-at="${i}" style="--c:${color}" title="${escapeHtml(`${c.courseName}, ${c.yearSemester} ${c.isRequired || ''}${matrixData[c.id][i] < 1 ? ', 보조' : ''}`)}" aria-label="${escapeHtml(c.courseName)}"></button>`).join('')}</p>`).join('')}</div>`,
            foot: `<div><b>${list.length}</b><em>${note}</em></div>` };
    });
    return `<div class="weave-scroll"><div class="weave"><div class="weave-head"><span></span>${columns.map(c => c.head).join('')}</div>
        <div class="weave-body"><div class="weave-terms">${terms.map(t => `<b style="height:${row}px">${escapeHtml(t)}</b>`).join('')}</div>
        <div class="weave-lanes" style="background-size:100% ${row}px">${own.length > 1 ? `<u style="top:${y(chosen.yearSemester)}px;left:${(Math.min(...own) + 0.5) / 18 * 100}%;right:${100 - (Math.max(...own) + 0.5) / 18 * 100}%"></u>` : ''}${columns.map(c => c.lane).join('')}</div></div>
        <div class="weave-foot"><span>과목 수</span>${columns.map(c => c.foot).join('')}</div></div></div>
        <p class="weave-key"><span class="knot" style="--c:#5b6577"></span>필수 <span class="knot elective" style="--c:#5b6577"></span>선택 <span class="knot half" style="--c:#5b6577"></span>보조로 담당 <i class="key-line"></i>세로선: 한 기준을 처음 다루는 학기부터 마지막 학기까지. 굵을수록 과목이 많음 <i class="key-line across"></i>가로선: 누른 과목 하나가 함께 담당하는 기준</p>`;
}

/* ---------- 오른쪽 설명 ---------- */
function drawDraftDetail() {
    const c = courses.find(i => i.id === draft.id), i = draft.criterion;
    const criterion = draft.view !== 'weave' ? '' : `<h3>${i + 1}. ${escapeHtml(CRITERIA_NAMES[i])}</h3><ul class="draft-list">${courses.filter(k => matrixData[k.id]?.[i] > 0).sort(byTerm).map(k => `<li><button type="button" ${draftAttrs(k)}>${matrixData[k.id][i] < 1 ? '◐' : '●'} ${escapeHtml(k.courseName)}<i>${escapeHtml(k.yearSemester)} ${escapeHtml(k.isRequired || '')}</i></button></li>`).join('') || '<li>담당하는 과목이 없습니다.</li>'}</ul>`;
    if (!c) return criterion || '<p class="draft-empty">과목을 누르면 내용이 여기에 나옵니다.</p>';
    const marks = draftMarks(c), values = getValueCourses().find(k => k.course.id === c.id)?.values || [];
    const rows = [['학기', c.yearSemester], ['학점', `${c.credits}학점 ${c.isRequired || ''}`], ['구분', c.category], ['과목분류', c.subjectType], ['과목번호', c.courseNumber], ['담당교수', c.professor]].filter(([, v]) => v);
    return `${criterion}<h3>${escapeHtml(c.courseName)}</h3><dl>${rows.map(([k, v]) => `<dt>${k}</dt><dd>${escapeHtml(v)}</dd>`).join('')}</dl>
        <h4>수행평가 기준</h4><ul>${marks.map(([k, v]) => `<li>${v < 1 ? '◐' : '●'} ${k + 1}. ${escapeHtml(CRITERIA_NAMES[k])}</li>`).join('') || '<li>표시한 기준이 없습니다.</li>'}</ul>
        <h4>공통가치</h4><ul>${values.map(k => `<li>${escapeHtml(VALUE_STYLE[k].name)}</li>`).join('') || '<li>아직 배정하지 않았습니다.</li>'}</ul>
        <button type="button" class="btn btn-secondary" data-edit>과목 수정</button>`;
}

function drawDraft() {
    const tab = document.getElementById('drafts');
    if (!tab.classList.contains('active')) return;
    const body = tab.querySelector('.draft-body'), main = tab.querySelector('.draft-main');
    const room = Math.max(560, innerHeight - (body.getBoundingClientRect().top + scrollY) - 40);
    body.style.setProperty('--draft-room', `${room}px`);
    tab.querySelectorAll('[data-draft-view]').forEach(b => b.setAttribute('aria-pressed', b.dataset.draftView === draft.view));
    main.className = `draft-main draft-${draft.view}`;
    const scroll = main.firstElementChild?.scrollLeft || 0;
    main.innerHTML = { tower: drawTowers, index: drawIndex, weave: drawWeave }[draft.view](room - 28);
    if (main.firstElementChild) main.firstElementChild.scrollLeft = scroll;
    tab.querySelector('.draft-detail').innerHTML = drawDraftDetail();
    updateColorLegendDrafts();
}

function updateColorLegendDrafts() {
    const legend = document.getElementById('colorLegendDrafts');
    if (!legend.children.length) legend.innerHTML = Object.entries(DRAFT_COLORS).filter(([k]) => !['비교과', '미분류'].includes(k)).map(([k, color]) => `<div class="color-legend-item" data-key="${k}" role="button" tabindex="0"><div class="color-legend-box" style="background:${color}"></div><span class="color-legend-label">${k}</span></div>`).join('');
    applyLegendFocus();
}

window.addEventListener('DOMContentLoaded', () => {
    const tab = document.getElementById('drafts');
    tab.querySelector('.draft-switch').innerHTML = Object.entries(DRAFT_VIEWS).map(([id, name]) => `<button type="button" data-draft-view="${id}">${name}</button>`).join('');
    tab.addEventListener('click', e => {
        const at = s => e.target.closest(s), view = at('[data-draft-view]'), item = at('[data-draft]'), criterion = at('[data-criterion]'), query = at('[data-query]');
        if (view) {
            draft.view = view.dataset.draftView;
            try { localStorage.setItem('draftView', draft.view); } catch (err) { /* 이번에만 */ }
        } else if (item) {
            draft.id = item.dataset.draft;
            if (item.dataset.at) draft.criterion = Number(item.dataset.at);
        } else if (criterion) draft.criterion = Number(criterion.dataset.criterion);
        else if (query) draft.query = draft.query === query.dataset.query ? '' : query.dataset.query;
        else if (at('[data-edit]')) return editCourseBlock(courses.find(c => c.id === draft.id));
        else return;
        drawDraft();
    });
    tab.addEventListener('input', e => {
        if (e.target.id !== 'draftQuery') return;
        draft.query = e.target.value;
        document.getElementById('draftIndex').innerHTML = drawIndexList();
    });
    new MutationObserver(drawDraft).observe(tab, { attributes: true, attributeFilter: ['class'] });
    new MutationObserver(drawDraft).observe(document.querySelector('#coursesTable tbody'), { childList: true }); // 과목을 고치거나 버전을 바꾸면 교과목 표가 다시 그려진다
    window.addEventListener('resize', drawDraft);
});
