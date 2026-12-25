/* 자동 저장
   고친 뒤 잠시 손을 멈추면 '날짜_시간 수정중' 기록에 저절로 저장한다. 확정본을 고쳐도 확정본은 그대로이고 새 수정중 기록이 생긴다.
   이어서 고치는 동안에는 같은 기록(autoRecord)을 새로 쓰므로 기록이 끝없이 늘지 않는다.
   '저장'을 누르면 그 기록은 거기서 굳고, 다시 고치면 새 기록이 시작된다.
   수정을 알아채는 일은 되돌리기(recordUndo, stepUndo)가 한다. */
const AUTO_SAVE = { wait: 2500, retry: 15000 };
let autoSaveOn = true;
let autoRecord = null; // 지금 이어서 쓰고 있는 기록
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

async function autoSave() {
    if (!autoSaveOn || !isEditor || autoSaving || !hasUnsavedChanges()) return;
    if (isHandsOn() || undoPaused) return scheduleAutoSave(1000);
    const fresh = autoRecord !== currentVersion, from = currentVersion, wasFinal = !isDraftVersion(from);
    const name = fresh ? makeVersionName('draft') : autoRecord;
    showAutoSave('저장 중…');
    autoSaving = writeVersion(name, describeChanges(listPendingChanges()), false, 'draft', null, true);
    const saved = await autoSaving;
    autoSaving = null;
    if (!saved) {
        autoRecord = null; // 다른 곳에서 같은 기록을 고쳤을 수도 있다. 다음에는 새 기록으로
        showAutoSave('자동 저장 안 됨', true);
        return scheduleAutoSave(AUTO_SAVE.retry);
    }
    autoRecord = name;
    showAutoSave(`자동 저장됨 ${new Date().toLocaleTimeString('ko-KR', { hour: '2-digit', minute: '2-digit', hour12: false })}`);
    if (fresh && wasFinal) showToast(`수정한 내용을 수정중 버전에 자동 저장합니다.\n확정본 '${from}'은(는) 그대로 있습니다.`);
    if (hasUnsavedChanges()) scheduleAutoSave(); // 저장하는 사이에 또 고쳤다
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
