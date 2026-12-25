/* 되돌리기와 다시 하기

   고치는 함수마다 되돌리는 코드를 두지 않는다. 클릭·끌기·입력이 끝날 때마다 자료 전체를 살펴보고,
   저장될 내용이 달라졌으면(takeDataSnapshot) 고치기 전 상태를 쌓아 둔다.
   그래서 새 편집 기능을 더해도 takeDataSnapshot에 잡히기만 하면 저절로 되돌릴 수 있다. */

const UNDO_LIMIT = 50;
let undoStack = [];
let redoStack = [];
let undoBaseline = null; // { key: 비교용 문자열, state: 되살릴 자료 }
let undoTimer = null;
let undoPaused = false; // 저장하는 동안에는 자료가 정리되는 중간 모습이 기록되지 않게 멈춘다

function captureEditState() {
    return withOwnBaseline(readEditState);
}

function readEditState() {
    const version = versions[currentVersion] || {};
    return JSON.stringify({
        courses, initialCourses, deletedCoursesData, tempCourses,
        matrixData, initialMatrixData, tempMatrixData, tempMatrixChangeHistory,
        curriculumCellTexts, tempCurriculumCellTexts,
        commonValuesCellTexts, tempCommonValuesCellTexts, commonValuesCopiedBlocks,
        extracurricularTexts, extracurricularBlocks, extracurricularMergedTexts,
        matrixExtraTableData, tempMatrixExtraTableData, changeHistory, confirmLog, startOverride,
        titles: {
            matrix: version.matrixTab?.matrixTitleText,
            curriculum: version.curriculumTab?.curriculumTitleText,
            commonValues: version.commonValuesTab?.commonValuesTitleText
        }
    });
}

function restoreEditState(json) {
    const compared = stepCompare ? PREVIOUS_RECORD : baselineVersion;
    forgetBaselineVersion();
    const s = JSON.parse(json);
    ({
        courses, initialCourses, deletedCoursesData, tempCourses,
        matrixData, initialMatrixData, tempMatrixData, tempMatrixChangeHistory,
        curriculumCellTexts, tempCurriculumCellTexts,
        commonValuesCellTexts, tempCommonValuesCellTexts, commonValuesCopiedBlocks,
        extracurricularTexts, extracurricularBlocks, extracurricularMergedTexts,
        matrixExtraTableData, tempMatrixExtraTableData, changeHistory, confirmLog, startOverride
    } = s);
    renderConfirmLog();

    const version = versions[currentVersion];
    [['matrixTab', 'matrixTitleText', 'matrixTitle', s.titles.matrix],
     ['curriculumTab', 'curriculumTitleText', 'curriculumTitle', s.titles.curriculum],
     ['commonValuesTab', 'commonValuesTitleText', 'commonValuesTitle', s.titles.commonValues]
    ].forEach(([tab, key, elementId, title]) => {
        if (!title) return;
        if (version?.[tab]) version[tab][key] = title;
        const element = document.getElementById(elementId);
        if (element) {
            element.textContent = title;
            if (element.hasAttribute('data-original-title')) element.setAttribute('data-original-title', title);
        }
    });

    filterCourses(); // 필터는 그대로 두고 교과목 표를 다시 그린다
    renderMatrix();
    renderCurriculumTable();
    renderCommonValuesTable();
    renderMatrixExtraTable();
    toggleMatrixExtraTableEditMode();
    renderChangeHistoryPanel();
    if (compared) setBaselineVersion(compared);
}

function resetUndo() {
    undoStack = [];
    redoStack = [];
    rebaseUndo();
}

function pauseUndo() {
    recordUndo();
    undoPaused = true;
}

// 쌓인 기록은 두고 '지금 상태'만 새로 잡는다 (저장 직후)
function rebaseUndo() {
    undoPaused = false;
    clearTimeout(undoTimer);
    undoBaseline = isEditor ? { key: takeDataSnapshot(), state: captureEditState() } : null;
    updateUndoButtons();
}

function recordUndo() {
    clearTimeout(undoTimer);
    if (!isEditor || !undoBaseline || undoPaused) return;
    const key = takeDataSnapshot();
    if (key === undoBaseline.key) return;
    undoStack.push(undoBaseline);
    if (undoStack.length > UNDO_LIMIT) undoStack.shift();
    redoStack = [];
    undoBaseline = { key, state: captureEditState() };
    updateUndoButtons();
    scheduleAutoSave();
}

function stepUndo(from, to, message) {
    if (!requireEditor() || undoPaused) return;
    recordUndo();
    if (!from.length) return;
    to.push(undoBaseline);
    const target = from.pop();
    restoreEditState(target.state);
    // 다시 그리면서 정리된 값까지 기준에 넣어야 다음 클릭이 새 수정으로 잡히지 않는다
    undoBaseline = { key: takeDataSnapshot(), state: captureEditState() };
    updateUndoButtons();
    showToast(message);
    scheduleAutoSave();
}

function undoEdit() { stepUndo(undoStack, redoStack, '되돌렸습니다.'); }
function redoEdit() { stepUndo(redoStack, undoStack, '다시 적용했습니다.'); }

function updateUndoButtons() {
    const undo = document.getElementById('undoButton');
    const redo = document.getElementById('redoButton');
    if (undo) undo.disabled = !undoStack.length;
    if (redo) redo.disabled = !redoStack.length;
}

['click', 'drop', 'change', 'focusout', 'submit', 'keyup'].forEach(type => {
    document.addEventListener(type, () => {
        if (!isEditor) return;
        clearTimeout(undoTimer);
        undoTimer = setTimeout(recordUndo, 60);
    });
});

document.addEventListener('keydown', event => {
    if (!(event.ctrlKey || event.metaKey) || event.altKey || !isEditor) return;
    const key = event.key.toLowerCase();
    const isUndo = key === 'z' && !event.shiftKey;
    const isRedo = key === 'y' || (key === 'z' && event.shiftKey);
    if (!isUndo && !isRedo) return;
    // 글자를 입력하는 중이거나 창이 열려 있으면 브라우저의 되돌리기에 맡긴다
    const active = document.activeElement;
    const typing = active && (active.isContentEditable || active.tagName === 'TEXTAREA' || (active.tagName === 'INPUT' && !/^(checkbox|radio|button)$/.test(active.type)));
    if (typing || isDialogOpen()) return;
    event.preventDefault();
    if (isUndo) undoEdit(); else redoEdit();
});
