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
    if (autoRecord !== currentVersion) document.getElementById('autoSaveNote')?.replaceChildren(); // 다른 버전을 열면 앞 버전의 저장 알림을 지운다
    const group = getCurrentGroup(), names = group?.draft ? group.names : [];
    button.hidden = !names.length;
    if (!names.length) { panel.hidden = true; return; }
    const at = names.indexOf(currentVersion), number = i => names.length - i; // 오래된 것이 1
    button.innerHTML = `기록 <b>${number(at)}</b>/${names.length} <i>▾</i>`;
    if (panel.hidden) return;
    const scroll = panel.querySelector('ol')?.scrollTop || 0;
    panel.innerHTML = `
        <header><b>수정중 기록 ${names.length}개</b>
            <button type="button" data-step="1" ${at >= names.length - 1 ? 'disabled' : ''}>◀ 이전</button>
            <button type="button" data-step="-1" ${at <= 0 ? 'disabled' : ''}>다음 ▶</button></header>
        <ol>${names.map((name, i) => {
            const { description, savedBy, auto } = versions[name].metadata || {}, plain = /^\d{8}_\d{2}:\d{2}(:\d{2})?( 수정중)?$/.test(name), time = getSaveTime(name);
            return `<li><button type="button" data-name="${escapeHtml(name)}"${i === at ? ' aria-current="true"' : ''}><span>${number(i)}</span><div><b>${escapeHtml(plain && time ? time : name)}</b><small>${escapeHtml([auto ? '자동 저장' : '', description, plain ? '' : time, savedBy].filter(Boolean).join(' · ') || '설명 없음')}</small>${describeStart(name) ? `<small class="started-from">${escapeHtml(describeStart(name))}</small>` : ''}${getConfirmedAs(name) ? `<small class="confirmed-as">확정본으로 저장됨: ${escapeHtml(getConfirmedAs(name))}</small>` : ''}</div>${i === at ? '<em>보는 중</em>' : i === 0 ? '<em class="latest">최신</em>' : ''}</button>${i === at ? '' : `<button type="button" class="record-compare" data-compare="${escapeHtml(name)}" title="지금 보는 기록이 이 기록에서 무엇이 달라졌는지 봅니다">비교</button>`}</li>`;
        }).join('')}</ol>`;
    const list = panel.querySelector('ol');
    list.scrollTop = scroll;
    list.querySelector('[aria-current]').scrollIntoView({ block: 'nearest' });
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
const openDraftGroups = new Set(); // 펼친 묶음. 가장 오래된 기록의 이름으로 적는다

function createDraftGroup(names) {
    const key = names.at(-1), current = names.includes(currentVersion), box = document.createElement('div');
    const day = { year: 'numeric', month: 'numeric', day: 'numeric' }, [from, to] = [getSaveTime(key, day), getSaveTime(names[0], day)];
    box.className = `draft-group${current ? ' current-version' : ''}`;
    box.innerHTML = `
        <div class="version-item-info">
            수정중${current ? ' <b>현재</b>' : ''} · 기록 ${names.length}개${from ? ` · ${from === to ? to : `${from} ~ ${to}`}` : ''}
        </div>
        <div class="version-item-actions">
            ${currentVersion === names[0] ? '' : '<button type="button" data-action="open" title="가장 최근 기록을 엽니다">열기</button>'}
            <button type="button" data-action="toggle"></button>
        </div>`;
    const items = names.map(createVersionItem), toggle = box.querySelector('[data-action=toggle]');
    const show = () => {
        const open = openDraftGroups.has(key);
        items.forEach(item => item.classList.toggle('folded', !open));
        toggle.textContent = open ? '기록 접기' : '기록 보기';
        toggle.setAttribute('aria-expanded', open);
    };
    toggle.onclick = () => { openDraftGroups[openDraftGroups.has(key) ? 'delete' : 'add'](key); show(); };
    const latest = box.querySelector('[data-action=open]');
    if (latest) latest.onclick = () => restoreVersion(names[0]);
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
