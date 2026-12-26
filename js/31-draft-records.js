/* 버전은 '확정본 - 수정중 - 확정본'으로 이어지고, 두 확정본 사이의 저장은 모두 한 '수정중'의 기록이다
   저장은 지금처럼 기록마다 versions에 따로 남는다(덮어쓰지 않는다). 여기서는 목록에서 이웃한 수정중을 한 묶음으로 보여 줄 뿐이라
   옛 버전도 옮길 필요가 없다. 버전은 버전 관리에서 고르고, 묶음 안의 기록은 이름 옆의 '기록 3/5'에서 찾아본다.
   버전 관리에는 기록을 늘어놓지 않는다 */

// [{ draft, names }] 최신이 앞. names도 최신이 앞이고, 확정본은 하나뿐이다
function getVersionGroups(names = getVisibleVersionOrder()) {
    const groups = [];
    names.forEach(name => {
        const draft = isDraftVersion(name), last = groups.at(-1);
        if (draft && last?.draft) last.names.push(name);
        else groups.push({ draft, names: [name] });
    });
    return groups;
}

// 이 기록이 그대로 확정본이 되었으면 그 이름
const getConfirmedAs = name => { const final = versions[name]?.metadata?.confirmedAs; return versions[final] ? final : ''; };

// 이 수정중 기록이 어느 확정본에서 시작했는가. 기록에서 이어 고치면 그 기록이 시작한 버전을 물려받는다
function getStartVersion(name) {
    if (startOverride) return startOverride;
    if (versions[name]) return versions[name].metadata?.startedFrom || ''; // 같은 기록을 다시 쓸 때
    if (!versions[currentVersion]) return '';
    return isDraftVersion(currentVersion) ? versions[currentVersion].metadata?.startedFrom || currentVersion : currentVersion;
}
const describeStart = name => { const from = versions[name]?.metadata?.startedFrom; return from ? `'${from}'에서 시작` : ''; };

/* 화면에 보이는 이름. 저장된 이름(날짜_시간 수정중)은 그대로 두고 부르는 말만 정한다
   맨 위의 수정중 묶음은 통째로 한 버전이고 '2026 최종에서 이어 고치는 중'이라고 부른다. 그 안의 저장본은 '기록 5' */
const getWorkGroup = () => { const top = getVersionGroups()[0]; return top?.draft ? top.names : []; };
function getWorkName() {
    const from = getWorkGroup().map(name => versions[name].metadata?.startedFrom).find(Boolean);
    return from ? `${from}에서 이어 고치는 중` : '';
}
function getRecordLabel(name) {
    if (!versions[name] || !isDraftVersion(name)) return name || '기본';
    if (isPending(name)) return '저장 전 작업';
    if (isNamedProposal(name)) return name;
    const records = getVersionGroups().find(group => group.names.includes(name))?.names.filter(n => !isPending(n));
    return records ? `기록 ${records.length - records.indexOf(name)}` : getReadableName(name);
}
const getMainName = (name = currentVersion) => getWorkGroup().includes(name) && getWorkName() || (versions[name] ? getReadableName(name) : name || '기본');
// 표 옆과 내보낸 종이에는 어느 기록인지도 적는다
function getFullLabel(name = currentVersion) {
    const main = getMainName(name), record = getRecordLabel(name);
    return getWorkGroup().includes(name) && main !== record ? `${main} · ${record}` : main;
}

const getCurrentGroup = () => getVersionGroups().find(group => group.names.includes(currentVersion));

