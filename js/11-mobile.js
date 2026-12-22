
// init()은 window.onload에서 호출되므로 여기서는 제거

/* =========================================================
   v2.1 모바일: 지도형 팬·줌 표 뷰어 (여러 표를 하나로 묶어 함께 줌/팬)
   - 넓은 표를 지도처럼: 초기 높이 맞춤 -> 핀치/버튼 확대 -> 드래그 이동.
   - 수행평가 매트릭스는 본표 + 하단 보조표(교양/타과전공)를 한 무대(stage)로
     묶어 함께 확대/이동한다.
   - 모바일(<=768px)에서만 활성. 데스크톱에선 원래 구조로 복원.
   ========================================================= */
(function setupTableMapViewers() {
    function matrixVp() {
        var mt = document.querySelector('#matrix .matrix-table');
        if (!mt) return null;
        var el = mt.parentElement;
        while (el && el.id !== 'matrix') {
            if (!el.classList.contains('map-stage') && el.querySelector('.matrix-extra-table')) return el;
            el = el.parentElement;
        }
        return mt.parentElement;
    }
    // 표가 stage로 감싸진 뒤에도 항상 '진짜' 뷰포트(스테이지 밖 첫 조상)를 반환해야 한다.
    // parentElement를 그대로 쓰면 stage 자신이 vp가 되어 stage-in-stage 무한 중첩이 생긴다.
    function vpOutsideStage(table) {
        if (!table) return null;
        var p = table.parentElement;
        while (p && p.classList && p.classList.contains('map-stage')) p = p.parentElement;
        return p;
    }
    var CONFIGS = [
        { host: '#matrix', getVp: matrixVp },
        { host: '#curriculum', getVp: function () { return vpOutsideStage(document.querySelector('#curriculum .curriculum-table')); } },
        { host: '#commonValues', getVp: function () { return vpOutsideStage(document.querySelector('#commonValues .common-values-table')); } }
    ];
    var isMobile = function () { return window.matchMedia('(max-width: 768px), (pointer: coarse)').matches; };
    var state = new WeakMap();

    function tabsH() { var t = document.querySelector('.tabs'); return t ? Math.round(t.getBoundingClientRect().height) : 56; }
    function getStage(vp) { return vp.querySelector(':scope > .map-stage'); }

    function ensureStage(vp) {
        var stage = getStage(vp);
        if (stage) return stage;
        stage = document.createElement('div');
        stage.className = 'map-stage';
        stage.style.transformOrigin = '0 0';
        stage.style.position = 'relative';
        [].slice.call(vp.children).forEach(function (k) {
            // 컨트롤·기존 stage(중첩 방지)·표 제목줄(축소되면 안 됨)은 옮기지 않는다.
            if (k.classList.contains('map-ctrls')) return;
            if (k.classList.contains('map-stage')) return;
            if (k.classList.contains('matrix-header-bar')) return;
            if (k.id === 'commonValuesNetworkGraph') return;
            stage.appendChild(k);
        });
        vp.appendChild(stage);
        // stage 안으로 들어간 제목줄이 있으면 vp 최상단(스케일 밖)으로 꺼낸다.
        var hb = stage.querySelector('.matrix-header-bar');
        if (hb) vp.insertBefore(hb, vp.firstChild);
        // 내부 스크롤/높이 제한을 풀어 전체가 한 면으로 보이게 한다.
        [].slice.call(stage.querySelectorAll('div')).forEach(function (d) {
            var ox = getComputedStyle(d).overflowX;
            if (ox === 'auto' || ox === 'scroll') { d.dataset.mapOv = '1'; d.style.overflow = 'visible'; d.style.height = ''; d.style.maxHeight = ''; }
        });
        // 보조표 폭을 본표와 동일하게 → 열 배치가 데스크톱과 같은 비율로 유지
        var ex = stage.querySelector('.matrix-extra-table');
        var t0 = stage.querySelector('table');
        if (ex && t0 && ex !== t0) {
            ex.dataset.mapW = ex.style.width || '';
            ex.style.width = t0.offsetWidth + 'px';
        }
        return stage;
    }
    function unwrapStage(vp) {
        var stage = getStage(vp);
        if (!stage) return;
        [].slice.call(stage.querySelectorAll('[data-map-ov]')).forEach(function (d) { d.style.overflow = ''; delete d.dataset.mapOv; });
        var ex = stage.querySelector('.matrix-extra-table');
        if (ex && ex.dataset.mapW !== undefined) { ex.style.width = ex.dataset.mapW; delete ex.dataset.mapW; }
        [].slice.call(stage.children).forEach(function (k) { vp.insertBefore(k, stage); });
        stage.remove();
    }

    function firstTableH(vp) {
        var st = getStage(vp); if (!st) return 1;
        var t = st.querySelector('table');
        return t ? t.offsetHeight : (st.scrollHeight || 1);
    }
    function contentW(vp) { var st = getStage(vp); return st ? Math.max(st.scrollWidth, st.offsetWidth) : 1; }
    function contentH(vp) { var st = getStage(vp); return st ? Math.max(st.scrollHeight, st.offsetHeight) : 1; }

    function clampState(vp) {
        var s = state.get(vp); if (!s) return;
        var cw = contentW(vp) * s.scale, ch = contentH(vp) * s.scale;
        var vw = vp.clientWidth, vh = vp.clientHeight;
        // 제목줄(스케일 밖, stage 위)이 차지하는 높이만큼 가용 높이를 줄인다
        var st = getStage(vp);
        var avail = vh - (st ? st.offsetTop : 0);
        s.tx = cw <= vw ? (vw - cw) / 2 : Math.min(0, Math.max(vw - cw, s.tx));
        s.ty = ch <= avail ? 0 : Math.min(0, Math.max(avail - ch, s.ty));
    }
    function applyT(vp) {
        var s = state.get(vp), st = getStage(vp); if (!s || !st) return;
        clampState(vp);
        st.style.transform = 'translate(' + s.tx + 'px,' + s.ty + 'px) scale(' + s.scale + ')';
        freezeHeadings(st, s);
    }
    // 표를 옮겨도 제목 줄과 과목명 칸이 화면 가장자리에 남도록 반대로 밀어 준다
    function mainTable(st) { return st.querySelector('.matrix-table, .curriculum-table, .common-values-table'); }
    function freezeHeadings(st, s) {
        var table = mainTable(st); if (!table || !table.tHead) return;
        var top = 0, el = table;
        while (el && el !== st) { top += el.offsetTop; el = el.offsetParent; }
        var y = Math.max(0, Math.min((-s.ty - st.offsetTop) / s.scale - top, table.offsetHeight - table.tHead.offsetHeight));
        var nameHead = table.id === 'matrixTable' ? table.tHead.rows[1].cells[3] : null;
        var x = nameHead ? Math.max(0, -s.tx / s.scale - nameHead.offsetLeft) : 0;
        [].slice.call(table.tHead.querySelectorAll('th')).forEach(function (th) {
            th.style.transform = 'translate(' + (th === nameHead ? x : 0) + 'px,' + y + 'px)';
            th.classList.toggle('frozen', y > 0 || (th === nameHead && x > 0));
            th.classList.toggle('frozen-name', th === nameHead);
        });
        if (nameHead) [].slice.call(table.tBodies[0].rows).forEach(function (row) {
            var cell = row.cells[3]; if (!cell) return;
            cell.style.transform = x ? 'translateX(' + x + 'px)' : '';
            cell.classList.toggle('frozen', x > 0);
        });
    }
    function unfreeze(st) {
        [].slice.call(st.querySelectorAll('.frozen, thead th')).forEach(function (c) { c.style.transform = ''; c.classList.remove('frozen'); });
    }
    function fit(vp, whole) {
        var s = state.get(vp); if (!s) return;
        var st = getStage(vp);
        var avail = vp.clientHeight - (st ? st.offsetTop : 0); // 제목줄 아래 가용 높이
        var fitW = vp.clientWidth / contentW(vp);
        var fitH = avail / firstTableH(vp);  // 첫 표(본표)가 가용 높이를 채우고, 아래 표는 팬으로
        s.min = Math.max(0.05, Math.min(1, fitW));
        // 처음에는 글자를 읽을 수 있는 크기로, ⤢를 누르면 표 전체 폭이 보이게
        s.scale = whole ? s.min : Math.max(s.min, 0.8, Math.min(1.5, fitH));
        s.tx = 0; s.ty = 0; applyT(vp);
    }
    function setScale(vp, ns, cx, cy) {
        var s = state.get(vp); if (!s) return;
        cx = (cx == null) ? vp.clientWidth / 2 : cx;
        cy = (cy == null) ? vp.clientHeight / 2 : cy;
        ns = Math.max(s.min, Math.min(s.max, ns));
        s.tx = cx - (cx - s.tx) * (ns / s.scale);
        s.ty = cy - (cy - s.ty) * (ns / s.scale);
        s.scale = ns; applyT(vp);
    }

    function bind(vp) {
        if (vp.dataset.mapBound) return; vp.dataset.mapBound = '1';
        var s = state.get(vp);
        vp.addEventListener('pointerdown', function (e) {
            if (!vp.dataset.mapOn) return;
            try { vp.setPointerCapture(e.pointerId); } catch (x) {}
            s.pts.set(e.pointerId, { x: e.clientX, y: e.clientY });
            vp.style.cursor = 'grabbing';
        });
        vp.addEventListener('pointermove', function (e) {
            if (!vp.dataset.mapOn || !s.pts.has(e.pointerId)) return;
            var prev = s.pts.get(e.pointerId); s.pts.set(e.pointerId, { x: e.clientX, y: e.clientY });
            var rect = vp.getBoundingClientRect();
            if (s.pts.size === 1) {
                var dy = e.clientY - prev.y;
                // 위로 밀 때 표 아래쪽이 화면 밖이면 페이지부터 올린다
                if (dy < 0) {
                    var below = Math.min(-dy, Math.max(0, rect.bottom - window.innerHeight));
                    if (below > 0) { window.scrollBy(0, below); dy += below; }
                }
                s.tx += e.clientX - prev.x; s.ty += dy;
                var want = s.ty;
                applyT(vp);
                // 표가 끝에 닿으면 남은 만큼 페이지를 움직인다
                if (Math.abs(want - s.ty) > 0.5) window.scrollBy(0, s.ty - want);
            }
            else if (s.pts.size >= 2) {
                var a = Array.from(s.pts.values());
                var dist = Math.hypot(a[0].x - a[1].x, a[0].y - a[1].y);
                var mx = (a[0].x + a[1].x) / 2 - rect.left, my = (a[0].y + a[1].y) / 2 - rect.top;
                if (s.lastDist) setScale(vp, s.scale * dist / s.lastDist, mx, my);
                s.lastDist = dist;
            }
        });
        function up(e) { s.pts.delete(e.pointerId); if (s.pts.size < 2) s.lastDist = 0; if (s.pts.size === 0) vp.style.cursor = 'grab'; }
        vp.addEventListener('pointerup', up);
        vp.addEventListener('pointercancel', up);
        vp.addEventListener('wheel', function (e) {
            if (!vp.dataset.mapOn) return; e.preventDefault();
            var rect = vp.getBoundingClientRect();
            setScale(vp, s.scale * (e.deltaY < 0 ? 1.1 : 0.9), e.clientX - rect.left, e.clientY - rect.top);
        }, { passive: false });
    }

    function ensureControls(vp) {
        if (vp.querySelector(':scope > .map-ctrls')) return;
        var c = document.createElement('div');
        c.className = 'map-ctrls';
        c.innerHTML =
            '<button type="button" data-a="fit" aria-label="전체 보기와 읽기 크기 바꾸기">⤢</button>' +
            '<button type="button" data-a="in" aria-label="확대">+</button>' +
            '<button type="button" data-a="out" aria-label="축소">−</button>';
        c.addEventListener('pointerdown', function (e) { e.stopPropagation(); });
        c.addEventListener('click', function (e) {
            var b = e.target.closest('button'); if (!b) return;
            var a = b.getAttribute('data-a'), s = state.get(vp);
            if (a === 'fit') fit(vp, s.scale > s.min * 1.01);
            else if (a === 'in') setScale(vp, s.scale * 1.3);
            else setScale(vp, s.scale / 1.3);
        });
        vp.appendChild(c);
    }

    function enable(vp) {
        var s = state.get(vp);
        vp.dataset.mapOn = '1';
        vp.style.height = 'calc(100dvh - ' + (tabsH() + 12) + 'px)';
        vp.style.maxHeight = 'none';
        vp.style.setProperty('overflow', 'hidden', 'important');
        vp.style.position = 'relative';
        vp.style.touchAction = 'none';
        vp.style.cursor = 'grab';
        vp.style.userSelect = 'none';
        vp.style.webkitUserSelect = 'none';
        // 그래프는 표와 함께 줄어들지 않게 표 위에 따로 둔다
        var graph = vp.querySelector(':scope > #commonValuesNetworkGraph');
        if (graph) vp.parentNode.insertBefore(graph, vp);
        ensureStage(vp);
        ensureControls(vp);
        var w = contentW(vp);
        if (s.lastW !== w) { s.lastW = w; fit(vp); } else { applyT(vp); }
    }
    function disable(vp) {
        delete vp.dataset.mapOn;
        vp.style.removeProperty('overflow');
        ['height', 'maxHeight', 'position', 'touchAction', 'cursor', 'userSelect', 'webkitUserSelect'].forEach(function (p) { vp.style[p] = ''; });
        var st = getStage(vp); if (st) unfreeze(st);
        unwrapStage(vp);
        var graph = vp.previousElementSibling;
        if (graph && graph.id === 'commonValuesNetworkGraph') vp.insertBefore(graph, vp.firstChild);
        var c = vp.querySelector(':scope > .map-ctrls'); if (c) c.remove();
        var s = state.get(vp); if (s) s.lastW = -1;
    }

    function refresh() {
        CONFIGS.forEach(function (cfg) {
            var vp = cfg.getVp(); if (!vp) return;
            if (!state.has(vp)) state.set(vp, { scale: 1, tx: 0, ty: 0, min: 0.2, max: 4, pts: new Map(), lastDist: 0, lastW: -1 });
            bind(vp);
            var host = document.querySelector(cfg.host);
            var visible = host && getComputedStyle(host).display !== 'none' && vp.clientWidth > 0;
            if (isMobile() && visible && !(host && host.classList.contains('fullscreen-active'))) enable(vp);
            else disable(vp);
        });
    }
    var deb; function refreshDeb() { clearTimeout(deb); deb = setTimeout(refresh, 160); }

    function init() {
        refresh();
        CONFIGS.forEach(function (cfg) {
            var host = document.querySelector(cfg.host);
            if (host) new MutationObserver(refreshDeb).observe(host, { childList: true, subtree: true });
        });
        window.addEventListener('resize', refreshDeb);
        if (typeof window.showTab === 'function' && !window.showTab.__mapWrapped) {
            var orig = window.showTab;
            window.showTab = function () { var r = orig.apply(this, arguments); refreshDeb(); return r; };
            window.showTab.__mapWrapped = true;
        }
    }
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', function () { setTimeout(init, 300); });
    else setTimeout(init, 300);
    window.addEventListener('load', function () { setTimeout(refresh, 800); });
})();


