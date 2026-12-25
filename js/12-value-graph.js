/* 공통가치 버블 그래프

   읽는 법: 둥근 색 영역 하나가 공통가치 하나다. 영역 안에 있는 과목은 모두 그 가치에 속하고,
   속하지 않은 과목은 절대 영역 안에 놓이지 않는다. 겹친 곳은 두 가치에 모두 속한 과목이다.
   실선은 같은 학년-학기, 점선은 소속 가치가 다른 같은 과목분류를 잇는다.

   소속이 어긋나지 않는 까닭: 화면을 보이지 않는 선 넷(left, right, top, bottom)으로 나누고
   과목을 소속 조합이 정한 쪽에만 둔다. 끌어 옮길 때도 이 선을 넘지 못한다.
         환경만    | 환경+기술     | 기술만
         ----------+---------------+----------   top
         환경+창의 | 세 가치 모두  | 기술+창의
         -----------------------------------------   bottom
                     창의만
                  left           right
   환경 과목은 모두 right 왼쪽이면서 bottom 위에 있고, 환경이 아닌 과목은 모두 그 바깥에 있다.
   영역은 소속 과목 둘레를 따라가고 그 사이만 이으므로 선을 넘어가지 않는다. 기술과 창의도 같다.

   순서: makeBubbles(상자 크기) → placeBubbles(칸 크기와 자리) → mountValueGraph(화면·조작) → stepBubbles(움직임) */

const VALUE_KEYS = ['value1', 'value2', 'value3'];
const VALUE_NONE = 'none';
const VALUE_STYLE = {
    value1: { name: '환경의 지속가능성', short: '환경', color: '#1976d2' },
    value2: { name: '미래기술의 활용', short: '기술', color: '#d81b60' },
    value3: { name: '창의적 문제해결', short: '창의', color: '#388e3c' }
};
const SUBJECT_BORDER = {
    '설계': '#8d8d8d', '디지털': '#a1887f', '역사': '#d84315', '이론': '#00897b', '도시': '#c2185b',
    '사회': '#5e35b1', '기술': '#ef6c00', '실무': '#43a047', '비교과': '#0288d1'
};
const CATEGORY_BORDER = {
    '교양': '#6c757d', '건축적사고': '#1976d2', '설계': '#c62828', '기술': '#f57c00', '실무': '#388e3c', '기타': '#7b1fa2'
};

const isTouchLayout = () => window.matchMedia('(max-width: 768px), (pointer: coarse)').matches;

// 네 보기가 함께 쓰는 선택 상태. node: 고른 과목 id, value: 고른 가치, hoverValue: 가리킨 가치
const graphState = { node: null, value: null, hoverValue: null, hoverNode: null, hoverLink: null, link: null };

function getItemColor(item) {
    const { subjectTypeColors, categoryColors } = generateColorLegend();
    return colorModeBySubjectType
        ? { fill: subjectTypeColors[item.field] || '#f5f5f5', line: SUBJECT_BORDER[item.field] || '#757575' }
        : { fill: categoryColors[item.course.category] || '#f8f9fa', line: CATEGORY_BORDER[item.course.category] || '#6c757d' };
}

/* ---------- 자리 ---------- */
let bubbleGraph = null;                          // 지금 그려진 그래프
// 끌어 옮긴 자리, 확대 상태, 테두리 여유(0 바짝 ~ 1 넉넉). 다시 그려도 유지된다
const bubbleMemory = { homes: {}, view: null, loose: 0.5 };
try {
    const saved = parseFloat(localStorage.getItem('bubbleLoose'));
    if (saved >= 0 && saved <= 1) bubbleMemory.loose = saved;
} catch (e) { /* 저장소를 못 쓰면 처음 값으로 */ }

const regionOf = item => VALUE_KEYS.filter(k => item.values.includes(k)).map(k => k.slice(-1)).join('');
const measureBubbleText = (() => {
    const ctx = document.createElement('canvas').getContext('2d');
    return (text, size) => { ctx.font = `600 ${size}px 'Noto Sans KR', 'Malgun Gothic', sans-serif`; return ctx.measureText(text).width; };
})();

// 여러 가치에 속할수록 상자·글자·테두리가 커진다
function makeBubbles(items, touch) {
    return items.filter(i => i.values.length).map(item => {
        const name = item.course.courseName, many = item.values.length;
        const size = touch ? 12 + many : 13 + many * 3;
        let lines = [name];
        if (touch && measureBubbleText(name, size) > 78) {
            const cut = Math.ceil(name.length / 2);
            lines = [name.slice(0, cut), name.slice(cut)];
        }
        return {
            id: item.course.id, item, lines, size, region: regionOf(item), border: 1 + many,
            w: Math.max(touch ? 56 : 88, Math.max(...lines.map(l => measureBubbleText(l, size))) + (touch ? 14 : 22)),
            h: lines.length * size * 1.25 + (touch ? 10 : 13), x: 0, y: 0, vx: 0, vy: 0
        };
    });
}

function getBubbleLinks(bubbles) {
    const links = [];
    bubbles.forEach((a, i) => bubbles.slice(i + 1).forEach(b => {
        const s = a.item.course, t = b.item.course;
        if (s.yearSemester && s.yearSemester === t.yearSemester) links.push({ a, b, type: 'term', title: `${s.yearSemester}학기` });
        if (a.item.field === b.item.field && a.item.field !== '미분류') links.push({ a, b, type: a.region !== b.region ? 'field' : 'inner', title: a.item.field });
    }));
    return links;
}

// 과목이 보이지 않는 선을 넘지 않게 한다
function keepInZone(b, pos, { lines, edge }) {
    const { left, right, top, bottom } = lines, r = b.region, w = b.w / 2 + edge, h = b.h / 2 + edge;
    if (r === '3') { pos.y = Math.max(pos.y, bottom + h); return pos; }
    pos.y = r.includes('3') ? Math.min(Math.max(pos.y, top + h), bottom - h) : Math.min(pos.y, top - h);
    if (!r.includes('2')) pos.x = Math.min(pos.x, left - w);
    else if (!r.includes('1')) pos.x = Math.max(pos.x, right + w);
    else pos.x = Math.min(Math.max(pos.x, left + w), right - w);
    return pos;
}

// 겹친 두 상자를 덜 겹친 방향으로 밀어낸다. fixed는 움직이지 않는다
function pushApart(bubbles, at, gap, fixed = () => false) {
    let worst = 0;
    for (let i = 0; i < bubbles.length; i++) for (let j = i + 1; j < bubbles.length; j++) {
        const p = bubbles[i], q = bubbles[j], a = at(p), b = at(q);
        const dx = b.x - a.x, dy = b.y - a.y;
        const ox = (p.w + q.w) / 2 + gap.x - Math.abs(dx), oy = (p.h + q.h) / 2 + gap.y - Math.abs(dy);
        if (ox <= 0 || oy <= 0) continue;
        worst = Math.max(worst, Math.min(ox, oy));
        const sp = fixed(p) ? 0 : fixed(q) ? 1 : 0.5, sq = fixed(q) ? 0 : 1 - sp;
        if (ox < oy) { const s = dx < 0 ? -1 : 1; a.x -= s * ox * sp; b.x += s * ox * sq; }
        else { const s = dy < 0 ? -1 : 1; a.y -= s * oy * sp; b.y += s * oy * sq; }
    }
    return worst;
}

