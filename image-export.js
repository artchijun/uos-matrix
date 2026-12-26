/* 표를 보이는 그대로 A3 한 장에 담아 PDF(벡터)와 이미지로 내보내기

   1. buildExportStage   화면의 표를 복제해 화면 밖에 놓고, A3 비율에 꼭 맞게 채운다.
                         세로가 남으면 행 높이를, 가로가 남으면 표 너비를 늘린다. 글자 모양은 그대로다.
   2. readShapes         브라우저가 실제로 그린 자리를 재서 칸·선·글자 목록으로 옮긴다.
   3. shapesToSvg        목록을 SVG로 만든다. 미리보기와 인쇄(PDF 저장)가 이것을 쓴다.
      shapesToCanvas     같은 목록을 그림으로 그린다. 이미지 저장이 이것을 쓴다.

   모두 같은 목록에서 나오므로 미리보기·PDF·이미지가 서로 다를 수 없고,
   인쇄용 스타일이나 용지 폭에 따라 배치가 바뀌는 일도 없다. PDF의 글자는 검색하고 복사할 수 있다. */

const EXPORT_PAPER = { long: 420, short: 297, margin: 7 }; // A3, mm

function getExportFilename(name, extension) {
    const d = new Date(), two = n => String(n).padStart(2, '0');
    const stamp = `${d.getFullYear()}${two(d.getMonth() + 1)}${two(d.getDate())} ${two(d.getHours())}${two(d.getMinutes())}`;
    return `${stamp} ${name}`.replace(/[\\/:*?"<>|]/g, '-') + (extension ? `.${extension}` : '');
}

// 용지는 늘 A3 가로
function getExportPage() {
    const { long: w, short: h, margin } = EXPORT_PAPER;
    return { w, h, margin, ratio: (w - margin * 2) / (h - margin * 2) };
}

/* ---------- 1. A3에 맞춰 놓기 ---------- */
// 글자 크기(points)는 종이 위의 크기다. 표를 좁게 놓을수록 종이에서 글자가 커지므로, 표 안의 글자는 12px로 두고 너비를 정한다.
// 그 너비에서 높이가 넘치지 않을 때까지 칸 여백과 줄 간격을 줄인다
const EXPORT_FONT_PX = 12;
const mmToPt = mm => mm / 25.4 * 72;

function buildExportStage(source, { points }) {
    const host = document.createElement('div');
    host.id = 'exportHost';
    const root = source.cloneNode(true);
    root.id = 'exportRoot';
    root.classList.remove('fullscreen-active');
    [root, ...root.querySelectorAll('.assigning')].forEach(e => e.classList.remove('assigning')); // 배정 화면을 보고 있어도 표를 내보낸다
    root.querySelectorAll('#valueSplitter, #valueSideSwitch, #valueAssignBox, #commonValuesNetworkGraph, .map-ctrls, .column-resizer, canvas, #moveArrowsCanvas, script').forEach(e => e.remove());
    root.querySelectorAll('[contenteditable]').forEach(e => { e.removeAttribute('contenteditable'); e.removeAttribute('style'); });
    root.querySelectorAll('.majors-folded').forEach(e => e.classList.remove('majors-folded')); // 접어 보고 있어도 전체 표를 내보낸다
    root.querySelectorAll('.fold-majors').forEach(e => e.remove());
    root.querySelectorAll('.course-block.assigned').forEach(e => e.classList.remove('assigned')); // 흐린 표시는 화면에서만
    if (points) {
        root.classList.add('export-font');
        root.style.setProperty('--export-font', `${EXPORT_FONT_PX}px`);
    }
    host.appendChild(root);
    document.body.appendChild(host);

    const tables = [...root.querySelectorAll('table')];
    const setWidth = w => { root.style.width = `${Math.ceil(w)}px`; };
    const measure = () => {
        joinMatrixTables(root);
        const box = root.getBoundingClientRect();
        const w = Math.max(box.width, ...tables.map(t => t.getBoundingClientRect().right - box.left));
        return { w, h: box.height };
    };
    const page = getExportPage(), paper = mmToPt(page.w - page.margin * 2);
    let size, tooBig = false;
    if (points) {
        const width = EXPORT_FONT_PX * paper / points;
        setWidth(width);
        const cells = tables.flatMap(t => [...t.querySelectorAll('th, td')]).filter(c => c.offsetWidth);
        const loosen = t => { root.style.setProperty('--export-pad', `${(0.6 * t).toFixed(3)}em`); root.style.setProperty('--export-line', (1.02 + 0.28 * t).toFixed(3)); size = measure(); return size.w <= width + 2 && size.w / size.h >= page.ratio && cells.every(c => c.scrollWidth <= c.clientWidth + 2); };
        if (!loosen(1)) {
            let low = 0, high = 1;
            tooBig = !loosen(0);
            for (let i = 0; i < 6 && !tooBig; i++) { const mid = (low + high) / 2; if (loosen(mid)) low = mid; else high = mid; }
            loosen(low);
        }
    } else {
    // 화면에서 보이는 표 너비에서 시작한다
    const screenWidth = Math.max(source.clientWidth, ...[...source.querySelectorAll('table')].map(t => t.offsetWidth));
    setWidth(screenWidth);
    size = measure();
    if (size.w > screenWidth + 1) { setWidth(size.w); size = measure(); }

    }
    // 세로로 길면 표를 넓힌다. 넓히면 줄바꿈이 줄어 높이도 낮아지므로 여러 번 맞춘다
    if (size.w / size.h < page.ratio) {
        let low = size.w, high = size.h * page.ratio;
        for (let i = 0; i < 9 && high - low > 2; i++) {
            const mid = (low + high) / 2;
            setWidth(mid);
            size = measure();
            if (size.w / size.h < page.ratio) low = mid; else high = mid;
        }
        setWidth(high);
        size = measure();
    }
    // 가로로 길면 남는 높이를 본문 행에 고르게 나눈다
    const rows = tables.flatMap(t => [...t.tBodies].flatMap(b => [...b.rows])).filter(r => r.offsetHeight);
    for (let i = 0; i < 6; i++) {
        const spare = size.w / page.ratio - size.h;
        if (spare < 1 || !rows.length) break;
        const heights = rows.map(r => r.getBoundingClientRect().height);
        const total = heights.reduce((a, b) => a + b, 0);
        rows.forEach((r, j) => { r.style.setProperty('height', `${heights[j] * (1 + spare / total)}px`, 'important'); });
        size = measure();
    }
    const cell = tables.reduce((a, b) => (b.offsetHeight > a.offsetHeight ? b : a), tables[0])?.querySelector('tbody td:not([style*="none"])');
    return { host, root, page, size, tooBig, points: cell ? parseFloat(getComputedStyle(cell).fontSize) * paper / size.w : 0 };
}

/* ---------- 2. 그려진 자리 재기 ---------- */
const isPainted = color => color && color !== 'transparent' && !/^rgba\(.*,\s*0\)$/.test(color);

let exportRuler = null;
function getFontMetrics(font) {
    exportRuler = exportRuler || document.createElement('canvas').getContext('2d');
    exportRuler.font = font;
    const m = exportRuler.measureText('가');
    return { ascent: m.fontBoundingBoxAscent, descent: m.fontBoundingBoxDescent };
}

// 글을 화면에서 줄이 바뀐 그대로 줄 단위로 나눈다
function readTextLines(node) {
    const range = document.createRange();
    const text = node.nodeValue;
    const lines = [];
    for (let i = 0; i < text.length;) {
        const step = text.codePointAt(i) > 0xffff ? 2 : 1;
        range.setStart(node, i);
        range.setEnd(node, i + step);
        const r = [...range.getClientRects()].find(b => b.width > 0);
        if (r) {
            const last = lines[lines.length - 1];
            if (last && Math.abs(last.top - r.top) < r.height / 2 && r.left >= last.right - 2) {
                last.text += text.substr(i, step);
                last.right = r.right;
            } else lines.push({ text: text.substr(i, step), left: r.left, right: r.right, top: r.top, height: r.height });
        }
        i += step;
    }
    // 줄 끝에 걸린 빈칸은 자리를 차지하지 않게
    return lines.map(line => ({ ...line, text: line.text.replace(/\s/g, ' ') })).filter(line => line.text.trim());
}

function readShapes(root) {
    const origin = root.getBoundingClientRect();
    const shapes = [];
    const walk = (element, opacity, strike) => {
        const style = getComputedStyle(element);
        if (style.display === 'none' || style.visibility === 'hidden') return;
        opacity *= Number(style.opacity);
        if (opacity < 0.01) return;
        if (style.textDecorationLine.includes('line-through')) strike = style.textDecorationColor;
        const box = element.getBoundingClientRect();
        const x = box.left - origin.left, y = box.top - origin.top;
        const gradient = style.backgroundImage.match(/rgba?\([^)]*\)/);
        const fill = gradient ? gradient[0] : style.backgroundColor;
        const sides = ['Top', 'Right', 'Bottom', 'Left'].map(side => ({ width: parseFloat(style[`border${side}Width`]), color: style[`border${side}Color`], type: style[`border${side}Style`] }));
        const lined = sides.map(s => s.width > 0 && s.type !== 'none' && s.type !== 'hidden' && isPainted(s.color));
        const radius = parseFloat(style.borderTopLeftRadius) || 0;
        const isCell = /^(TD|TH)$/.test(element.tagName) && style.borderCollapse === 'collapse';
        if (box.width && box.height) {
            if (radius && lined.every(Boolean) && sides.every(s => s.color === sides[0].color)) {
                const w = sides[0].width;
                shapes.push({ type: 'rect', x: x + w / 2, y: y + w / 2, w: box.width - w, h: box.height - w, r: Math.min(radius, box.height / 2, box.width / 2) - w / 2, fill: isPainted(fill) ? fill : 'none', stroke: sides[0].color, lineWidth: w, dash: sides[0].type === 'dashed' ? [w * 3, w * 2] : null, opacity });
            } else {
                if (isPainted(fill)) shapes.push({ type: 'rect', x, y, w: box.width, h: box.height, r: Math.min(radius, box.height / 2, box.width / 2), fill, opacity });
                sides.forEach((s, i) => {
                    if (!lined[i]) return;
                    // 표의 겹친 테두리는 칸 가장자리 한가운데에, 그 밖에는 안쪽에 그어진다
                    const inset = isCell ? 0 : s.width / 2;
                    const x1 = i === 1 ? x + box.width - inset : i === 3 ? x + inset : x;
                    const x2 = i === 3 ? x + inset : i === 1 ? x + box.width - inset : x + box.width;
                    const y1 = i === 2 ? y + box.height - inset : i === 0 ? y + inset : y;
                    const y2 = i === 0 ? y + inset : i === 2 ? y + box.height - inset : y + box.height;
                    shapes.push({ type: 'line', x1, y1, x2, y2, stroke: s.color, lineWidth: s.width, dash: s.type === 'dashed' ? [s.width * 3, s.width * 2] : null, opacity, top: isCell });
                });
            }
        }
        element.childNodes.forEach(child => {
            if (child.nodeType === Node.ELEMENT_NODE) walk(child, opacity, strike);
            else if (child.nodeType === Node.TEXT_NODE && child.nodeValue.trim()) {
                const font = `${style.fontStyle} ${style.fontWeight} ${style.fontSize} ${style.fontFamily}`;
                const { ascent, descent } = getFontMetrics(font);
                readTextLines(child).forEach(line => {
                    const baseline = line.top - origin.top + (line.height - ascent - descent) / 2 + ascent;
                    const left = line.left - origin.left, width = line.right - line.left;
                    // ●와 ◐는 기기마다 다른 글꼴에서 오므로 글자 대신 원으로 그린다
                    const mark = line.text.trim();
                    if (mark === '●' || mark === '◐') {
                        const size = parseFloat(style.fontSize);
                        shapes.push({ type: 'dot', x: left + width / 2, y: baseline - size * 0.36, r: size * 0.36, half: mark === '◐', fill: style.color, opacity });
                        return;
                    }
                    shapes.push({ type: 'text', x: left, y: baseline, w: width, text: line.text, fill: style.color, opacity, style: { fontStyle: style.fontStyle, fontWeight: style.fontWeight, fontSize: parseFloat(style.fontSize), fontFamily: style.fontFamily } });
                    if (strike) {
                        const size = parseFloat(style.fontSize);
                        shapes.push({ type: 'line', x1: left, x2: left + width, y1: baseline - size * 0.32, y2: baseline - size * 0.32, stroke: strike, lineWidth: Math.max(1, size / 14), opacity });
                    }
                });
            }
        });
    };
    walk(root, 1, null);
    // 뒤 칸의 바탕이 앞 칸의 테두리를 가리지 않게, 칸 바탕 → 칸 테두리 → 나머지 순서로
    const cellBack = s => s.type === 'rect' && !s.stroke && !s.r;
    const firstLine = s => s.type === 'line' && s.top;
    return [...shapes.filter(cellBack), ...shapes.filter(firstLine), ...readArrows(root, origin), ...shapes.filter(s => !cellBack(s) && !firstLine(s))];
}

// 이수모형에서 옮긴 과목을 잇는 선. 화면과 같은 길로 간다
function readArrows(root, origin) {
    const table = root.querySelector('.curriculum-table');
    if (!table) return [];
    return routeMoveLines(table, (x, y) => ({ x: x - origin.left, y: y - origin.top })).map(line => ({ type: 'arrow', ...shapeMoveLine(line), stroke: '#8a94a6', lineWidth: 1.4, dash: ['dashed', 'side'].includes(moveLineStyle) ? [5, 4] : null, opacity: 1 }));
}

/* ---------- 3. SVG와 그림 ---------- */
function shapesToSvg({ shapes, size, page }) {
    const n = value => Math.round(value * 100) / 100;
    const stroke = s => `stroke="${s.stroke}" stroke-width="${n(s.lineWidth)}"${s.dash ? ` stroke-dasharray="${s.dash.map(n).join(' ')}"` : ''}`;
    const fade = s => s.opacity < 1 ? ` opacity="${n(s.opacity)}"` : '';
    // 글꼴 조합은 몇 가지뿐이라 클래스로 묶는다
    const fonts = [];
    const fontClass = f => {
        const css = `font:${f.fontStyle} ${f.fontWeight} ${f.fontSize}px ${f.fontFamily}`;
        if (!fonts.includes(css)) fonts.push(css);
        return `f${fonts.indexOf(css)}`;
    };
    const body = shapes.map(s => {
        if (s.type === 'rect') return `<rect x="${n(s.x)}" y="${n(s.y)}" width="${n(s.w)}" height="${n(s.h)}"${s.r > 0 ? ` rx="${n(s.r)}"` : ''} fill="${s.fill}"${s.stroke ? ` ${stroke(s)}` : ''}${fade(s)}/>`;
        if (s.type === 'line') return `<path d="M${n(s.x1)} ${n(s.y1)}L${n(s.x2)} ${n(s.y2)}" fill="none" ${stroke(s)}${fade(s)}/>`;
        if (s.type === 'dot') return `<circle cx="${n(s.x)}" cy="${n(s.y)}" r="${n(s.r - (s.half ? 0.5 : 0))}" fill="${s.half ? 'none' : s.fill}"${s.half ? ` stroke="${s.fill}"` : ''}${fade(s)}/>${s.half ? `<path d="M${n(s.x)} ${n(s.y - s.r)}a${n(s.r)} ${n(s.r)} 0 0 0 0 ${n(s.r * 2)}z" fill="${s.fill}"${fade(s)}/>` : ''}`;
        if (s.type === 'arrow') return `<path d="${s.path}" fill="none" ${stroke(s)}/><path d="${s.head}" fill="${s.stroke}"/>`;
        return `<text class="${fontClass(s.style)}" x="${n(s.x)}" y="${n(s.y)}" textLength="${n(s.w)}" lengthAdjust="spacingAndGlyphs" fill="${s.fill}" xml:space="preserve"${fade(s)}>${escapeHtml(s.text)}</text>`;
    }).join('');
    const scale = (page.w - page.margin * 2) / size.w; // 1px이 차지하는 mm
    const width = page.w / scale, height = page.h / scale, pad = page.margin / scale;
    const top = pad + Math.max(0, (height - pad * 2 - size.h) / 2);
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${n(width)} ${n(height)}" width="${page.w}mm" height="${page.h}mm"><style>${fonts.map((css, i) => `.f${i}{${css.replace(/</g, '')}}`).join('')}</style><rect width="100%" height="100%" fill="#fff"/><g transform="translate(${n(pad)} ${n(top)})">${body}</g></svg>`;
}

function shapesToCanvas({ shapes, size, page }) {
    const canvas = document.createElement('canvas');
    canvas.width = page.w > page.h ? 4760 : 3366; // A3를 약 290dpi로. 일부 브라우저의 한계(1,600만 화소) 안
    canvas.height = Math.round(canvas.width * page.h / page.w);
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#fff';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    const scale = canvas.width * (1 - page.margin * 2 / page.w) / size.w, pad = canvas.width * page.margin / page.w;
    ctx.translate(pad, pad + Math.max(0, (canvas.height - pad * 2 - size.h * scale) / 2));
    ctx.scale(scale, scale);
    shapes.forEach(s => {
        ctx.globalAlpha = s.opacity;
        ctx.lineWidth = s.lineWidth || 1;
        ctx.strokeStyle = s.stroke || '#000';
        ctx.setLineDash(s.dash || []);
        ctx.beginPath();
        if (s.type === 'text') {
            ctx.font = `${s.style.fontStyle} ${s.style.fontWeight} ${s.style.fontSize}px ${s.style.fontFamily}`;
            ctx.fillStyle = s.fill;
            const natural = ctx.measureText(s.text).width;
            ctx.save();
            ctx.translate(s.x, s.y);
            if (natural) ctx.scale(s.w / natural, 1);
            ctx.fillText(s.text, 0, 0);
            ctx.restore();
        } else if (s.type === 'rect') {
            if (s.r > 0) ctx.roundRect(s.x, s.y, s.w, s.h, s.r); else ctx.rect(s.x, s.y, s.w, s.h);
            if (s.fill !== 'none') { ctx.fillStyle = s.fill; ctx.fill(); }
            if (s.stroke) ctx.stroke();
        } else if (s.type === 'dot') {
            ctx.fillStyle = ctx.strokeStyle = s.fill;
            if (s.half) {
                ctx.arc(s.x, s.y, s.r - 0.5, 0, Math.PI * 2);
                ctx.stroke();
                ctx.beginPath();
                ctx.arc(s.x, s.y, s.r, Math.PI / 2, Math.PI * 1.5);
            } else ctx.arc(s.x, s.y, s.r, 0, Math.PI * 2);
            ctx.fill();
        } else if (s.type === 'line') {
            ctx.moveTo(s.x1, s.y1);
            ctx.lineTo(s.x2, s.y2);
            ctx.stroke();
        } else {
            const path = new Path2D(s.path);
            ctx.lineWidth = s.lineWidth; ctx.strokeStyle = ctx.fillStyle = s.stroke; ctx.stroke(path);
            ctx.setLineDash([]);
            ctx.fill(new Path2D(s.head));
        }
    });
    return canvas;
}

const drawExport = (source, options) => withoutFit(() => drawExportSheet(source, options)); // 한 화면 맞춤은 종이에 옮기지 않는다

function drawExportSheet(source, options) {
    const stage = buildExportStage(source, options);
    try {
        return { shapes: readShapes(stage.root), size: stage.size, page: stage.page, tooBig: stage.tooBig, points: stage.points };
    } finally {
        stage.host.remove();
    }
}

/* ---------- 저장 ---------- */
function saveBlob(blob, filename) {
    const link = document.createElement('a');
    link.href = URL.createObjectURL(blob);
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(link.href), 30000);
}

