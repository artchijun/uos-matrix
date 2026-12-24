/* 윗줄 정리 (컴퓨터): 탭, 도구, 버전, 저장을 한 줄에 모은다.
   원래 단추는 그대로 두고 감추며, 새 단추와 메뉴가 원래 단추를 대신 누른다. 휴대폰 화면은 바꾸지 않는다. */
const TOP_ROWS = new URLSearchParams(location.search).get('top') === '2' ? 2 : 1;
const topIcon = d => `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${d}"/></svg>`;
const TOP_VIEW = { matrix: ['#viewModeToggleMatrix', '#fullscreen-text'], curriculum: ['#viewModeToggleCurriculum', '#curriculum-fullscreen-text', '.toggle-switch-curriculum', '#colorModeTextCurriculum'], commonValues: ['#viewModeToggleCommonValues', '#commonValues-fullscreen-text', '.toggle-switch', '#colorModeText'] };
const topTab = () => document.querySelector('.content.active')?.id;
const pressOld = s => document.querySelector(s)?.click();

const TOP_MENUS = {
    version: () => [
        { icon: 'M4 6h16M4 12h16M4 18h10', name: '버전 고르기·관리', note: '다른 버전 열기, 비교, 이름 바꾸기', run: () => showVersionManager({ ctrlKey: true, preventDefault() {}, stopPropagation() {} }) },
        { icon: 'M12 7v5l3 2M12 3a9 9 0 1 0 .01 0', name: '변경 이력', note: '무엇이 바뀌었는지 목록으로', run: toggleChangeHistoryPanel },
        { icon: 'M5 4h11l3 3v13H5zM9 13h6M12 10v6', name: '새 버전으로 저장', note: '지금 버전은 두고 따로 남기기', run: saveVersion, off: !isEditor && '편집 중에' }],
    view: () => {
        const t = topTab(), v = TOP_VIEW[t], edit = EDIT_TABS[t] || (t === 'courses' && { on: () => isEditMode, toggle: toggleEditModeCourses }), items = [];
        if (v) {
            items.push({ icon: 'M4 20h4L19 9l-4-4L4 16zM13 7l4 4', name: '변경 표시', note: '추가·수정·삭제한 과목 표시', on: /끄기/.test(document.querySelector(v[0]).textContent), run: () => pressOld(v[0]) });
            if (v[2]) items.push({ icon: 'M12 3a9 9 0 1 0 0 18c2 0 1-3 2-4s5 0 5-5a9 9 0 0 0-7-9M8 10h.01M12 8h.01M16 11h.01', name: `색상 기준: ${document.querySelector(v[3]).textContent.trim()}`, note: '누르면 분야와 구분을 바꿈', run: () => pressOld(v[2]) });
            items.push({ icon: 'M3 5h18v12H3zM8 21h8', name: '전체 화면', note: 'Esc로 돌아오기', run: () => document.querySelector(v[1]).closest('button').click() });
        }
        if (edit) items.push({ icon: 'M4 20h4L19 9l-4-4L4 16z', name: '표 수정', note: '마우스로 표를 바로 고치기', on: edit.on(), off: !isEditor && '편집 중에', run: () => (EDIT_TABS[t] ? pressOld('#' + edit.button) : edit.toggle()) });
        return items;
    },
    report: () => [
        { icon: 'M6 3h9l4 4v14H6zM9 12h7M9 16h7', name: '보고서', note: 'PDF·이미지, A3 가로', run: openPlanReport },
        { icon: 'M4 5h16v14H4zM4 10h16M10 5v14', name: '엑셀', note: '표를 엑셀 파일로 받기', run: exportPlanExcel }]
};

