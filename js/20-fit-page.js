/* 한 화면 맞춤 (컴퓨터)
   탭의 전체 내용이 스크롤 없이 보이도록 배치를 바꾸고(style.css의 body.fit), 들어가는 가장 큰 글자를 찾는다.
   --fit      표의 글자 크기(px)
   --fit-pad  칸의 위아래 여백(글자 크기의 배수). 글자가 충분히 큰데 자리가 남으면 여백을 늘린다
   가장 작은 글자로도 넘치면 억지로 줄이지 않고 스크롤되게 둔다. */

const FIT_FONT = { min: 8, max: 14 };
const FIT_PAD = { min: 0.01, max: 0.75 };
const fitScreen = matchMedia('(min-width: 1024px) and (hover: hover) and (pointer: fine)');
let fitOn = true;
let fitTimer = 0;
const fitLast = {}; // 탭마다 지난번에 찾은 값
try { fitOn = localStorage.getItem('fitPage') !== 'off'; } catch (e) { /* 처음 값 */ }

const isFitActive = () => fitOn && fitScreen.matches && !document.fullscreenElement && !document.querySelector('.fullscreen-active');

// 내보내기처럼 원래 모양이 필요한 일은 맞춤을 잠깐 풀고 한다
function withoutFit(work) {
    const had = document.body.classList.contains('fit');
    document.body.classList.remove('fit');
    try { return work(); } finally { if (had) document.body.classList.add('fit'); }
}

// 교과목 표의 둘째 단 제목. 원래 제목 줄은 하나뿐이라 모양만 베끼고, 누르면 원래 제목을 누른 것으로 한다
function syncCoursesHead() {
    const table = document.getElementById('coursesTable');
    const box = table.parentElement;
    box.querySelector('.fit-head')?.remove();
    const head = document.createElement('div');
    head.className = 'fit-head';
    head.setAttribute('aria-hidden', 'true');
    [...table.tHead.rows[0].cells].forEach((th, i) => {
        if (getComputedStyle(th).display === 'none') return;
        const cell = document.createElement('div');
        cell.className = `fit-c${i + 1}`;
        cell.textContent = th.textContent.trim();
        cell.onclick = () => th.click();
        head.appendChild(cell);
    });
    box.appendChild(head);
    table.style.setProperty('--fit-rows', Math.max(1, Math.ceil(table.tBodies[0].rows.length / 2)));
}

// 매트릭스도 두 단이다. 여러 줄로 합쳐진 제목은 나눌 수 없어, 같은 글로 단마다 제목을 새로 만든다
function syncMatrixHead() {
    const table = document.getElementById('matrixTable');
    const box = table.parentElement, rows = [...table.tHead.rows].map(r => [...r.cells].map(c => escapeHtml(c.textContent.trim())));
    const groups = [...table.tHead.rows[1].cells].slice(5);
    box.querySelector('.fit-head')?.remove();
    const cells = rows[1].slice(0, 5).map((_, i) => `<div class="tall" style="grid-column:${i + 1}">${['구분', '학기', '번호', '과목명', '학점'][i]}</div>`).join('')
        + groups.map((g, i) => `<div class="m${i}" style="grid-column:span ${g.colSpan}">${escapeHtml(g.textContent.trim())}</div>`).join('')
        + `<div class="tall" style="grid-column:24">필수</div>`
        + [2, 3].map(r => groups.flatMap((g, i) => Array(g.colSpan).fill(i)).map((group, i) => `<div class="m${group}${r === 3 ? ' name' : ''}" style="grid-area:${r} / ${i + 6}">${rows[r][i]}</div>`).join('')).join('');
    const head = document.createElement('div');
    head.className = 'fit-head fit-matrix-head';
    head.setAttribute('aria-hidden', 'true');
    head.innerHTML = `<div>${cells}</div><div>${cells}</div>`;
    box.insertBefore(head, table);
    table.style.setProperty('--fit-rows', Math.max(1, Math.ceil(table.tBodies[0].rows.length / 2)));
}