function getPrintHtml(drawing) {
    const { w, h } = drawing.page;
    return `<!DOCTYPE html><html lang="ko"><head><meta charset="utf-8"><style>@page{size:${w}mm ${h}mm;margin:0}html,body{margin:0;padding:0;background:#fff}svg{display:block;width:${w}mm;height:${h - 0.2}mm}*{-webkit-print-color-adjust:exact;print-color-adjust:exact}</style></head><body>${shapesToSvg(drawing)}</body></html>`;
}

// 브라우저의 인쇄 창을 연다. 거기서 'PDF로 저장'을 고르면 글자와 선이 벡터로 남는다
function printExport(drawing, name) {
    document.getElementById('exportPrintFrame')?.remove();
    const frame = document.createElement('iframe');
    frame.id = 'exportPrintFrame';
    frame.style.cssText = 'position:fixed;right:0;bottom:0;width:1px;height:1px;border:0;opacity:0;';
    frame.onload = () => {
        // 저장할 파일 이름은 이 페이지의 제목에서 온다
        const title = document.title;
        document.title = getExportFilename(name);
        frame.contentDocument.title = document.title;
        frame.contentWindow.onafterprint = () => { document.title = title; };
        setTimeout(() => { document.title = title; }, 60000);
        frame.contentWindow.focus();
        frame.contentWindow.print();
    };
    frame.srcdoc = getPrintHtml(drawing);
    document.body.appendChild(frame);
}

