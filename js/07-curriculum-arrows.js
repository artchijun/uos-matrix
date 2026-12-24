

// 고유 id 생성 함수
function generateUniqueId() {
    return 'c' + Date.now().toString(36) + Math.random().toString(36).substr(2, 6);
}
// courses 배열의 모든 교과목에 id가 없으면 자동 부여 및 yearSemester 형식 변환
function ensureCourseIds(arr) {
    arr.forEach(course => {
        if (!course.id) course.id = generateUniqueId();
        // yearSemester 형식 변환
        if (course.yearSemester) {
            course.yearSemester = formatYearSemester(course.yearSemester);
        }
    });
}

// 페이지 로드 시 모든 courses/initialCourses/버전 courses에 id 보장
window.addEventListener('DOMContentLoaded', function() {
    if (typeof ensureCourseIds === 'function') {
        if (typeof courses !== 'undefined') ensureCourseIds(courses);
        if (typeof initialCourses !== 'undefined') ensureCourseIds(initialCourses);
        if (typeof versions !== 'undefined') {
            Object.values(versions).forEach(v => {
                if (v.courses) ensureCourseIds(v.courses);
            });
        }
    }
});

// 이동된 교과목 정보를 가져오는 함수
function getMovedCoursesForGhost() {
    const movedCourses = [];
    
    // 같은 학년학기 내에서만 화살표 그리기
    // 현재 교과목들과 초기 교과목들을 비교하여 같은 학년학기 내에서 이동된 것들을 찾기 (id 기준)
    courses.forEach(currentCourse => {
        const initialCourse = initialCourses.find(ic => ic.id === currentCourse.id);
        // 같은 학년학기 내에서만 화살표 그리기
        if (initialCourse && initialCourse.yearSemester === currentCourse.yearSemester) {
            movedCourses.push({
                initialCourse: initialCourse,
                currentCourse: currentCourse
            });
        }
    });
    
    return movedCourses;
}

// 매트릭스 탭에서 이동된 교과목 정보를 가져오는 함수
function getMovedCoursesForMatrix() {
    const movedCourses = [];
    
    // 현재 교과목들과 초기 교과목들을 비교하여 순서가 변경된 것들을 찾기
    courses.forEach(currentCourse => {
        const initialCourse = initialCourses.find(ic => ic.id === currentCourse.id);
        if (initialCourse) {
            // 현재 위치와 초기 위치의 인덱스 비교
            const currentIndex = courses.indexOf(currentCourse);
            const initialIndex = initialCourses.indexOf(initialCourse);
            
            if (currentIndex !== initialIndex) {
                movedCourses.push({
                    initialCourse: initialCourse,
                    currentCourse: currentCourse,
                    initialIndex: initialIndex,
                    currentIndex: currentIndex
                });
            }
        }
    });
    
    return movedCourses;
}


/* ---------- 옮긴 과목을 잇는 선 ----------
   옮기기 전 자리(ghost)에서 옮긴 과목까지 잇는다. 모양은 moveLineStyle 하나로 정하고, 화면과 내보내기가 함께 쓴다.
   dashed    회색 점선 (처음부터 쓰던 모양)
   side      흐린 점선, 가리키면 중간 회색 점선. 옆 학기로 옮긴 것은 옆면 한가운데끼리, 다른 줄로 위아래로 옮긴 것은 dashed처럼 위아래 가운데끼리
   curve     과목 뒤로 지나는 부드러운 곡선
   straight  과목 뒤로 지나는 곧은 선
   grid      칸 사이 길로만 다니는 꺾은선 */
let moveLineStyle = 'side';
const MOVE_LINE = { side: 3, lane: 2.4, round: 6, head: 6 }; // side: 칸 테두리에서 비켜나는 거리, lane: 나란한 선 사이