function placeBubbles(bubbles, touch) {
    const { loose } = bubbleMemory;
    const pad = touch ? 9 + loose * 7 : 16 + loose * 44;                    // 영역이 과목 상자에서 떨어지는 거리
    const edge = pad / 2 + (touch ? 4 : 10);           // 선에서 상자까지
    const gap = touch ? { x: 6, y: 9 } : { x: 20, y: 17 };
    const groups = {};
    bubbles.forEach(b => (groups[b.region] = groups[b.region] || []).push(b));

    // 칸 크기: 과목 상자의 넓이에서 어림하고, 다 들어가지 않으면 조금씩 넓힌다
    const cell = (region, scale) => {
        const list = groups[region] || [];
        if (!list.length) return { w: 0, h: 0 };
        const area = list.reduce((n, b) => n + (b.w + gap.x) * (b.h + gap.y), 0) * 1.25 * scale;
        const widest = Math.max(...list.map(b => b.w)), tallest = Math.max(...list.map(b => b.h));
        if (touch && region !== '3') return { w: widest + 6, h: list.reduce((n, b) => n + b.h + gap.y, 0) + 4 };
        const w = touch ? widest + (list.length > 1 ? 210 : 6) : Math.max(widest + 10, Math.sqrt(area * (region === '3' ? 5 : 1.5)));
        return { w, h: Math.max(tallest + 6, area / w) };
    };
    let zone, spots;
    for (let scale = 1; scale < 4; scale *= 1.18) {
        const c = Object.fromEntries(['1', '12', '2', '13', '123', '23', '3'].map(r => [r, cell(r, scale)]));
        const width = Math.max(c['12'].w, c['123'].w), height = Math.max(c['13'].h, c['123'].h, c['23'].h);
        const lines = { left: -width / 2 - edge, right: width / 2 + edge, top: -height / 2 - edge, bottom: height / 2 + edge };
        // 겹친 과목이 없으면 가운데 칸을 좁힌다
        if (!width) { lines.left = -edge / 2; lines.right = edge / 2; }
        if (!height) { lines.top = -edge / 2; lines.bottom = edge / 2; }
        zone = { lines, edge, pad, loose, touch };
        const X = { l: r => lines.left - edge - c[r].w / 2, r: r => lines.right + edge + c[r].w / 2 };
        const up = r => lines.top - edge - c[r].h / 2;
        const center = {
            '1': [X.l('1'), up('1')], '12': [0, up('12')], '2': [X.r('2'), up('2')],
            '13': [X.l('13'), 0], '123': [0, 0], '23': [X.r('23'), 0], '3': [0, lines.bottom + edge + c['3'].h / 2]
        };
        spots = {};
        Object.entries(groups).forEach(([r, list]) => {
            list.sort((a, b) => a.item.term.localeCompare(b.item.term) || fieldRank(a.item.field) - fieldRank(b.item.field) || a.id.localeCompare(b.id));
            // 휴대폰의 좁은 칸은 한 줄로 세운다
            const tall = list.reduce((n, b) => n + b.h + gap.y, 0);
            let y = center[r][1] - tall / 2;
            if (touch && r !== '3') return list.forEach(b => { spots[b.id] = { x: center[r][0], y: y + (b.h + gap.y) / 2 }; y += b.h + gap.y; });
            list.forEach((b, i) => {
                const turn = i * 2.39996, far = Math.sqrt((i + 0.4) / list.length); // 해바라기 씨 배열
                spots[b.id] = { x: center[r][0] + Math.cos(turn) * far * c[r].w * 0.42, y: center[r][1] + Math.sin(turn) * far * c[r].h * 0.42 };
            });
        });
        let worst = 0;
        for (let step = 0; step < 420; step++) {
            const pull = step < 300 ? 0.02 * (1 - step / 300) : 0;
            bubbles.forEach(b => {
                if (touch && b.region !== '3') return;
                const p = spots[b.id], [cx, cy] = center[b.region];
                p.x += (cx - p.x) * pull; p.y += (cy - p.y) * pull;
            });
            worst = pushApart(bubbles, b => spots[b.id], gap);
            bubbles.forEach(b => keepInZone(b, spots[b.id], zone));
        }
        if (worst < Math.min(gap.x, gap.y) * 0.7) break;
    }
    return { zone, spots, gap };
}

/* ---------- 모양 ---------- */
const RING_POINTS = 168;

// 닫힌 선을 같은 간격의 점으로 다시 나눈다
function resampleRing(ring) {
    const top = ring.reduce((best, p, i) => (p.y < ring[best].y ? i : best), 0);
    const pts = [...ring.slice(top), ...ring.slice(0, top), ring[top]];
    const at = [0];
    for (let i = 1; i < pts.length; i++) at.push(at[i - 1] + Math.hypot(pts[i].x - pts[i - 1].x, pts[i].y - pts[i - 1].y));
    const total = at[at.length - 1] || 1;
    let k = 1;
    return Array.from({ length: RING_POINTS }, (_, i) => {
        const want = total * i / RING_POINTS;
        while (k < at.length - 1 && at[k] < want) k++;
        const t = (want - at[k - 1]) / (at[k] - at[k - 1] || 1);
        return { x: pts[k - 1].x + (pts[k].x - pts[k - 1].x) * t, y: pts[k - 1].y + (pts[k].y - pts[k - 1].y) * t };
    });
}

// 점에서 가장 가까운 과목 상자까지의 거리와 그 방향
function nearestBox(p, members) {
    let best = { d: Infinity, x: 0, y: 0 };
    for (const b of members) {
        const qx = Math.max(b.x - b.w / 2, Math.min(b.x + b.w / 2, p.x)), qy = Math.max(b.y - b.h / 2, Math.min(b.y + b.h / 2, p.y));
        const d = Math.hypot(p.x - qx, p.y - qy);
        if (d < best.d) best = { d, x: (p.x - qx) / (d || 1), y: (p.y - qy) / (d || 1), inside: d === 0 && b };
    }
    return best;
}