// 맞춤을 껐을 때도 같은 단추로 탭의 글자 크기를 바꾼다
const PLAIN_FONT = { matrix: '#font-size-display', curriculum: '#curriculum-font-size-display', commonValues: '#commonValues-font-size-display' };
let coursesFont = 12;
function showPlainFont() {
    const t = topTab(), usable = !!PLAIN_FONT[t] || t === 'courses';
    document.body.classList.toggle('no-font', !isFitActive() && !usable);
    if (isFitActive() || !usable) return;
    if (t === 'matrix') updateFontSize(); // 처음에는 크기가 아직 표에 적용되지 않았다
    document.documentElement.style.setProperty('--courses-font', `${coursesFont}px`);
    const v = document.getElementById('fitFontValue'); v.textContent = t === 'courses' ? `${coursesFont}px` : document.querySelector(PLAIN_FONT[t]).textContent; v.classList.remove('manual'); v.title = '글자 크기';
    document.getElementById('fitFontDown').disabled = document.getElementById('fitFontUp').disabled = false;
}
const stepFittedFont = stepFitFont;
stepFitFont = function(step) {
    if (isFitActive() || !document.body.classList.contains('top-on')) return stepFittedFont(step);
    const t = topTab();
    if (t === 'courses') coursesFont = step ? Math.min(22, Math.max(8, coursesFont + step)) : 12;
    else if (step) document.querySelectorAll(`#${t} .font-size-controls button`)[step > 0 ? 1 : 0].click();
    showPlainFont();
};

let topOpen = null;
function closeTopMenu() { document.getElementById('topMenu')?.remove(); document.getElementById('topFilters')?.classList.remove('open'); document.querySelectorAll('.top-bar [aria-expanded=true]').forEach(b => b.setAttribute('aria-expanded', false)); topOpen = null; }
function placeUnder(box, button) { const r = button.getBoundingClientRect(); box.style.top = `${r.bottom + 6}px`; box.style.left = `${Math.max(8, Math.min(r.left, innerWidth - box.offsetWidth - 8))}px`; }
function openTopMenu(name, button) {
    const again = topOpen === name; closeTopMenu(); if (again) return;
    topOpen = name; button.setAttribute('aria-expanded', true);
    if (name === 'filter') { const box = document.getElementById('topFilters'); box.classList.add('open'); return placeUnder(box, button); }
    const menu = document.body.appendChild(Object.assign(document.createElement('div'), { id: 'topMenu', className: 'top-pop' })), items = TOP_MENUS[name]();
    menu.innerHTML = items.map((i, k) => `<button type="button" data-k="${k}" ${i.off ? 'disabled' : ''} ${i.on === undefined ? '' : `aria-pressed="${i.on}"`}>${topIcon(i.icon)}<span><b>${i.name}</b><small>${i.off ? `${i.off} 쓸 수 있음` : i.note}</small></span>${i.on === undefined ? '' : `<em>${i.on ? '켜짐' : '꺼짐'}</em>`}</button>`).join('');
    menu.onclick = e => { const b = e.target.closest('[data-k]'); if (b) { closeTopMenu(); items[b.dataset.k].run(); syncTopBar(); } };
    placeUnder(menu, button);
}

function syncTopBar() {
    const t = topTab(), show = (s, on) => { const e = document.querySelector(`.top-bar ${s}`); if (e) e.hidden = !on; };
    document.querySelectorAll('#topFilters > [data-tab]').forEach(e => { e.hidden = e.dataset.tab !== t; });
    const box = document.getElementById('topFilters'), host = box.querySelector(`[data-tab="${t}"]`);
    box.classList.toggle('none', !host);
    show('[data-menu=filter]', TOP_ROWS === 1 && host); show('[data-menu=report]', t === 'analysis'); show('[data-act=export]', !!TOP_VIEW[t]);
    show('[data-act=add]', isEditor && ['courses', 'curriculum'].includes(t)); show('[data-menu=view]', !!TOP_VIEW[t] || t === 'courses');
    showPlainFont();
    show('.btn-save', isEditor); show('.undo-buttons', isEditor);
    document.getElementById('editLockButton').textContent = isEditor ? '편집 끝' : '편집 시작';
    // 켜진 필터 수
    const boxes = host ? [...host.querySelectorAll('input[type=checkbox]')] : [], n = boxes.filter(b => b.checked !== b.defaultChecked).length + (host?.querySelector('input[type=text], input[type=search]')?.value ? 1 : 0);
    const mark = document.querySelector('.top-bar [data-menu=filter] i'); if (mark) { mark.textContent = n || ''; mark.hidden = !n; }
}