// 표 안의 ghost와 옮긴 과목을 짝지어 선이 지나갈 점들을 돌려준다. toLocal은 화면 좌표를 그림 좌표로 바꾼다
function routeMoveLines(table, toLocal) {
    const box = e => { const r = e.getBoundingClientRect(), a = toLocal(r.left, r.top), b = toLocal(r.right, r.bottom); return { left: a.x, top: a.y, right: b.x, bottom: b.y, y: (a.y + b.y) / 2 }; };
    const blocks = [...table.querySelectorAll('.course-block[data-course-id]')].filter(b => b.offsetWidth || b.getClientRects().length);
    const pairs = blocks.filter(b => b.classList.contains('ghost')).flatMap(ghost => {
        const target = blocks.find(b => !b.classList.contains('ghost') && !b.classList.contains('deleted') && b.dataset.courseId === ghost.dataset.courseId);
        return target && ghost.closest('td') !== target.closest('td') ? [{ ghost, target }] : [];
    });
    if (!pairs.length) return [];
    // 세로 길: 학기 칸의 경계. 가로 길: 줄의 경계
    const terms = [...table.tHead.rows].at(-1).cells, walls = [...terms].slice(-10).map(c => box(c));
    const gates = [...walls.map(w => w.left), walls.at(-1).right];
    const floors = [...table.tBodies].flatMap(b => [...b.rows]).filter(r => r.offsetHeight).map(r => box(r).bottom);
    const merged = [...table.querySelectorAll('tbody td[colspan]')].map(box);
    const cuts = (gate, y1, y2) => (gate === walls.length ? 1 : merged.filter(m => m.left + 4 < gates[gate] && m.right - 4 > gates[gate] && m.y > Math.min(y1, y2) && m.y < Math.max(y1, y2)).length);
    const columnOf = b => { const x = (b.left + b.right) / 2; return Math.max(0, Math.min(walls.length - 1, walls.findIndex(w => x < w.right))); };
    const lines = pairs.map(({ ghost, target }) => {
        const a = box(ghost), b = box(target), from = columnOf(a), to = columnOf(b);
        // 나가고 들어가는 길. 같은 칸이거나 이웃 칸이면 길 하나로 끝난다
        // 같은 학기 안에서는 합친 칸의 글자를 덜 가르는 쪽으로 나간다
        const out = to > from ? from + 1 : to < from ? from : cuts(from, a.y, b.y) < cuts(from + 1, a.y, b.y) ? from : from + 1;
        const into = to > from ? to : to < from ? to + 1 : out;
        const line = { ghost, target, a, b, out, into, floor: null, same: from === to, outer: out > from ? 1 : -1, upDown: ghost.closest('tr') !== target.closest('tr') && Math.abs(from - to) <= 1 && Math.abs(a.y - b.y) > (a.right - a.left) };
        if (out !== into) line.floor = floors.reduce((best, y) => { const cost = v => Math.abs(a.y - v) + Math.abs(b.y - v) + Math.abs(b.y - v) * 0.02; return cost(y) < cost(best) ? y : best; }, floors[0]);
        return line;
    });
    // 같은 길에서 겹치는 구간이 있는 선끼리 자리를 나눈다
    const lanes = {};
    // 길의 양쪽에 실제로 비어 있는 폭. 좁은 화면에서는 이만큼만 비켜난다
    const all = blocks.map(b => ({ ...box(b) }));
    // 소계 숫자처럼 칸에 바로 적힌 글도 가로로 지날 때 피한다
    const range = document.createRange();
    const texts = [...table.querySelectorAll('tbody td')].filter(c => c.textContent.trim() && !c.querySelector('.course-block')).map(c => { range.selectNodeContents(c); return box(range); });
    const roomX = gate => { const x = gates[gate], near = (list, d) => Math.max(0, Math.min(12, ...list.map(d))); return [near(all.filter(b => b.right <= x + 2 && b.right > x - 40), b => x - b.right), near(all.filter(b => b.left >= x - 2 && b.left < x + 40), b => b.left - x)]; };
    const roomY = (y, x1, x2) => { const over = [...all, ...texts].filter(b => b.right > Math.min(x1, x2) && b.left < Math.max(x1, x2)), near = (list, d) => Math.max(0, Math.min(12, ...list.map(d))); return [near(over.filter(b => b.y < y), b => y - b.bottom), near(over.filter(b => b.y > y), b => b.top - y)]; };
    const claim = (key, start, end, room) => {
        const used = lanes[key] = lanes[key] || [], range = [Math.min(start, end) - 4, Math.max(start, end) + 4];
        // 칸 테두리 위(0)는 비워 둔다. 표 선과 섞여 보이기 때문이다
        const wide = room[1] >= room[0] ? [1, -1, 2, -2] : [-1, 1, -2, 2];
        const free = wide.find(n => !used.some(u => u.n === n && u.range[0] < range[1] && u.range[1] > range[0])) ?? wide[0];
        used.push({ n: free, range });
        return Math.sign(free) * Math.min(MOVE_LINE.side + (Math.abs(free) - 1) * MOVE_LINE.lane, Math.max(0, room[free > 0 ? 1 : 0] - 0.8));
    };
    return lines.map(line => {
        const { a, b, out, into, floor } = line;
        const x1 = gates[out] + claim(`v${out}`, a.y, floor ?? b.y, roomX(out));
        const y = floor === null ? null : floor + claim(`h${Math.round(floor)}`, gates[out], gates[into], roomY(floor, gates[out], gates[into]));
        const x2 = floor === null ? x1 : gates[into] + claim(`v${into}`, floor, b.y, roomX(into));
        const start = { x: x1 > (a.left + a.right) / 2 ? a.right : a.left, y: a.y }, end = { x: x2 > (b.left + b.right) / 2 ? b.right : b.left, y: b.y };
        const points = [start, { x: x1, y: a.y }, ...(y === null ? [] : [{ x: x1, y }, { x: x2, y }]), { x: x2, y: b.y }, end];
        return { ...line, points, facing: end.x < x2 ? -1 : 1 };
    });
}