// 테두리의 잔굴곡을 지우고 큰 흐름만 남긴다. 낮은 진동수만 통과시키는 거르개를 미리 만들어 둔다
// 뒤로 갈수록 굴곡을 더 남긴다. 넓은 화면은 첫째부터, 영역이 좁고 긴 휴대폰은 둘째부터 쓴다
const makeRingFilter = detail => Array.from({ length: RING_POINTS }, (_, d) => {
    let sum = 1;
    for (let k = 1; k <= 55; k++) sum += 2 * Math.exp(-((k / detail) ** 4)) * Math.cos(2 * Math.PI * k * d / RING_POINTS);
    return sum / RING_POINTS;
});
const RING_FILTERS = [9, 11, 14, 18, 26, 36].map(makeRingFilter);
const softenRing = (ring, filter) => ring.map((_, i) => {
    let x = 0, y = 0;
    for (let j = 0; j < RING_POINTS; j++) {
        const f = filter[Math.abs(i - j)];
        x += ring[j].x * f; y += ring[j].y * f;
    }
    return { x, y };
});

// 과목 상자에 너무 가깝거나 상자를 가로지르는 점을 바깥으로 민다
function clearOfBoxes(p, members, least, out) {
    for (let i = 0; i < 4; i++) {
        const near = nearestBox(p, members);
        if (near.d >= least) return;
        if (near.inside) { p.x += out.x * 8; p.y += out.y * 8; }
        else { p.x += near.x * (least - near.d); p.y += near.y * (least - near.d); }
    }
}

// 건너편 과목 쪽으로 넘어가지 않게 한다. 건너편 상자는 선에서 edge만큼 떨어져 있다
function keepRegionSide(p, key, { lines, edge }) {
    const reach = edge - 3;
    if (key === 'value1') p.x = Math.min(p.x, lines.right + reach);
    if (key === 'value2') p.x = Math.max(p.x, lines.left - reach);
    if (key === 'value3') p.y = Math.max(p.y, lines.top - reach);
    else p.y = Math.min(p.y, lines.bottom + reach);
}

const outwardAt = (ring, i) => { // 위에서 시작해 시계 방향으로 도는 선의 바깥쪽
    const a = ring[(i + RING_POINTS - 1) % RING_POINTS], b = ring[(i + 1) % RING_POINTS], n = Math.hypot(b.x - a.x, b.y - a.y) || 1;
    return { x: (b.y - a.y) / n, y: -(b.x - a.x) / n };
};

// 떨어진 과목들을 가장 짧게 잇는 다리. 영역이 여러 조각으로 갈라지지 않게 한다
function getBridges(members) {
    const joined = [members[0]], rest = members.slice(1), bridges = [];
    const facing = (a, b, axis, size) => { // 두 상자가 마주 보는 곳의 좌표
        const low = Math.max(a[axis] - a[size] / 2, b[axis] - b[size] / 2), high = Math.min(a[axis] + a[size] / 2, b[axis] + b[size] / 2);
        if (low <= high) return [(low + high) / 2, (low + high) / 2];
        const s = b[axis] > a[axis] ? 1 : -1;
        return [a[axis] + s * a[size] / 2, b[axis] - s * b[size] / 2];
    };
    while (rest.length) {
        let best = null;
        joined.forEach(a => rest.forEach((b, i) => {
            const dx = Math.max(0, Math.abs(a.x - b.x) - (a.w + b.w) / 2), dy = Math.max(0, Math.abs(a.y - b.y) - (a.h + b.h) / 2), d = Math.hypot(dx, dy);
            if (!best || d < best.d) best = { d, a, b, i };
        }));
        const [x1, x2] = facing(best.a, best.b, 'x', 'w'), [y1, y2] = facing(best.a, best.b, 'y', 'h');
        if (best.d > 4) bridges.push({ x: x1, y: y1, dx: x2 - x1, dy: y2 - y1, len: best.d * best.d });
        joined.push(best.b);
        rest.splice(best.i, 1);
    }
    return bridges;
}

// 과목 둘레를 일정한 거리(pad)로 따라가는 등고선. 빈 곳은 비어 보이게 안으로 들어간다
function traceOutline(members, pad, loose) {
    const bridges = getBridges(members), neck = pad * 0.12, blend = pad * (1.3 + loose * 0.8); // neck: 다리를 상자 둘레보다 얼마나 가늘게 할지
    const cell = Math.max(5, pad * 0.5), m = pad + cell * 2;
    const x0 = Math.min(...members.map(b => b.x - b.w / 2)) - m, y0 = Math.min(...members.map(b => b.y - b.h / 2)) - m;
    const W = Math.ceil((Math.max(...members.map(b => b.x + b.w / 2)) + m - x0) / cell) + 1, H = Math.ceil((Math.max(...members.map(b => b.y + b.h / 2)) + m - y0) / cell) + 1;
    const near = new Float32Array(W * H).fill(1e4), next = new Float32Array(W * H).fill(1e4);
    // 물체마다 영향이 미치는 칸만 훑어 가장 가까운 거리 둘을 적는다
    const mark = (left, right, top, bottom, distance) => {
        const far = pad + blend, i1 = Math.min(W - 1, Math.ceil((right + far - x0) / cell)), j1 = Math.min(H - 1, Math.ceil((bottom + far - y0) / cell));
        for (let j = Math.max(0, Math.floor((top - far - y0) / cell)); j <= j1; j++) for (let i = Math.max(0, Math.floor((left - far - x0) / cell)); i <= i1; i++) {
            const d = distance(x0 + i * cell, y0 + j * cell), at = j * W + i;
            if (d < near[at]) { next[at] = near[at]; near[at] = d; } else if (d < next[at]) next[at] = d;
        }
    };
    members.forEach(b => mark(b.x - b.w / 2, b.x + b.w / 2, b.y - b.h / 2, b.y + b.h / 2, (x, y) => {
        const dx = Math.max(0, Math.abs(x - b.x) - b.w / 2), dy = Math.max(0, Math.abs(y - b.y) - b.h / 2);
        return Math.sqrt(dx * dx + dy * dy);
    }));
    bridges.forEach(c => mark(Math.min(c.x, c.x + c.dx), Math.max(c.x, c.x + c.dx), Math.min(c.y, c.y + c.dy), Math.max(c.y, c.y + c.dy), (x, y) => {
        const t = Math.max(0, Math.min(1, ((x - c.x) * c.dx + (y - c.y) * c.dy) / c.len));
        return Math.hypot(x - c.x - c.dx * t, y - c.y - c.dy * t) + neck;
    }));
    // 가까운 둘이 비슷한 거리면 조금 부풀려 사이를 매끄럽게 메운다. 음수가 안쪽
    const field = near.map((d, i) => { const h = Math.max(0, 1 - (next[i] - d) / blend); return d - h * h * blend * 0.25 - pad; });

    // 칸마다 등고선이 지나는 변을 짝지어 잇고, 가장 큰 고리를 고른다
    const links = new Map(), spot = new Map();
    const edge = (i, j, down) => {
        const key = (j * W + i) * 2 + down;
        if (!spot.has(key)) {
            const a = field[j * W + i], b = field[down ? (j + 1) * W + i : j * W + i + 1], t = a / (a - b);
            spot.set(key, { x: x0 + (i + (down ? 0 : t)) * cell, y: y0 + (j + (down ? t : 0)) * cell });
            links.set(key, []);
        }
        return key;
    };
    const join = (a, b) => { links.get(a).push(b); links.get(b).push(a); };
    for (let j = 0; j < H - 1; j++) for (let i = 0; i < W - 1; i++) {
        const at = j * W + i, tl = field[at] < 0, tr = field[at + 1] < 0, bl = field[at + W] < 0, br = field[at + W + 1] < 0;
        const cut = [];
        if (tl !== tr) cut.push(edge(i, j, 0));
        if (tr !== br) cut.push(edge(i + 1, j, 1));
        if (br !== bl) cut.push(edge(i, j + 1, 0));
        if (bl !== tl) cut.push(edge(i, j, 1));
        if (cut.length === 2) join(cut[0], cut[1]);
        else if (cut.length === 4) { if (tl) { join(cut[0], cut[1]); join(cut[2], cut[3]); } else { join(cut[0], cut[3]); join(cut[1], cut[2]); } }
    }
    let outline = null, largest = 0;
    const seen = new Set();
    for (const start of links.keys()) {
        if (seen.has(start)) continue;
        const loop = [];
        for (let key = start; key !== undefined; key = links.get(key).find(k => !seen.has(k))) { seen.add(key); loop.push(spot.get(key)); }
        const area = loop.reduce((n, p, i) => { const q = loop[(i + 1) % loop.length]; return n + p.x * q.y - q.x * p.y; }, 0) / 2;
        if (Math.abs(area) > largest) { largest = Math.abs(area); outline = area > 0 ? loop : loop.reverse(); }
    }
    return outline;
}

