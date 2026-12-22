/* 공통가치 그래프

   읽는 법: 색 영역 하나가 공통가치 하나다. 영역 안에 있는 과목은 모두 그 가치에 속하고,
   속하지 않은 과목은 절대 영역 안에 놓이지 않는다. 두 영역이 겹친 곳은 두 가치에 모두 속한 과목이다.

   만드는 순서
   1. buildGraphModel   표의 배정(commonValuesCopiedBlocks 등)에서 과목과 소속 가치를 모은다.
   2. layoutGraph       소속 조합마다 정해진 칸에 과목을 줄지어 놓는다. (물리 시뮬레이션 없음)
   3. drawValueRegions  가치마다 소속 과목을 감싸는 볼록 영역을 그린다.
   4. applyGraphState   선택·가리키기·선 보기 상태에 맞춰 흐림과 연결선을 바꾼다. */

const VALUE_KEYS = ['value1', 'value2', 'value3'];
const VALUE_STYLE = {
    value1: { name: '환경의 지속가능성', color: '#1976d2', fill: 'rgba(25,118,210,0.10)', pad: 20 },
    value2: { name: '미래기술의 활용', color: '#d81b60', fill: 'rgba(216,27,96,0.09)', pad: 27 },
    value3: { name: '창의적 문제해결', color: '#388e3c', fill: 'rgba(56,142,60,0.11)', pad: 34 }
};

/* 소속 조합별 칸 [행, 열].
      가치1 | 1과 2 | 가치2
      1과 3 | 모두  | 2와 3
            | 가치3 |
   어느 가치든 자기 칸들만으로 볼록한 모양이 되므로, 감싼 영역에 남의 과목이 들어올 수 없다. */
const REGION_CELL = {
    '1': [0, 0], '12': [0, 1], '2': [0, 2],
    '13': [1, 0], '123': [1, 1], '23': [1, 2],
    '3': [2, 1]
};

const SUBJECT_BORDER = {
    '설계': '#9e9e9e', '디지털': '#a1887f', '역사': '#d84315', '이론': '#00897b', '도시': '#c2185b',
    '사회': '#5e35b1', '기술': '#ef6c00', '실무': '#43a047', '비교과': '#7c9a54'
};
const CATEGORY_BORDER = {
    '교양': '#6c757d', '건축적사고': '#1976d2', '설계': '#c62828', '기술': '#f57c00', '실무': '#388e3c', '기타': '#7b1fa2'
};

// 휴대폰에서는 상자를 좁고 높게, 칸마다 한 줄로 세워 글자를 읽을 수 있게 한다
const isTouchLayout = () => window.matchMedia('(max-width: 768px), (pointer: coarse)').matches;
const getNodeBox = () => isTouchLayout() ? { width: 112, height: 50, gapX: 8, gapY: 8 } : { width: 132, height: 36, gapX: 14, gapY: 14 };
const getRegionGap = () => isTouchLayout() ? { x: 44, y: 84 } : { x: 100, y: 96 };

let valueGraph = null;               // 지금 그려진 그래프 { network, nodes, edges, model }
let movedNodePositions = {};         // 사용자가 끌어 옮긴 자리 { id: { x, y, region } }
const graphState = { hoverNode: null, node: null, hoverValue: null, value: null, showSemester: false, showSubject: false };

/* ---------- 1. 데이터 ---------- */
function buildGraphModel() {
    const items = new Map();
    const add = (id, valueKey) => {
        if (!items.has(id)) {
            const course = courses.find(c => c.id === id);
            if (!course && !id.startsWith('extracurricular-')) return; // 지워진 과목
            const label = course ? course.courseName : id.replace('extracurricular-', '').trim();
            if (!label) return;
            items.set(id, {
                id, label, values: new Set(),
                subject: course ? course.subjectType : '비교과',
                category: course ? course.category : '기타',
                semester: course ? course.yearSemester : '',
                credits: course ? course.credits : null,
                required: course ? course.isRequired : ''
            });
        }
        items.get(id).values.add(valueKey);
    };
    VALUE_KEYS.forEach(key => {
        Object.values(commonValuesCopiedBlocks || {}).forEach(cells => (cells?.[key] || []).forEach(id => add(id, key)));
        [...(extracurricularTexts?.[key] || []), ...(extracurricularBlocks?.[key] || [])]
            .forEach(name => name && add(`extracurricular-${name}`, key));
    });

    const list = [...items.values()];
    list.forEach(item => { item.region = VALUE_KEYS.filter(k => item.values.has(k)).map(k => k.slice(-1)).join(''); });

    const links = [];
    list.forEach((a, i) => list.slice(i + 1).forEach(b => {
        if (a.semester && a.semester === b.semester) links.push({ from: a.id, to: b.id, type: 'semester' });
        // 같은 분야인데 소속 가치가 다른 과목: 가치 사이를 잇는 다리
        if (a.subject && a.subject === b.subject && a.region !== b.region) links.push({ from: a.id, to: b.id, type: 'subject' });
    }));
    return { list, links };
}

