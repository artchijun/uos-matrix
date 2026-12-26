/* 공통가치대응 탭의 두 영역
   왼쪽은 그래프(버블·학년별·분야별), 오른쪽은 표, '과목별 배정', '비교과 관리' 가운데 하나. 한 화면 맞춤에서는 사이의 막대를 끌어 너비를 나눈다.
   막대를 두 번 누르면 처음 너비로 돌아간다. 막대에서 ← → 키로도 옮길 수 있다 */
const VALUE_SPLIT = { min: 20, max: 80, step: 2 };
let valueSplits = {};        // 왼쪽 보기마다 정한 너비(%). 없으면 처음 너비
let valueSide = 'table';     // table | assign | activity
let majorsFolded = false;    // 표 왼쪽의 전공필수·전공선택을 접었는지
try {
    majorsFolded = localStorage.getItem('majorsFolded') === '1';
    valueSplits = JSON.parse(localStorage.getItem('valueSplits')) || {};
    valueSide = ['assign', 'activity'].find(side => side === localStorage.getItem('valueSide')) || 'table';
} catch (e) { /* 처음 모습으로 */ }

function keepValueLayout() {
    try {
        localStorage.setItem('valueSide', valueSide);
        localStorage.setItem('valueSplits', JSON.stringify(valueSplits));
    } catch (e) { /* 이번에만 */ }
}

function applyValueSplit() {
    const area = document.querySelector('#commonValues > .table-container'), bar = document.getElementById('valueSplitter'), width = valueSplits[valueView.mode];
    if (!bar) return;
    area.classList.toggle('split', !!width);
    area.style.setProperty('--value-left', `${width}%`);
    if (width) bar.setAttribute('aria-valuenow', Math.round(width)); else bar.removeAttribute('aria-valuenow');
}

function setValueSplit(percent) {
    if (percent) valueSplits[valueView.mode] = Math.min(VALUE_SPLIT.max, Math.max(VALUE_SPLIT.min, percent));
    else delete valueSplits[valueView.mode];
    applyValueSplit();
    keepValueLayout();
    scheduleFit(); // 표의 여백과 그래프의 높이를 새 너비에 맞춘다
}

function foldMajors(fold) {
    majorsFolded = fold;
    try { localStorage.setItem('majorsFolded', fold ? '1' : ''); } catch (e) { /* 이번에만 */ }
    document.getElementById('commonValuesTable').classList.toggle('majors-folded', fold);
    scheduleFit();
}

function showValueSide(side) {
    valueSide = side;
    keepValueLayout();
    drawValueAssignBox(getValueCourses());
    scheduleFit();
}

// 오른쪽을 고른 보기로 바꾸고, 배정이면 그린다
function drawValueAssignBox(items) {
    const side = document.querySelector('.value-table-side'), box = document.getElementById('valueAssignBox');
    if (!box) return;
    const assigning = valueSide !== 'table' && !isTouchLayout();
    side.classList.toggle('assigning', assigning);
    document.querySelectorAll('#valueSideSwitch button').forEach(b => b.setAttribute('aria-pressed', b.dataset.side === (assigning ? valueSide : 'table')));
    if (!assigning) { box.replaceChildren(); return; }
    const scroll = box.scrollTop, focused = box.contains(document.activeElement) ? document.activeElement.dataset.focus : null;
    // 적고 있던 글: 새 비교과 칸은 늘, 이름 칸은 고치는 중일 때
    const typed = [...box.querySelectorAll('input[data-focus]')].filter(input => input.value && (input === document.activeElement || input.dataset.focus === 'new-activity'))
        .map(input => ({ key: input.dataset.focus, value: input.value, at: [input.selectionStart, input.selectionEnd] }));
    box.innerHTML = valueSide === 'activity' ? drawActivityManager() : drawValueAssign(items, box.clientWidth || 900);
    box.scrollTop = scroll; // 누를 때마다 다시 그려도 보던 자리를 지킨다
    const find = key => [...box.querySelectorAll('[data-focus]')].find(e => e.dataset.focus === key);
    if (focused) find(focused)?.focus({ preventScroll: true });
    typed.forEach(({ key, value, at }) => {
        const input = find(key);
        if (!input) return;
        input.value = value;
        if (key === focused) input.setSelectionRange(...at);
    });
}

