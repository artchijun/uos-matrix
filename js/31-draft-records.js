/* 버전은 '확정본 - 수정중 - 확정본'으로 이어지고, 두 확정본 사이의 저장은 모두 한 '수정중'의 기록이다
   저장은 지금처럼 기록마다 versions에 따로 남는다(덮어쓰지 않는다). 여기서는 목록에서 이웃한 수정중을 한 묶음으로 보여 줄 뿐이라
   옛 버전도 옮길 필요가 없다. ◀▶는 묶음 단위로 넘기고, 묶음 안의 기록은 이름 옆의 '기록 3/5'에서 찾아본다 */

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

const getCurrentGroup = () => getVersionGroups().find(group => group.names.includes(currentVersion));

function getSaveTime(name, options) {
    const metadata = versions[name]?.metadata || {}, date = new Date(metadata.saveDate || metadata.timestamp || NaN);
    return isNaN(date) ? '' : date.toLocaleString('ko-KR', options || { month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit', hour12: false });
}

/* ---------- 이름 옆의 기록 단추와 창 ---------- */
function renderDraftRecords() {
    const button = document.getElementById('draftRecordButton'), panel = document.getElementById('draftRecords');
    if (!button) return;
    if (!isPending(currentVersion)) document.getElementById('autoSaveNote')?.replaceChildren(); // 다른 버전을 열면 앞 버전의 저장 알림을 지운다
    const group = getCurrentGroup(), names = group?.draft ? group.names : [];
    button.hidden = !names.length;
    if (!names.length) { panel.hidden = true; return; }
    const at = names.indexOf(currentVersion), pending = names.find(isPending), records = names.filter(name => name !== pending);
    const number = name => records.length - records.indexOf(name); // 오래된 것이 1. '저장 전 작업'은 세지 않는다
    button.innerHTML = pending === currentVersion ? '저장 전 작업 <i>▾</i>' : `기록 <b>${number(currentVersion)}</b>/${records.length} <i>▾</i>`;
    if (panel.hidden) return;
    const scroll = panel.querySelector('ol')?.scrollTop || 0;
    panel.innerHTML = `
        <header><b>수정중 기록 ${records.length}개</b>
            <button type="button" data-step="1" ${at >= names.length - 1 ? 'disabled' : ''}>◀ 이전</button>
            <button type="button" data-step="-1" ${at <= 0 ? 'disabled' : ''}>다음 ▶</button></header>
        ${pending ? `<div class="pending-work"><button type="button" data-name="${escapeHtml(pending)}"${pending === currentVersion ? ' aria-current="true"' : ''}><div><b>저장 전 작업</b><small>${escapeHtml(describePending(pending))}</small></div>${pending === currentVersion ? '<em>보는 중</em>' : ''}</button><button type="button" class="editor-only" data-pending="keep" title="번호 있는 기록으로 남깁니다">저장</button><button type="button" class="editor-only" data-pending="discard">버리기</button></div>` : ''}
        <ol>${records.map((name, i) => {
            const { description, savedBy, auto } = versions[name].metadata || {}, plain = /^\d{8}_\d{2}:\d{2}(:\d{2})?( 수정중)?$/.test(name), time = getSaveTime(name);
            return `<li><button type="button" data-name="${escapeHtml(name)}"${name === currentVersion ? ' aria-current="true"' : ''}><span>${number(name)}</span><div><b>${escapeHtml(plain && time ? time : name)}</b><small>${escapeHtml([auto ? '자동 저장' : '', description, plain ? '' : time, savedBy].filter(Boolean).join(' · ') || '설명 없음')}</small>${describeStart(name) ? `<small class="started-from">${escapeHtml(describeStart(name))}</small>` : ''}${getConfirmedAs(name) ? `<small class="confirmed-as">확정본으로 저장됨: ${escapeHtml(getConfirmedAs(name))}</small>` : ''}</div>${name === currentVersion ? '<em>보는 중</em>' : i === 0 ? '<em class="latest">최신</em>' : ''}</button>${name === currentVersion ? `<button type="button" class="record-compare editor-only" data-rename="${escapeHtml(name)}">${plain ? '이름 붙이기' : '이름 바꾸기'}</button>` : `<button type="button" class="record-compare" data-compare="${escapeHtml(name)}" title="지금 보는 기록이 이 기록에서 무엇이 달라졌는지 봅니다">비교</button>`}</li>`;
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
    const button = Object.assign(document.createElement('button'), { type: 'button', id: 'draftRecordButton', hidden: true, title: '이 수정중에 저장해 둔 기록 찾아보기' });
    document.querySelector('.current-version-display').after(button);
    const panel = document.body.appendChild(Object.assign(document.createElement('section'), { id: 'draftRecords', hidden: true }));
    panel.setAttribute('aria-label', '수정중 기록');
    button.onclick = () => toggleDraftRecords();
    panel.onclick = event => {
        const target = event.target.closest('button'), names = getCurrentGroup()?.names || [];
        if (!target) return;
        if (target.dataset.pending) return (target.dataset.pending === 'keep' ? keepPending : discardPending)(names.find(isPending));
        if (target.dataset.rename) { toggleDraftRecords(false); return openVersionRename(target.dataset.rename); }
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

// '저장 전 작업' 한 줄. 이름을 바꾸거나 보관하는 것이 아니라 저장하거나 버린다
function createPendingItem(name) {
    const item = document.createElement('div'), isCurrent = name === currentVersion;
    item.className = `version-item pending${isCurrent ? ' current-version' : ''}`;
    item.dataset.versionName = name;
    item.innerHTML = `<div class="version-item-info"><div class="version-item-name" title="${escapeHtml(name)}">저장 전 작업</div>
            <div class="version-item-summary">${escapeHtml(describePending(name))}${describeStart(name) ? ` · <span class="started-from">${escapeHtml(describeStart(name))}</span>` : ''}</div></div>
        <div class="version-item-main">${isCurrent ? '<b class="version-now">지금 보는 중</b>' : '<button type="button" class="btn btn-sm" data-action="open">열기</button>'}
            <button type="button" class="btn btn-sm btn-primary editor-only" data-action="keep" title="번호 있는 기록으로 남깁니다">저장</button>
            <button type="button" class="btn btn-sm btn-secondary editor-only" data-action="discard">버리기</button></div>`;
    const actions = { open: () => restoreVersion(name), keep: () => keepPending(name), discard: () => discardPending(name) };
    item.onclick = event => actions[event.target.closest('button')?.dataset.action]?.();
    return item;
}

// working: 마지막 확정 뒤의 묶음. 가장 최근 기록을 앞에 크게 두고 앞선 기록만 접는다
function createDraftGroup(all, working) {
    const pending = working && all.find(isPending), names = all.filter(name => name !== pending);
    if (pending) return [createPendingItem(pending), ...names.length ? createDraftGroup(names, working) : []];
    const from = versions[names[0]].metadata?.startedFrom;
    const first = working ? [createVersionItem(names[0], isNamedProposal(names[0]) ? '' : from ? `'${from}'에서 이어 고치는 중` : '고치는 중')] : [];
    const rest = working ? names.slice(1) : names;
    if (!rest.length) return first;
    const key = names.at(-1), box = document.createElement('div');
    box.className = `draft-group${working ? ' working' : ''}`;
    box.innerHTML = '<button type="button" data-action="toggle"></button>';
    const items = rest.map(name => createVersionItem(name)), toggle = box.firstChild;
    items.at(-1).classList.add('last');
    const isOpen = () => openDraftGroups.get(key) ?? rest.includes(currentVersion); // 보고 있는 기록이 든 묶음은 펴 둔다
    const show = () => {
        const open = isOpen();
        items.forEach(item => item.classList.toggle('folded', !open));
        box.classList.toggle('open', open);
        toggle.textContent = `${open ? '▾' : '▸'} ${working ? '이번에 고치며 남긴 앞선 기록과 안' : '이 확정본이 나오기까지의 안'} ${rest.length}개`;
        toggle.setAttribute('aria-expanded', open);
    };
    toggle.onclick = () => { openDraftGroups.set(key, !isOpen()); show(); };
    show();
    return [...first, box, ...items];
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
