/* 편집 잠금과 저장 안 한 수정 확인
   - 비밀번호는 이 파일에도 앱에도 없다. 입력값을 DB 규칙(database.rules.json)이 검사한다.
   - 로그인 상태는 이 탭을 닫으면 사라진다. */
let isEditor = false;
let savedDataSnapshot = null;

/* ---------- 저장 안 한 수정 확인 ---------- */
// 수정모드를 켜기만 해도 tempMatrixData에 복사본이 생기므로, 실제로 저장될 값만 비교한다
function effectiveMatrix() {
    const merged = { ...matrixData, ...tempMatrixData };
    return Object.keys(merged).sort()
        .filter(name => !Array.isArray(merged[name]) || merged[name].some(Boolean))
        .map(name => [name, merged[name]]);
}

function takeDataSnapshot() {
    return withOwnBaseline(readDataSnapshot);
}

function readDataSnapshot() {
    const version = versions[currentVersion] || {};
    return JSON.stringify([
        courses, initialCourses, deletedCoursesData, tempCourses, effectiveMatrix(), initialMatrixData,
        curriculumCellTexts, tempCurriculumCellTexts, commonValuesCellTexts, tempCommonValuesCellTexts,
        commonValuesCopiedBlocks, extracurricularTexts, extracurricularBlocks, extracurricularMergedTexts,
        matrixExtraTableData, tempMatrixExtraTableData,
        version.matrixTab?.matrixTitleText, version.curriculumTab?.curriculumTitleText, version.commonValuesTab?.commonValuesTitleText
    ]);
}

function markDataSaved() {
    savedDataSnapshot = takeDataSnapshot();
    savedTitles = { name: currentVersion, tabs: TITLE_KEYS.map(([tab, key]) => versions[currentVersion]?.[tab]?.[key]) };
}

// 표 제목은 고치는 즉시 열어 둔 버전의 자료에 적힌다. 다른 이름으로 저장하면 원래 버전에는 전 제목을 돌려놓는다
const TITLE_KEYS = [['matrixTab', 'matrixTitleText'], ['curriculumTab', 'curriculumTitleText'], ['commonValuesTab', 'commonValuesTitleText']];
let savedTitles = null;
function putBackTitles() {
    const version = versions[savedTitles?.name];
    if (version) TITLE_KEYS.forEach(([tab, key], i) => {
        if (!version[tab]) return;
        if (savedTitles.tabs[i] === undefined) delete version[tab][key]; else version[tab][key] = savedTitles.tabs[i];
    });
}

function hasUnsavedChanges() {
    return isEditor && savedDataSnapshot !== null && savedDataSnapshot !== takeDataSnapshot();
}

window.addEventListener('beforeunload', function (event) {
    if (!hasUnsavedChanges()) return;
    event.preventDefault();
    event.returnValue = '';
    // 닫는 순간의 창은 브라우저 것이라 문구도 단추도 바꿀 수 없다. 나가지 않고 남으면 우리 창으로 저장할지 묻는다
    clearTimeout(leaveTimer);
    leaveTimer = setTimeout(async () => {
        if (document.querySelector('dialog[open]') || !hasUnsavedChanges()) return;
        if (await askUser('수정사항을 저장할까요?\n저장하면 창을 닫아도 됩니다.', { yes: '저장', no: '계속 편집' }) && await saveCurrentVersion()) showToast('저장했습니다. 이제 창을 닫아도 됩니다.');
    }, 400);
});
let leaveTimer = 0;

// 저장 안 한 수정이 있으면 묻는다. 계속해도 되면(저장했거나 버리기로 했으면) true
async function askToSave(discardNote) {
    if (autoSaving) await autoSaving;
    if (!hasUnsavedChanges()) return true;
    const answer = await askUser(`수정사항을 저장할까요?\n${discardNote}`, { yes: '저장', other: '저장 안 함' });
    return answer === true ? !!await saveCurrentVersion() : answer === 'other';
}

/* ---------- 편집 잠금 ---------- */
function setEditor(on) {
    if (on && !isEditor) markDataSaved(); // 화면을 그리며 정리된 값은 수정으로 치지 않는다
    const opened = on && !isEditor;
    isEditor = on;
    if (opened) setTimeout(() => window.dispatchEvent(new Event('editoropen')), 300);
    resetUndo();
    document.body.classList.toggle('is-editor', on);
    const button = document.getElementById('editLockButton');
    if (button) button.textContent = on ? '🔓 편집 끝' : '🔒 편집 시작';
    renderCommonValuesNetworkGraph(); // '눌러서 배정' 단추를 켜거나 끈다
}

function requireEditor() {
    if (isEditor) return true;
    openEditLockDialog();
    return false;
}

// 규칙이 쓰기를 허용하는지 실제로 써 보고 확인
async function canWriteNow() {
    try {
        await db.ref('editCheck').set(firebase.database.ServerValue.TIMESTAMP);
        return true;
    } catch (error) {
        if (/permission[_ ]denied/i.test(`${error.code || ''} ${error.message || ''}`)) return false;
        throw error;
    }
}

