/* 자동 보관과 '지운 버전'

   화면에는 '지운 버전' 되살리기만 있다. 작업하던 내용은 수정중 기록에 모두 남으므로 따로 보여 주지 않는다(사용자가 둘의 차이를 헷갈려 했다).
   덮어쓴 내용(버전 묶음으로 공통가치를 채운 때 등)은 콘솔에서 restoreBackup(버전, 시각)으로 되돌릴 수 있다.

   버전을 덮어쓰거나 지우거나 되살리기 직전에, 서버에 있던 내용을 함께 옮겨 둔다.
   백업은 원래 쓰기와 같은 updateFirebase() 한 번에 들어가므로 둘 다 되거나 둘 다 안 된다.

   settings/backups/<버전>/<시각>       버전 내용 전체
   settings/backupIndex/<버전>/<시각>   목록에 보일 것만 { savedAt, savedBy, count, reason }
   <시각>은 백업한 때(밀리초)다. 버전마다 최근 BACKUP_KEEP개만 남긴다. */

const BACKUP_KEEP = 20;
const BACKUP_REASON = { overwrite: '덮어쓸 때', remove: '지울 때', restore: '되살릴 때' };
let deletedListTicket = 0;

/* ---------- 저장한 사람 ---------- */
function getEditorName() {
    try { return (localStorage.getItem('editorName') || '').trim(); } catch (e) { return ''; }
}

function setEditorName(name) {
    try { localStorage.setItem('editorName', name.trim()); } catch (e) { /* 다음에 다시 적으면 된다 */ }
}

/* ---------- 백업 만들기 ---------- */
// 서버의 지금 내용을 백업하는 쓰기 묶음. 서버에 그 버전이 없으면 빈 묶음
async function getBackupChanges(name, reason) {
    const [data, index] = await Promise.all([loadDataFromFirebase(`versions/${name}`), loadDataFromFirebase(`settings/backupIndex/${name}`)]);
    if (!data) return {};
    const stamps = Object.keys(index || {}).sort((a, b) => a - b);
    const stamp = Math.max(Date.now(), Number(stamps[stamps.length - 1] || 0) + 1);
    const changes = {
        [`settings/backups/${name}/${stamp}`]: data,
        [`settings/backupIndex/${name}/${stamp}`]: {
            savedAt: data.metadata?.timestamp || Date.parse(data.metadata?.saveDate) || null,
            savedBy: data.metadata?.savedBy || null,
            count: Object.keys(data.coursesTab?.courses || data.courses || {}).length,
            reason
        }
    };
    stamps.slice(0, Math.max(0, stamps.length + 1 - BACKUP_KEEP)).forEach(old => {
        changes[`settings/backups/${name}/${old}`] = null;
        changes[`settings/backupIndex/${name}/${old}`] = null;
    });
    return changes;
}

// 버전 이름을 바꾸면 기록도 따라간다
async function getBackupMoveChanges(oldName, newName) {
    const [backups, index] = await Promise.all([loadDataFromFirebase(`settings/backups/${oldName}`), loadDataFromFirebase(`settings/backupIndex/${oldName}`)]);
    if (!index) return {};
    const changes = { [`settings/backups/${oldName}`]: null, [`settings/backupIndex/${oldName}`]: null };
    Object.keys(index).forEach(stamp => {
        if (!backups?.[stamp]) return;
        changes[`settings/backups/${newName}/${stamp}`] = backups[stamp];
        changes[`settings/backupIndex/${newName}/${stamp}`] = index[stamp];
    });
    return changes;
}

