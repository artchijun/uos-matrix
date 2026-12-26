/* 지난 확정 기록
   '확정'은 지금 모습을 새 기준으로 삼아 변경 표시를 지운다. 그때 무엇이 바뀌어 있었는지를 버전 안(settings.confirmLog)에 남기고
   변경 이력 창 아래에 보여 준다. 확정 버전에 함께 저장된다. 최신이 앞이다.
   { at: 시각(ms), by: 이름, items: [{ type: 추가|삭제|수정|공통가치, name, detail?, changes?: [[항목, 전, 후]] }] } */
let confirmLog = [];
const CONFIRM_FIELDS = [
    ['courseName', '교과목명'], ['yearSemester', '학년학기'], ['courseNumber', '과목번호'], ['credits', '학점'], ['category', '구분'],
    ['subjectType', '과목분류'], ['isRequired', '필수여부'], ['professor', '담당교수'], ['description', '설명']
];
const CONFIRM_JOIN = 10 * 60 * 1000; // 하나씩 확정(✓)할 때 이 시간 안이면 한 기록으로 묶는다

// 기준과 지금 화면의 차이. id를 주면 그 과목만
function listPendingChanges(id) {
    const before = new Map(initialCourses.map(c => [c.id, c])), after = new Map(courses.map(c => [c.id, c]));
    const pick = c => !id || c.id === id;
    const added = courses.filter(c => pick(c) && !before.has(c.id)).map(c => ({ type: '추가', id: c.id, name: c.courseName, detail: `${c.yearSemester} · ${c.credits}학점 · ${c.isRequired}` }));
    const removed = initialCourses.filter(c => pick(c) && !after.has(c.id)).map(c => ({ type: '삭제', id: c.id, name: c.courseName, detail: `${c.yearSemester} · ${c.credits}학점 · ${c.isRequired}` }));
    const edited = courses.filter(c => pick(c) && before.has(c.id)).map(c => {
        const old = before.get(c.id);
        const marks = tempMatrixData[c.id] || matrixData[c.id] || [], oldMarks = initialMatrixData[c.id] || [];
        return { type: '수정', id: c.id, name: c.courseName, changes: [
            ...CONFIRM_FIELDS.filter(([key]) => String(old[key] ?? '') !== String(c[key] ?? '')).map(([key, label]) => [label, String(old[key] ?? ''), String(c[key] ?? '')]),
            ...CRITERIA_NAMES.map((name, i) => [`${i + 1}. ${name}`, criteriaMark(oldMarks[i]), criteriaMark(marks[i])]).filter(([, a, b]) => a !== b)
        ] };
    }).filter(x => x.changes.length);
    return [...edited, ...added, ...removed];
}

// 하나씩 확정(✓)하면 항목 일부만 확정될 수 있다. 확정 뒤에도 남은 차이는 뺀다
function subtractChanges(before, left) {
    return before.map(item => {
        const rest = left.find(x => x.type === item.type);
        if (!rest) return item;
        const still = new Set((rest.changes || []).map(([label]) => label));
        return { ...item, changes: (item.changes || []).filter(([label]) => !still.has(label)) };
    }).filter(item => item.type !== '수정' || item.changes.length);
}

function recordConfirm(items, join) {
    if (!items.length) return;
    const by = getEditorName() || '', last = confirmLog[0];
    if (join && last?.single && last.by === by && Date.now() - last.at < CONFIRM_JOIN) {
        confirmLog = [{ ...last, at: Date.now(), items: [...last.items, ...items] }, ...confirmLog.slice(1)];
    } else {
        confirmLog = [{ at: Date.now(), by, items, ...(join ? { single: true } : {}) }, ...confirmLog];
    }
    renderConfirmLog();
}

function setConfirmLog(log) {
    confirmLog = JSON.parse(JSON.stringify(Array.isArray(log) ? log : Object.values(log || {})));
    renderConfirmLog();
}

const changeValue = text => text === '' ? '<i>없음</i>' : escapeHtml(text.length > 24 ? `${text.slice(0, 24)}…` : text);

// 바뀐 과목 한 줄. 기준 버전과 견줄 때도 쓴다 (undo: 되돌리는 × 단추를 붙인다)
const renderChangeLine = (item, undo) => `<li data-id="${escapeHtml(item.id || '')}"><span class="confirm-type" data-type="${escapeHtml(item.type)}">${escapeHtml(item.type)}</span><div><b>${escapeHtml(item.name)}</b>${item.detail ? ` <small>${escapeHtml(item.detail)}</small>` : ''}${
        (item.changes || []).map(([label, a, b]) => `<div><small>${escapeHtml(label)}</small> ${changeValue(a || '')} → <strong>${changeValue(b || '')}</strong></div>`).join('')}</div>${undo === true ? '<button type="button" class="change-history-delete-btn" title="이 변경 취소">&times;</button>' : ''}</li>`;

function renderConfirmLog() {
    const list = document.getElementById('changeHistoryPanelList');
    if (!list) return;
    let box = document.getElementById('confirmLog');
    if (!box) {
        box = Object.assign(document.createElement('section'), { id: 'confirmLog' });
        list.after(box);
    }
    box.hidden = !confirmLog.length;
    box.innerHTML = `<h4>지난 확정 기록</h4>${confirmLog.map((log, i) => {
        const items = log.items || [], count = ['수정', '추가', '삭제', '공통가치'].map(t => [t, items.filter(x => x.type === t).length]).filter(([, n]) => n);
        const when = new Date(log.at).toLocaleString('ko-KR', { year: 'numeric', month: 'numeric', day: 'numeric', hour: 'numeric', minute: '2-digit' });
        return `<details${i ? '' : ' open'}><summary><b>${when}</b>${log.by ? ` · ${escapeHtml(log.by)}` : ''}<span>${count.map(([t, n]) => `${t} ${n}`).join(' · ')}</span></summary><ul>${items.map(renderChangeLine).join('')}</ul></details>`;
    }).join('')}`;
}
