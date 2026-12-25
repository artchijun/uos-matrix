/* 한 화면 맞춤 (컴퓨터)
   글자는 모든 탭에서 13px이 기본이고, 여백을 줄여 되도록 스크롤 없이 보이게 한다(style.css의 body.fit). 13px로 넘치면 스크롤한다.
   글자 크기 숫자를 누르면 '자동'이 되어 한 화면에 들어갈 때까지 글자도 줄인다. 표의 구성은 원래 보기와 같다:
   줄과 칸의 순서, 합친 칸, 블록을 쌓는 방향을 바꾸지 않는다.
   --fit      표의 글자 크기(px)
   --fit-pad  칸의 위아래 여백(글자 크기의 배수). 글자가 충분히 큰데 자리가 남으면 여백을 늘린다
   가장 작은 글자로도 넘치거나 사용자가 글자를 키우면 스크롤되게 둔다. */

const FIT_BASE = 13; // 모든 탭의 기본 글자
const FIT_FONT = { min: 5, max: FIT_BASE };
const FIT_MANUAL = { min: 5, max: 22 };
const FIT_PAD = { min: 0.01, max: 0.75 };
// 이수모형은 여백을 넓히는 것보다 글자를 지키는 쪽이 낫다
const FIT_ROOMY = { curriculum: { font: FIT_FONT, pad: { min: 0.01, max: 0.3 } } };
const fitScreen = matchMedia('(min-width: 1024px) and (hover: hover) and (pointer: fine)');
let fitOn = true;
let fitTimer = 0;
const fitLast = {}; // 탭마다 지난번에 찾은 값
let fitManual = {}; // 탭마다 사용자가 정한 글자 크기. 없으면 FIT_BASE, 'auto'면 한 화면에 들어가는 크기
try { fitManual = JSON.parse(localStorage.getItem('fitFont13')) || {}; } catch (e) { /* 모두 자동 */ }
try { fitOn = localStorage.getItem('fitPage') !== 'off'; } catch (e) { /* 처음 값 */ }

const isFitActive = () => fitOn && fitScreen.matches && !document.querySelector('.fullscreen-active');

// 내보내기처럼 원래 모양이 필요한 일은 맞춤을 잠깐 풀고 한다
function withoutFit(work) {
    const had = document.body.classList.contains('fit');
    document.body.classList.remove('fit');
    try { return work(); } finally { if (had) document.body.classList.add('fit'); }
}

// 글자 크기를 직접 정한다. 탭마다 따로 기억하고, 가운데를 누르면 기본 크기와 자동(한 화면에 들어가는 가장 큰 글자)을 오간다
const getFitFont = id => (fitManual[id] === 'auto' ? 0 : fitManual[id] || FIT_BASE); // 0이면 자동

function stepFitFont(step) {
    const id = document.querySelector('.content.active')?.id, now = getFitFont(id) || fitLast[id]?.font;
    if (!id || !now) return;
    if (step) fitManual[id] = Math.min(FIT_MANUAL.max, Math.max(FIT_MANUAL.min, step > 0 ? Math.floor(now + 1) : Math.ceil(now - 1)));
    else if (fitManual[id]) delete fitManual[id];
    else fitManual[id] = 'auto';
    try { localStorage.setItem('fitFont13', JSON.stringify(fitManual)); } catch (e) { /* 이번에만 */ }
    fitPage();
}

function showFitFont(id, font) {
    const manual = Number(fitManual[id]) > 0, value = document.getElementById('fitFontValue');
    value.textContent = fitManual[id] === 'auto' ? `자동 ${Math.round(font * 10) / 10}px` : `${font}px`;
    value.classList.toggle('manual', manual);
    value.title = fitManual[id] ? `누르면 기본 크기(${FIT_BASE}px)로 돌아갑니다` : '누르면 한 화면에 다 들어가도록 글자를 줄입니다';
    document.getElementById('fitFontDown').disabled = font <= FIT_MANUAL.min;
    document.getElementById('fitFontUp').disabled = font >= FIT_MANUAL.max;
}

// 문서 맨 위부터의 거리. 탭이 떠오르는 움직임(transform)에 흔들리지 않게 offsetTop으로 잰다
const topOf = el => (el ? el.offsetTop + topOf(el.offsetParent) : 0);