/* ---------- 2. 배치 ---------- */
function layoutGraph(list) {
    const NODE_BOX = getNodeBox(), REGION_GAP = getRegionGap(), touch = isTouchLayout();
    const clusters = {};
    list.forEach(item => (clusters[item.region] = clusters[item.region] || []).push(item));

    const subjectOrder = Object.keys(SUBJECT_BORDER);
    const colWidth = [0, 0, 0], rowHeight = [0, 0, 0];
    Object.entries(clusters).forEach(([region, members]) => {
        members.sort((a, b) => subjectOrder.indexOf(a.subject) - subjectOrder.indexOf(b.subject)
            || a.semester.localeCompare(b.semester) || a.label.localeCompare(b.label, 'ko'));
        // 가치3 칸은 아래 한 줄을 혼자 쓰므로 옆으로 넓게 편다
        const columns = touch ? (region === '3' ? Math.min(3, members.length) : 1) : region === '3' ? Math.min(5, Math.ceil(members.length / 2)) : members.length <= 3 ? 1 : members.length <= 8 ? 2 : 3;
        members.columns = columns;
        members.w = columns * NODE_BOX.width + (columns - 1) * NODE_BOX.gapX;
        const rows = Math.ceil(members.length / columns);
        members.h = rows * NODE_BOX.height + (rows - 1) * NODE_BOX.gapY;
        const [row, col] = REGION_CELL[region];
        // 휴대폰에서는 맨 아래 칸이 옆 칸 밑까지 펼쳐지므로 열 폭을 넓히지 않는다
        if (!(touch && region === '3')) colWidth[col] = Math.max(colWidth[col], members.w);
        rowHeight[row] = Math.max(rowHeight[row], members.h);
    });

    // 비어 있는 행·열은 자리를 차지하지 않는다
    const centers = (sizes, gap) => {
        let at = 0;
        return sizes.map(size => { const c = at + size / 2; if (size) at += size + gap; return c; });
    };
    const x = centers(colWidth, REGION_GAP.x), y = centers(rowHeight, REGION_GAP.y);

    const positions = {};
    Object.entries(clusters).forEach(([region, members]) => {
        const [row, col] = REGION_CELL[region];
        members.forEach((item, i) => {
            const r = Math.floor(i / members.columns), c = i % members.columns;
            const inRow = Math.min(members.columns, members.length - r * members.columns); // 마지막 줄은 가운데로
            const auto = {
                x: x[col] + (c - (inRow - 1) / 2) * (NODE_BOX.width + NODE_BOX.gapX),
                y: y[row] - members.h / 2 + NODE_BOX.height / 2 + r * (NODE_BOX.height + NODE_BOX.gapY)
            };
            const moved = movedNodePositions[item.id];
            positions[item.id] = moved && moved.region === region ? { x: moved.x, y: moved.y } : auto;
        });
    });
    return positions;
}

/* ---------- 3. 영역 ---------- */
function convexHull(points) {
    const sorted = [...points].sort((a, b) => a.x - b.x || a.y - b.y);
    const cross = (o, a, b) => (a.x - o.x) * (b.y - o.y) - (a.y - o.y) * (b.x - o.x);
    const half = list => {
        const out = [];
        list.forEach(p => {
            while (out.length >= 2 && cross(out[out.length - 2], out[out.length - 1], p) <= 0) out.pop();
            out.push(p);
        });
        out.pop();
        return out;
    };
    return [...half(sorted), ...half(sorted.reverse())];
}

// 과목 상자의 네 모서리에 원을 둘러 감싸면 모서리가 둥글고 여백이 일정한 영역이 된다
function getValueRegion(key) {
    const pad = VALUE_STYLE[key].pad, points = [];
    valueGraph.model.list.filter(item => item.values.has(key)).forEach(item => {
        const box = valueGraph.network.getBoundingBox(item.id);
        if (!box) return;
        [[box.left, box.top], [box.right, box.top], [box.right, box.bottom], [box.left, box.bottom]].forEach(([cx, cy]) => {
            for (let a = 0; a < 16; a++) {
                points.push({ x: cx + pad * Math.cos(a * Math.PI / 8), y: cy + pad * Math.sin(a * Math.PI / 8) });
            }
        });
    });
    return points.length ? convexHull(points) : null;
}