function getBlob(members, key, zone) {
    // 같은 과목을 감싼 테두리가 한 줄로 포개지지 않게 가치마다 간격을 조금씩 달리한다
    const pad = zone.pad + VALUE_KEYS.indexOf(key) * (zone.touch ? 2 : 5);
    const outline = resampleRing(traceOutline(members, pad, zone.loose));
    const holdsAll = ring => members.every(b => [[-1, -1], [1, -1], [1, 1], [-1, 1]].every(([sx, sy]) => isInsideRing({ x: b.x + sx * b.w / 2, y: b.y + sy * b.h / 2 }, ring)));
    for (const filter of RING_FILTERS.slice(Math.round((1 - zone.loose) * 4))) { // 넉넉할수록 굴곡을 완만하게
        let ring = softenRing(outline, filter);
        // 부드럽게 하다가 상자에 너무 붙은 곳은 다시 띄운다
        for (let round = 0; round < 3; round++) {
            ring = softenRing(ring.map((p, i) => {
                const q = { ...p };
                clearOfBoxes(q, members, pad * 0.6, outwardAt(ring, i));
                keepRegionSide(q, key, zone);
                return { x: p.x + (q.x - p.x) * 1.4, y: p.y + (q.y - p.y) * 1.4 };
            }), filter);
        }
        ring.forEach(p => keepRegionSide(p, key, zone));
        if (holdsAll(ring)) return ring;
    }
    outline.forEach(p => keepRegionSide(p, key, zone));
    return outline;
}

// 모양이 바뀌면 점의 시작 자리가 달라지므로 지난 장면의 점과 가장 가깝게 짝지어 돌려 놓는다
function alignRing(goal, old) {
    let best = 0, least = Infinity;
    for (let shift = 0; shift < RING_POINTS; shift++) {
        let sum = 0;
        for (let i = 0; i < RING_POINTS; i += 8) { const p = goal[(i + shift) % RING_POINTS]; sum += (p.x - old[i].x) ** 2 + (p.y - old[i].y) ** 2; }
        if (sum < least) { least = sum; best = shift; }
    }
    return [...goal.slice(best), ...goal.slice(0, best)];
}

// 테두리의 점마다 용수철을 달아 과목보다 조금 늦게 출렁이며 따라오게 한다
function flexRing(old, goal, members, key, zone) {
    if (!old) return { ring: goal.map(p => ({ ...p, vx: 0, vy: 0 })), speed: 0 };
    goal = alignRing(goal, old);
    let speed = 0;
    const ring = goal.map((to, i) => {
        const p = old[i], vx = (p.vx + (to.x - p.x) * 0.3) * 0.72, vy = (p.vy + (to.y - p.y) * 0.3) * 0.72;
        return { x: p.x + vx, y: p.y + vy, vx, vy };
    });
    // 늦게 따라오더라도 과목을 테두리 밖에 두고 가지는 않는다. 밀린 자국은 둘레에 고르게 편다
    ring.forEach((p, i) => clearOfBoxes(p, members, Math.min(zone.pad * 0.4, nearestBox(goal[i], members).d), outwardAt(goal, i)));
    const lag = softenRing(ring.map((p, i) => ({ x: p.x - goal[i].x, y: p.y - goal[i].y })), RING_FILTERS[2]);
    ring.forEach((p, i) => {
        p.x = goal[i].x + lag[i].x;
        p.y = goal[i].y + lag[i].y;
        keepRegionSide(p, key, zone);
        speed = Math.max(speed, Math.hypot(p.x - old[i].x, p.y - old[i].y));
    });
    return { ring, speed };
}

function blobPath(ring) {
    const n = ring.length, f = v => v.toFixed(1);
    return `M${f(ring[0].x)} ${f(ring[0].y)}${ring.map((p1, i) => {
        const p0 = ring[(i + n - 1) % n], p2 = ring[(i + 1) % n], p3 = ring[(i + 2) % n];
        return `C${f(p1.x + (p2.x - p0.x) / 6)} ${f(p1.y + (p2.y - p0.y) / 6)} ${f(p2.x - (p3.x - p1.x) / 6)} ${f(p2.y - (p3.y - p1.y) / 6)} ${f(p2.x)} ${f(p2.y)}`;
    }).join('')}Z`;
}

function isInsideRing(point, ring) {
    let inside = false;
    for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
        const a = ring[i], b = ring[j];
        if ((a.y > point.y) !== (b.y > point.y) && point.x < (b.x - a.x) * (point.y - a.y) / (b.y - a.y) + a.x) inside = !inside;
    }
    return inside;
}

// 상자 테두리에서 시작해 상자 테두리에서 끝나는 휜 선
function linkPath({ a, b, type }) {
    const dx = b.x - a.x, dy = b.y - a.y, bend = type === 'term' ? 0.12 : -0.2;
    const c = { x: (a.x + b.x) / 2 - dy * bend, y: (a.y + b.y) / 2 + dx * bend };
    const rim = box => {
        const ux = c.x - box.x, uy = c.y - box.y;
        const t = Math.min((box.w / 2 + 3) / (Math.abs(ux) || 1e-6), (box.h / 2 + 3) / (Math.abs(uy) || 1e-6), 0.95);
        return `${(box.x + ux * t).toFixed(1)} ${(box.y + uy * t).toFixed(1)}`;
    };
    return `M${rim(a)}Q${c.x.toFixed(1)} ${c.y.toFixed(1)} ${rim(b)}`;
}