// 공통가치 탭의 왼쪽: 그래프를 남은 높이에 꼭 맞춘다. 그래프 밑의 단추 줄과 설명 줄 몫은 빼 둔다
function getGraphRoom(root) {
    const below = (root.querySelector('.bubble-bar')?.offsetHeight || 40) + 81;
    return Math.max(260, Math.round(innerHeight - topOf(root) - below));
}

function fitValueGraph() {
    const g = bubbleGraph;
    if (!g?.root.isConnected || (g.svg.clientHeight === getGraphRoom(g.root) && g.width === g.root.clientWidth)) return;
    fitBubbles(g, { keep: bubbleMemory.view });
}

function fitPage() {
    fitTimer = 0;
    const body = document.body, on = isFitActive();
    if (body.classList.contains('fit') !== on) body.classList.toggle('fit', on);
    const toggle = document.getElementById('fitToggle');
    if (toggle) toggle.setAttribute('aria-pressed', fitOn);
    const tab = document.querySelector('.content.active');
    if (!on && tab?.id === 'matrix') updateFontSize(); // 매트릭스는 처음 그릴 때 기본 글자 크기가 적용되지 않는다
    if (!on || !tab || tab.id === 'drafts') return; // 새 보기는 스스로 높이를 맞춘다
    body.classList.remove('fit-over');
    if (tab.id === 'commonValues') fitValueGraph();
    if (tab.id === 'matrix') centerMarks();

    // 머리 부분 아래로 남은 높이에 들어가는지 본다
    const box = tab.querySelector('.fit-box') || tab.querySelector('.table-container');
    const room = innerHeight - topOf(box) - ({ analysis: 19, commonValues: 29 }[tab.id] || 5);
    const tables = [...tab.querySelectorAll('table')].filter(t => t.offsetHeight);
    // 이수모형의 화살표 그림판은 앞서 맞춘 크기로 남아 있어 상자 높이로는 잴 수 없다. 표와 점검 상자의 끝으로 잰다
    const ends = tab.id === 'analysis' ? [...tables, ...tab.querySelectorAll('.coverage-unmarked, .check-item:last-child')] : tables;
    const fits = () => {
        if (tab.id === 'matrix') joinMatrixTables(tab);
        const top = box.getBoundingClientRect().top;
        return ends.every(e => e.getBoundingClientRect().bottom - top <= room) && tables.every(t => t.offsetWidth <= t.parentElement.clientWidth + 2);
    };
    const apply = (font, pad) => { body.style.setProperty('--fit', `${font}px`); body.style.setProperty('--fit-pad', `${pad}em`); };
    const works = (font, pad) => { apply(font, pad); return fits(); };
    const largest = (range, step, test) => {
        let low = range.min, high = range.max;
        if (test(high)) return high;
        while (high - low > step) { const mid = (low + high) / 2; if (test(mid)) low = mid; else high = mid; }
        return low;
    };
    tab.querySelectorAll('.fit-grow').forEach(t => t.classList.remove('fit-grow'));
    if (tab.id === 'curriculum') clearMoveArrows(); // 앞서 그린 그림판이 높이를 떠받치지 않게
    body.classList.add('fit-measuring'); // 크기가 부드럽게 바뀌는 효과를 끄고 잰다
    body.style.setProperty('--fit-room', `${room}px`);
    // 지난번 값이 아직도 꼭 맞으면 그대로 쓴다
    const fontRange = FIT_ROOMY[tab.id]?.font || FIT_FONT, padRange = FIT_ROOMY[tab.id]?.pad || FIT_PAD, snug = FIT_ROOMY[tab.id] ? 0.16 : FIT_PAD.min;
    const last = fitLast[tab.id], manual = getFitFont(tab.id);
    let next = last;
    const stillBest = manual || last && works(last.font, last.pad) && (last.pad < padRange.max ? !works(last.font, last.pad + 0.05) : last.font === fontRange.max);
    if (!stillBest) {
        const roomy = largest(fontRange, 0.15, v => works(v, snug)), font = Math.max(roomy, Math.min(FIT_FONT.max, largest(fontRange, 0.15, v => works(v, FIT_PAD.min))));
        next = fitLast[tab.id] = { font, pad: font > FIT_FONT.min ? largest(padRange, 0.02, v => works(font, v)) : FIT_PAD.min };
    }
    if (manual) next = { font: manual, pad: works(manual, FIT_PAD.min) ? largest(padRange, 0.02, v => works(manual, v)) : FIT_PAD.min };
    apply(next.font, next.pad);
    // 브라우저는 앞서 잰 글자 폭을 다시 써서 실제보다 한 줄 적게 잴 때가 있다. 표를 새로 배치해 확인하고, 넘치면 조금씩 줄인다
    const settle = () => { tables.forEach(t => { t.style.display = 'none'; }); void body.offsetHeight; tables.forEach(t => { t.style.display = ''; }); return fits(); };
    for (let i = 0; !settle() && i < 8 && (manual ? next.pad > FIT_PAD.min : next.font > FIT_FONT.min); i++) {
        if (manual) next = { font: manual, pad: Math.max(FIT_PAD.min, next.pad - 0.03) };
        else next = fitLast[tab.id] = { font: Math.max(FIT_FONT.min, next.font - 0.15), pad: next.pad };
        apply(next.font, next.pad);
    }
    body.classList.toggle('fit-over', !fits());
    // 줄 높이가 정수로 떨어지고 남은 자투리는 가장 큰 표의 줄들에 나눠 준다
    const spare = Math.floor(room - Math.max(...ends.map(e => e.getBoundingClientRect().bottom - box.getBoundingClientRect().top)));
    const main = tables.reduce((a, b) => (b.offsetHeight > a.offsetHeight ? b : a), tables[0]);
    if (main && tab.id !== 'analysis' && spare > 0 && spare < main.offsetHeight * 0.6) {
        body.style.setProperty('--fit-grow', `${main.offsetHeight + spare}px`);
        main.classList.add('fit-grow');
        // 줄을 늘리면서 다시 넘치면 그만큼 덜 늘린다
        if (tab.id === 'matrix') joinMatrixTables(tab);
        const over = Math.ceil(Math.max(...ends.map(e => e.getBoundingClientRect().bottom)) - box.getBoundingClientRect().top - room);
        if (over > 0) body.style.setProperty('--fit-grow', `${main.offsetHeight - over}px`);
    }
    showFitFont(tab.id, next.font);
    void body.offsetHeight;
    body.classList.remove('fit-measuring');
    if (tab.id === 'curriculum') {
        drawMoveArrows();
    }
}

