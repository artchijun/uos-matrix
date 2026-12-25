/* 두 버전 비교
   과목은 id로 짝을 짓고, id가 다르면 이름으로 한 번 더 맞춘다. */

const COMPARE_FIELDS = [
    ['courseName', '과목명'], ['yearSemester', '학년-학기'], ['courseNumber', '번호'], ['credits', '학점'],
    ['category', '구분'], ['subjectType', '과목분류'], ['isRequired', '필수여부'], ['professor', '담당교수']
];
const SCREEN_VERSION = ''; // 지금 화면 (저장 안 한 수정 포함)

const compareExtras = new Map(); // 저장 기록처럼 버전 목록에 없는 것을 견줄 때 { 열쇠: { label, data } }

function addCompareExtra(label, data) {
    const key = `기록|${label}`;
    compareExtras.clear();
    compareExtras.set(key, { label, data });
    return key;
}

function getVersionContent(name) {
    if (name === SCREEN_VERSION) return { courses, matrix: matrixData, names: CRITERIA_NAMES };
    const v = compareExtras.get(name)?.data || versions[name] || {};
    const list = JSON.parse(JSON.stringify(v.coursesTab?.courses || v.courses || []));
    ensureCourseIds(list);
    return { courses: list, matrix: keyMatrixById(v.matrixTab?.matrixData || v.matrixData, list), names: (CRITERIA_SETS[v.matrixTab?.criteriaSet] || CRITERIA_SETS[2024]).names };
}

const criteriaMark = value => value === 0.5 ? '◐' : value > 0 ? '●' : '';

// 뒤 과목 → 앞 과목 짝. 이름이 같은 과목을 먼저(그중에서도 id나 학기가 같은 것), 이름이 바뀐 과목은 id로 찾는다.
// 파일에서 옮긴 버전은 id가 추정이라 id만 믿으면 이름이 같은 과목을 두고 다른 과목과 짝지어진다
function pairCourses(beforeList, afterList) {
    const partner = new Map();
    const left = new Map(beforeList.map(c => [c.id, c]));
    const pair = (course, match) => { if (match) { partner.set(course, match); left.delete(match.id); } };
    const rest = find => afterList.filter(c => !partner.has(c)).forEach(c => pair(c, find(c)));
    const same = (c, test) => [...left.values()].find(o => o.courseName === c.courseName && test(o));
    rest(c => left.get(c.id)?.courseName === c.courseName ? left.get(c.id) : null);
    rest(c => same(c, o => o.yearSemester === c.yearSemester));
    rest(c => same(c, () => true));
    rest(c => left.get(c.id));
    return partner;
}

function compareVersions(beforeName, afterName) {
    const before = getVersionContent(beforeName);
    const after = getVersionContent(afterName);
    const partner = pairCourses(before.courses, after.courses);
    const paired = new Set(partner.values());

    const changed = [];
    after.courses.forEach(course => {
        const old = partner.get(course);
        if (!old) return;
        const fields = COMPARE_FIELDS
            .filter(([key]) => String(old[key] ?? '') !== String(course[key] ?? ''))
            .map(([key, label]) => ({ label, before: String(old[key] ?? ''), after: String(course[key] ?? '') }));
        const oldMarks = before.matrix[old.id] || [];
        const newMarks = after.matrix[course.id] || [];
        // 평가기준이 다른 버전끼리는 이름이 같은 기준만 견준다
        const criteria = after.names
            .map((label, i) => ({ label: `${i + 1}. ${label}`, at: before.names.indexOf(label), after: criteriaMark(newMarks[i]) })).filter(c => c.at >= 0)
            .map(c => ({ ...c, before: criteriaMark(oldMarks[c.at]) }))
            .filter(c => c.before !== c.after);
        if (fields.length || criteria.length) changed.push({ course, fields, criteria });
    });
    return {
        before, after, changed,
        added: after.courses.filter(c => !partner.has(c)),
        removed: before.courses.filter(c => !paired.has(c))
    };
}

function describeCourse(course, matrix) {
    const marks = (matrix[course.id] || []).map((v, i) => criteriaMark(v) ? `${i + 1}${criteriaMark(v)}` : '').filter(Boolean);
    return [`${course.yearSemester}`, `${course.credits}학점`, course.category, course.isRequired, marks.length ? `기준 ${marks.join(' ')}` : '기준 없음']
        .filter(Boolean).map(escapeHtml).join(' · ');
}