/* =========================================================
   v2.1 모바일: 교과목 추가/일반모드 버튼을 필터 카드 안으로 통합
   - 모바일에서는 .courses-controls 를 .filters 카드의 첫 줄로 이동,
     데스크톱에서는 원래 위치(필터 카드 앞)로 복원.
   ========================================================= */
(function integrateCoursesControls() {
    function groupByLabel(f, label) {
        var gs = f.querySelectorAll('.filter-group');
        for (var i = 0; i < gs.length; i++) { var l = gs[i].querySelector('label'); if (l && l.textContent.trim() === label) return gs[i]; }
        return null;
    }
    function apply() {
        var mobile = window.matchMedia('(max-width: 768px), (pointer: coarse)').matches;
        var f = document.querySelector('#courses .filters'); if (!f) return;
        var cc = document.querySelector('.courses-controls');
        var addBtn = document.querySelector('.btn-add');
        var modeBtn = document.querySelector('.btn-edit-mode-courses');
        var gYear = groupByLabel(f, '학년'), gSem = groupByLabel(f, '학기'),
            gDiv = groupByLabel(f, '구분'), gCat = groupByLabel(f, '과목분류'), gSearch = groupByLabel(f, '검색');
        var gChg = f.querySelector('.change-status-filter');

        if (mobile) {
            // 행1: 학년·학기·과목분류 / 행2: 구분·일반모드·검색 / 행3: 변경상태(전체폭)
            if (modeBtn && modeBtn.parentElement !== f) f.appendChild(modeBtn);   // 일반모드를 필터 그리드로
            if (addBtn) addBtn.style.display = 'none';                            // 교과목 추가 숨김
            if (cc) cc.style.display = 'none';                                    // 빈 컨트롤 바 숨김
            if (gDiv) gDiv.style.display = '';                                    // 구분 다시 표시
            var ord = [[gYear, '1'], [gSem, '2'], [gCat, '3'], [gDiv, '4'], [modeBtn, '5'], [gSearch, '6'], [gChg, '7']];
            ord.forEach(function (m) { if (m[0]) m[0].style.order = m[1]; });
            if (gSearch) gSearch.style.gridColumn = 'auto';
            if (gChg) gChg.style.gridColumn = '1 / -1';
        } else {
            if (modeBtn && cc && modeBtn.parentElement !== cc) cc.appendChild(modeBtn);
            [gYear, gSem, gDiv, gCat, gSearch, gChg, modeBtn, addBtn, cc].forEach(function (el) {
                if (el) { el.style.order = ''; el.style.gridColumn = ''; el.style.display = ''; }
            });
        }
        // '변경없음' 체크박스는 표시 (이전에 숨겼던 것 복원)
        ['#courses .change-status-checkboxes .inline-checkbox', '.matrix-filters .modern-checkbox'].forEach(function (sel) {
            document.querySelectorAll(sel).forEach(function (el) {
                if ((el.textContent || '').trim().indexOf('변경없음') === 0) el.style.display = '';
            });
        });
    }
    var deb; function applyDeb() { clearTimeout(deb); deb = setTimeout(apply, 150); }
    function init() {
        apply();
        window.addEventListener('resize', applyDeb);
        if (typeof window.showTab === 'function' && !window.showTab.__ccWrapped) {
            var orig = window.showTab;
            window.showTab = function () { var r = orig.apply(this, arguments); applyDeb(); return r; };
            window.showTab.__ccWrapped = true;
        }
        var host = document.getElementById('courses');
        if (host) new MutationObserver(applyDeb).observe(host, { childList: true });
    }
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', function () { setTimeout(init, 400); });
    else setTimeout(init, 400);
    window.addEventListener('load', function () { setTimeout(apply, 900); });
})();