function scheduleFit() {
    if (!fitTimer) fitTimer = requestAnimationFrame(fitPage);
}

function toggleFitPage() {
    fitOn = !fitOn;
    try { localStorage.setItem('fitPage', fitOn ? 'on' : 'off'); } catch (e) { /* 이번에만 */ }
    fitPage();
    const tab = document.querySelector('.content.active')?.id;
    if (tab === 'commonValues') drawValueView();
    if (tab === 'analysis') updateAnalysisStats();
    if (tab === 'curriculum') renderCurriculumTable();
}

window.addEventListener('DOMContentLoaded', () => {
    // 표를 다시 그리거나 창 크기, 탭, 전체 화면이 바뀌면 다시 맞춘다. 글자 크기를 바꾸는 일은 여기에 걸리지 않는다
    const watch = new MutationObserver(list => {
        // 그래프와, 맞춤이 스스로 그리는 이수모형의 선은 뺀다. 넣으면 끝없이 다시 그린다
        const isLine = m => m.target.closest?.('#moveArrowsCanvas') || [...m.addedNodes, ...m.removedNodes].every(n => n.id === 'moveArrowsCanvas');
        if (list.some(m => !m.target.closest?.('.bubble-graph') && !isLine(m))) scheduleFit();
    });
    document.querySelectorAll('.content').forEach(c => {
        watch.observe(c, { childList: true, subtree: true });
        new MutationObserver(scheduleFit).observe(c, { attributes: true, attributeFilter: ['class'] });
    });
    // 편집을 켜고 끌 때만. 맞춤이 스스로 body의 class를 바꾸는 것에 반응하면 끝없이 돈다
    let editing = document.body.classList.contains('is-editor');
    new MutationObserver(() => {
        const now = document.body.classList.contains('is-editor');
        if (now !== editing) { editing = now; scheduleFit(); }
    }).observe(document.body, { attributes: true, attributeFilter: ['class'] });
    window.addEventListener('resize', scheduleFit);
    document.addEventListener('fullscreenchange', scheduleFit);
    fitScreen.addEventListener('change', scheduleFit);
    // 한글 글꼴은 필요한 글자만큼 나뉘어 늦게 들어오고, 그때마다 줄 높이가 달라진다
    document.fonts?.ready.then(scheduleFit);
    document.fonts?.addEventListener('loadingdone', scheduleFit);
    scheduleFit();
});

