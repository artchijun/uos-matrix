/* 공통가치 배정의 변경 이력
   기준 버전에 저장된 배정과 지금 배정을 견준다. 교과목·매트릭스와 달리 기준을 따로 들고 있지 않고 versions에서 바로 읽는다.
   listPendingChanges()는 교과목과 매트릭스만 다루고, 저장 설명·확정 기록·변경 이력 창은 여기 것을 함께 쓴다. */

// 배정된 칸에 섞여 저장된 글(예전에는 블록의 글자까지 저장했다)을 버린다. 버전을 연 뒤에 부른다
function dropBlockTexts() {
    Object.entries(commonValuesCellTexts || {}).forEach(([field, cells]) => {
        if (!cells || typeof cells !== 'object') return;
        VALUE_KEYS.forEach(key => { if (cells[key] && (commonValuesCopiedBlocks?.[field]?.[key]?.length || field === '비교과' && extracurricularBlocks?.[key]?.length)) cells[key] = ''; });
    });
}

// 배정을 과목 id 또는 비교과 이름으로 정리한다: { courses: Map(id → 가치들), activities: Map(이름 → 가치들) }
function readValues(tab = {}) {
    const courseValues = new Map(), activities = new Map();
    const add = (map, id, key) => { if (!map.has(id)) map.set(id, []); if (key && !map.get(id).includes(key)) map.get(id).push(key); };
    Object.values(tab.extracurricularMergedTexts || []).forEach(name => add(activities, name));
    VALUE_KEYS.forEach(key => {
        Object.values(tab.commonValuesCopiedBlocks || {}).forEach(cells => Object.values(cells?.[key] || []).forEach(id => {
            if (String(id).startsWith(ACTIVITY)) add(activities, id.replace(ACTIVITY, '').trim(), key);
            else add(courseValues, id, key);
        }));
        [...Object.values(tab.extracurricularTexts?.[key] || []), ...Object.values(tab.extracurricularBlocks?.[key] || [])].filter(Boolean).forEach(name => add(activities, name, key));
    });
    return { courses: courseValues, activities };
}

const nameValues = keys => keys.map(key => VALUE_STYLE[key].short).join('·');

// 기준 버전과의 차이. 창에서 다른 기준을 고르면 그 버전과 견준다
function listValueChanges(baseName = baselineVersion || getKnownStart()) {
    if (!versions[baseName]) return [];
    const old = readValues(versions[baseName].commonValuesTab), now = readValues({ commonValuesCopiedBlocks, extracurricularBlocks, extracurricularTexts, extracurricularMergedTexts });
    const partner = pairCourses(getVersionContent(baseName).courses, courses), same = (a, b) => a.length === b.length && a.every(key => b.includes(key));
    const item = (id, name, before, after, detail) => ({ type: '공통가치', id, name, ...(detail ? { detail } : {}), before, after, changes: same(before, after) ? [] : [['공통가치', nameValues(before), nameValues(after)]] });
    const list = courses.map(c => item(c.id, c.courseName, old.courses.get(partner.get(c)?.id) || [], now.courses.get(c.id) || [])).filter(x => x.changes.length);
    new Set([...old.activities.keys(), ...now.activities.keys()]).forEach(name => {
        const before = old.activities.get(name), after = now.activities.get(name);
        const change = item(ACTIVITY + name, name, before || [], after || [], !before ? '비교과 추가' : !after ? '비교과 삭제' : '비교과');
        if (!before || !after || change.changes.length) list.push(change);
    });
    return list;
}

// 시작 버전에서 달라진 모든 것. 저장 설명과 확정 기록에 쓴다
const listAllChanges = () => [...listPendingChanges(), ...listValueChanges(getKnownStart()).map(({ before, after, ...item }) => item)];

function undoValueChange({ id, name, detail, before, after }) {
    const differs = VALUE_KEYS.filter(key => before.includes(key) !== after.includes(key));
    if (!id.startsWith(ACTIVITY)) return differs.forEach(key => toggleCourseValue(id, key));
    const names = getActivityNames();
    if (detail === '비교과 추가') return setActivityNames(names, names.filter(n => n !== name));
    if (detail === '비교과 삭제') setActivityNames(names, [...names, name]);
    differs.forEach(key => toggleActivityValue(name, key));
}

// 하나 또는 모두(변경 이력의 '초기화') 되돌린다
function revertValueChanges(items) {
    if (!requireEditor() || !items.length) return;
    items.forEach(undoValueChange);
    renderCommonValuesTable();
    recordUndo();
    renderChangeHistoryPanel();
}

// 변경 이력 창의 보통 목록 아래에 붙인다
function appendValueChanges(list, items) {
    items.forEach(item => {
        const line = Object.assign(document.createElement('li'), { innerHTML: `<span class="change-history-type 공통가치">공통가치</span>
            <span class="change-history-summary"><b>${escapeHtml(item.name)}</b> ${item.detail ? `<small>${escapeHtml(item.detail)}</small> ` : ''}${item.changes.map(([, a, b]) => `<span style="color:#888">${a || '없음'}</span>→<span style="color:#1976d2">${b || '없음'}</span>`).join('')}</span>
            <button class="change-history-delete-btn" title="이 변경 되돌리기">&times;</button>` });
        line.dataset.id = item.id;
        line.querySelector('button').onclick = () => revertValueChanges([item]);
        list.append(line);
    });
}

function refreshValueChanges() {
    if (document.getElementById('changeHistoryPanel')?.style.display === 'block') renderChangeHistoryPanel();
}
