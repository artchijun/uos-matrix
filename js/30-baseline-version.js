/* 변경 이력의 기준
   확정본은 고정된 것이고 수정은 확정본에서 시작한다. 그래서 보통의 기준은 '시작 버전'이다.
   확정본을 열면 그 내용이 곧 기준이고(startFromHere), 거기서 생긴 수정중 기록은 그 기준을 물려받는다.
   옛 버전에는 더 옛날 기준이 저장돼 있다. 지우지 않고 storedBaseline으로 남겨 골라 볼 수 있게 한다.
   창에서 다른 버전을 고르면 목록, 표의 색, 화살표가 모두 그 버전과의 차이로 바뀐다. '시작 버전으로 삼기'를 누르면 그 버전이 이 수정중의 기준이 된다.
   화면을 그리는 코드는 initialCourses·initialMatrixData만 보므로 이 둘을 잠시 바꿔 끼우고, 원래 것은 ownBaseline에 둔다.
   저장, 되돌리기, '저장 안 한 수정' 검사는 언제나 원래 기준으로 한다 (withOwnBaseline, leaveBaselineVersion). */
let baselineVersion = ''; // 비어 있으면 시작 버전
const STORED_BASELINE = '@stored';
const PREVIOUS_RECORD = '@previous';
let stepCompare = false; // '바로 앞 기록'과 견주는 중. 기록을 넘기면 기준도 따라간다
let storedBaseline = null; // 옛 버전에 저장돼 있던 기준. 지금 내용과 같으면 null
let startOverride = '';    // 사용자가 직접 정한 시작 버전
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

const copyData = data => JSON.parse(JSON.stringify(data));

// 확정본을 열었을 때: 지금 내용을 기준으로 삼는다. 수정중 기록은 물려받은 기준을 그대로 쓴다
function startFromHere(name) {
    storedBaseline = null;
    startOverride = '';
    if (isDraftVersion(name)) return forgetSingleConfirms(name);
    if (listPendingChanges().length) storedBaseline = { initialCourses, initialMatrixData, deletedCoursesData };
    initialCourses = copyData(courses);
    initialMatrixData = copyData(matrixData);
    deletedCoursesData = {};
    tempMatrixChangeHistory = [];
    localStorage.removeItem('deletedCoursesData');
}

function leaveBaselineVersion() {
    if (!ownBaseline) return;
    const view = swapBaseline(ownBaseline), present = new Set(courses.map(c => c.id));
    // 견주는 동안 지운 과목의 흔적은 이어받는다
    initialCourses.forEach(c => { if (!present.has(c.id) && !deletedCoursesData[c.id] && view.deletedCoursesData[c.id]) deletedCoursesData[c.id] = view.deletedCoursesData[c.id]; });
    localStorage.setItem('deletedCoursesData', JSON.stringify(deletedCoursesData));
    forgetBaselineVersion();
    rebuildMatrixChanges(); // 견주는 동안 고친 점은 다른 기준으로 적혔다
}

// 매트릭스에서 바뀐 점을 지금 기준에서 다시 적는다
function rebuildMatrixChanges() {
    const text = v => v === 0.5 ? '◐' : v > 0 ? '●' : '없음';
    tempMatrixChangeHistory = courses.map(c => {
        const marks = tempMatrixData[c.id] || matrixData[c.id] || emptyMarks(), old = initialMatrixData[c.id] || emptyMarks();
        const changes = CRITERIA_NAMES.map((_, i) => ({ field: performanceCriteria[i], before: text(old[i]), after: text(marks[i]), colIndex: i, oldValue: old[i] || 0, newValue: marks[i] || 0 })).filter(x => x.oldValue !== x.newValue);
        return { courseId: c.id, courseName: c.courseName, changes, timestamp: Date.now() };
    }).filter(x => x.changes.length && initialCourses.some(c => c.id === x.courseId));
}

// 이 수정중 안의 기록들. 최신이 앞
const getSiblings = () => { const group = getCurrentGroup(); return group?.draft ? group.names : []; };
const getPreviousRecord = () => { const names = getSiblings(); return names[names.indexOf(currentVersion) + 1] || ''; };
const describeRecord = name => [getRecordLabel(name), isDraftVersion(name) && getSaveTime(name)].filter(Boolean).join(' · ');

