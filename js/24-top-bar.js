/* 윗줄 정리 (컴퓨터): 첫 줄은 탭·버전·저장, 둘째 줄은 그 탭의 필터나 범례와 도구.
   원래 단추는 그대로 두고 감추며, 새 단추와 메뉴가 원래 단추를 대신 누른다. 휴대폰 화면은 바꾸지 않는다. */
const topIcon = d => `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${d}"/></svg>`;
const TOP_VIEW = { matrix: ['#viewModeToggleMatrix', '#fullscreen-text'], curriculum: ['#viewModeToggleCurriculum', '#curriculum-fullscreen-text', '.toggle-switch-curriculum', '#colorModeTextCurriculum'], commonValues: ['#viewModeToggleCommonValues', '#commonValues-fullscreen-text', '.toggle-switch', '#colorModeText'] };
const topTab = () => document.querySelector('.content.active')?.id;
const pressOld = s => document.querySelector(s)?.click();

const TOP_MENUS = {
    version: () => [
        { icon: 'M4 6h16M4 12h16M4 18h10', name: '버전 고르기·관리', note: '다른 버전 열기, 비교, 이름 바꾸기', run: showVersionManager },
        { icon: 'M5 4h11l3 3v13H5zM9 13h6M12 10v6', name: '새 버전으로 저장', note: '지금 버전은 두고 따로 남기기', run: saveVersion, off: !isEditor && '편집 중에' }],
    report: () => [
        { icon: 'M6 3h9l4 4v14H6zM9 12h7M9 16h7', name: '보고서', note: 'PDF·이미지, A3 가로', run: openPlanReport },
        { icon: 'M4 5h16v14H4zM4 10h16M10 5v14', name: '엑셀', note: '표를 엑셀 파일로 받기', run: exportPlanExcel }]
};

// 둘째 줄의 보기 단추. on이 있으면 켜고 끄는 단추다
function getViewButtons() {
    const t = topTab(), v = TOP_VIEW[t], edit = EDIT_TABS[t] || (t === 'courses' && { on: () => isEditMode, toggle: toggleEditModeCourses }), items = [];
    if (v) {
        if (v[2]) items.push({ name: `색상: ${document.querySelector(v[3]).textContent.trim()}`, note: '누르면 색상 기준을 분야와 구분 사이에서 바꿉니다', run: () => pressOld(v[2]) });
        items.push({ name: '변경 표시', note: '추가·수정·삭제한 과목을 색으로 표시합니다', on: /끄기/.test(document.querySelector(v[0]).textContent), run: () => pressOld(v[0]) });
    }
    if (edit && isEditor) items.push({ name: '표 수정', note: '마우스로 표를 바로 고칩니다', on: edit.on(), run: () => (EDIT_TABS[t] ? pressOld('#' + edit.button) : edit.toggle()) });
    if (v) items.push({ name: '전체 화면', note: 'Esc로 돌아옵니다', run: () => document.querySelector(v[1]).closest('button').click() });
    return items;
}
function drawViewButtons() {
    const box = document.querySelector('.top-view');
    box.replaceChildren(...getViewButtons().map(i => {
        const b = Object.assign(document.createElement('button'), { type: 'button', textContent: i.name, title: i.note, onclick: i.run });
        if (i.on !== undefined) b.setAttribute('aria-pressed', i.on);
        return b;
    }));
}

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
function closeTopMenu() { document.getElementById('topMenu')?.remove(); document.querySelectorAll('.top-bar [aria-expanded=true]').forEach(b => b.setAttribute('aria-expanded', false)); topOpen = null; }
function placeUnder(box, button) { const r = button.getBoundingClientRect(); box.style.top = `${r.bottom + 6}px`; box.style.left = `${Math.max(8, Math.min(r.left, innerWidth - box.offsetWidth - 8))}px`; }
function openTopMenu(name, button) {
    const again = topOpen === name; closeTopMenu(); if (again) return;
    topOpen = name; button.setAttribute('aria-expanded', true);
    const menu = document.body.appendChild(Object.assign(document.createElement('div'), { id: 'topMenu', className: 'top-pop' })), items = TOP_MENUS[name]();
    menu.innerHTML = items.map((i, k) => `<button type="button" data-k="${k}" ${i.off ? 'disabled' : ''} ${i.on === undefined ? '' : `aria-pressed="${i.on}"`}>${topIcon(i.icon)}<span><b>${i.name}</b><small>${i.off ? `${i.off} 쓸 수 있음` : i.note}</small></span>${i.on === undefined ? '' : `<em>${i.on ? '켜짐' : '꺼짐'}</em>`}</button>`).join('');
    menu.onclick = e => { const b = e.target.closest('[data-k]'); if (b) { closeTopMenu(); items[b.dataset.k].run(e); syncTopBar(); } };
    placeUnder(menu, button);
}

