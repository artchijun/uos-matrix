/* 보고서 내보내기
   PDF·이미지: 보고서 한 장을 화면 밖에 만든 뒤 image-export.js로 넘긴다 (A3 가로, 벡터).
   엑셀: SheetJS를 처음 누를 때 한 번 불러온다. */

const SHEETJS_URL = 'https://cdnjs.cloudflare.com/ajax/libs/xlsx/0.18.5/xlsx.full.min.js';
const SHEETJS_HASH = 'sha512-r22gChDnGvBylk90+2e/ycr3RVrDi8DIOkIGNhJlKfuyQM4tIRAI062MaV8sfjQKYVGjOBaZBOA87z+IhZE9DA==';
const termName = term => term === 'other' ? '계절·교양선택' : `${term}학기`;

function getPlanTotals(courseList = courses) {
    const major = courseList.filter(c => c.category !== '교양'), sum = list => list.reduce((n, c) => n + (Number(c.credits) || 0), 0);
    const kind = type => major.filter(c => c.isRequired === type);
    const design = major.filter(c => c.category === '설계');
    return [
        ['전공 과목', `${major.length}개`, `${sum(major)}학점`], ['전공필수', `${kind('필수').length}개`, `${sum(kind('필수'))}학점`],
        ['전공선택', `${kind('선택').length}개`, `${sum(kind('선택'))}학점`], ['설계과목', `${design.length}개`, `${sum(design)}학점`]
    ];
}

/* ---------- PDF·이미지 ---------- */
function openReportSheet(html, name) {
    const stage = document.createElement('div');
    stage.className = 'report-stage';
    stage.innerHTML = `<div class="report-sheet">${html}</div>`;
    document.body.appendChild(stage);
    openExportDialog(stage.firstElementChild, name);
    document.getElementById('exportDialog').addEventListener('close', () => stage.remove());
}

function reportHead(title, detail) {
    const today = new Date().toLocaleDateString('ko-KR', { year: 'numeric', month: 'long', day: 'numeric' });
    return `<div class="report-head"><h1>${escapeHtml(title)}</h1><p>${escapeHtml(detail)} · ${today} 만듦</p></div>`;
}

const totalsTable = totals => `<table class="report-totals"><tbody><tr>${totals.map(([label, a, b]) => `<td><span>${label}</span><b>${a}</b>${b ? `<em>${b}</em>` : ''}</td>`).join('')}</tr></tbody></table>`;

function openPlanReport() {
    const checks = getPlanChecks(), coverage = getCriteriaCoverage(courses, matrixData);
    const terms = getTermCredits(courses);
    const checkRows = checks.map(c => `<tr><td><span class="check-tag ${c.level}">${CHECK_LEVEL[c.level]}</span></td><td class="left"><b>${escapeHtml(c.title)}</b> ${c.items.length}건<br>${c.items.map(escapeHtml).join(', ')}</td></tr>`).join('');
    const coverageRows = CRITERIA_GROUPS.map(([group, from, to]) => coverage.slice(from, to).map((c, i) => `<tr>${i ? '' : `<th rowspan="${to - from}">${group}</th>`}
        <td class="left">${c.index + 1}. ${escapeHtml(c.name)}</td><td><span class="report-status ${c.status}">${COVERAGE_STATUS[c.status]}</span></td>
        <td class="left">${c.courses.map(x => { const text = `${criteriaMark(x.value)} ${escapeHtml(x.course.courseName)}`; return x.course.isRequired === '필수' ? `<b>${text}</b>` : text; }).join(', ') || '없음'}</td></tr>`).join('')).join('');
    openReportSheet(`${reportHead('교과과정 점검 보고서', `${currentVersion}${hasUnsavedChanges() ? ' (저장 안 한 수정 포함)' : ''}`)}
        ${totalsTable(getPlanTotals())}
        <div class="report-columns"><div>
            <h2>점검 결과</h2>
            <table><thead><tr><th>구분</th><th>내용</th></tr></thead><tbody>${checkRows || '<tr><td colspan="2">걸리는 것이 없습니다.</td></tr>'}</tbody></table>
            <h2>학기별 학점</h2>
            <table><thead><tr><th>학기</th><th>과목</th><th>필수</th><th>선택</th></tr></thead><tbody>${terms.map(t => `<tr><th>${termName(t.term)}</th><td>${t.count}</td><td>${t.required}</td><td>${t.elective}</td></tr>`).join('')}</tbody></table>
        </div><div>
            <h2>수행평가 기준별 충족 <small>굵은 글씨는 필수과목</small></h2>
            <table><thead><tr><th>구분</th><th>기준</th><th>상태</th><th>담당 과목</th></tr></thead><tbody>${coverageRows}</tbody></table>
        </div></div>`, `점검 보고서 ${currentVersion}`);
}

const compareLabel = name => name === SCREEN_VERSION ? `지금 화면 (${currentVersion})` : compareExtras.get(name)?.label || name;