// 기록을 넘기거나 새 기록이 생긴 뒤, 그 바로 앞 기록을 다시 기준으로. 첫 기록이면 시작 버전과 견준다
function followPreviousRecord() {
    if (!stepCompare) return;
    if (getSiblings().length < 2) stepCompare = false;
    else setBaselineVersion(PREVIOUS_RECORD);
}

// 그 버전의 내용을 지금 과목의 id에 맞춘 기준으로
function readBaseline(name) {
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
    return next;
}

/* v2.18.27까지는 변경 이력의 줄마다 ✓가 있어, 누르면 확정본도 아닌데 그 과목만 기준이 바뀌었다(확정 기록에 single로 남는다).
   그러면 '2026 최종'과 견준다면서 달라진 과목이 빠진다. 그런 수정중을 열면 시작 버전의 내용으로 기준을 바로잡는다 */
function forgetSingleConfirms(name) {
    const start = versions[name]?.metadata?.startedFrom;
    if (!versions[start] || isDraftVersion(start)) return;
    const known = new Set(Object.values(versions[start].settings?.confirmLog || {}).map(log => log.at));
    const kept = confirmLog.filter(log => !log.single || known.has(log.at));
    if (kept.length === confirmLog.length) return;
    swapBaseline(readBaseline(start));
    setConfirmLog(kept);
    rebuildMatrixChanges();
}

function setBaselineVersion(choice) {
    leaveBaselineVersion();
    stepCompare = choice === PREVIOUS_RECORD;
    const name = stepCompare ? getPreviousRecord() : choice;
    if (name === STORED_BASELINE && storedBaseline) {
        ownBaseline = swapBaseline(copyData(storedBaseline));
        baselineVersion = name;
    } else if (name && versions[name]) {
        ownBaseline = swapBaseline(readBaseline(name));
        baselineVersion = name;
    }
    redrawBaseline();
    document.getElementById('changeHistoryPanelList').parentElement.scrollTop = 0;
}

// 견주는 화면에서 한 줄 취소: 그 과목의 달라진 것만 기준 버전의 값으로. 이때 initialCourses는 기준 버전의 것이다
async function revertToBaseline(item) {
    if (!requireEditor()) return;
    if (!await askUser(`'${item.name}'의 변경을 취소할까요?\n${getBaselineName()}의 내용으로 돌아갑니다.`, { yes: '변경 취소', no: '그대로 두기' })) return;
    if (item.type === '공통가치') return revertValueChanges([item]);
    const texts = collectCommonValuesTableData(), { id } = item, old = initialCourses.find(c => c.id === id), at = courses.findIndex(c => c.id === id);
    if (item.type === '추가') courses.splice(at, 1);
    else if (item.type === '삭제') {
        courses.push(copyData(old));
        matrixData[id] = [...deletedCoursesData[id]?.matrixValues || initialMatrixData[id] || emptyMarks()];
    } else {
        const labels = new Set(item.changes.map(([label]) => label));
        CONFIRM_FIELDS.forEach(([key, label]) => { if (labels.has(label)) courses[at][key] = old[key] ?? ''; });
        if (!matrixData[id]) matrixData[id] = emptyMarks();
        CRITERIA_NAMES.forEach((name, i) => {
            if (labels.has(`${i + 1}. ${name}`)) [matrixData[id], tempMatrixData[id]].forEach(marks => { if (marks) marks[i] = initialMatrixData[id]?.[i] || 0; });
        });
    }
    commonValuesCellTexts = texts;
    redrawBaseline();
    updateStats();
    recordUndo();
}

// 고른 버전을 이 수정중의 시작 버전으로 삼는다. 이미 그 기준으로 바꿔 끼워 둔 상태라 원래 기준을 잊기만 하면 된다
function adoptBaseline() {
    if (!requireEditor() || !versions[baselineVersion] || !ownBaseline) return;
    startOverride = baselineVersion;
    forgetBaselineVersion();
    rebuildMatrixChanges();
    redrawBaseline();
    recordUndo(); // 되돌릴 수 있고, 자동 저장된다
    showToast(`이제 변경 이력은 '${startOverride}'에서 달라진 점을 보여 줍니다.`);
}

// 지금 보는 것이 시작한 확정본. 모르면 ''
function getKnownStart() {
    const from = isDraftVersion(currentVersion) ? startOverride || versions[currentVersion]?.metadata?.startedFrom : currentVersion;
    return versions[from] && !isDraftVersion(from) ? from : '';
}