function getSaveTime(name, options) {
    const metadata = versions[name]?.metadata || {}, date = new Date(metadata.saveDate || metadata.timestamp || NaN);
    return isNaN(date) ? '' : date.toLocaleString('ko-KR', options || { month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit', hour12: false });
}

/* ---------- 이름 옆의 기록 단추와 창 ---------- */
function renderDraftRecords() {
    const button = document.getElementById('draftRecordButton'), panel = document.getElementById('draftRecords');
    if (!button) return;
    updateCurrentVersionDisplay();
    if (!isPending(currentVersion)) document.getElementById('autoSaveNote')?.replaceChildren(); // 다른 버전을 열면 앞 버전의 저장 알림을 지운다
    const group = getCurrentGroup(), names = group?.draft ? group.names : [];
    button.hidden = !names.length;
    if (!names.length) { panel.hidden = true; return; }
    const at = names.indexOf(currentVersion), pending = names.find(isPending), records = names.filter(name => name !== pending);
    const number = name => records.length - records.indexOf(name); // 오래된 것이 1. '저장 전 작업'은 세지 않는다
    button.innerHTML = pending === currentVersion ? '저장 전 작업 <i>▾</i>' : `기록 <b>${number(currentVersion)}</b>/${records.length}${isNamedProposal(currentVersion) && getMainName() !== currentVersion ? ` · ${escapeHtml(currentVersion)}` : ''} <i>▾</i>`;
    if (panel.hidden) return;
    const scroll = panel.querySelector('ol')?.scrollTop || 0;
    panel.innerHTML = `
        <header><b>기록 ${records.length}개</b>
            <button type="button" data-step="1" ${at >= names.length - 1 ? 'disabled' : ''}>◀ 이전</button>
            <button type="button" data-step="-1" ${at <= 0 ? 'disabled' : ''}>다음 ▶</button></header>
        ${pending ? `<div class="pending-work"><button type="button" data-name="${escapeHtml(pending)}"${pending === currentVersion ? ' aria-current="true"' : ''}><div><b>저장 전 작업</b><small>${escapeHtml(describePending(pending))}</small></div>${pending === currentVersion ? '<em>보는 중</em>' : ''}</button><button type="button" class="editor-only" data-pending="keep" title="번호 있는 기록으로 남깁니다">저장</button><button type="button" class="editor-only" data-pending="discard">버리기</button></div>` : ''}
        <ol>${records.map((name, i) => {
            const { description, savedBy, startedFrom } = versions[name].metadata || {}, named = isNamedProposal(name), time = getSaveTime(name), key = escapeHtml(name);
            const from = startedFrom && `${startedFrom}에서 이어 고치는 중` !== getMainName() ? `<small class="started-from">${escapeHtml(describeStart(name))}</small>` : ''; // 묶음과 다른 버전에서 시작한 것만
            return `<li><button type="button" data-name="${key}" title="${key}"${name === currentVersion ? ' aria-current="true"' : ''}><span>${number(name)}</span><div><b>${escapeHtml(named || !time ? name : time)}</b><small>${escapeHtml([description, named ? time : '', savedBy].filter(Boolean).join(' · '))}</small>${from}${getConfirmedAs(name) ? `<small class="confirmed-as">확정본으로 저장됨: ${escapeHtml(getConfirmedAs(name))}</small>` : ''}</div>${name === currentVersion ? '<em>보는 중</em>' : ''}</button>
                <div class="record-tools">${name === currentVersion ? '' : `<button type="button" data-compare="${key}" title="지금 보는 기록이 이 기록에서 무엇이 달라졌는지 봅니다">비교</button>`}<button type="button" class="editor-only" data-rename="${key}" title="${named ? '이름과 설명 바꾸기' : '이름을 붙이면 안이 됩니다'}">이름</button>${named ? `<button type="button" class="editor-only" data-final="${key}" title="이 안을 그대로 확정본으로 바꿉니다">확정본으로</button>` : ''}<button type="button" class="editor-only" data-delete="${key}">삭제</button></div></li>`;
        }).join('')}</ol>`;
    const list = panel.querySelector('ol');
    list.scrollTop = scroll;
    list.querySelector('[aria-current]')?.scrollIntoView({ block: 'nearest' });
    const box = button.getBoundingClientRect();
    panel.style.top = `${box.bottom + 6}px`;
    panel.style.left = `${Math.max(8, Math.min(box.left, innerWidth - panel.offsetWidth - 8))}px`;
}

function toggleDraftRecords(open = document.getElementById('draftRecords').hidden) {
    document.getElementById('draftRecords').hidden = !open;
    document.getElementById('draftRecordButton').setAttribute('aria-expanded', open);
    renderDraftRecords();
}

window.addEventListener('DOMContentLoaded', () => {
    const button = Object.assign(document.createElement('button'), { type: 'button', id: 'draftRecordButton', hidden: true, title: '저장해 둔 기록을 찾아보고 엽니다. 이름 붙이기, 비교, 삭제도 여기서 합니다' });
    document.querySelector('.current-version-display').after(button);
    const panel = document.body.appendChild(Object.assign(document.createElement('section'), { id: 'draftRecords', hidden: true }));
    panel.setAttribute('aria-label', '기록');
    button.onclick = () => toggleDraftRecords();
    panel.onclick = event => {
        const target = event.target.closest('button'), names = getCurrentGroup()?.names || [];
        if (!target) return;
        if (target.dataset.pending) return (target.dataset.pending === 'keep' ? keepPending : discardPending)(names.find(isPending));
        if (target.dataset.rename) return openVersionRename(target.dataset.rename);
        if (target.dataset.final) return setVersionStatus(target.dataset.final, 'final');
        if (target.dataset.delete) { // 보던 기록을 지우면 이웃한 기록을 연다
            const at = names.indexOf(target.dataset.delete);
            return deleteVersion(target.dataset.delete, names[at + 1] || names[at - 1]);
        }
        if (target.dataset.compare) {
            toggleDraftRecords(false);
            if (document.getElementById('changeHistoryPanel').style.display !== 'block') toggleChangeHistoryPanel();
            return setBaselineVersion(target.dataset.compare);
        }
        const name = target.dataset.name || names[names.indexOf(currentVersion) + Number(target.dataset.step)];
        if (name && name !== currentVersion) restoreVersion(name); // 열어 두어 이어서 넘겨 볼 수 있다
    };
    document.addEventListener('pointerdown', event => {
        if (!panel.hidden && !event.target.closest('#draftRecords, #draftRecordButton, dialog')) toggleDraftRecords(false);
    });
    document.addEventListener('keydown', event => { if (event.key === 'Escape' && !panel.hidden && !document.querySelector('dialog[open]')) toggleDraftRecords(false); });
    window.addEventListener('resize', renderDraftRecords);
});

/* ---------- 버전 관리 목록의 묶음 줄 ---------- */
const openDraftGroups = new Map(); // 펴거나 접은 묶음. 가장 오래된 기록의 이름으로 적는다

// 지금 고치는 것 한 줄. 그 안의 기록은 여기 늘어놓지 않고 위쪽 '기록 5/5' 창에서 찾아본다
function createWorkItem(names) {
    const item = document.createElement('div'), isCurrent = names.includes(currentVersion), records = names.filter(name => !isPending(name));
    item.className = `version-item draft working${isCurrent ? ' current-version' : ''}`;
    item.dataset.versionName = names[0];
    item.dataset.records = JSON.stringify(names); // 순서를 저장할 때 함께 옮긴다
    const summary = [records.length && `마지막 저장 ${getSaveTime(records[0])}`, records.length < names.length && '저장 전 작업 있음'].filter(Boolean).join(' · ');
    item.innerHTML = `<div class="version-item-info"><div class="version-item-name">${escapeHtml(getWorkName() || '고치는 중')}</div><div class="version-item-summary">${escapeHtml(summary)}</div></div>
        <div class="version-item-main">${isCurrent ? '<b class="version-now">지금 보는 중</b>' : '<button type="button" class="btn btn-sm btn-primary" data-action="open">열기</button>'}
            <button type="button" class="btn btn-sm" data-action="records" title="기록을 찾아보고, 열고, 이름 붙이고, 지웁니다">기록 ${records.length}개 보기</button></div>`;
    const actions = {
        open: () => restoreVersion(names[0]),
        records: async () => {
            if (!isCurrent) await restoreVersion(names[0]);
            if (!names.includes(currentVersion)) return; // 저장하지 않은 수정이 있어 그만둔 때
            closeVersionManager();
            toggleDraftRecords(true);
        }
    };
    item.onclick = event => actions[event.target.closest('button')?.dataset.action]?.();
    return item;
}

// 확정본 아래의 안과 기록은 접어 둔다
function createDraftGroup(names, working) {
    if (working) return [createWorkItem(names)];
    const key = names.at(-1), box = document.createElement('div');
    box.className = 'draft-group';
    box.innerHTML = '<button type="button" data-action="toggle"></button>';
    const items = names.map(name => createVersionItem(name)), toggle = box.firstChild;
    items.at(-1).classList.add('last');
    const isOpen = () => openDraftGroups.get(key) ?? names.includes(currentVersion); // 보고 있는 기록이 든 묶음은 펴 둔다
    const show = () => {
        const open = isOpen();
        items.forEach(item => item.classList.toggle('folded', !open));
        box.classList.toggle('open', open);
        toggle.textContent = `${open ? '▾' : '▸'} 이 확정본이 나오기까지의 안 ${names.length}개`;
        toggle.setAttribute('aria-expanded', open);
    };
    toggle.onclick = () => { openDraftGroups.set(key, !isOpen()); show(); };
    show();
    return [box, ...items];
}

/* ---------- 매트릭스의 점을 칸 한가운데에 ----------
   글꼴마다 ● 글자가 놓이는 높이가 다르다. 재서 그만큼 옮긴다 */
function centerMarks() {
    const mark = document.querySelector('#matrixTable .matrix-mark');
    if (!mark) return;
    const style = getComputedStyle(mark), pen = document.createElement('canvas').getContext('2d');
    pen.font = `${style.fontWeight} 100px ${style.fontFamily}`;
    const m = pen.measureText('●');
    const shift = ((m.actualBoundingBoxAscent - m.actualBoundingBoxDescent) - (m.fontBoundingBoxAscent - m.fontBoundingBoxDescent)) / 200;
    if (Math.abs(shift) < 0.5) document.body.style.setProperty('--mark-shift', `${shift.toFixed(3)}em`);
}
document.fonts?.addEventListener('loadingdone', centerMarks);
