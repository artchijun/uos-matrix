/* 변경 이력의 기준 버전 고르기
   보통은 그 버전의 마지막 확정과 견준다. 창에서 다른 버전을 고르면 목록, 표의 색, 화살표가 모두 그 버전과의 차이로 바뀐다.
   화면을 그리는 코드는 initialCourses·initialMatrixData만 보므로 이 둘을 잠시 바꿔 끼우고, 원래 것은 ownBaseline에 둔다.
   저장, 되돌리기, '저장 안 한 수정' 검사는 언제나 원래 기준으로 한다 (withOwnBaseline, leaveBaselineVersion). */
let baselineVersion = ''; // 비어 있으면 이 버전의 마지막 확정
let ownBaseline = null;   // { initialCourses, initialMatrixData, deletedCoursesData }

function swapBaseline(next) {
    const now = { initialCourses, initialMatrixData, deletedCoursesData };
    ({ initialCourses, initialMatrixData, deletedCoursesData } = next);
    return now;
}

// 원래 기준으로 읽기만 하는 일을 한다
function withOwnBaseline(read) {
    if (!ownBaseline) return read();
    const view = swapBaseline(ownBaseline);
    try { return read(); } finally { swapBaseline(view); }
}

// 버전을 새로 열 때: 기준도 함께 새로 읽으므로 되돌릴 것 없이 잊는다
function forgetBaselineVersion() {
    baselineVersion = '';
    ownBaseline = null;
}

function leaveBaselineVersion() {
    if (!ownBaseline) return;
    const view = swapBaseline(ownBaseline), present = new Set(courses.map(c => c.id));
    // 견주는 동안 지운 과목의 흔적은 이어받는다
    initialCourses.forEach(c => { if (!present.has(c.id) && !deletedCoursesData[c.id] && view.deletedCoursesData[c.id]) deletedCoursesData[c.id] = view.deletedCoursesData[c.id]; });
    localStorage.setItem('deletedCoursesData', JSON.stringify(deletedCoursesData));
    forgetBaselineVersion();
    // 견주는 동안 고친 점은 다른 기준으로 적혔으므로 원래 기준에서 다시 만든다
    const text = v => v === 0.5 ? '◐' : v > 0 ? '●' : '없음';
    tempMatrixChangeHistory = courses.map(c => {
        const marks = tempMatrixData[c.id] || matrixData[c.id] || emptyMarks(), old = initialMatrixData[c.id] || emptyMarks();
        const changes = CRITERIA_NAMES.map((_, i) => ({ field: performanceCriteria[i], before: text(old[i]), after: text(marks[i]), colIndex: i, oldValue: old[i] || 0, newValue: marks[i] || 0 })).filter(x => x.oldValue !== x.newValue);
        return { courseId: c.id, courseName: c.courseName, changes, timestamp: Date.now() };
    }).filter(x => x.changes.length && initialCourses.some(c => c.id === x.courseId));
}

function setBaselineVersion(name) {
    leaveBaselineVersion();
    if (name && versions[name]) {
        const base = getVersionContent(name), partner = pairCourses(base.courses, courses);
        const newId = new Map([...partner].map(([course, old]) => [old.id, course.id]));
        const at = CRITERIA_NAMES.map(label => base.names.indexOf(label));
        const next = { initialCourses: [], initialMatrixData: {}, deletedCoursesData: {} };
        base.courses.forEach(old => {
            const id = newId.get(old.id) || old.id, marks = base.matrix[old.id] || [], now = tempMatrixData[id] || matrixData[id] || [];
            next.initialCourses.push({ ...old, id });
            // 그때는 없던 평가기준은 차이로 치지 않는다
            next.initialMatrixData[id] = at.map((k, i) => k < 0 ? now[i] || 0 : marks[k] || 0);
            if (!newId.has(old.id)) next.deletedCoursesData[id] = { ...old, matrixValues: at.map(k => k < 0 ? 0 : marks[k] || 0) };
        });
        ownBaseline = swapBaseline(next);
        baselineVersion = name;
    }
    redrawBaseline();
    document.getElementById('changeHistoryPanelList').parentElement.scrollTop = 0;
}

function redrawBaseline() {
    const label = `${currentVersion}${baselineVersion ? ` · 기준: ${baselineVersion}` : ''}`;
    ['matrixVersionText', 'curriculumVersionText'].forEach(id => { const e = document.getElementById(id); if (e) e.textContent = label; });
    filterCourses();
    renderMatrix();
    renderCurriculumTable();
    if (!isCommonValuesCellEditing) renderCommonValuesTable();
    renderChangeHistoryPanel();
}

// 변경 이력 창 맨 위의 기준 고르기. 다른 버전과 견주는 중이면 목록까지 그리고 true
function renderBaselinePanel() {
    const list = document.getElementById('changeHistoryPanelList');
    let bar = document.getElementById('baselineBar');
    if (!bar) {
        bar = Object.assign(document.createElement('div'), { id: 'baselineBar' });
        list.before(bar);
        bar.addEventListener('change', event => setBaselineVersion(event.target.value));
    }
    const names = getVersionOrder().filter(name => name !== currentVersion && (!isArchived(name) || name === baselineVersion));
    const option = name => `<option value="${escapeHtml(name)}"${name === baselineVersion ? ' selected' : ''}>${escapeHtml(name)}</option>`;
    const group = (label, items) => items.length ? `<optgroup label="${label}">${items.map(option).join('')}</optgroup>` : '';
    bar.innerHTML = `<label>기준 <select><option value="">이 버전의 마지막 확정</option>${group('확정', names.filter(n => !isDraftVersion(n)))}${group('수정중', names.filter(isDraftVersion))}</select></label>`;
    const log = document.getElementById('confirmLog');
    if (!baselineVersion) {
        renderConfirmLog();
        return false;
    }
    const items = listPendingChanges(), base = (CRITERIA_SETS[versions[baselineVersion]?.matrixTab?.criteriaSet] || CRITERIA_SETS[2024]).names;
    bar.insertAdjacentHTML('beforeend', `<p>'${escapeHtml(baselineVersion)}'에서 <b>${describeChanges(items) || '달라진 것 없음'}</b>${base === CRITERIA_NAMES ? '' : `<br>평가기준이 달라(${base.length}개 → ${CRITERIA_NAMES.length}개) 이름이 같은 기준만 비교했습니다.`}</p>`);
    list.innerHTML = items.map(renderChangeLine).join('');
    list.classList.add('comparing');
    if (log) log.hidden = true;
    document.getElementById('changeHistoryActions').style.display = 'none';
    return true;
}