// 꺾이는 곳을 둥글린 SVG 경로. 끝은 화살촉 길이만큼 비운다
function getMoveLinePath(line) {
    const p = line.points.map(q => ({ ...q })), n = v => Math.round(v * 10) / 10;
    p.at(-1).x -= line.facing * MOVE_LINE.head * 0.8;
    let d = `M${n(p[0].x)} ${n(p[0].y)}`;
    for (let i = 1; i < p.length - 1; i++) {
        const before = p[i - 1], here = p[i], after = p[i + 1];
        const l1 = Math.hypot(here.x - before.x, here.y - before.y), l2 = Math.hypot(after.x - here.x, after.y - here.y), r = Math.min(MOVE_LINE.round, l1 / 2, l2 / 2);
        if (r < 0.5) { d += `L${n(here.x)} ${n(here.y)}`; continue; }
        const at = (q, l) => ({ x: here.x + (q.x - here.x) / l * r, y: here.y + (q.y - here.y) / l * r }), s = at(before, l1), e = at(after, l2);
        d += `L${n(s.x)} ${n(s.y)}Q${n(here.x)} ${n(here.y)} ${n(e.x)} ${n(e.y)}`;
    }
    return `${d}L${n(p.at(-1).x)} ${n(p.at(-1).y)}`;
}
function getMoveHeadPath(line) {
    const { x, y } = line.points.at(-1), h = MOVE_LINE.head, n = v => Math.round(v * 10) / 10;
    return `M${n(x)} ${n(y)}L${n(x - line.facing * h)} ${n(y - h * 0.62)}L${n(x - line.facing * h)} ${n(y + h * 0.62)}Z`;
}

// 옆면 가운데끼리 잇는 선. 다른 학기면 마주 보는 옆면을, 같은 학기면 둘 다 바깥쪽 옆면을 쓴다
function shapeSideLine({ a, b, same, outer }) {
    const n = v => Math.round(v * 10) / 10, h = 7, right = (b.left + b.right) > (a.left + a.right);
    const out = same ? outer : right ? 1 : -1, into = same ? -outer : out; // out: 나가는 방향, into: 들어가는 방향
    const start = { x: out > 0 ? a.right : a.left, y: a.y }, end = { x: into > 0 ? b.left : b.right, y: b.y };
    const neck = end.x - into * h, gap = Math.abs(neck - start.x), reach = same ? 16 : Math.max(8, Math.min(gap * 0.55, 90));
    return {
        path: `M${n(start.x)} ${n(start.y)}C${n(start.x + out * reach)} ${n(start.y)} ${n(neck - into * reach)} ${n(end.y)} ${n(neck)} ${n(end.y)}`,
        head: `M${n(end.x)} ${n(end.y)}L${n(neck)} ${n(end.y - 3.8)}L${n(neck)} ${n(end.y + 3.8)}Z`, start
    };
}