/* ---------- 화면 ---------- */
function drawValueMap(items) {
    const assigned = items.filter(i => i.values.length), rest = items.length - assigned.length;
    const touch = isTouchLayout();
    if (!assigned.length) return `<div class="value-empty"><strong>아직 공통가치에 배정된 과목이 없습니다.</strong><br>${touch ? '컴퓨터에서 배정하면 버블 그래프가 나타납니다.' : '「눌러서 배정」에서 과목마다 가치를 고르면 버블 그래프가 나타납니다.'}</div>`;
    return `<div class="bubble-graph"><svg role="group" aria-label="공통가치별 과목 버블 그래프"></svg>
            <div class="bubble-bar"><div class="bubble-tools"><button type="button" data-zoom="0.8" aria-label="축소">−</button><button type="button" data-zoom="1.25" aria-label="확대">+</button><button type="button" data-reset title="옮긴 과목을 제자리로 돌리고 전체를 보여 줍니다">처음 배치</button></div>
            <div class="bubble-legend"><button type="button" data-link-type="term" aria-pressed="${graphState.link === 'term'}"><i></i>학년-학기 연결</button><button type="button" data-link-type="field" aria-pressed="${graphState.link === 'field'}"><i class="dashed"></i>과목분류 연결</button></div>
            <span class="bubble-loose" title="테두리 여유: 왼쪽 바짝, 오른쪽 넉넉"><input type="range" min="0" max="100" step="5" value="${Math.round(bubbleMemory.loose * 100)}" aria-label="테두리 여유"></span></div>
            <div class="bubble-tip" hidden></div></div>
        ${valueDetail(items, `배정된 과목 ${assigned.length}개, 두 가치 이상에 속한 과목 ${assigned.filter(i => i.values.length > 1).length}개.${rest ? ` 배정 안 된 ${rest}개는 그래프에 없습니다.` : ''} ${touch ? '과목이나 영역을 눌러 보세요.' : '과목이나 영역을 누르거나 끌어 보세요.'}`)}`;
}

function mountValueGraph(box, items) {
    if (bubbleGraph) cancelAnimationFrame(bubbleGraph.frame);
    const root = box.querySelector('.bubble-graph');
    const before = bubbleGraph;
    bubbleGraph = null;
    if (!root) return;
    const touch = isTouchLayout(), svg = root.querySelector('svg');
    const bubbles = makeBubbles(items, touch);
    const { zone, spots, gap } = placeBubbles(bubbles, touch);
    const g = bubbleGraph = { root, svg, bubbles, zone, spots, gap, touch, links: getBubbleLinks(bubbles), rings: before?.touch === touch ? { ...before.rings } : {}, drag: null, frame: 0, map: new Map(bubbles.map(b => [b.id, b])) };

    // 끌어 둔 자리는 소속이 그대로일 때만 되살린다
    bubbles.forEach(b => {
        const kept = bubbleMemory.homes[b.id];
        const p = kept?.region === b.region && kept.touch === touch ? { x: kept.x, y: kept.y } : { ...spots[b.id] };
        b.home = keepInZone(b, p, zone);
    });
    settleHomes(g);
    // 처음 나타날 때는 안쪽에서 퍼져 나오고, 다시 그릴 때는 있던 자리에서 이어진다
    const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
    bubbles.forEach(b => {
        const old = before?.touch === touch && before.map.get(b.id);
        const from = calm ? b.home : old || { x: b.home.x * 0.55, y: b.home.y * 0.55 };
        b.x = from.x; b.y = from.y;
        keepInZone(b, b, zone);
    });

    const colors = [...new Set(['#a9b1bb', '#2f3742', ...Object.values(SUBJECT_BORDER)])];
    const arrow = color => `arrow-${color.slice(1)}`;
    svg.innerHTML = `<defs>${colors.map(c => `<marker id="${arrow(c)}" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="${touch ? 5 : 8}" markerHeight="${touch ? 5 : 8}" markerUnits="userSpaceOnUse" orient="auto-start-reverse"><path d="M0 1L9 5L0 9z" fill="${c}"/></marker>`).join('')}</defs>
        <g class="bubble-view"><g class="bubble-regions">${VALUE_KEYS.map(k => `<path data-region="${k}" fill="${VALUE_STYLE[k].color}" stroke="${VALUE_STYLE[k].color}"/>`).join('')}</g>
        <g class="bubble-links">${g.links.map((l, i) => `<path data-link="${i}" class="${l.type}"/>`).join('')}</g>
        <g class="bubble-hits">${touch ? '' : g.links.map((l, i) => `<path data-hit="${i}"/>`).join('')}</g>
        <g class="bubble-nodes">${bubbles.map(b => {
            const c = getItemColor(b.item);
            return `<g class="bubble" role="button" tabindex="0" data-course="${escapeHtml(b.id)}" data-field="${escapeHtml(b.item.course.subjectType || b.item.field || '')}" data-category="${escapeHtml(b.item.course.category || '')}" data-focus="m|${escapeHtml(b.id)}" aria-pressed="${graphState.node === b.id}" aria-label="${escapeHtml(`${b.item.course.courseName}, ${b.item.values.map(valueName).join(', ')}`)}" style="--line:${c.line}">
                <rect x="${-b.w / 2}" y="${-b.h / 2}" width="${b.w}" height="${b.h}" rx="${touch ? 8 : 11}" fill="${c.fill}" stroke="${c.line}" stroke-width="${b.border * (touch ? 0.6 : 1)}"/>
                ${b.lines.map((t, i) => `<text y="${(i - (b.lines.length - 1) / 2) * b.size * 1.2 + b.size * 0.36}" font-size="${b.size}">${escapeHtml(t)}</text>`).join('')}</g>`;
        }).join('')}</g>
        <g class="bubble-titles">${VALUE_KEYS.map(k => `<text role="button" tabindex="0" data-region-title="${k}" data-focus="r|${k}" fill="${VALUE_STYLE[k].color}" font-size="${touch ? 14 : 24}">${VALUE_STYLE[k].name} ${bubbles.filter(b => b.item.values.includes(k)).length}</text>`).join('')}</g></g>`;
    g.view = svg.querySelector('.bubble-view');
    g.nodeEls = [...svg.querySelectorAll('.bubble')];
    g.linkEls = [...svg.querySelectorAll('[data-link]')];
    g.hitEls = [...svg.querySelectorAll('[data-hit]')];
    g.arrow = arrow;

    fitBubbles(g, { keep: bubbleMemory.view });
    paintBubbles(g, true);
    bindBubbles(g);
    wakeBubbles(g);
}

const membersOf = (g, key) => g.bubbles.filter(b => b.item.values.includes(key));