function syncTopBar() {
    const t = topTab(), show = (s, on) => { const e = document.querySelector(`.top-bar ${s}`); if (e) e.hidden = !on; };
    document.querySelectorAll('#topFilters > [data-tab]').forEach(e => { e.hidden = e.dataset.tab !== t; });
    show('.second', t !== 'drafts');
    show('[data-menu=report]', t === 'analysis'); show('[data-act=export]', !!TOP_VIEW[t]);
    show('[data-act=add]', isEditor && ['courses', 'curriculum'].includes(t)); drawViewButtons();
    showPlainFont();
    show('.undo-buttons', isEditor);
    document.querySelector('.top-bar .btn-save').title = isEditor ? '지금 보고 있는 버전에 덮어씁니다 (Ctrl+S)' : '편집을 시작하면 저장할 수 있습니다';
    document.querySelector('.top-history').setAttribute('aria-pressed', getComputedStyle(document.getElementById('changeHistoryPanel')).display !== 'none');
    document.getElementById('editLockButton').textContent = isEditor ? '편집 끝' : '편집 시작';
}

window.addEventListener('DOMContentLoaded', () => {
    if (!matchMedia('(min-width: 1024px) and (hover: hover) and (pointer: fine)').matches) return;
    document.body.classList.add('top-on');
    const $ = s => document.querySelector(s), bar = document.createElement('div'); bar.className = 'top-bar';
    const tools = `<button type="button" data-act="add" class="btn btn-add">+ 과목</button>
        <span class="top-view"></span><button type="button" data-act="export">내보내기</button><button type="button" data-menu="report" aria-expanded="false">내보내기</button>`;
    bar.innerHTML = `<div class="top-line"><div class="top-tabs"></div><div class="top-space"></div><div class="top-version"></div><div class="top-save"></div></div>
        <div class="top-line second"><div class="top-host"></div><div class="top-space"></div><div class="top-tools">${tools}</div></div>`;
    $('.container').prepend(bar);
    bar.querySelector('.top-tabs').append($('.tabs'));
    // 글자 크기와 한 화면 맞춤은 문서 프로그램처럼 오른쪽 아래에 둔다
    const corner = document.body.appendChild(Object.assign(document.createElement('div'), { className: 'corner-tools' }));
    corner.append($('.fit-font'), $('#fitToggle'));
    const version = bar.querySelector('.top-version'); version.append($('.version-info-line'));
    const name = $('.current-version-display'); name.onclick = null; name.removeAttribute('onclick'); name.dataset.menu = 'version'; name.title = '버전 고르기, 새 버전으로 저장';
    bar.querySelector('.top-save').append(Object.assign(document.createElement('button'), { type: 'button', className: 'btn top-history', textContent: '변경 이력', title: '무엇이 바뀌었는지 목록으로 봅니다', onclick: toggleChangeHistoryPanel }), $('.undo-buttons'), $('.btn-save'), $('#editLockButton'));
    $('.header-section').hidden = true;
    const filters = document.createElement('div'); filters.id = 'topFilters';
    const add = (tab, el) => { const d = document.createElement('div'); d.dataset.tab = tab; d.append(el); filters.append(d); };
    add('courses', $('#courses > .filters')); add('matrix', $('.matrix-filters'));
    add('curriculum', $('#colorLegendCurriculum')); add('commonValues', $('#colorLegendCommonValues'));
    bar.querySelector('.top-host').append(filters);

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
    window.addEventListener('resize', syncTopBar);
    const before = showTab; showTab = function(...a) { before.apply(this, a); closeTopMenu(); syncTopBar(); scheduleFit(); };
    const lock = setEditor; setEditor = function(on) { lock(on); syncTopBar(); };
    syncTopBar();
});