window.addEventListener('DOMContentLoaded', () => {
    // 왼쪽과 세 가치의 경계선. 선 어디를 누르거나 끌어도 접히고 펼쳐진다. 머리글 높이에 꼬리표가 붙어 방향을 알린다
    // 펼쳤을 때는 전공선택의, 접었을 때는 교과분류의 오른쪽 끝에 있고, 길이는 표의 높이를 따른다
    const table = document.getElementById('commonValuesTable'), heads = table.querySelectorAll('thead th');
    [[heads[2], true, '전공필수·전공선택 접기'], [heads[0], false, '전공필수·전공선택 펼치기']].forEach(([th, fold, label]) => {
        const button = Object.assign(document.createElement('button'), { type: 'button', className: `fold-majors ${fold ? 'to-fold' : 'to-open'}`, title: label, innerHTML: '<i></i>' });
        button.setAttribute('aria-label', label);
        const act = () => { foldMajors(fold); table.querySelector(fold ? '.to-open' : '.to-fold').focus({ preventScroll: true }); };
        let from = null;
        button.addEventListener('pointerdown', event => { if (!event.button) { from = event.clientX; button.setPointerCapture(event.pointerId); } });
        button.addEventListener('pointermove', event => {
            if (from === null || (fold ? from - event.clientX : event.clientX - from) < 24) return;
            from = null;
            act();
        });
        ['pointerup', 'pointercancel'].forEach(type => button.addEventListener(type, () => { from = null; }));
        button.addEventListener('click', () => { if (majorsFolded !== fold) act(); }); // 끌어서 이미 접었으면 그대로
        th.append(button);
    });
    new ResizeObserver(() => {
        table.style.setProperty('--table-height', `${table.offsetHeight}px`);
        table.style.setProperty('--head-height', `${table.tHead.offsetHeight}px`);
    }).observe(table);
    table.classList.toggle('majors-folded', majorsFolded);

    const graph = document.getElementById('commonValuesNetworkGraph'), side = document.querySelector('.value-table-side'), head = side.querySelector('.matrix-header-bar');
    const bar = Object.assign(document.createElement('div'), { id: 'valueSplitter', tabIndex: 0, title: '끌어서 너비 조절 (두 번 누르면 처음 너비)' });
    Object.entries({ role: 'separator', 'aria-orientation': 'vertical', 'aria-label': '그래프와 표의 너비', 'aria-valuemin': VALUE_SPLIT.min, 'aria-valuemax': VALUE_SPLIT.max }).forEach(([k, v]) => bar.setAttribute(k, v));
    graph.after(bar);

    const toggle = Object.assign(document.createElement('div'), { id: 'valueSideSwitch', innerHTML: '<button type="button" data-side="table">표</button><button type="button" data-side="assign">과목별 배정</button><button type="button" data-side="activity">비교과 관리</button>' });
    toggle.setAttribute('role', 'group');
    toggle.setAttribute('aria-label', '오른쪽 보기');
    toggle.onclick = event => { const button = event.target.closest('button'); if (button) showValueSide(button.dataset.side); };
    head.querySelector('h3').after(toggle);
    const box = Object.assign(document.createElement('div'), { id: 'valueAssignBox' });
    head.after(box);
    box.addEventListener('click', handleValueViewClick);
    box.addEventListener('change', event => { if (event.target.dataset.activity) renameActivity(event.target); });
    box.addEventListener('keydown', event => { if (event.key === 'Enter' && event.target.dataset.activity && !event.isComposing) event.target.blur(); });
    box.addEventListener('submit', event => {
        event.preventDefault();
        const input = event.target.querySelector('input');
        const text = input.value;
        input.value = '';
        addActivity(text);
        box.querySelector('.activity-add input')?.focus(); // 다시 그려도 이어서 적을 수 있게
    });
    let width = 0;
    new ResizeObserver(() => {
        if (!box.clientWidth || Math.abs(box.clientWidth - width) < 2) return;
        width = box.clientWidth;
        drawValueAssignBox(getValueCourses());
    }).observe(box);
    applyValueSplit();

    const area = graph.parentElement;
    const leftNow = () => graph.getBoundingClientRect().width / area.clientWidth * 100;
    bar.addEventListener('pointerdown', event => {
        if (event.button) return;
        event.preventDefault();
        bar.focus({ preventScroll: true });
        bar.setPointerCapture(event.pointerId);
        document.body.classList.add('splitting');
        const start = event.clientX, from = leftNow();
        let frame = 0, moved = false;
        const move = e => {
            if (!moved && Math.abs(e.clientX - start) < 3) return; // 두 번 누르기와 구별한다
            moved = true;
            cancelAnimationFrame(frame);
            frame = requestAnimationFrame(() => setValueSplit(from + (e.clientX - start) / area.clientWidth * 100));
        };
        const end = () => {
            bar.removeEventListener('pointermove', move);
            document.body.classList.remove('splitting');
        };
        bar.addEventListener('pointermove', move);
        ['pointerup', 'pointercancel'].forEach(type => bar.addEventListener(type, end, { once: true }));
    });
    bar.addEventListener('dblclick', () => setValueSplit(0));
    bar.addEventListener('keydown', event => {
        const step = { ArrowLeft: -VALUE_SPLIT.step, ArrowRight: VALUE_SPLIT.step }[event.key];
        if (!step) return;
        event.preventDefault();
        setValueSplit(leftNow() + step);
    });
});