// 테두리 여유가 달라지면 칸 사이도 달라지므로 자리를 다시 잡고, 있던 자리에서 부드럽게 옮겨 간다
function reshapeBubbles(g) {
    Object.assign(g, placeBubbles(g.bubbles, g.touch));
    g.bubbles.forEach(b => { b.home = keepInZone(b, { ...(bubbleMemory.homes[b.id] ? b.home : g.spots[b.id]) }, g.zone); });
    settleHomes(g);
    if (!bubbleMemory.view) fitBubbles(g, { sameHeight: !g.touch });
    g.flex = 1;
    wakeBubbles(g);
}

// 끌어 놓은 자리끼리 겹치지 않게 고른다. 비좁아 풀리지 않는 칸은 처음 배치로 돌린다
function settleHomes(g, fixed) {
    const relax = () => {
        for (let i = 0; i < 160; i++) {
            const worst = pushApart(g.bubbles, b => b.home, { x: g.gap.x * 0.4, y: g.gap.y * 0.4 }, fixed);
            g.bubbles.forEach(b => keepInZone(b, b.home, g.zone));
            if (worst < 0.5) return;
        }
    };
    relax();
    if (fixed) return;
    const crowded = new Set();
    g.bubbles.forEach((p, i) => g.bubbles.slice(i + 1).forEach(q => {
        if ((p.w + q.w) / 2 - Math.abs(p.home.x - q.home.x) > 1 && (p.h + q.h) / 2 - Math.abs(p.home.y - q.home.y) > 1) crowded.add(p.region).add(q.region);
    }));
    if (!crowded.size) return;
    g.bubbles.forEach(b => { if (crowded.has(b.region)) b.home = { ...g.spots[b.id] }; });
    relax();
}

function fitBubbles(g, { keep, sameHeight } = {}) {
    const { bubbles, zone: { pad }, touch, root, svg } = g;
    const m = pad * 1.28 + (touch ? 7 : 24), title = touch ? 24 : 44;
    const l = Math.min(...bubbles.map(b => b.home.x - b.w / 2)) - m, r = Math.max(...bubbles.map(b => b.home.x + b.w / 2)) + m;
    const t = Math.min(...bubbles.map(b => b.home.y - b.h / 2)) - m - title;
    const b = Math.max(...bubbles.map(n => n.home.y + n.h / 2)) + m + (touch ? title + 8 : title);
    const width = root.clientWidth || 1000;
    const full = document.fullscreenElement ? innerHeight - 160 : touch ? 3200 : Math.max(460, Math.min(800, innerHeight - 90));
    const height = sameHeight ? svg.clientHeight : isFitActive() ? getGraphRoom(root) : Math.round(Math.max(touch ? 260 : 420, Math.min(full, (b - t) * Math.min(touch ? 1.15 : 1.1, width / (r - l)))));
    svg.setAttribute('height', height);
    svg.setAttribute('viewBox', `0 0 ${width} ${height}`);
    g.min = Math.min(touch ? 1.15 : 1.1, width / (r - l), height / (b - t));
    g.fit = { k: g.min, x: width / 2 - (l + r) / 2 * g.min, y: height / 2 - (t + b) / 2 * g.min };
    g.width = width;
    if (sameHeight) glideBubbleView(g, g.fit);
    else setBubbleView(g, keep && keep.width === width ? keep : g.fit);
}

function setBubbleView(g, view) {
    g.at = { k: view.k, x: view.x, y: view.y };
    g.view.setAttribute('transform', `translate(${view.x.toFixed(1)} ${view.y.toFixed(1)}) scale(${view.k.toFixed(4)})`);
}

function glideBubbleView(g, to, step = 0) {
    if (!step) g.glide = to;
    if (g.glide !== to) return; // 새로 맞출 자리가 생겼다
    const from = g.at, t = step >= 14 ? 1 : 0.22;
    setBubbleView(g, { k: from.k + (to.k - from.k) * t, x: from.x + (to.x - from.x) * t, y: from.y + (to.y - from.y) * t });
    if (t < 1 && !g.drag) requestAnimationFrame(() => glideBubbleView(g, to, step + 1));
}

function zoomBubbles(g, factor, center) {
    const k = Math.max(g.min, Math.min(3, g.at.k * factor));
    const c = center || { x: g.width / 2, y: g.svg.clientHeight / 2 };
    const next = k <= g.min * 1.001 ? g.fit : { k, x: c.x - (c.x - g.at.x) * k / g.at.k, y: c.y - (c.y - g.at.y) * k / g.at.k };
    setBubbleView(g, next);
    bubbleMemory.view = next === g.fit ? null : { ...next, width: g.width };
}

/* ---------- 움직임 ---------- */
function stepBubbles(g) {
    const { drag, zone } = g;
    const held = b => !!drag?.moved && drag.set.has(b);
    let speed = 0;
    g.bubbles.forEach(b => {
        if (held(b)) return;
        // 끌리는 과목과 이어진 과목은 살짝 따라온다
        const tug = drag?.moved && drag.near.has(b) ? 0.14 : 0;
        const tx = b.home.x + (tug ? drag.dx * tug : 0), ty = b.home.y + (tug ? drag.dy * tug : 0);
        b.vx = (b.vx + (tx - b.x) * 0.045) * 0.8;
        b.vy = (b.vy + (ty - b.y) * 0.045) * 0.8;
        b.x += b.vx; b.y += b.vy;
        speed = Math.max(speed, Math.abs(b.vx) + Math.abs(b.vy), Math.hypot(tx - b.x, ty - b.y) * 0.1);
    });
    if (drag?.moved) for (let i = 0; i < 3; i++) {
        pushApart(g.bubbles, b => b, { x: 8, y: 8 }, b => held(b));
        g.bubbles.forEach(b => keepInZone(b, b, zone));
    }
    g.bubbles.forEach(b => keepInZone(b, b, zone));
    return speed;
}

// 움직일 일이 있을 때만 돌고, 자리를 잡으면 멈춘다
function wakeBubbles(g) {
    if (g.frame) return;
    const tick = () => {
        g.frame = 0;
        if (bubbleGraph !== g || !g.root.isConnected) return;
        const speed = Math.max(stepBubbles(g), g.flex || 0);
        const rest = speed < 0.05 && !g.drag?.moved;
        if (rest) g.bubbles.forEach(b => { b.x = b.home.x; b.y = b.home.y; b.vx = b.vy = 0; });
        paintBubbles(g, !rest);
        if (!rest) g.frame = requestAnimationFrame(tick);
    };
    g.frame = requestAnimationFrame(tick);
}