/* =========================================================
   v2.1 모바일: '필터 초기화'와 '변경사항 표시'를 한 줄에 (매트릭스 탭)
   ========================================================= */
(function integrateResetViewmode() {
    var TABS = ['#matrix', '#curriculum', '#commonValues'];
    var isMobile = function () { return window.matchMedia('(max-width: 768px), (pointer: coarse)').matches; };
    var orig = new WeakMap();
    function remember(el) { if (el && !orig.has(el)) orig.set(el, { parent: el.parentElement, next: el.nextSibling }); }
    function restore(el) {
        var o = orig.get(el); if (!o || !o.parent) return;
        var ref = (o.next && o.next.parentElement === o.parent) ? o.next : null;
        if (el.parentElement !== o.parent || el.nextSibling !== ref) o.parent.insertBefore(el, ref);
    }
    function apply() {
        TABS.forEach(function (sel) {
            var host = document.querySelector(sel); if (!host) return;
            var mf = host.querySelector('.matrix-filters');
            var reset = mf ? mf.querySelector('.btn-reset') : null;
            var vm = host.querySelector('.view-mode-switch');
            if (!vm) return;
            if (reset) remember(reset);
            remember(vm);
            // 분야/구분 토글이 있는 색상기준 줄 (이수모형·공통가치)
            var cms = host.querySelector('.color-mode-switch');
            var hasColorToggle = cms && cms.querySelector('[class*="toggle-switch"]');
            // 캡션/분야토글은 이동 후엔 .toggles-row 에 있으므로 host 전체에서 찾는다
            var caption = [].slice.call(host.querySelectorAll('.color-mode-switch > span, .toggles-row > span')).find(function (s) { return /색상\s*기준/.test(s.textContent); }) || null;
            var fieldTog = host.querySelector('.color-mode-switch [class*="toggle-switch"], .toggles-row > [class*="toggle-switch"]');
            hasColorToggle = !!fieldTog;
            if (isMobile()) {
                if (hasColorToggle) {
                    // 색상기준(캡션+토글)과 변경표시 토글을 컨트롤 카드 아래(표 위)에
                    // 오른쪽 정렬로 나란히 배치
                    if (caption) remember(caption);
                    remember(fieldTog);
                    var mc = host.querySelector('.matrix-controls');
                    var trow = host.querySelector(':scope .toggles-row');
                    if (!trow) {
                        trow = document.createElement('div');
                        trow.className = 'toggles-row';
                        if (mc && mc.parentNode) mc.parentNode.insertBefore(trow, mc.nextSibling);
                        else host.insertBefore(trow, host.firstChild);
                    }
                    if (caption && caption.parentElement !== trow) trow.appendChild(caption);
                    if (fieldTog.parentElement !== trow) trow.appendChild(fieldTog);
                    if (vm.parentElement !== trow) trow.appendChild(vm);
                } else if (mf) {
                    // 매트릭스: 변경표시 토글을 첫 줄(학년) 오른쪽 공백에 우측 정렬로
                    var firstSec = mf.querySelector('.filter-section');
                    if (firstSec && vm.parentElement !== firstSec) firstSec.appendChild(vm);
                }
            } else {
                if (reset) restore(reset);
                if (caption) restore(caption);
                if (fieldTog) restore(fieldTog);
                restore(vm);
                if (mf) { var row2 = mf.querySelector(':scope > .reset-vm-row'); if (row2) row2.remove(); }
                var trow2 = host.querySelector(':scope .toggles-row'); if (trow2) trow2.remove();
            }
        });
    }
    var deb; function applyDeb() { clearTimeout(deb); deb = setTimeout(apply, 160); }
    function init() {
        apply();
        window.addEventListener('resize', applyDeb);
        if (typeof window.showTab === 'function' && !window.showTab.__rvmWrapped) {
            var o = window.showTab;
            window.showTab = function () { var r = o.apply(this, arguments); applyDeb(); return r; };
            window.showTab.__rvmWrapped = true;
        }
        TABS.forEach(function (sel) { var h = document.querySelector(sel); if (h) new MutationObserver(applyDeb).observe(h, { childList: true, subtree: true }); });
    }
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', function () { setTimeout(init, 450); });
    else setTimeout(init, 450);
    window.addEventListener('load', function () { setTimeout(apply, 950); });
})();