function isInsideRegion(point, region) {
    let inside = false;
    for (let i = 0, j = region.length - 1; i < region.length; j = i++) {
        const a = region[i], b = region[j];
        if ((a.y > point.y) !== (b.y > point.y) && point.x < (b.x - a.x) * (point.y - a.y) / (b.y - a.y) + a.x) inside = !inside;
    }
    return inside;
}

function drawValueRegions(ctx) {
    const active = graphState.hoverValue || graphState.value;
    VALUE_KEYS.forEach(key => {
        const region = getValueRegion(key);
        valueGraph.regions[key] = region;
        if (!region) return;
        const style = VALUE_STYLE[key];
        ctx.save();
        ctx.globalAlpha = active && active !== key ? 0.3 : 1;
        ctx.beginPath();
        region.forEach((p, i) => (i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y)));
        ctx.closePath();
        ctx.fillStyle = style.fill;
        ctx.fill();
        ctx.strokeStyle = style.color;
        ctx.lineWidth = active === key ? 3 : 1.5;
        ctx.stroke();

        // 이름표: 가치1·2는 영역 위쪽 바깥 모서리, 가치3은 아래 가운데
        const xs = region.map(p => p.x), ys = region.map(p => p.y);
        const left = Math.min(...xs), right = Math.max(...xs);
        const count = valueGraph.model.list.filter(item => item.values.has(key)).length;
        ctx.font = "700 19px 'Noto Sans KR', 'Malgun Gothic', sans-serif";
        ctx.fillStyle = style.color;
        ctx.textBaseline = 'alphabetic';
        ctx.textAlign = key === 'value1' ? 'left' : key === 'value2' ? 'right' : 'center';
        const lx = key === 'value1' ? left + 14 : key === 'value2' ? right - 14 : (left + right) / 2;
        const ly = key === 'value3' ? Math.max(...ys) + 26 : Math.min(...ys) - 12;
        ctx.fillText(`${style.name}  ${count}`, lx, ly);
        ctx.restore();
    });
}

/* ---------- 4. 상태 반영 ---------- */
function getNodeColor(item) {
    const { subjectTypeColors, categoryColors } = generateColorLegend();
    return colorModeBySubjectType
        ? { background: subjectTypeColors[item.subject] || '#f5f5f5', border: SUBJECT_BORDER[item.subject] || '#757575' }
        : { background: categoryColors[item.category] || '#f8f9fa', border: CATEGORY_BORDER[item.category] || '#6c757d' };
}

function applyGraphState() {
    if (!valueGraph) return;
    const { model, nodes, edges, network } = valueGraph;
    const focus = graphState.hoverNode || graphState.node;
    const value = graphState.hoverValue || graphState.value;

    const near = new Set([focus]);
    if (focus) model.links.forEach(l => { if (l.from === focus) near.add(l.to); if (l.to === focus) near.add(l.from); });

    nodes.update(model.list.map(item => {
        const on = focus ? near.has(item.id) : value ? item.values.has(value) : true;
        return { id: item.id, opacity: on ? 1 : 0.22, borderWidth: item.id === focus ? 3 : 1.5 };
    }));
    edges.update(model.links.map(l => {
        const mine = focus && (l.from === focus || l.to === focus);
        const shown = focus ? mine : l.type === 'semester' ? graphState.showSemester : graphState.showSubject;
        const color = l.type === 'semester' ? '#3f8f5b' : '#5b7fc7';
        return { id: l.id, hidden: !shown, width: mine ? 2 : 1, color: { color, opacity: mine ? 0.9 : 0.35 } };
    }));
    network.redraw();

    // 표의 제목 칸과 맞춘다
    document.querySelectorAll('#commonValuesTable thead th[data-value-key]').forEach(th => {
        th.classList.toggle('selected', graphState.value === th.dataset.valueKey);
    });
    VALUE_KEYS.forEach(key => document.querySelectorAll(`#commonValuesTable .col-${key}`).forEach(td => {
        td.classList.toggle('selected-group', graphState.value === key);
    }));
    renderGraphInfo();
}