function paintBubbles(g, moving) {
    g.flex = 0;
    g.bubbles.forEach((b, i) => g.nodeEls[i].setAttribute('transform', `translate(${b.x.toFixed(1)} ${b.y.toFixed(1)})`));
    g.links.forEach((l, i) => {
        const d = linkPath(l);
        g.linkEls[i].setAttribute('d', d);
        g.hitEls[i]?.setAttribute('d', d);
    });
    VALUE_KEYS.forEach(k => {
        const members = membersOf(g, k), title = g.svg.querySelector(`[data-region-title="${k}"]`);
        title.style.display = members.length ? '' : 'none';
        if (!members.length) { g.rings[k] = null; return; }
        const goal = getBlob(members, k, g.zone);
        const { ring, speed } = flexRing(moving && g.rings[k], goal, members, k, g.zone);
        g.rings[k] = ring;
        g.flex = Math.max(g.flex, speed);
        g.svg.querySelector(`[data-region="${k}"]`).setAttribute('d', blobPath(ring));
        // 이름은 영역 바깥 모서리에: 환경 왼쪽 위, 기술 오른쪽 위, 창의 아래
        const ys = ring.map(p => p.y), xs = ring.map(p => p.x), end = k === 'value3' ? Math.max(...ys) : Math.min(...ys);
        const near = ring.filter(p => Math.abs(p.y - end) < 6), mid = near.reduce((n, p) => n + p.x, 0) / near.length;
        const left = Math.min(...xs), right = Math.max(...xs), touch = g.touch;
        title.setAttribute('text-anchor', k === 'value1' ? 'start' : k === 'value2' ? 'end' : 'middle');
        title.setAttribute('x', k === 'value1' ? left + 4 : k === 'value2' ? right - 4 : mid);
        title.setAttribute('y', k === 'value3' ? end + (touch ? 19 : 32) : end - (touch ? 8 : 14));
    });
    // 과목이 적어 두 영역이 가까우면 위쪽 이름 둘이 겹치므로 벌린다
    if (g.rings.value1 && g.rings.value2) {
        const [a, b] = ['value1', 'value2'].map(k => g.svg.querySelector(`[data-region-title="${k}"]`)), size = g.touch ? 14 : 24;
        const x = [a, b].map(t => Number(t.getAttribute('x'))), y = [a, b].map(t => Number(t.getAttribute('y')));
        const over = x[0] + (measureBubbleText(a.textContent, size) + measureBubbleText(b.textContent, size)) * 1.04 + size - x[1];
        if (over > 0 && Math.abs(y[0] - y[1]) < size * 1.3) { a.setAttribute('x', x[0] - over / 2); b.setAttribute('x', x[1] + over / 2); }
    }
}

/* ---------- 조작 ---------- */
function bindBubbles(g) {
    const { svg, root, touch } = g;
    const local = e => { const r = svg.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; };
    const world = p => ({ x: (p.x - g.at.x) / g.at.k, y: (p.y - g.at.y) / g.at.k });
    const regionsAt = p => VALUE_KEYS.filter(k => g.rings[k] && isInsideRing(p, g.rings[k]));
    const tip = root.querySelector('.bubble-tip');
    let skipClick = false;

    svg.addEventListener('pointerdown', e => {
        if (touch || e.button) return;
        skipClick = false;
        const at = local(e), p = world(at), id = e.target.closest('.bubble')?.dataset.course;
        const inside = regionsAt(p), key = inside.includes(graphState.value) ? graphState.value : inside[0];
        const set = new Set(id ? [g.map.get(id)] : key ? membersOf(g, key) : []);
        const near = new Set(id ? g.links.filter(l => l.type !== 'inner').flatMap(l => l.a.id === id ? [l.b] : l.b.id === id ? [l.a] : []) : []);
        g.drag = { at, p, set, near, view: { ...g.at }, from: new Map([...set].map(b => [b, { x: b.x, y: b.y }])), moved: false, dx: 0, dy: 0 };
        svg.setPointerCapture(e.pointerId);
    });
    svg.addEventListener('pointermove', e => {
        const d = g.drag, at = local(e);
        if (!d) return hover(e, at);
        if (!d.moved && Math.hypot(at.x - d.at.x, at.y - d.at.y) < 4) return;
        d.moved = true;
        tip.hidden = true;
        svg.classList.add('dragging');
        if (!d.set.size) {
            setBubbleView(g, { k: d.view.k, x: d.view.x + at.x - d.at.x, y: d.view.y + at.y - d.at.y });
            bubbleMemory.view = { ...g.at, width: g.width };
            return;
        }
        // 화면 밖으로 끌고 나가 잃어버리지 않게 한다
        const within = (move, low, high) => Math.max(Math.min(0, low), Math.min(Math.max(0, high), move));
        const from = [...d.from], a = world({ x: 6, y: 6 }), z = world({ x: g.width - 6, y: svg.clientHeight - 6 });
        const low = (axis, size) => a[axis] - Math.min(...from.map(([b, s]) => s[axis] - b[size] / 2));
        const high = (axis, size) => z[axis] - Math.max(...from.map(([b, s]) => s[axis] + b[size] / 2));
        d.dx = within((at.x - d.at.x) / g.at.k, low('x', 'w'), high('x', 'w'));
        d.dy = within((at.y - d.at.y) / g.at.k, low('y', 'h'), high('y', 'h'));
        d.from.forEach((s, b) => { b.x = s.x + d.dx; b.y = s.y + d.dy; keepInZone(b, b, g.zone); });
        wakeBubbles(g);
    });
    const drop = e => {
        const d = g.drag;
        if (!d) return;
        g.drag = null;
        svg.classList.remove('dragging');
        skipClick = d.moved;
        // 잡았다 놓은 것을 누른 것으로 치려면 포인터가 잡혀 있던 대상을 직접 찾아야 한다
        if (!d.moved) { if (e.type === 'pointerup') press(d.set.size === 1 && document.elementFromPoint(e.clientX, e.clientY)?.closest('.bubble'), d.p, e); skipClick = true; return; }
        if (!d.set.size) return;
        d.set.forEach(b => { b.home = { x: b.x, y: b.y }; b.vx = b.vy = 0; });
        settleHomes(g, b => d.set.size === 1 && d.set.has(b));
        settleHomes(g);
        g.bubbles.forEach(b => {
            if (d.set.has(b) || Math.hypot(b.home.x - g.spots[b.id].x, b.home.y - g.spots[b.id].y) > 1) bubbleMemory.homes[b.id] = { ...b.home, region: b.region, touch };
            else delete bubbleMemory.homes[b.id]; // 처음 자리로 돌아간 과목
        });
        // 확대해 보던 중이 아니면 옮긴 과목과 이름표까지 다시 화면에 들어오게 한다
        if (!bubbleMemory.view) fitBubbles(g, { sameHeight: true });
        wakeBubbles(g);
    };
    svg.addEventListener('pointerup', drop);
    svg.addEventListener('pointercancel', drop);

    // 과목은 고르고, 영역은 겹친 곳을 거듭 누르면 차례로 고른다. 빈 곳은 해제
    function press(node, p, e) {
        const title = e.target.closest?.('[data-region-title]') || document.elementFromPoint(e.clientX, e.clientY)?.closest('[data-region-title]');
        if (node) return chooseBubble(node.dataset.course);
        if (title) return selectValue(title.dataset.regionTitle);
        const hits = regionsAt(p);
        graphState.value = hits[hits.indexOf(graphState.value) + 1] || null;
        graphState.hoverValue = null;
        if (graphState.node) return chooseBubble(null);
        applyGraphState();
    }
    // 마우스는 pointerup에서 처리했으므로 여기서는 손가락과 키보드만 받는다
    svg.addEventListener('click', e => {
        e.stopPropagation();
        if (skipClick) { skipClick = false; return; }
        press(e.target.closest('.bubble'), world(local(e)), e);
    });

    function hover(e, at) {
        if (touch) return;
        const id = e.target.closest('.bubble')?.dataset.course || null;
        const link = !id && e.target.dataset?.hit ? Number(e.target.dataset.hit) : null;
        const title = e.target.closest('[data-region-title]')?.dataset.regionTitle;
        const inside = id ? [] : regionsAt(world(at));
        const value = title || (link === null && inside.length === 1 ? inside[0] : null); // 겹친 곳에서는 어느 하나로 단정하지 않는다
        svg.style.cursor = id || inside.length ? 'grab' : 'move';
        tip.hidden = link === null;
        if (link !== null) {
            tip.textContent = g.links[link].title;
            tip.style.transform = `translate(${at.x + 12}px, ${at.y + 14}px)`;
        }
        if (id === graphState.hoverNode && link === graphState.hoverLink && value === graphState.hoverValue) return;
        Object.assign(graphState, { hoverNode: id, hoverLink: link, hoverValue: value });
        applyGraphState();
    }
    svg.addEventListener('pointerleave', () => {
        if (g.drag) return;
        tip.hidden = true;
        Object.assign(graphState, { hoverNode: null, hoverLink: null, hoverValue: null });
        applyGraphState();
    });
    // 휠로 확대·축소. 다 줄인 뒤에는 페이지가 내려간다
    svg.addEventListener('wheel', e => {
        if (touch || (e.deltaY > 0 && g.at.k <= g.min * 1.001)) return;
        e.preventDefault();
        zoomBubbles(g, Math.exp(-Math.max(-120, Math.min(120, e.deltaY)) * 0.0016), local(e));
    }, { passive: false });

    root.querySelector('.bubble-loose input').addEventListener('input', e => {
        bubbleMemory.loose = Number(e.target.value) / 100;
        try { localStorage.setItem('bubbleLoose', bubbleMemory.loose); } catch (error) { /* 다음에 처음 값으로 열릴 뿐이다 */ }
        reshapeBubbles(g);
    });
    root.querySelectorAll('[data-zoom]').forEach(b => { b.onclick = () => zoomBubbles(g, Number(b.dataset.zoom)); });
    root.querySelector('[data-reset]').onclick = () => {
        bubbleMemory.homes = {};
        bubbleMemory.view = null;
        g.bubbles.forEach(b => { b.home = { ...g.spots[b.id] }; });
        fitBubbles(g);
        wakeBubbles(g);
    };
    root.querySelectorAll('[data-link-type]').forEach(b => {
        b.onclick = () => { graphState.link = graphState.link === b.dataset.linkType ? null : b.dataset.linkType; applyGraphState(); };
    });
}