/* =========================================================
   v2.1 모바일: '변경사항 표시' 버튼을 토글 스위치로 표시
   - 모바일에서 각 탭의 .view-mode-switch 버튼 옆에 토글 UI를 만들고,
     클릭 시 원본 버튼을 프록시로 눌러 기존 로직을 그대로 사용한다.
   ========================================================= */
(function viewmodeToggleUI() {
    var isMobile = function () { return window.matchMedia('(max-width: 768px), (pointer: coarse)').matches; };
    function stateOn(host) {
        // true = 변경사항 표시 모드
        try {
            if (host === '#matrix') return !!showChangesModeMatrix;
            if (host === '#curriculum') return !!showChangesModeCurriculum;
            if (host === '#commonValues') return !!showChangesModeCommonValues;
        } catch (e) { /* 변수 미정의 시 기본값 */ }
        return true;
    }
    function sync(host) {
        var hostEl = document.querySelector(host); if (!hostEl) return;
        var vm = hostEl.querySelector('.view-mode-switch'); if (!vm) return;
        var btn = vm.querySelector('.btn'); if (!btn) return;
        var tg = vm.querySelector('.vm-toggle');
        if (!isMobile()) { if (tg) tg.remove(); return; }
        if (!tg) {
            tg = document.createElement('div');
            tg.className = 'vm-toggle';
            tg.setAttribute('role', 'switch');
            tg.innerHTML = '<div class="vm-slider"></div><span class="vm-text"></span>';
            tg.addEventListener('click', function () { btn.click(); setTimeout(function () { sync(host); }, 60); });
            vm.appendChild(tg);
        }
        var on = stateOn(host);
        tg.classList.toggle('on', on);
        tg.setAttribute('aria-checked', on ? 'true' : 'false');
        tg.querySelector('.vm-text').textContent = '변경표시';
    }
    function syncAll() { ['#matrix', '#curriculum', '#commonValues'].forEach(sync); }
    var deb; function syncDeb() { clearTimeout(deb); deb = setTimeout(syncAll, 180); }
    function init() {
        syncAll();
        window.addEventListener('resize', syncDeb);
        if (typeof window.showTab === 'function' && !window.showTab.__vmtWrapped) {
            var o = window.showTab;
            window.showTab = function () { var r = o.apply(this, arguments); syncDeb(); return r; };
            window.showTab.__vmtWrapped = true;
        }
    }
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', function () { setTimeout(init, 500); });
    else setTimeout(init, 500);
    window.addEventListener('load', function () { setTimeout(syncAll, 1000); });
})();