function renderGraphInfo() {
    const box = document.getElementById('valueGraphInfo');
    if (!box) return;
    const { list, links } = valueGraph.model;
    const item = list.find(i => i.id === (graphState.hoverNode || graphState.node));
    const value = graphState.hoverValue || graphState.value;
    const names = keys => keys.map(k => VALUE_STYLE[k].name).join(', ');
    if (item) {
        const count = type => links.filter(l => l.type === type && (l.from === item.id || l.to === item.id)).length;
        const facts = [item.subject, item.semester && `${item.semester}학기`, item.credits && `${item.credits}학점`, item.required].filter(Boolean).join(' · ');
        box.textContent = `${item.label} — ${facts} | ${names(VALUE_KEYS.filter(k => item.values.has(k)))} | 같은 학기 ${count('semester')}, 같은 분야 ${count('subject')}`;
    } else if (value) {
        const members = list.filter(i => i.values.has(value));
        const credits = members.reduce((sum, i) => sum + (Number(i.credits) || 0), 0);
        box.textContent = `${VALUE_STYLE[value].name} — ${members.length}과목, ${credits}학점 (이 가치에만 속한 과목 ${members.filter(i => i.values.size === 1).length})`;
    } else {
        const multi = list.filter(i => i.values.size > 1).length;
        box.textContent = `배정된 과목 ${list.length}개, 두 가치 이상에 속한 과목 ${multi}개. 과목이나 영역${isTouchLayout() ? '을 눌러' : '에 마우스를 올려'} 보세요.`;
    }
}

function selectValue(key) {
    graphState.node = null;
    graphState.value = graphState.value === key ? null : key;
    applyGraphState();
}