// 공통가치 탭의 왼쪽: 그래프를 남은 높이에 꼭 맞춘다. 그래프 밑의 단추 줄과 설명 줄 몫은 빼 둔다
function getGraphRoom(root) {
    const below = (root.querySelector('.bubble-bar')?.offsetHeight || 40) + 102;
    return Math.max(260, Math.round(innerHeight - (root.getBoundingClientRect().top + scrollY) - below));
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
    if (!on || !tab || tab.id === 'drafts') return; // 새 보기는 스스로 높이를 맞춘다
    if (tab.id === 'courses') syncCoursesHead();
    if (tab.id === 'matrix') syncMatrixHead();
    if (tab.id === 'commonValues') fitValueGraph();

    // 머리 부분 아래로 남은 높이에 들어가는지 본다
    const box = tab.querySelector('.fit-box') || tab.querySelector('.table-container');
    const room = innerHeight - (box.getBoundingClientRect().top + scrollY) - ({ analysis: 40, commonValues: 50 }[tab.id] || 26);
    const tables = [...tab.querySelectorAll('table')].filter(t => t.offsetHeight);
    // 이수모형의 화살표 그림판은 앞서 맞춘 크기로 남아 있어 상자 높이로는 잴 수 없다. 표와 점검 상자의 끝으로 잰다
    const ends = tab.id === 'analysis' ? [...tables, ...tab.querySelectorAll('.coverage-unmarked, .check-item:last-child')] : tables;
    const fits = () => {
        const top = box.getBoundingClientRect().top;
        return ends.every(e => e.getBoundingClientRect().bottom - top <= room) && tables.every(t => t.offsetWidth <= t.parentElement.clientWidth + 2);
    };
    const apply = (font, pad) => { body.style.setProperty('--fit', `${font}px`); body.style.setProperty('--fit-pad', `${pad}em`); };
    const works = (font, pad) => { apply(font, pad); return fits(); };
    // 교과목 한 줄은 정해진 칸들과 기준 몇 글자를 더해 글자의 62배쯤이다. 단보다 길면 '삭제' 단추가 옆 단에 가려진다
    const fontRange = tab.id === 'courses' ? { ...FIT_FONT, max: Math.min(FIT_FONT.max, Math.max(FIT_FONT.min, (box.clientWidth / 2 - 7) / 62)) } : FIT_FONT;
    const largest = (range, step, test) => {
        let low = range.min, high = range.max;
        if (test(high)) return high;
        while (high - low > step) { const mid = (low + high) / 2; if (test(mid)) low = mid; else high = mid; }
        return low;
    };
    body.classList.add('fit-measuring'); // 크기가 부드럽게 바뀌는 효과를 끄고 잰다
    body.style.setProperty('--fit-room', `${room}px`);
    // 지난번 값이 아직도 꼭 맞으면 그대로 쓴다
    const last = fitLast[tab.id];
    let next = last;
    const stillBest = last && works(last.font, last.pad) && (last.pad < FIT_PAD.max ? !works(last.font, last.pad + 0.05) : last.font === fontRange.max) && last.font <= fontRange.max;
    if (!stillBest) {
        const font = largest(fontRange, 0.15, v => works(v, FIT_PAD.min));
        next = fitLast[tab.id] = { font, pad: font > FIT_FONT.min ? largest(FIT_PAD, 0.02, v => works(font, v)) : FIT_PAD.min };
    }
    apply(next.font, next.pad);
    void body.offsetHeight;
    body.classList.remove('fit-measuring');
    if (tab.id === 'curriculum') {
        document.querySelectorAll('#moveArrowsCanvas, #moveArrowsHoverCanvas').forEach(c => { c.width = c.height = 1; });
        drawMoveArrows(getMovedCoursesForGhost());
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
        if (list.some(m => !m.target.closest?.('.fit-head, .bubble-graph') && ![...m.addedNodes, ...m.removedNodes].every(n => n.classList?.contains('fit-head')))) scheduleFit();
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
    document.fonts?.ready.then(scheduleFit);
    scheduleFit();
});

/* ---------- 공통가치 표에서 과목 끌기 ----------
   편집을 시작하면 '표 수정 켜기'를 따로 누르지 않아도 바로 끌 수 있다. 잠겨 있을 때 끌면 방법을 알려 준다 */
function openValueDragging() {
    if (isEditor && !isEditModeCommonValues && !isTouchLayout() && document.getElementById('commonValues').classList.contains('active')) toggleEditModeCommonValues();
}

const showTabBeforeDragging = showTab;
showTab = function(...args) { showTabBeforeDragging.apply(this, args); openValueDragging(); };
const setEditorBeforeDragging = setEditor;
setEditor = function(on) { setEditorBeforeDragging(on); if (on) openValueDragging(); };

document.addEventListener('pointerdown', down => {
    if (isEditModeCommonValues || !down.target.closest?.('.value-table-side .course-block')) return;
    const move = e => {
        if (Math.hypot(e.clientX - down.clientX, e.clientY - down.clientY) < 14) return;
        stop();
        showToast(isEditor ? "과목을 끌어 배정하려면 '표 수정 켜기'를 눌러 주세요." : "과목을 끌어 배정하려면 오른쪽 위 '편집 시작'을 먼저 눌러 주세요.");
    };
    const stop = () => { document.removeEventListener('pointermove', move); document.removeEventListener('pointerup', stop); document.removeEventListener('pointercancel', stop); };
    document.addEventListener('pointermove', move);
    document.addEventListener('pointerup', stop);
    document.addEventListener('pointercancel', stop);
});