/* =========================================================
   v2.6 모바일: 접는 필터, 교과목 정렬, 고른 탭 보이기
   ========================================================= */
(function mobileFilters() {
    var isMobile = function () { return window.matchMedia('(max-width: 768px), (pointer: coarse)').matches; };
    function activeCount(box) {
        return [].slice.call(box.querySelectorAll('input[type=checkbox]')).filter(function (c) {
            return c.checked !== c.defaultChecked;
        }).length;
    }
    function addToggle(box) {
        var button = document.createElement('button');
        button.type = 'button';
        button.className = 'mobile-filter-toggle';
        function label() {
            var n = activeCount(box), open = box.classList.contains('open');
            button.textContent = '필터' + (n ? ' ' + n : '') + (open ? ' ▴' : ' ▾');
            button.setAttribute('aria-expanded', open);
            button.classList.toggle('has-filter', n > 0);
        }
        button.onclick = function () { box.classList.toggle('open'); label(); };
        box.addEventListener('change', function () { setTimeout(label, 0); });
        box.addEventListener('click', function () { setTimeout(label, 0); });
        box.insertBefore(button, box.firstChild);
        label();
    }
    function addSort(box) {
        var select = document.createElement('select');
        select.className = 'mobile-sort';
        select.setAttribute('aria-label', '정렬');
        select.innerHTML = '<option value="">기본 순서</option><option value="yearSemester">학년-학기순</option><option value="courseName">과목명순</option><option value="category">구분순</option><option value="credits">학점순</option>';
        var apply = function () { if (select.value) { sortCourses(select.value, 'asc'); renderCourses(); } };
        select.onchange = function (e) { e.stopPropagation(); filterCourses(); apply(); };
        // 필터를 바꾸면 순서가 처음으로 돌아가므로 다시 정렬한다
        ['input', 'change'].forEach(function (type) { box.addEventListener(type, function (e) { if (e.target !== select && isMobile()) setTimeout(apply, 0); }); });
        box.insertBefore(select, box.firstChild.nextSibling);
    }
    window.addEventListener('load', function () {
        var courseFilters = document.querySelector('#courses .filters');
        var matrixFilters = document.querySelector('#matrix .matrix-filters');
        if (courseFilters) {
            addToggle(courseFilters);
            addSort(courseFilters);
            document.getElementById('searchInput').closest('.filter-group').classList.add('search-group');
        }
        if (matrixFilters) addToggle(matrixFilters);
        var orig = window.showTab;
        window.showTab = function () {
            var r = orig.apply(this, arguments);
            var tab = document.querySelector('.tab.active');
            if (isMobile() && tab) tab.parentElement.scrollTo({ left: tab.offsetLeft - (tab.parentElement.clientWidth - tab.offsetWidth) / 2, behavior: 'smooth' });
            return r;
        };
    });
})();