// 여백을 모두 줄였을 때 A3 한 장에 들어가는 가장 큰 글자
function findLargestPoints(source) {
    const fits = points => { const stage = buildExportStage(source, { points }); stage.host.remove(); return !stage.tooBig; };
    let low = 4, high = 24;
    while (high - low > 0.1) { const mid = (low + high) / 2; if (fits(mid)) low = mid; else high = mid; }
    return Math.floor(low * 10) / 10;
}

/* ---------- 내보내기 창 ---------- */
function openExportDialog(source, name) {
    document.getElementById('exportDialog')?.remove();
    const dialog = document.createElement('dialog');
    dialog.id = 'exportDialog';
    dialog.innerHTML = `
        <div class="export-head">
            <h2>A3 가로 내보내기</h2>
            <div class="export-size">글자
                <button type="button" data-font="-1" aria-label="글자 작게">−</button>
                <output>화면 그대로</output>
                <button type="button" data-font="1" aria-label="글자 크게">+</button>
            </div>
            <button type="button" class="close-btn" aria-label="닫기">&times;</button>
        </div>
        <div class="export-preview"></div>
        <div class="export-actions">
            <p>PDF는 다음 창의 '대상'에서 <b>PDF로 저장</b>을 고르세요. 용지와 여백은 그대로 두면 됩니다.</p>
            <button type="button" class="btn btn-secondary" data-save="png">이미지 저장</button>
            <button type="button" class="btn btn-primary" data-save="pdf">PDF 저장 · 인쇄</button>
        </div>`;
    document.body.appendChild(dialog);
    const preview = dialog.querySelector('.export-preview');
    const options = { points: null };
    let largest = 0;
    let drawing = null;
    const update = () => {
        try {
            drawing = drawExport(source, options);
            preview.innerHTML = shapesToSvg(drawing);
        } catch (error) {
            console.error('내보내기 오류:', error);
            drawing = null;
            preview.innerHTML = `<p>미리보기를 만들지 못했습니다.<br>${escapeHtml(error.message)}</p>`;
        }
        const shown = drawing ? Math.round(drawing.points * 10) / 10 : 0;
        dialog.querySelector('output').textContent = drawing ? `${shown}pt${options.points ? (options.points === largest ? ' (최대)' : '') : ' (화면 그대로)'}` : '';
        dialog.querySelector('[data-font="1"]').disabled = !!largest && options.points === largest;
        dialog.querySelector('[data-font="-1"]').disabled = shown <= 4;
        dialog.querySelectorAll('[data-save]').forEach(b => { b.disabled = !drawing; });
    };
    dialog.querySelectorAll('[data-font]').forEach(b => {
        b.onclick = () => {
            if (!largest) largest = findLargestPoints(source);
            const now = drawing.points, step = Number(b.dataset.font);
            const next = step > 0 ? Math.floor(now * 2 + 1.2) / 2 : Math.ceil(now * 2 - 1.2) / 2;
            options.points = Math.max(4, Math.min(largest, next));
            update();
        };
    });
    dialog.querySelector('[data-save=pdf]').onclick = () => printExport(drawing, name);
    dialog.querySelector('[data-save=png]').onclick = () => {
        shapesToCanvas(drawing).toBlob(blob => {
            if (blob) saveBlob(blob, getExportFilename(name, 'png'));
            else tellUser('이미지를 만들지 못했습니다. PDF로 저장해주세요.');
        }, 'image/png');
    };
    dialog.querySelector('.close-btn').onclick = () => dialog.close();
    dialog.addEventListener('close', () => dialog.remove());
    dialog.showModal();
    update();
}

// 제목과 표, 아래 딸린 표까지 함께 감싼 요소를 내보낸다
function exportTable(tableSelector, titleSelector, name) {
    const table = document.querySelector(tableSelector);
    let box = document.querySelector(titleSelector);
    while (box && !box.contains(table)) box = box.parentElement;
    openExportDialog(box || table.parentElement, `${name} ${currentVersion}`);
}

function exportMatrixAsPDF() { exportTable('#matrixTable', '#matrixTitle', '수행평가 매트릭스'); }
function exportCurriculumAsPDF() { exportTable('.curriculum-table', '#curriculumTitle', '이수모형'); }
function exportCommonValuesAsPDF() { exportTable('.common-values-table', '#commonValuesTitle', '공통가치대응'); }
