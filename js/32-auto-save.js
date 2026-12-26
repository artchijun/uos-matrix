/* 자동 저장과 '저장 전 작업'
   고친 뒤 잠시 손을 멈추면 '저장 전 작업'(metadata.auto가 붙은 수정중 버전)에 저절로 저장한다. 확정본·안·기록은 건드리지 않는다.
   '저장 전 작업'은 하나만 둔다. 이어서 고치거나 새로고침한 뒤에도 같은 것을 고쳐 쓰므로 기록이 저절로 늘지 않는다.
   '저장'을 누르면 auto가 떨어져 번호 있는 기록이 되고, 이름을 붙여 저장하거나 확정하면 그리로 옮겨 간다.
   그것이 남아 있는데 다른 버전을 고치기 시작하면 기록으로 남길지 버릴지 먼저 묻는다. 버린 것은 '지운 버전'에 남는다.
   수정을 알아채는 일은 되돌리기(recordUndo, stepUndo)가 한다. */
const AUTO_SAVE = { wait: 2500, retry: 15000 };
let autoSaveOn = true;
let autoConflict = ''; // 다른 곳에서 먼저 고친 '저장 전 작업'. 덮어쓰지 않고 새로 만든다
let autoSaveTimer = 0;
let autoSaving = null; // 저장하는 동안의 Promise

function scheduleAutoSave(wait = AUTO_SAVE.wait) {
    if (!autoSaveOn) return;
    clearTimeout(autoSaveTimer);
    autoSaveTimer = setTimeout(autoSave, wait);
}

// 저장하면 표를 다시 그리므로, 글을 쓰거나 끌거나 창을 열어 둔 동안에는 기다린다
let pointerIsDown = false;
['pointerdown', 'dragstart'].forEach(type => document.addEventListener(type, () => { pointerIsDown = true; }, true));
['pointerup', 'pointercancel', 'dragend', 'drop'].forEach(type => document.addEventListener(type, () => { pointerIsDown = false; }, true));
const isHandsOn = () => pointerIsDown || !!document.activeElement?.closest('input:not([type=checkbox]), textarea, select, [contenteditable="true"]')
    || !!document.querySelector('dialog[open]') || [...document.querySelectorAll('.modal')].some(m => m.offsetHeight);

// 마지막 확정 뒤에 고치다가 아직 '저장'하지 않은 것. 없으면 ''
function getPendingRecord() {
    const group = getVersionGroups()[0], time = name => versions[name].metadata?.timestamp || 0;
    return group?.draft ? group.names.filter(name => versions[name].metadata?.auto).sort((a, b) => time(b) - time(a))[0] || '' : '';
}
const isPending = name => !!name && !!versions[name]?.metadata?.auto && name === getPendingRecord();

async function autoSave() {
    if (!autoSaveOn || !isEditor || autoSaving || !hasUnsavedChanges()) return;
    if (isHandsOn() || undoPaused) return scheduleAutoSave(1000);
    const pending = getPendingRecord(), usable = pending !== autoConflict;
    if (pending && usable && pending !== currentVersion) {
        return scheduleAutoSave(await settlePending(pending) ? 100 : AUTO_SAVE.retry);
    }
    const from = currentVersion, wasFinal = !isDraftVersion(from);
    showAutoSave('저장 중…');
    autoSaving = writeVersion(pending && usable ? pending : makeVersionName('draft'), describeChanges(listAllChanges()), false, 'draft', null, true);
    const saved = await autoSaving;
    autoSaving = null;
    if (!saved) {
        showAutoSave('자동 저장 안 됨', true);
        return scheduleAutoSave(pending && usable && autoConflict === pending ? 100 : AUTO_SAVE.retry); // 남이 고쳤으면 곧바로 새로 만든다
    }
    showAutoSave(`자동 저장됨 ${new Date().toLocaleTimeString('ko-KR', { hour: '2-digit', minute: '2-digit', hour12: false })}`);
    if (wasFinal) showToast(`고친 내용은 '저장 전 작업'에 자동으로 보관됩니다.\n기록으로 남기려면 '저장'을 누르세요. '${from}'은(는) 그대로 있습니다.`);
    if (hasUnsavedChanges()) scheduleAutoSave(); // 저장하는 사이에 또 고쳤다
}

const describePending = name => [`${getSaveTime(name)} 자동 보관`, versions[name].metadata?.description, versions[name].metadata?.savedBy].filter(Boolean).join(' · ');

// 다른 버전을 고치기 시작했을 때. 창을 그냥 닫으면(Esc) 잃는 것이 없도록 기록으로 남긴다
async function settlePending(name) {
    const answer = await askUser(`앞서 고치던 '저장 전 작업'이 있습니다\n${describePending(name)}\n\n기록으로 남기거나 버린 뒤, 지금 고친 내용을 새로 보관합니다.\n버린 것은 버전 관리의 '지운 버전'에서 되살릴 수 있습니다.`, { yes: '기록으로 남기기', other: '버리기', no: '' });
    return answer === 'other' ? removeVersion(name) : keepPending(name);
}

// '저장 전 작업'을 번호 있는 기록으로
async function keepPending(name) {
    if (!requireEditor()) return false;
    if (name === currentVersion) {
        const saved = await saveCurrentVersion();
        renderVersionList();
        return saved;
    }
    try {
        await updateFirebase({ [`versions/${name}/metadata/auto`]: null });
    } catch (error) {
        tellUser(`저장하지 못했습니다.\n${error.message}`);
        return false;
    }
    delete versions[name].metadata.auto;
    renderVersionList();
    updateVersionNavigationButtons();
    return true;
}

async function discardPending(name) {
    if (!requireEditor()) return;
    const start = versions[name].metadata?.startedFrom;
    if (!await askUser(`저장 전 작업을 버릴까요?\n${describePending(name)}\n\n버전 관리의 '지운 버전'에서 되살릴 수 있습니다.`, { yes: '버리기', danger: true })) return;
    if (await removeVersion(name, start)) showToast('저장 전 작업을 버렸습니다.');
}

function showAutoSave(text, failed = false) {
    let note = document.getElementById('autoSaveNote');
    if (!note) {
        note = Object.assign(document.createElement('span'), { id: 'autoSaveNote' });
        note.setAttribute('role', 'status');
        document.querySelector('.version-controls').prepend(note);
    }
    note.textContent = text;
    note.classList.toggle('failed', failed);
}

window.addEventListener('online', () => { if (isEditor && hasUnsavedChanges()) scheduleAutoSave(3000); });