const getBaselineName = () => baselineVersion === STORED_BASELINE ? '저장돼 있던 옛 기준' : describeRecord(baselineVersion);

const getBaselineNote = () => baselineVersion ? ` · 기준: ${getBaselineName()}` : '';

function redrawBaseline() {
    updateAllVersionLabels();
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
        bar.addEventListener('click', event => {
            const step = event.target.closest('[data-step]')?.dataset.step, names = getSiblings();
            if (step) restoreVersion(names[names.indexOf(currentVersion) + Number(step)]);
        });
    }
    const names = getVersionOrder().filter(name => name !== currentVersion && (!isArchived(name) || name === baselineVersion));
    const option = (name, label = name) => `<option value="${escapeHtml(name)}"${!stepCompare && name === baselineVersion ? ' selected' : ''}>${escapeHtml(label)}</option>`;
    const group = (label, items) => items.length ? `<optgroup label="${label}">${items.join('')}</optgroup>` : '';
    const siblings = getSiblings(), others = siblings.filter(name => name !== currentVersion), previous = getPreviousRecord();
    const at = siblings.indexOf(currentVersion);
    bar.innerHTML = `<label>기준 <select>
        <option value="">${getKnownStart() ? `시작 버전 (${escapeHtml(getReadableName(getKnownStart()))})` : '처음 기준 (시작 버전 기록 없음)'}</option>
        ${storedBaseline ? option(STORED_BASELINE, '저장돼 있던 옛 기준') : ''}
        ${group('이 수정중 안에서', others.length ? [`<option value="${PREVIOUS_RECORD}"${stepCompare ? ' selected' : ''}>바로 앞 기록${previous ? '' : ' (첫 기록이라 없음)'}</option>`, ...others.map(name => option(name, describeRecord(name)))] : [])}
        ${group('확정본', names.filter(n => !isDraftVersion(n)).map(n => option(n, getReadableName(n))))}
        ${group('다른 수정중 기록', names.filter(n => isDraftVersion(n) && !siblings.includes(n)).map(n => option(n, getReadableName(n))))}</select></label>
        ${others.length ? `<div class="record-steps">지금 보는 것: <b>${escapeHtml(describeRecord(currentVersion))}</b><button type="button" data-step="1" ${previous ? '' : 'disabled'}>◀ 이전</button><button type="button" data-step="-1" ${at > 0 ? '' : 'disabled'}>다음 ▶</button></div>` : ''}`;
    const log = document.getElementById('confirmLog');
    if (!baselineVersion) {
        renderConfirmLog();
        return false;
    }
    const items = [...listPendingChanges(), ...listValueChanges()], base = baselineVersion === STORED_BASELINE ? CRITERIA_NAMES : (CRITERIA_SETS[versions[baselineVersion]?.matrixTab?.criteriaSet] || CRITERIA_SETS[2024]).names;
    bar.insertAdjacentHTML('beforeend', `<p>${escapeHtml(getBaselineName())}에서 <b>${describeChanges(items) || '달라진 것 없음'}</b>${base === CRITERIA_NAMES ? '' : `<br>평가기준이 달라(${base.length}개 → ${CRITERIA_NAMES.length}개) 이름이 같은 기준만 비교했습니다.`}</p>`);
    if (isDraftVersion(currentVersion) && versions[baselineVersion] && !isDraftVersion(baselineVersion)) {
        const adopt = Object.assign(document.createElement('button'), { type: 'button', id: 'adoptBaseline', className: 'editor-only', textContent: '이 버전을 시작 버전으로 삼기', title: '앞으로 이 수정중의 변경 이력을 이 버전과의 차이로 남깁니다', onclick: adoptBaseline });
        bar.append(adopt);
    }
    const back = Object.assign(document.createElement('button'), { type: 'button', id: 'endCompare', textContent: '비교 끝내기', title: '시작 버전에서 달라진 것을 보는 보통 화면으로 돌아갑니다. 확정과 초기화도 거기 있습니다', onclick: () => setBaselineVersion('') });
    bar.append(back);
    list.innerHTML = items.map(item => renderChangeLine(item, true)).join('');
    [...list.children].forEach((line, i) => { line.querySelector('.change-history-delete-btn').onclick = () => revertToBaseline(items[i]); });
    joinCourseLines(list);
    list.classList.add('comparing');
    if (log) log.hidden = true;
    document.getElementById('changeHistoryActions').style.display = 'none';
    return true;
}