function chooseBubble(id) {
    graphState.node = graphState.node === id ? null : id;
    graphState.hoverNode = null;
    if (id) graphState.value = null;
    drawValueView();
}

// 고르거나 가리킨 것과 이어진 과목만 진하게, 나머지는 흐리게. 아래 표의 제목 칸과도 맞춘다
function applyGraphState() {
    const g = bubbleGraph;
    if (g?.root.isConnected) {
        const focus = g.map.has(graphState.hoverNode) ? graphState.hoverNode : g.map.has(graphState.node) ? graphState.node : null;
        const link = g.links[graphState.hoverLink ?? -1];
        const value = !focus && !link ? graphState.hoverValue || graphState.value : null;
        const mine = l => link ? l === link : focus ? l.a.id === focus || l.b.id === focus : value ? l.type !== 'term' && l.a.item.values.includes(value) && l.b.item.values.includes(value) : graphState.link ? l.type === graphState.link : null;
        const any = !!(link || focus || value || graphState.link);
        const near = new Set([focus]);
        g.links.forEach((l, i) => {
            const on = any && mine(l), color = !on ? '#a9b1bb' : l.type === 'term' ? '#2f3742' : SUBJECT_BORDER[l.a.item.field] || '#2f3742';
            if (on) { near.add(l.a.id); near.add(l.b.id); }
            const el = g.linkEls[i];
            el.setAttribute('stroke', color);
            el.setAttribute('marker-start', `url(#${g.arrow(color)})`);
            el.setAttribute('marker-end', `url(#${g.arrow(color)})`);
            el.classList.toggle('on', !!on);
            el.classList.toggle('dim', any && !on);
        });
        g.bubbles.forEach((b, i) => {
            const on = link || focus ? near.has(b.id) : value ? b.item.values.includes(value) : true;
            g.nodeEls[i].classList.toggle('dim', !on);
            g.nodeEls[i].classList.toggle('near', any && on && !graphState.link);
            g.nodeEls[i].classList.toggle('focus', b.id === focus);
        });
        VALUE_KEYS.forEach(k => {
            const state = graphState.value === k ? 'selected' : graphState.hoverValue === k ? 'hover' : '';
            g.svg.querySelector(`[data-region="${k}"]`).setAttribute('class', state);
            const title = g.svg.querySelector(`[data-region-title="${k}"]`);
            title.setAttribute('class', state);
            title.setAttribute('aria-pressed', graphState.value === k);
        });
        g.root.querySelectorAll('[data-link-type]').forEach(b => b.setAttribute('aria-pressed', graphState.link === b.dataset.linkType));
    }
    document.querySelectorAll('#commonValuesTable thead th[data-value-key]').forEach(th => {
        th.classList.toggle('selected', graphState.value === th.dataset.valueKey);
    });
    VALUE_KEYS.forEach(key => document.querySelectorAll(`#commonValuesTable .col-${key}`).forEach(td => {
        td.classList.toggle('selected-group', graphState.value === key);
    }));
}

function selectValue(key) {
    graphState.value = graphState.value === key ? null : key;
    graphState.hoverValue = null;
    if (graphState.node) return chooseBubble(null);
    applyGraphState();
}

// 표의 가치 제목: 가리키면 그래프에서 밝히고, 누르면 고정한다
document.addEventListener('DOMContentLoaded', () => {
    document.querySelectorAll('#commonValuesTable thead th[data-value-key]').forEach(th => {
        const key = th.dataset.valueKey;
        th.style.cursor = 'pointer';
        th.addEventListener('mouseenter', () => { graphState.hoverValue = key; applyGraphState(); });
        th.addEventListener('mouseleave', () => { graphState.hoverValue = null; applyGraphState(); });
        th.addEventListener('click', () => selectValue(key));
    });
});