// 모양에 따라 선과 화살촉의 경로를 만든다
function shapeMoveLine(line, style = moveLineStyle) {
    if (style === 'grid') return { path: getMoveLinePath(line), head: getMoveHeadPath(line), start: line.points[0] };
    if (style === 'side' && !line.upDown) return shapeSideLine(line);
    const n = v => Math.round(v * 10) / 10, mid = b => ({ x: (b.left + b.right) / 2, y: b.y }), a = mid(line.a), b = mid(line.b), dx = b.x - a.x, dy = b.y - a.y;
    const sideways = style !== 'side' && Math.abs(dx) > Math.abs(dy), sx = Math.sign(dx) || 1, sy = Math.sign(dy) || 1;
    const edge = (box, c, to) => (sideways ? { x: to > 0 ? box.right : box.left, y: c.y } : { x: c.x, y: to > 0 ? box.bottom : box.top });
    const start = edge(line.a, a, sideways ? sx : sy), end = edge(line.b, b, sideways ? -sx : -sy);
    let path, angle;
    if (style === 'dashed' || style === 'side') {
        const ex = end.x - start.x, ey = end.y - start.y, gx = ex > 0 ? 1 : -1, gy = ey > 0 ? 1 : -1;
        if (Math.abs(ey) > 300 || style === 'side') {
            const y1 = start.y + gy * Math.min(20, Math.abs(ey) / 4), y2 = end.y - gy * Math.min(20, Math.abs(ey) / 4), bend = Math.min(30, Math.abs(ey) / 4);
            path = `M${n(start.x)} ${n(start.y)}L${n(start.x)} ${n(y1)}C${n(start.x)} ${n(y1 + gy * bend)} ${n(end.x)} ${n(y2 - gy * bend)} ${n(end.x)} ${n(y2)}L${n(end.x)} ${n(end.y)}`; angle = gy * Math.PI / 2;
        } else {
            const x1 = start.x + gx * 20, x2 = end.x - gx * 20;
            path = `M${n(start.x)} ${n(start.y)}L${n(x1)} ${n(start.y)}C${n(x1 + gx * 30)} ${n(start.y)} ${n(x2 - gx * 30)} ${n(end.y)} ${n(x2)} ${n(end.y)}L${n(end.x)} ${n(end.y)}`; angle = gx > 0 ? 0 : Math.PI;
        }
    } else if (style === 'straight') {
        path = `M${n(start.x)} ${n(start.y)}L${n(end.x)} ${n(end.y)}`; angle = Math.atan2(end.y - start.y, end.x - start.x);
    } else {
        // 나올 때와 들어갈 때는 상자에 곧게, 가운데는 완만하게
        const reach = Math.max(18, (sideways ? Math.abs(end.x - start.x) : Math.abs(end.y - start.y)) * 0.5);
        const c1 = sideways ? { x: start.x + sx * reach, y: start.y } : { x: start.x, y: start.y + sy * reach }, c2 = sideways ? { x: end.x - sx * reach, y: end.y } : { x: end.x, y: end.y - sy * reach };
        path = `M${n(start.x)} ${n(start.y)}C${n(c1.x)} ${n(c1.y)} ${n(c2.x)} ${n(c2.y)} ${n(end.x)} ${n(end.y)}`; angle = sideways ? (sx > 0 ? 0 : Math.PI) : sy * Math.PI / 2;
    }
    const h = style === 'dashed' ? 9 : 8, wing = d => `${n(end.x - h * Math.cos(angle + d))} ${n(end.y - h * Math.sin(angle + d))}`;
    return { path, head: `M${n(end.x)} ${n(end.y)}L${wing(-0.5)}L${wing(0.5)}Z`, start };
}

function clearMoveArrows() {
    document.getElementById('moveArrowsCanvas')?.remove();
}

function drawMoveArrows() {
    const table = document.querySelector('#curriculum .curriculum-table'), host = table?.parentElement;
    clearMoveArrows();
    if (!host || !table.offsetWidth) return;
    if (getComputedStyle(host).position === 'static') host.style.position = 'relative';
    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    svg.id = 'moveArrowsCanvas';
    svg.setAttribute('class', `style-${moveLineStyle}`);
    svg.setAttribute('width', table.offsetWidth);
    svg.setAttribute('height', table.offsetHeight);
    svg.style.left = `${table.offsetLeft}px`;
    svg.style.top = `${table.offsetTop}px`;
    host.appendChild(svg);
    // 휴대폰의 확대·이동에도 맞도록 그림판 자신의 자리를 기준으로 잰다
    const own = svg.getBoundingClientRect(), k = own.width / table.offsetWidth || 1;
    const lines = routeMoveLines(table, (x, y) => ({ x: (x - own.left) / k, y: (y - own.top) / k }));
    svg.innerHTML = lines.map(l => { const { path: d, head, start } = shapeMoveLine(l); return `<g data-id="${escapeHtml(l.ghost.dataset.courseId)}"><path class="halo" d="${d}"/><path class="line" d="${d}"/><circle cx="${start.x}" cy="${start.y}" r="2.2"/><path class="head" d="${head}"/></g>`; }).join('');
}

// 옮긴 과목이나 옛 자리를 가리키면 그 선만 또렷하게
document.addEventListener('mouseover', event => {
    const svg = document.getElementById('moveArrowsCanvas');
    if (!svg) return;
    const id = event.target.closest?.('#curriculum .course-block')?.dataset.courseId;
    const line = id && svg.querySelector(`g[data-id="${CSS.escape(id)}"]`);
    if (svg.querySelector('g.on') === (line || null)) return;
    svg.querySelector('g.on')?.classList.remove('on');
    document.querySelectorAll('.course-block.arrow-hover').forEach(b => b.classList.remove('arrow-hover'));
    svg.classList.toggle('focus', !!line);
    if (!line) return;
    line.classList.add('on');
    svg.appendChild(line); // 맨 위로
    document.querySelector(`#curriculum .course-block.ghost[data-course-id="${CSS.escape(id)}"]`)?.classList.add('arrow-hover');
});