window.addEventListener('DOMContentLoaded', () => {
    if (!matchMedia('(min-width: 1024px) and (hover: hover) and (pointer: fine)').matches) return;
    document.body.classList.add('top-on', `top-rows-${TOP_ROWS}`);
    const $ = s => document.querySelector(s), bar = document.createElement('div'); bar.className = 'top-bar';
    const tools = `<button type="button" data-act="add" class="btn btn-add">+ 과목</button><button type="button" data-menu="filter" aria-expanded="false">필터<i hidden></i></button>
        <button type="button" data-menu="view" aria-expanded="false">보기</button><button type="button" data-act="export">내보내기</button><button type="button" data-menu="report" aria-expanded="false">내보내기</button>`;
    bar.innerHTML = `<div class="top-line"><div class="top-tabs"></div><div class="top-space"></div>${TOP_ROWS === 1 ? `<div class="top-tools">${tools}</div><span class="top-sep"></span>` : ''}<div class="top-version"></div><div class="top-save"></div></div>`
        + (TOP_ROWS === 2 ? `<div class="top-line second"><div class="top-host"></div><div class="top-space"></div><div class="top-tools">${tools}</div></div>` : '');
    $('.container').prepend(bar);
    bar.querySelector('.top-tabs').append($('.tabs'));
    // 글자 크기와 한 화면 맞춤은 문서 프로그램처럼 오른쪽 아래에 둔다
    const corner = document.body.appendChild(Object.assign(document.createElement('div'), { className: 'corner-tools' }));
    corner.append($('.fit-font'), $('#fitToggle'));
    const version = bar.querySelector('.top-version'); version.append($('.version-info-line'));
    const name = $('.current-version-display'); name.onclick = null; name.removeAttribute('onclick'); name.dataset.menu = 'version'; name.title = '버전 고르기, 변경 이력, 새 버전으로 저장';
    bar.querySelector('.top-save').append($('.undo-buttons'), $('.btn-save'), $('#editLockButton'));
    $('.header-section').hidden = true;
    const filters = document.createElement('div'); filters.id = 'topFilters'; filters.className = TOP_ROWS === 1 ? 'top-pop' : '';
    const add = (tab, el) => { const d = document.createElement('div'); d.dataset.tab = tab; d.append(el); filters.append(d); };
    add('courses', $('#courses > .filters')); add('matrix', $('.matrix-filters'));
    const legends = { curriculum: $('#colorLegendCurriculum'), commonValues: $('#colorLegendCommonValues') };
    if (TOP_ROWS === 2) { Object.entries(legends).forEach(([t, l]) => add(t, l)); bar.querySelector('.top-host').append(filters); }
    else { document.body.append(filters); Object.entries(legends).forEach(([t, l]) => $(`#${t} .matrix-header-bar > h3`).after(l)); }

    document.addEventListener('click', e => {
        const b = e.target.closest('.top-bar [data-menu], .top-bar [data-act]');
        if (b?.dataset.menu) return openTopMenu(b.dataset.menu, b);
        if (b?.dataset.act === 'add') showModal();
        if (b?.dataset.act === 'export') pressOld(`#${topTab()} > .matrix-controls > .btn-secondary`);
        if (!e.target.closest('.top-pop')) closeTopMenu();
        setTimeout(syncTopBar, 0);
    });
    document.addEventListener('input', () => setTimeout(syncTopBar, 0));
    document.addEventListener('keydown', e => { if (e.key === 'Escape') closeTopMenu(); });
    const before = showTab; showTab = function(...a) { before.apply(this, a); closeTopMenu(); syncTopBar(); scheduleFit(); };
    const lock = setEditor; setEditor = function(on) { lock(on); syncTopBar(); };
    syncTopBar();
});