/* ---------- 편집을 시작하면 바로 고칠 수 있게 ----------
   매트릭스, 이수모형, 공통가치는 '표 수정 켜기'를 따로 누르지 않아도 된다. 탭을 열 때 저절로 켠다.
   사용자가 직접 끈 탭은 편집을 끝낼 때까지 다시 켜지 않는다. 잠겨 있을 때 고치려 하면 방법을 알려 준다 */
const EDIT_TABS = {
    matrix: { button: 'editModeToggle', on: () => isEditModeMatrix, toggle: () => toggleEditMode() },
    curriculum: { button: 'editModeToggleCurriculum', on: () => isEditModeCurriculum, toggle: () => toggleEditModeCurriculum() },
    commonValues: { button: 'editModeToggleCommonValues', on: () => isEditModeCommonValues, toggle: () => toggleEditModeCommonValues() }
};
const editTurnedOff = new Set();

function openTabEditing() {
    const id = document.querySelector('.content.active')?.id, tab = EDIT_TABS[id];
    if (tab && isEditor && !tab.on() && !isTouchLayout() && !editTurnedOff.has(id)) tab.toggle();
}

const showTabBeforeEditing = showTab;
showTab = function(...args) { showTabBeforeEditing.apply(this, args); openTabEditing(); };
const setEditorBeforeEditing = setEditor;
setEditor = function(on) {
    setEditorBeforeEditing(on);
    if (on) openTabEditing(); else editTurnedOff.clear();
};
window.addEventListener('DOMContentLoaded', () => Object.entries(EDIT_TABS).forEach(([id, tab]) => {
    // 단추의 onclick이 먼저 돌아 상태가 바뀐 뒤다
    document.getElementById(tab.button)?.addEventListener('click', () => { if (isEditor) editTurnedOff[tab.on() ? 'delete' : 'add'](id); });
}));

const howToEdit = what => showToast(isEditor ? `${what} '표 수정 켜기'를 눌러 주세요.` : `${what} 오른쪽 위 '편집 시작'을 먼저 눌러 주세요.`);

// 잠긴 채 과목을 끌 때
document.addEventListener('pointerdown', down => {
    const id = down.target.closest?.('.curriculum-table .course-block') ? 'curriculum' : down.target.closest?.('.value-table-side .course-block') ? 'commonValues' : null;
    if (!id || EDIT_TABS[id].on() || isTouchLayout()) return;
    const move = e => {
        if (Math.hypot(e.clientX - down.clientX, e.clientY - down.clientY) < 14) return;
        stop();
        howToEdit(id === 'curriculum' ? '과목을 끌어 옮기려면' : '과목을 끌어 배정하려면');
    };
    const stop = () => { document.removeEventListener('pointermove', move); document.removeEventListener('pointerup', stop); document.removeEventListener('pointercancel', stop); };
    document.addEventListener('pointermove', move);
    document.addEventListener('pointerup', stop);
    document.addEventListener('pointercancel', stop);
});

// 잠긴 채 매트릭스의 기준 칸을 누를 때. 보기만 하는 사람을 귀찮게 하지 않도록 한 번만
let matrixHintShown = false;
document.addEventListener('click', e => {
    if (matrixHintShown || isEditModeMatrix || isTouchLayout() || !e.target.closest?.('#matrixTableBody td[data-course-name]')) return;
    matrixHintShown = true;
    howToEdit('표시를 고치려면');
});