// 리사이즈 디바운스를 위한 타이머
let resizeTimer;



// 윈도우 리사이즈 시 이수모형표 전체 재렌더링 (디바운스 적용)
window.addEventListener('resize', function() {
    const curriculumTab = document.getElementById('curriculum');
    const curriculumTabBtn = document.querySelector('.tab-btn[onclick*="curriculum"]');
    
    // 이수모형 탭이 활성화되어 있는지 확인
    if ((curriculumTab && curriculumTab.style.display !== 'none') || 
        (curriculumTabBtn && curriculumTabBtn.classList.contains('active'))) {
        
        // 이전 타이머 취소
        clearTimeout(resizeTimer);
        
        // 디바운스로 리사이즈 완료 후 전체 재렌더링
        resizeTimer = setTimeout(() => {
            // 이수모형표 전체 재렌더링
            renderCurriculumTable();
        }, 250);
    }
});

// ResizeObserver를 사용한 더 정확한 크기 변경 감지
let resizeObserver = null;

function initResizeObserver() {
    const curriculumContent = document.getElementById('curriculum');
    if (!curriculumContent) {
        return;
    }
    
    // 기존 observer가 있으면 안전하게 해제
    if (resizeObserver) {
        try {
            // ResizeObserver 인스턴스인지 확인하고 null이 아닌지 확인
            if (resizeObserver && resizeObserver instanceof ResizeObserver && typeof resizeObserver.disconnect === 'function') {
                resizeObserver.disconnect();
            }
        } catch (e) {
            // 오류 무시 - Chrome 확장 프로그램과의 충돌 가능성
            console.debug('ResizeObserver disconnect error (ignored):', e);
        }
        resizeObserver = null;
    }
    
    // ResizeObserver가 지원되는지 확인
    if (typeof ResizeObserver !== 'undefined') {
        try {
            // 폭이 바뀌면 표를 다시 그리고, 높이만 바뀌면 화살표만 고친다.
            // 높이 때문에 표를 다시 그리면 끌고 있던 과목이 사라져 놓을 수 없게 된다
            let drawnWidth = curriculumContent.clientWidth;
            resizeObserver = new ResizeObserver(entries => {
                const curriculumTab = document.getElementById('curriculum');
                const curriculumTabBtn = document.querySelector('.tab-btn[onclick*="curriculum"]');
                
                // 이수모형 탭이 활성화되어 있는지 확인
                if ((curriculumTab && curriculumTab.style.display !== 'none') || 
                    (curriculumTabBtn && curriculumTabBtn.classList.contains('active'))) {
                    
                    // 디바운스 처리
                    clearTimeout(resizeTimer);
                    
                    resizeTimer = setTimeout(() => {
                        const width = curriculumContent.clientWidth;
                        if (!width) return;
                        if (Math.abs(width - drawnWidth) < 2) return isFitActive() ? scheduleFit() : drawMoveArrows(getMovedCoursesForGhost());
                        drawnWidth = width;
                        renderCurriculumTable();
                    }, 250);
                }
            });
            
            // curriculum 컨텐츠 관찰 시작
            resizeObserver.observe(curriculumContent);
        } catch (e) {
            resizeObserver = null;
        }
    } else {
        console.info('ResizeObserver not supported, using window resize event as fallback');
    }
}

// DOM 로드 완료 시 ResizeObserver 초기화
document.addEventListener('DOMContentLoaded', function() {
    // 약간의 지연을 두고 초기화 (다른 확장 프로그램과의 충돌 방지)
    setTimeout(() => {
        try {
            initResizeObserver();
        } catch (e) {
        }
    }, 100);
});

// 페이지 언로드 시 ResizeObserver 정리
window.addEventListener('beforeunload', function() {
    if (resizeObserver) {
        try {
            // ResizeObserver 인스턴스인지 확인하고 null이 아닌지 확인
            if (resizeObserver && resizeObserver instanceof ResizeObserver && typeof resizeObserver.disconnect === 'function') {
                resizeObserver.disconnect();
            }
            resizeObserver = null;
        } catch (e) {
            // 오류 무시 - Chrome 확장 프로그램과의 충돌 가능성
            console.debug('ResizeObserver cleanup error (ignored):', e);
        }
    }
});