/* ---------- 되살리기 ---------- */
async function restoreBackup(name, stamp) {
    if (!requireEditor()) return false;
    const open = name === currentVersion && !!versions[name];
    const question = versions[name]
        ? `'${name}' 버전을 이 기록의 내용으로 되돌립니다.\n지금 저장되어 있는 내용도 기록에 남습니다.${open && hasUnsavedChanges() ? '\n\n저장하지 않은 수정 내용은 사라집니다.' : ''}\n계속하시겠습니까?`
        : `지운 버전 '${name}'을(를) 되살리시겠습니까?`;
    if (!await askUser(question, { yes: name in versions ? '되돌리기' : '되살리기' })) return false;
    try {
        const data = await loadDataFromFirebase(`settings/backups/${name}/${stamp}`);
        if (!data) throw new Error('이 기록은 이미 정리되었습니다. 창을 닫고 다시 열어주세요.');
        const [backup, versionList] = await Promise.all([getBackupChanges(name, 'restore'), loadServerVersionList()]);
        // 백업이 꽉 차서 지금 되살리는 기록이 정리 대상이 되어도, 내용은 이미 읽어 두었다
        const now = new Date();
        const restored = { ...data, metadata: { ...data.metadata, saveDate: now.toISOString(), timestamp: now.getTime(), savedBy: getEditorName() || null, auto: null } }; // 되살린 '저장 전 작업'은 보통 기록이 된다
        await updateFirebase({
            ...backup,
            [`versions/${name}`]: restored,
            versionList: versionList.includes(name) ? versionList : [...versionList, name]
        });
        versions[name] = JSON.parse(JSON.stringify(restored));
        ['coursesTab', 'matrixTab', 'curriculumTab', 'commonValuesTab', 'settings', 'metadata'].forEach(tab => { versions[name][tab] = versions[name][tab] || {}; });
    } catch (error) {
        tellUser(`되살리지 못했습니다.\n${error.message}`);
        return false;
    }
    if (open) {
        markDataSaved(); // 저장 안 한 수정을 버리기로 이미 확인했다
        restoreVersion(name);
    }
    renderVersionList();
    updateVersionNavigationButtons();
    showToast(`'${name}' 버전을 되살렸습니다.`);
    return true;
}

// 지운 버전의 기록을 남김없이 지운다
async function purgeBackups(name) {
    if (!requireEditor()) return;
    if (!await askUser(`지운 버전 '${name}'의 기록을 모두 없앱니다.\n이 작업은 되돌릴 수 없습니다. 계속하시겠습니까?`, { yes: '모두 없애기', danger: true })) return;
    try {
        await updateFirebase({ [`settings/backups/${name}`]: null, [`settings/backupIndex/${name}`]: null });
    } catch (error) {
        tellUser(`없애지 못했습니다.\n${error.message}`);
        return;
    }
    renderVersionList();
    showToast(`'${name}' 기록을 모두 없앴습니다.`);
}

/* ---------- 화면 ---------- */
const formatSavedTime = value => {
    const date = new Date(value || NaN);
    return isNaN(date) ? '시각 모름' : date.toLocaleString('ko-KR', { year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hour12: false });
};

const sortBackups = index => Object.entries(index || {}).sort((a, b) => b[0] - a[0]);

// 버전 목록 아래의 '지운 버전'. 서버에서 기록 목록을 읽어 뒤늦게 붙인다
async function renderDeletedVersions(versionList) {
    const ticket = ++deletedListTicket;
    if (!firebaseInitialized || !isOnline || !versionList.offsetParent) return;
    let index;
    try {
        index = await loadDataFromFirebase('settings/backupIndex');
    } catch (error) {
        return; // 목록 자체는 이미 보이므로 조용히 넘어간다
    }
    if (ticket !== deletedListTicket) return;
    const gone = Object.entries(index || {}).filter(([name]) => !versions[name]).map(([name, list]) => [name, sortBackups(list)[0]]).sort((a, b) => b[1][0] - a[1][0]);
    if (!gone.length) return;
    const box = document.createElement('details');
    box.className = 'version-archive version-deleted';
    box.innerHTML = `<summary>지운 버전 (${gone.length}개)</summary>${gone.map(([name, [stamp, b]]) => `
        <div class="history-item" data-name="${escapeHtml(name)}" data-stamp="${stamp}"><div><b>${escapeHtml(name)}</b><small>교과목 ${b.count}개 · ${formatSavedTime(Number(stamp))} ${BACKUP_REASON[b.reason] || ''} 남김</small></div>
            <div class="version-item-actions"><button type="button" class="btn btn-sm btn-primary editor-only" data-act="restore">되살리기</button><button type="button" class="btn btn-sm btn-secondary editor-only" data-act="purge" title="기록까지 모두 없앱니다">없애기</button></div></div>`).join('')}`;
    box.addEventListener('click', event => {
        const act = event.target.dataset.act, row = event.target.closest('.history-item');
        if (act === 'restore') restoreBackup(row.dataset.name, row.dataset.stamp);
        if (act === 'purge') purgeBackups(row.dataset.name);
    });
    versionList.appendChild(box);
}
