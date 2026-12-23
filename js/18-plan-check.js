/* 개편안 자동 점검 (분석 및 통계 탭)
   고쳐야 할 것(fix)과 살펴볼 것(look)을 나누어 모은다. 규칙을 더하려면 getPlanChecks()에 add()를 한 줄 더한다. */

const CHECK_LEVEL = { fix: '고칠 것', look: '살펴볼 것' };
const PLAN_TERMS = [1, 2, 3, 4, 5].flatMap(y => [`${y}-1`, `${y}-2`]);

const groupCourses = (list, keyOf) => {
    const groups = new Map();
    list.forEach(c => { const key = keyOf(c); if (key) groups.set(key, [...(groups.get(key) || []), c]); });
    return groups;
};

// 학기별 필수·선택 학점. 계절학기나 '4-1/4-2'처럼 한 학기로 정해지지 않은 과목과,
// '교양선택군 중 택일(16)'처럼 여러 학기에 나누어 듣는 교양선택은 other로 모은다
function getTermCredits(courseList) {
    const rows = [...PLAN_TERMS, 'other'].map(term => ({ term, required: 0, elective: 0, count: 0 }));
    courseList.forEach(c => {
        const row = (!(c.category === '교양' && c.isRequired !== '필수') && rows.find(r => r.term === c.yearSemester)) || rows[rows.length - 1];
        row[c.isRequired === '필수' ? 'required' : 'elective'] += Number(c.credits) || 0;
        row.count++;
    });
    return rows;
}

// 이수모형 표에 적어 둔 '학기당 최대 22학점'에서 읽는다
function getTermCreditLimit() {
    const found = String(curriculumCellTexts?.['cell-졸업 최저이수학점'] || '').match(/최대\s*(\d+)\s*학점/);
    return found ? Number(found[1]) : null;
}

function getPlanChecks(courseList = courses, matrix = matrixData) {
    const checks = [];
    const add = (level, title, items, why) => { if (items.length) checks.push({ level, title, items, why }); };
    const label = c => `${c.courseName || '이름 없음'} (${c.yearSemester || '학기 없음'})`;
    const major = courseList.filter(c => c.category !== '교양');
    const hasNumber = c => /\w/.test(String(c.courseNumber || '')); // '---'는 번호가 없는 것으로 본다

    // 수행평가 기준
    const coverage = getCriteriaCoverage(courseList, matrix);
    const criteria = status => coverage.filter(c => c.status === status).map(c => `${c.index + 1}. ${c.name}`);
    add('fix', '담당 과목이 없는 기준', criteria('empty'), '●나 ◐로 표시한 과목이 하나도 없습니다.');
    add('look', '◐만 있는 기준', criteria('half'), '●로 담당하는 과목이 없습니다.');
    add('look', '선택과목만 담당하는 기준', criteria('elective'), '선택과목을 듣지 않은 학생은 이 기준을 채우지 못할 수 있습니다.');
    add('look', '기준이 하나도 표시되지 않은 전공필수', major.filter(c => c.isRequired === '필수' && !(matrix[c.id] || []).some(v => v > 0)).map(label), '매트릭스에 표시할 기준이 빠졌는지 확인하세요.');

    // 과목 정보
    add('fix', '과목번호가 같은 다른 과목', [...groupCourses(courseList.filter(hasNumber), c => String(c.courseNumber).trim())]
        .filter(([, list]) => new Set(list.map(c => c.courseName)).size > 1).map(([number, list]) => `${number}: ${list.map(c => c.courseName).join(', ')}`), '번호를 잘못 적었을 수 있습니다.');
    add('fix', '같은 학기에 이름이 같은 과목', [...groupCourses(courseList, c => `${c.yearSemester}|${c.courseName}`)].filter(([, list]) => list.length > 1).map(([, list]) => `${label(list[0])} ${list.length}개`), '같은 과목이 두 번 들어갔을 수 있습니다.');
    add('fix', '학점이 없거나 이상한 과목', courseList.filter(c => !(Number(c.credits) > 0) || (c.category !== '교양' && Number(c.credits) > 9)).map(c => `${label(c)}: ${c.credits || '빈칸'}`), '');
    add('fix', '학기를 알 수 없는 과목', courseList.filter(c => !/^[1-5](-[12]|-계절|\/[1-5])/.test(c.yearSemester || '')).map(label), '');
    add('fix', '이수모형에 자리가 없는 과목', courseList.filter(c => { try { return !document.getElementById(getCurriculumCellId(c)); } catch (e) { return true; } }).map(label), '이수모형 표에 나타나지 않습니다. 학기, 구분, 필수여부를 확인하세요.');
    add('look', '과목번호가 없는 과목', major.filter(c => !hasNumber(c)).map(label), '');
    add('look', '과목분류가 정해지지 않은 과목', major.filter(c => !c.subjectType || c.subjectType === '미분류').map(label), '공통가치와 분야별 통계에서 빠집니다.');
    const noProfessor = major.filter(c => !String(c.professor || '').trim());
    if (noProfessor.length <= major.length / 2) add('look', '담당교수가 빈 과목', noProfessor.map(label), ''); // 대부분 비어 있으면 아직 쓰지 않는 칸이다

    // 학점
    const limit = getTermCreditLimit();
    if (limit) add('fix', `필수과목만으로 ${limit}학점을 넘는 학기`, getTermCredits(courseList).filter(t => t.term !== 'other' && t.required > limit).map(t => `${t.term}학기 필수 ${t.required}학점`), `이수모형에 적힌 학기당 최대 ${limit}학점을 넘습니다.`);
    return checks.sort((a, b) => (a.level === 'look') - (b.level === 'look'));
}

const countCheckItems = (checks, level) => checks.filter(c => !level || c.level === level).reduce((n, c) => n + c.items.length, 0);

function renderPlanCheck() {
    const box = document.getElementById('planCheck');
    if (!box) return;
    const checks = getPlanChecks();
    box.innerHTML = `
        <h3>개편안 자동 점검</h3>
        ${checks.length ? `
        <p class="check-summary">${Object.entries(CHECK_LEVEL).map(([level, name]) => `<span class="check-tag ${level}">${name} ${countCheckItems(checks, level)}</span>`).join('')}</p>
        ${checks.map(c => `<details class="check-item" ${c.items.length <= 8 ? 'open' : ''}><summary><span class="check-tag ${c.level}">${CHECK_LEVEL[c.level]}</span> <b>${escapeHtml(c.title)}</b> <span class="check-count">${c.items.length}건</span></summary>
            ${c.why ? `<p>${escapeHtml(c.why)}</p>` : ''}<ul>${c.items.map(i => `<li>${escapeHtml(i)}</li>`).join('')}</ul></details>`).join('')}`
        : '<p class="check-clear">걸리는 것이 없습니다.</p>'}`;
}
