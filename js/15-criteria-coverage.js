/* 수행평가 기준 18개별 충족 분석 (분석 및 통계 탭)
   과목이 하나라도 ●나 ◐로 표시되어 있으면 담당 과목이 있는 것으로 본다. */

const CRITERIA_GROUPS = [['건축적사고', 0, 4], ['설계', 4, 11], ['기술', 11, 16], ['실무', 16, 18]];

function getCriteriaCoverage(courseList, matrix) {
    return CRITERIA_NAMES.map((name, index) => {
        const marked = courseList
            .map(course => ({ course, value: matrix[course.id]?.[index] || 0 }))
            .filter(x => x.value > 0)
            .sort((a, b) => (b.value !== 0.5) - (a.value !== 0.5) || a.course.yearSemester.localeCompare(b.course.yearSemester));
        const main = marked.filter(x => x.value !== 0.5);
        const mainRequired = main.filter(x => x.course.isRequired === '필수');
        const status = !marked.length ? 'empty' : !main.length ? 'half' : !mainRequired.length ? 'elective' : 'ok';
        return { index, name, status, courses: marked, mainCount: main.length, halfCount: marked.length - main.length, requiredCount: mainRequired.length };
    });
}

const COVERAGE_STATUS = {
    empty: '담당 과목 없음',
    half: '◐만 있음',
    elective: '●가 선택과목뿐',
    ok: '필수과목이 담당'
};

function renderCriteriaCoverage() {
    const box = document.getElementById('criteriaCoverage');
    if (!box) return;
    const coverage = getCriteriaCoverage(courses, matrixData);
    const count = status => coverage.filter(c => c.status === status).length;
    const unmarked = courses.filter(c => c.category !== '교양' && !(matrixData[c.id] || []).some(v => v > 0));
    const chip = (course, value) => `<span class="coverage-course${course.isRequired === '필수' ? ' required' : ''}" title="${escapeHtml(`${course.yearSemester} · ${course.credits}학점 · ${course.isRequired}`)}">${value === undefined ? '' : criteriaMark(value) + ' '}${escapeHtml(course.courseName)}</span>`;

    box.innerHTML = `
        <h3>수행평가 기준별 충족</h3>
        <div class="coverage-summary">
            ${Object.entries(COVERAGE_STATUS).map(([key, label]) => `<div class="coverage-${key}"><b>${count(key)}</b><span>${label}</span></div>`).join('')}
        </div>
        <table class="coverage-table">
            <thead><tr><th>구분</th><th>기준</th><th>상태</th><th>●</th><th>◐</th><th>담당 과목 <small>(굵은 글씨는 필수과목)</small></th></tr></thead>
            <tbody>${CRITERIA_GROUPS.map(([group, from, to]) => coverage.slice(from, to).map((c, i) => `
                <tr class="coverage-${c.status}">
                    ${i ? '' : `<th rowspan="${to - from}">${group}</th>`}
                    <td class="coverage-name">${c.index + 1}. ${c.name}</td>
                    <td><span class="coverage-tag">${COVERAGE_STATUS[c.status]}</span></td>
                    <td>${c.mainCount || '-'}</td>
                    <td>${c.halfCount || '-'}</td>
                    <td class="coverage-courses">${c.courses.map(x => chip(x.course, x.value)).join('') || '-'}</td>
                </tr>`).join('')).join('')}
            </tbody>
        </table>
        ${unmarked.length ? `<div class="coverage-unmarked"><b>기준이 하나도 표시되지 않은 전공 과목 ${unmarked.length}개</b> ${unmarked.map(c => chip(c)).join('')}</div>` : ''}`;
}