function openCompareReport() {
    const [before, after] = [...document.querySelectorAll('#compareDialog select')].map(s => s.value);
    const body = document.querySelector('#compareDialog .compare-body');
    openReportSheet(`${reportHead('버전 비교 보고서', `${compareLabel(before)} → ${compareLabel(after)}`)}${body.innerHTML}`, '버전 비교 보고서');
}

/* ---------- 엑셀 ---------- */
function loadSheetJs() {
    if (window.XLSX) return Promise.resolve();
    return new Promise((resolve, reject) => {
        const script = document.createElement('script');
        script.src = SHEETJS_URL;
        script.integrity = SHEETJS_HASH;
        script.crossOrigin = 'anonymous';
        script.onload = resolve;
        script.onerror = () => { script.remove(); reject(new Error('엑셀 만드는 도구를 불러오지 못했습니다. 인터넷 연결을 확인해주세요.')); };
        document.head.appendChild(script);
    });
}

// sheets: [[시트 이름, [제목 줄, ...줄]]]
async function saveExcel(name, sheets) {
    try {
        await loadSheetJs();
        const book = XLSX.utils.book_new();
        sheets.forEach(([title, rows]) => {
            const sheet = XLSX.utils.aoa_to_sheet(rows);
            // 한글은 두 칸으로 쳐서 열 너비를 맞춘다
            const width = v => [...String(v ?? '')].reduce((n, ch) => n + (ch > '\u00ff' ? 2 : 1), 0);
            sheet['!cols'] = rows[0].map((_, i) => ({ wch: Math.min(60, Math.max(6, ...rows.map(r => width(r[i])) ) + 2) }));
            if (rows.length > 1) sheet['!autofilter'] = { ref: XLSX.utils.encode_range({ s: { r: 0, c: 0 }, e: { r: rows.length - 1, c: rows[0].length - 1 } }) };
            XLSX.utils.book_append_sheet(book, sheet, title);
        });
        saveBlob(new Blob([XLSX.write(book, { type: 'array', bookType: 'xlsx' })], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }), getExportFilename(name, 'xlsx'));
    } catch (error) {
        tellUser(`엑셀 파일을 만들지 못했습니다.\n${error.message}`);
    }
}

function exportPlanExcel() {
    const order = [...courses].sort((a, b) => a.yearSemester.localeCompare(b.yearSemester) || a.courseName.localeCompare(b.courseName, 'ko'));
    const info = c => [c.yearSemester, c.courseNumber, c.courseName, Number(c.credits) || c.credits];
    const checks = getPlanChecks();
    return saveExcel(`교과과정 ${currentVersion}`, [
        ['교과목', [['학년-학기', '과목번호', '과목명', '학점', '구분', '과목분류', '필수여부', '담당교수', '설명'], ...order.map(c => [...info(c), c.category, c.subjectType, c.isRequired, c.professor, c.description])]],
        ['매트릭스', [['학년-학기', '과목번호', '과목명', '학점', ...CRITERIA_NAMES.map((n, i) => `${i + 1}. ${n}`)], ...order.filter(c => c.category !== '교양').map(c => [...info(c), ...CRITERIA_NAMES.map((_, i) => criteriaMark(matrixData[c.id]?.[i]))])]],
        ['기준별 충족', [['번호', '기준', '상태', '●', '◐', '필수 ●', '담당 과목'], ...getCriteriaCoverage(courses, matrixData).map(c => [c.index + 1, c.name, COVERAGE_STATUS[c.status], c.mainCount, c.halfCount, c.requiredCount, c.courses.map(x => `${criteriaMark(x.value)} ${x.course.courseName}`).join(', ')])]],
        ['학기별 학점', [['학기', '과목 수', '필수 학점', '선택 학점'], ...getTermCredits(courses).map(t => [termName(t.term), t.count, t.required, t.elective])]],
        ['점검', [['구분', '항목', '내용', '이유'], ...checks.flatMap(c => c.items.map(i => [CHECK_LEVEL[c.level], c.title, i, c.why]))]]
    ]);
}

function exportCompareExcel() {
    const [before, after] = [...document.querySelectorAll('#compareDialog select')].map(s => s.value);
    const result = compareVersions(before, after);
    const info = c => `${c.yearSemester} · ${c.credits}학점 · ${c.category} · ${c.isRequired}`;
    return saveExcel('버전 비교', [['비교', [['상태', '학년-학기', '과목명', '바뀐 항목', `앞: ${compareLabel(before)}`, `뒤: ${compareLabel(after)}`],
        ...result.added.map(c => ['추가', c.yearSemester, c.courseName, '', '', info(c)]),
        ...result.removed.map(c => ['삭제', c.yearSemester, c.courseName, '', info(c), '']),
        ...result.changed.flatMap(x => [...x.fields, ...x.criteria].map(f => ['변경', x.course.yearSemester, x.course.courseName, f.label, f.before, f.after]))]]]);
}