function renderComparison() {
    const dialog = document.getElementById('compareDialog');
    const [beforeName, afterName] = [...dialog.querySelectorAll('select')].map(s => s.value);
    const result = compareVersions(beforeName, afterName);
    const byTerm = (a, b) => a.yearSemester.localeCompare(b.yearSemester) || a.courseName.localeCompare(b.courseName, 'ko');
    const sum = (list, test = () => true) => list.filter(test).reduce((n, c) => n + (parseInt(c.credits) || 0), 0);
    const totals = [
        ['과목 수', c => c.courses.length],
        ['총학점', c => sum(c.courses)],
        ['전공필수', c => c.courses.filter(x => x.category !== '교양' && x.isRequired === '필수').length],
        ['전공선택', c => c.courses.filter(x => x.category !== '교양' && x.isRequired === '선택').length],
        ['담당 과목 없는 기준', c => getCriteriaCoverage(c.courses, c.matrix, c.names).filter(x => !x.courses.length).length]
    ];
    const change = (items, side) => items.map(x => `<div><span class="compare-label">${escapeHtml(x.label)}</span> ${x[side] ? `<b>${escapeHtml(x[side])}</b>` : '<span class="compare-none">없음</span>'}</div>`).join('');
    const rows = [
        ...result.added.sort(byTerm).map(c => ['added', '추가', c.courseName, '<span class="compare-none">없음</span>', describeCourse(c, result.after.matrix)]),
        ...result.removed.sort(byTerm).map(c => ['removed', '삭제', c.courseName, describeCourse(c, result.before.matrix), '<span class="compare-none">없음</span>']),
        ...result.changed.sort((a, b) => byTerm(a.course, b.course)).map(x => ['changed', '변경', x.course.courseName,
            change([...x.fields, ...x.criteria], 'before'), change([...x.fields, ...x.criteria], 'after')])
    ];
    dialog.querySelector('.compare-body').innerHTML = `
        <div class="compare-totals">${totals.map(([label, count]) => {
            const [a, b] = [count(result.before), count(result.after)];
            return `<div><span>${label}</span><b>${a === b ? a : `${a} → ${b}`}</b></div>`;
        }).join('')}</div>
        <p class="compare-summary">추가 ${result.added.length} · 삭제 ${result.removed.length} · 변경 ${result.changed.length}${result.before.names === result.after.names ? '' : `<br>평가기준이 달라(${result.before.names.length}개 → ${result.after.names.length}개) 이름이 같은 기준만 비교했습니다.`}</p>
        ${rows.length ? `<table class="compare-table">
            <thead><tr><th>상태</th><th>과목</th><th>앞 버전</th><th>뒤 버전</th></tr></thead>
            <tbody>${rows.map(([type, label, name, a, b]) => `<tr><td><span class="compare-tag ${type}">${label}</span></td><td>${escapeHtml(name)}</td><td>${a}</td><td>${b}</td></tr>`).join('')}</tbody>
        </table>` : '<p class="empty-row">교과목과 매트릭스가 같습니다.</p>'}`;
}

function openVersionCompare(beforeName) {
    let dialog = document.getElementById('compareDialog');
    if (!dialog) {
        dialog = document.createElement('dialog');
        dialog.id = 'compareDialog';
        dialog.innerHTML = `
            <div class="compare-head">
                <h2>두 버전 비교</h2>
                <label>앞 <select aria-label="앞 버전"></select></label>
                <button type="button" class="btn btn-sm compare-swap" title="앞뒤 바꾸기" aria-label="앞뒤 바꾸기">⇄</button>
                <label>뒤 <select aria-label="뒤 버전"></select></label>
                <span class="compare-export"><button type="button" class="btn btn-sm" data-export="report">PDF·이미지</button><button type="button" class="btn btn-sm" data-export="excel">엑셀</button></span>
                <button type="button" class="close-btn" aria-label="닫기">&times;</button>
            </div>
            <p class="compare-note">교과목 정보와 수행평가 매트릭스를 비교합니다. 표 안에 직접 쓴 글과 공통가치 배정은 비교하지 않습니다.</p>
            <div class="compare-body"></div>`;
        document.body.appendChild(dialog);
        const [before, after] = dialog.querySelectorAll('select');
        [before, after].forEach(s => s.addEventListener('change', renderComparison));
        dialog.querySelector('.compare-swap').onclick = () => {
            [before.value, after.value] = [after.value, before.value];
            renderComparison();
        };
        dialog.querySelector('[data-export=report]').onclick = openCompareReport;
        dialog.querySelector('[data-export=excel]').onclick = exportCompareExcel;
        dialog.querySelector('.close-btn').onclick = () => dialog.close();
    }
    const names = getVersionOrder();
    const options = `<option value="">지금 화면 (${escapeHtml(currentVersion)})</option>` +
        [...compareExtras].map(([key, x]) => `<option value="${escapeHtml(key)}">${escapeHtml(x.label)}</option>`).join('') +
        names.map(n => `<option value="${escapeHtml(n)}">${escapeHtml(n)}</option>`).join('');
    const [before, after] = dialog.querySelectorAll('select');
    before.innerHTML = after.innerHTML = options;
    // 따로 고르지 않았으면 바로 앞 버전과 견준다
    before.value = beforeName ?? names[names.indexOf(currentVersion) + 1] ?? currentVersion;
    after.value = SCREEN_VERSION;
    renderComparison();
    if (!dialog.open) dialog.showModal();
}