/* ---------- 화면 만들기 ---------- */
function renderCommonValuesNetworkGraph() {
    const container = document.getElementById('commonValuesNetworkGraph');
    if (!container || !document.getElementById('commonValues')?.classList.contains('active')) return;

    if (valueGraph) valueGraph.network.destroy();
    valueGraph = null;
    window.network = null;
    graphState.hoverNode = graphState.hoverValue = null;

    const model = buildGraphModel();
    container.style.display = 'block';
    container.classList.toggle('is-empty', model.list.length === 0);
    if (model.list.length === 0) {
        container.innerHTML = '<strong>아직 공통가치에 배정된 과목이 없습니다.</strong><br>' + (isTouchLayout() ? '컴퓨터에서 과목을 공통가치 칸에 배정하면 관계 그래프가 나타납니다.' : '「표 수정 켜기」를 누르고 아래 표에서 과목을 공통가치 칸으로 끌어다 놓으면 관계 그래프가 나타납니다.');
        return;
    }
    if (!model.list.some(i => i.id === graphState.node)) graphState.node = null;

    container.innerHTML = `
        <div class="value-graph-bar">
            <span id="valueGraphInfo" class="value-graph-info" aria-live="polite"></span>
            <label class="value-graph-toggle semester"><input type="checkbox" id="showSemesterLinks"> 같은 학기</label>
            <label class="value-graph-toggle subject" title="같은 분야이지만 속한 가치가 다른 과목을 잇습니다"><input type="checkbox" id="showSubjectLinks"> 같은 분야</label>
            <span class="value-graph-zoom">
                <button type="button" data-zoom="0.8" aria-label="축소">−</button>
                <button type="button" data-zoom="1.25" aria-label="확대">+</button>
                <button type="button" data-reset title="옮긴 과목을 제자리로 돌리고 전체를 보여 줍니다">처음 배치</button>
            </span>
        </div>
        <div class="value-graph-canvas"></div>`;

    const NODE_BOX = getNodeBox();
    const positions = layoutGraph(model.list);
    const nodes = new vis.DataSet(model.list.map(item => {
        const color = getNodeColor(item);
        return {
            id: item.id, label: item.label, ...positions[item.id], shape: 'box',
            color: { ...color, highlight: color, hover: color },
            font: { size: isTouchLayout() ? 15.5 : 14, color: '#2f3742', face: "'Noto Sans KR', 'Malgun Gothic', sans-serif" },
            widthConstraint: { minimum: NODE_BOX.width - 16, maximum: NODE_BOX.width - 16 },
            heightConstraint: { minimum: NODE_BOX.height - 12 },
            margin: { top: 5, right: 8, bottom: 5, left: 8 }, shapeProperties: { borderRadius: 9 }
        };
    }));
    model.links.forEach((l, i) => { l.id = `${l.type}-${i}`; });
    const edges = new vis.DataSet(model.links.map(l => ({ id: l.id, from: l.from, to: l.to, hidden: true, dashes: l.type === 'subject' ? [6, 5] : false })));

    const canvasBox = container.querySelector('.value-graph-canvas');
    const touch = isTouchLayout();
    const network = new vis.Network(canvasBox, { nodes, edges }, {
        physics: false,
        layout: { improvedLayout: false },
        nodes: { chosen: false, shadow: false },
        edges: { chosen: false, smooth: { type: 'continuous', roundness: 0.25 } },
        // 휠은 페이지 스크롤에 양보하고 확대·축소는 단추로 한다
        interaction: { hover: true, zoomView: false, dragView: !touch, dragNodes: !touch, selectConnectedEdges: false }
    });
    valueGraph = { network, nodes, edges, model, regions: {} };
    window.network = network;

    // 이름표까지 들어오도록 전체를 화면에 맞춘다
    const fitGraph = () => {
        const boxes = model.list.map(i => network.getBoundingBox(i.id));
        const left = Math.min(...boxes.map(b => b.left)) - (touch ? 40 : 50), right = Math.max(...boxes.map(b => b.right)) + (touch ? 40 : 50);
        const top = Math.min(...boxes.map(b => b.top)) - 64, bottom = Math.max(...boxes.map(b => b.bottom)) + 74;
        const width = canvasBox.clientWidth || 1000;
        canvasBox.style.height = `${Math.round(Math.min(touch ? 2000 : 760, Math.max(touch ? 240 : 360, (bottom - top) * Math.min(1, width / (right - left)))))}px`;
        network.setSize('100%', canvasBox.clientHeight + 'px');
        network.moveTo({
            position: { x: (left + right) / 2, y: (top + bottom) / 2 },
            scale: Math.min(1.15, width / (right - left), canvasBox.clientHeight / (bottom - top))
        });
    };

    network.on('beforeDrawing', drawValueRegions);
    network.on('hoverNode', p => { graphState.hoverNode = p.node; graphState.hoverValue = null; applyGraphState(); });
    network.on('blurNode', () => { graphState.hoverNode = null; applyGraphState(); });
    network.on('dragEnd', p => {
        p.nodes.forEach(id => {
            movedNodePositions[id] = { ...network.getPosition(id), region: model.list.find(i => i.id === id).region };
        });
    });

    const regionsAt = point => VALUE_KEYS.filter(k => valueGraph.regions[k] && isInsideRegion(point, valueGraph.regions[k]));
    canvasBox.addEventListener('mousemove', event => {
        if (graphState.hoverNode || event.buttons) return;
        const rect = canvasBox.getBoundingClientRect();
        const hits = regionsAt(network.DOMtoCanvas({ x: event.clientX - rect.left, y: event.clientY - rect.top }));
        const hover = hits.length === 1 ? hits[0] : null; // 겹친 곳에서는 어느 하나로 단정하지 않는다
        canvasBox.style.cursor = hits.length ? 'pointer' : '';
        if (hover !== graphState.hoverValue) { graphState.hoverValue = hover; applyGraphState(); }
    });
    canvasBox.addEventListener('mouseleave', () => { graphState.hoverNode = graphState.hoverValue = null; applyGraphState(); });
    network.on('click', p => {
        if (p.nodes.length) {
            graphState.node = graphState.node === p.nodes[0] ? null : p.nodes[0];
            graphState.value = null;
        } else {
            // 겹친 곳을 거듭 누르면 가치를 차례로 고른다
            const hits = regionsAt(p.pointer.canvas);
            graphState.value = hits[hits.indexOf(graphState.value) + 1] || null;
            graphState.node = null;
        }
        applyGraphState();
    });

    const semester = container.querySelector('#showSemesterLinks'), subject = container.querySelector('#showSubjectLinks');
    semester.checked = graphState.showSemester;
    subject.checked = graphState.showSubject;
    semester.onchange = () => { graphState.showSemester = semester.checked; applyGraphState(); };
    subject.onchange = () => { graphState.showSubject = subject.checked; applyGraphState(); };
    container.querySelectorAll('[data-zoom]').forEach(button => {
        button.onclick = () => network.moveTo({ scale: network.getScale() * Number(button.dataset.zoom), animation: { duration: 150, easingFunction: 'easeOutQuad' } });
    });
    container.querySelector('[data-reset]').onclick = () => {
        movedNodePositions = {};
        const home = layoutGraph(model.list);
        Object.entries(home).forEach(([id, p]) => network.moveNode(id, p.x, p.y));
        fitGraph();
    };

    applyGraphState();
    fitGraph();

    // 휴대폰을 돌리거나 그래프가 옮겨져 폭이 달라지면 다시 맞춘다
    let lastWidth = canvasBox.clientWidth;
    new ResizeObserver(() => {
        if (valueGraph?.network !== network || !canvasBox.clientWidth || canvasBox.clientWidth === lastWidth) return;
        lastWidth = canvasBox.clientWidth;
        fitGraph();
    }).observe(canvasBox);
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
