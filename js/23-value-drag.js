/* 학년별 흐름에서 과목을 끌어 공통가치에 배정하기 (컴퓨터, 편집 중)
   가치 줄에 놓으면        그 가치가 더해진다. 원래 있던 가치는 남는다 (한 과목이 여러 가치에 속할 수 있다)
   Shift를 누른 채 놓으면  끌던 가치에서 빼고 놓은 가치로 옮긴다
   '배정 안 됨' 줄에 놓으면 끌던 가치에서 빠진다
   학기는 바뀌지 않는다. 어느 학기 칸에 놓아도 줄만 본다. */

const canDragValues = () => isEditor && !isTouchLayout();

function dropCourseOnValue(courseId, from, to, move) {
    if (!requireEditor()) return;
    const course = courses.find(c => c.id === courseId);
    if (!course || from === to) return;
    const has = key => getValueCourses().find(i => i.course.id === courseId).values.includes(key);
    if (to === VALUE_NONE) {
        toggleCourseValue(courseId, from);
        showToast(`${course.courseName}: ${valueName(from)}에서 뺐습니다.`);
    } else if (!course.subjectType || course.subjectType === '미분류') {
        return showToast('과목분류를 먼저 정하면 배정할 수 있습니다.');
    } else {
        const known = has(to), leave = move && from !== VALUE_NONE;
        if (known && !leave) return showToast(`${course.courseName}: 이미 ${valueName(to)}에 배정되어 있습니다.`);
        if (!known) toggleCourseValue(courseId, to);
        if (leave) toggleCourseValue(courseId, from);
        showToast(`${course.courseName}: ${valueName(to)}${leave ? '로 옮겼습니다.' : '에 배정했습니다.'}`);
    }
    recordUndo();
}

document.addEventListener('pointerdown', down => {
    const chip = down.button === 0 && down.pointerType === 'mouse' && down.target.closest?.('.value-years [data-row] .value-chip');
    if (!chip || isTouchLayout()) return;
    const from = chip.closest('[data-row]').dataset.row, id = chip.dataset.course, term = chip.closest('.value-cell').dataset.term;
    let ghost = null, row = null, x = down.clientX, y = down.clientY, frame = 0;

    const aim = () => {
        const over = document.elementFromPoint(x, y)?.closest('.value-years [data-row]')?.dataset.row || null;
        ghost.style.transform = `translate(${x + 10}px, ${y + 8}px)`;
        if (over === row) return;
        row = over;
        document.querySelectorAll('.value-years [data-row]').forEach(e => {
            e.classList.toggle('drop-row', e.dataset.row === row && row !== from);
            e.classList.toggle('drop-cell', e.dataset.row === row && row !== from && e.dataset.term === term);
        });
    };
    // 화면이나 그래프 상자의 위아래 끝에 가까이 가면 저절로 넘어간다
    const roll = () => {
        const box = document.getElementById('commonValuesNetworkGraph'), r = box.getBoundingClientRect();
        const top = Math.max(0, r.top), bottom = Math.min(innerHeight, r.bottom), step = y < top + 50 ? -14 : y > bottom - 50 ? 14 : 0;
        if (step) { (box.scrollHeight > box.clientHeight + 2 ? box : document.scrollingElement).scrollTop += step; aim(); }
        frame = requestAnimationFrame(roll);
    };
    const move = e => {
        x = e.clientX; y = e.clientY;
        if (!ghost) {
            if (Math.hypot(x - down.clientX, y - down.clientY) < 6) return;
            if (!canDragValues()) { stop(); return showToast("과목을 끌어 배정하려면 오른쪽 위 '편집 시작'을 먼저 눌러 주세요."); }
            ghost = chip.cloneNode(true);
            ghost.classList.add('value-ghost');
            ghost.style.width = `${chip.offsetWidth}px`;
            document.body.appendChild(ghost);
            document.body.classList.add('value-dragging');
            chip.classList.add('dragged');
            roll();
        }
        aim();
    };
    const stop = () => {
        cancelAnimationFrame(frame);
        ghost?.remove();
        document.body.classList.remove('value-dragging');
        document.querySelectorAll('.drop-row, .drop-cell, .value-chip.dragged').forEach(e => e.classList.remove('drop-row', 'drop-cell', 'dragged'));
        Object.entries(events).forEach(([type, f]) => window.removeEventListener(type, f, true));
    };
    const up = e => {
        const target = row, dragged = !!ghost;
        stop();
        if (!dragged) return;
        // 끌고 난 뒤의 클릭이 과목을 고르는 일로 이어지지 않게 한다
        const swallow = c => { c.stopPropagation(); c.preventDefault(); };
        window.addEventListener('click', swallow, { capture: true, once: true });
        setTimeout(() => window.removeEventListener('click', swallow, true), 0);
        if (target) dropCourseOnValue(id, from, target, e.shiftKey);
    };
    const events = { pointermove: move, pointerup: up, pointercancel: stop, blur: e => { if (e.target === window) stop(); }, // 단추가 초점을 잃는 일도 여기로 온다
        keydown: e => { if (e.key === 'Escape') { e.stopPropagation(); stop(); } } };
    Object.entries(events).forEach(([type, f]) => window.addEventListener(type, f, true));
});