async function unlockEditing(password) {
    if (!firebaseInitialized || !isOnline) throw new Error('인터넷 연결을 확인해주세요.');
    const auth = firebase.auth();
    await auth.setPersistence(firebase.auth.Auth.Persistence.SESSION);
    if (!auth.currentUser) await auth.signInAnonymously();
    const editorRef = db.ref(`editors/${auth.currentUser.uid}`);
    await editorRef.remove();
    // 비밀번호 없이도 써진다면 DB가 보호되지 않은 상태이므로 열지 않는다
    if (await canWriteNow()) throw new Error('DB 보호 규칙이 아직 적용되지 않았습니다. Firebase 규칙을 먼저 게시해주세요.');
    await editorRef.set(password);
    if (!(await canWriteNow())) {
        await editorRef.remove();
        throw new Error('비밀번호가 맞지 않습니다.');
    }
    setEditor(true);
}

function closeEditModes() {
    if (isEditMode) toggleEditModeCourses();
    if (isEditModeMatrix) toggleEditMode();
    if (isEditModeCurriculum) toggleEditModeCurriculum();
    if (isEditModeCommonValues) toggleEditModeCommonValues();
}

async function lockEditing() {
    if (!await askToSave('저장하지 않으면 편집을 끝낸 뒤 화면을 닫을 때 사라집니다.')) return;
    closeEditModes();
    setEditor(false);
    try {
        const user = firebase.auth().currentUser;
        if (user) {
            await db.ref(`editors/${user.uid}`).remove();
            await user.delete();
        }
    } catch (error) {
        console.warn('편집 권한 정리 실패:', error);
        firebase.auth().signOut().catch(() => {});
    }
}

function toggleEditLock() {
    if (isEditor) lockEditing();
    else openEditLockDialog();
}

function describeUnlockError(error) {
    const code = error.code || '';
    if (/operation-not-allowed|admin-restricted|configuration-not-found/.test(code)) return 'Firebase 콘솔에서 익명 로그인을 켜야 합니다.';
    if (/network-request-failed/.test(code)) return '인터넷 연결을 확인해주세요.';
    if (/too-many-requests/.test(code)) return '시도가 너무 많습니다. 잠시 뒤 다시 해주세요.';
    if (/permission[_ ]denied/i.test(`${code} ${error.message}`)) return '비밀번호가 맞지 않습니다.';
    return error.message || '편집을 시작하지 못했습니다.';
}

function openEditLockDialog() {
    let dialog = document.getElementById('editLockDialog');
    if (!dialog) {
        dialog = document.createElement('dialog');
        dialog.id = 'editLockDialog';
        dialog.innerHTML = `
            <form>
                <div class="edit-lock-title">편집 시작</div>
                <p>보기는 누구나 할 수 있고, 수정하려면 비밀번호가 필요합니다.</p>
                <input type="password" id="editLockPassword" maxlength="100" autocomplete="current-password" aria-label="편집 비밀번호" placeholder="비밀번호" required>
                <input type="text" id="editLockName" maxlength="30" autocomplete="name" aria-label="이름 (선택)" placeholder="이름 (선택)">
                <small class="edit-lock-hint">이름은 저장 기록에 남고, 이 사이트를 여는 누구나 볼 수 있습니다.</small>
                <div class="edit-lock-error" role="alert"></div>
                <div class="edit-lock-actions">
                    <button type="button" class="btn btn-secondary">취소</button>
                    <button type="submit" class="btn btn-primary">편집 시작</button>
                </div>
            </form>`;
        document.body.appendChild(dialog);
        const input = dialog.querySelector('#editLockPassword');
        const nameInput = dialog.querySelector('#editLockName');
        const errorBox = dialog.querySelector('.edit-lock-error');
        const submit = dialog.querySelector('[type=submit]');
        dialog.querySelector('[type=button]').onclick = () => dialog.close();
        dialog.addEventListener('close', () => { input.value = ''; errorBox.textContent = ''; });
        dialog.querySelector('form').addEventListener('submit', async event => {
            event.preventDefault();
            submit.disabled = true;
            submit.textContent = '확인 중…';
            errorBox.textContent = '';
            try {
                await unlockEditing(input.value);
                setEditorName(nameInput.value);
                dialog.close();
                showToast('편집을 시작합니다.');
            } catch (error) {
                errorBox.textContent = describeUnlockError(error);
                input.select();
            } finally {
                submit.disabled = false;
                submit.textContent = '편집 시작';
            }
        });
    }
    dialog.querySelector('#editLockName').value = getEditorName();
    if (!dialog.open) dialog.showModal();
}

// 같은 탭에서 새로고침한 경우 편집 상태를 이어 간다 (첫 데이터 로드가 끝난 뒤 init()에서 호출)
async function resumeEditing() {
    if (!firebaseInitialized || !firebase.auth || !firebase.auth().currentUser) return;
    try {
        if (await canWriteNow()) setEditor(true);
    } catch (error) {
        console.warn('편집 상태 확인 실패:', error);
    }
}
