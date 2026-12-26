
// 버전 관리/불러오기 모달 표시
function showVersionManager(event) {
    const modal = document.getElementById('versionManagerModal');
    if (modal) {
        // Ctrl 키가 눌렸는지 확인
        if (event && (event.ctrlKey || event.metaKey)) {
            // 전체 버전 목록 관리 모드
            showFullVersionManager();
        } else {
            // 일반 버전 관리 모드
            modal.querySelector('.modal-header h2').textContent = '버전 관리';
            modal.style.display = 'block';
            selectedVersion = currentVersion;
            renderVersionList();
        }
    }
}

// 전체 버전 목록 관리 (Firebase의 모든 버전 표시)
async function showFullVersionManager() {
    const modal = document.getElementById('versionManagerModal');
    if (!modal) return;
    
    modal.style.display = 'block';
    
    // 제목 변경
    const modalTitle = modal.querySelector('.modal-header h2');
    if (modalTitle) {
        modalTitle.textContent = '전체 버전 관리 (Firebase)';
    }
    
    const versionList = document.getElementById('versionList');
    if (!versionList) return;
    
    versionList.innerHTML = '<p style="text-align: center; padding: 20px;">Firebase에서 버전 목록을 불러오는 중...</p>';
    
    try {
        // Firebase에서 직접 버전 목록 로드
        const firebaseVersionList = await loadDataFromFirebase('versionList');
        const firebaseVersions = await loadDataFromFirebase('versions');
        
        versionList.innerHTML = '';
        
        // 버전 목록과 실제 데이터 비교
        const listVersions = firebaseVersionList || [];
        const actualVersions = firebaseVersions ? Object.keys(firebaseVersions) : [];
        const allVersions = new Set([...listVersions, ...actualVersions]);
        
        if (allVersions.size === 0) {
            versionList.innerHTML = '<p style="text-align: center; color: #6c757d; padding: 20px;">Firebase에 저장된 버전이 없습니다.</p>';
            return;
        }
        
        // 정보 표시
        const infoDiv = document.createElement('div');
        infoDiv.style.cssText = 'background: #f8f9fa; padding: 15px; margin-bottom: 20px; border-radius: 5px;';
        infoDiv.innerHTML = `
            <h4>Firebase 버전 상태</h4>
            <p>versionList 항목: ${listVersions.length}개</p>
            <p>실제 버전 데이터: ${actualVersions.length}개</p>
            <p>전체 고유 버전: ${allVersions.size}개</p>
            ${listVersions.length !== actualVersions.length ? '<p style="color: red;">⚠️ 버전 목록과 실제 데이터가 일치하지 않습니다.</p>' : ''}
        `;
        versionList.appendChild(infoDiv);
        
        // 모든 버전 표시
        allVersions.forEach(versionName => {
            const inList = listVersions.includes(versionName);
            const hasData = actualVersions.includes(versionName);
            
            const versionItem = document.createElement('div');
            versionItem.className = 'version-item';
            versionItem.style.cssText = 'border: 1px solid #ddd; padding: 10px; margin: 10px 0; border-radius: 5px;';
            
            versionItem.innerHTML = `
                <div style="display: flex; justify-content: space-between; align-items: center; gap: 12px;">
                    <div>
                        <strong>${versionName}</strong>
                        <span style="margin-left: 10px;">
                            ${inList ? '✅ 목록' : '❌ 목록'}
                            ${hasData ? '✅ 데이터' : '❌ 데이터'}
                        </span>
                    </div>
                    <div>
                        ${!inList && hasData ? `<button onclick="addToVersionList('${versionName}')" class="btn btn-sm">목록에 추가</button>` : ''}
                        ${inList && !hasData ? `<button onclick="removeFromVersionList('${versionName}')" class="btn btn-sm btn-danger">목록에서 제거</button>` : ''}
                        ${hasData ? `<button onclick="deleteVersionFromFirebase('${versionName}')" class="btn btn-sm btn-danger">삭제</button>` : ''}
                    </div>
                </div>
            `;
            
            versionList.appendChild(versionItem);
        });
        
        // 동기화 버튼 추가
        const syncButton = document.createElement('button');
        syncButton.className = 'btn btn-primary';
        syncButton.style.cssText = 'width: 100%; margin-top: 20px;';
        syncButton.textContent = '버전 목록 동기화';
        syncButton.onclick = syncVersionList;
        versionList.appendChild(syncButton);
        
    } catch (error) {
        console.error('Firebase 버전 로드 실패:', error);
        versionList.innerHTML = '<p style="text-align: center; color: red; padding: 20px;">Firebase 버전 로드에 실패했습니다.</p>';
    }
}

// 버전 목록에 추가
async function addToVersionList(versionName) {
    if (!requireEditor()) return;
    try {
        const versionList = await loadServerVersionList();
        if (!versionList.includes(versionName)) {
            versionList.push(versionName);
            await saveDataToFirebase('versionList', versionList);
            showToast(`'${versionName}'이(가) 버전 목록에 추가되었습니다.`);
            showFullVersionManager();
        }
    } catch (error) {
        showToast(`버전 목록 추가에 실패했습니다.\n${error.message}`);
    }
}

// 버전 목록에서 제거
async function removeFromVersionList(versionName) {
    if (!requireEditor()) return;
    try {
        const versionList = await loadServerVersionList();
        const index = versionList.indexOf(versionName);
        if (index > -1) {
            versionList.splice(index, 1);
            await saveDataToFirebase('versionList', versionList);
            showToast(`'${versionName}'이(가) 버전 목록에서 제거되었습니다.`);
            showFullVersionManager();
        }
    } catch (error) {
        showToast(`버전 목록 제거에 실패했습니다.\n${error.message}`);
    }
}

// Firebase에서 버전 완전 삭제
async function deleteVersionFromFirebase(versionName) {
    if (!requireEditor()) return;
    if (!await askUser(`'${versionName}' 버전을 삭제하시겠습니까?\n버전 관리 창 아래 '지운 버전'에서 되살릴 수 있습니다.`, { yes: '삭제', danger: true })) {
        return;
    }
    
    try {
        const versionList = await loadServerVersionList();
        await updateFirebase({
            ...await getBackupChanges(versionName, 'remove'),
            [`versions/${versionName}`]: null,
            versionList: versionList.filter(name => name !== versionName)
        });
        
        // 로컬 메모리에서도 제거
        if (versions[versionName]) {
            delete versions[versionName];
        }
        
        showToast(`'${versionName}' 버전이 삭제되었습니다.`);
        showFullVersionManager();
    } catch (error) {
        showToast(`버전 삭제에 실패했습니다.\n${error.message}`);
    }
}

// 버전 목록 동기화 (실제 데이터와 일치시키기)
async function syncVersionList() {
    if (!requireEditor()) return;
    if (!await askUser('버전 목록을 실제 데이터와 동기화하시겠습니까?', { yes: '동기화' })) {
        return;
    }
    
    try {
        const firebaseVersions = await loadDataFromFirebase('versions') || {};
        const actualVersionNames = Object.keys(firebaseVersions);
        
        // versionList를 실제 데이터와 일치시킴
        await saveDataToFirebase('versionList', actualVersionNames);
        
        showToast('버전 목록이 동기화되었습니다.');
        showFullVersionManager();
    } catch (error) {
        showToast(`버전 목록 동기화에 실패했습니다.\n${error.message}`);
    }
}

// 버전 순서 가져오기 (버전 관리 모달과 동일한 순서)
function getVersionOrder() {
    // localStorage 대신 메모리에서 가져오기
    const savedOrder = window.versionOrder;
    
    if (savedOrder) {
        const orderArray = Array.isArray(savedOrder) ? savedOrder : JSON.parse(savedOrder);
        
        // 저장된 순서에 없는 새 버전들을 먼저 수집 (최신순)
        const newVersions = [];
        Object.entries(versions).forEach(([name, data]) => {
            if (!orderArray.includes(name)) {
                const metadata = data.metadata || {};
                const timestamp = metadata.timestamp || new Date(metadata.saveDate || 0).getTime();
                newVersions.push({ name, timestamp });
            }
        });
        
        // 새 버전들을 날짜순으로 정렬 (최신이 위로)
        newVersions.sort((a, b) => b.timestamp - a.timestamp);
        
        // 새 버전들을 맨 위에, 그 다음 기존 순서대로
        const finalOrder = [...newVersions.map(v => v.name), ...orderArray.filter(name => versions[name])];
        return finalOrder;
    } else {
        // 기본: 날짜순으로 정렬 (최신순)
        return Object.entries(versions)
            .map(([name, data]) => {
                const metadata = data.metadata || {};
                const timestamp = metadata.timestamp || new Date(metadata.saveDate || 0).getTime();
                return { name, timestamp };
            })
            .sort((a, b) => b.timestamp - a.timestamp)
            .map(v => v.name);
    }
}

const isArchived = name => !!versions[name]?.metadata?.archived;

// 보관한 버전을 뺀 차례 (지금 열어 둔 버전은 남긴다)
function getVisibleVersionOrder() {
    return getVersionOrder().filter(name => !isArchived(name) || name === currentVersion);
}

// 버전이 바뀌거나 늘고 준 뒤: 위쪽의 버전 이름과 '기록 5/5'를 다시 그린다
function updateVersionNavigationButtons() {
    renderDraftRecords();
}

// 수정중인 버전인가. 딱지가 생기기 전의 버전은 저장 시각이 그대로 이름이면 수정중으로 본다
function isDraftVersion(name) {
    const status = versions[name]?.metadata?.status;
    return status ? status === 'draft' : /^\d{8}_\d{2}:\d{2}(:\d{2})?$/.test(name);
}

// 이름을 붙인 안인가 (저장 시각이 그대로 이름인 작업 기록이 아니라)
const isNamedProposal = name => isDraftVersion(name) && getReadableName(name) === name;

// 저장 시각이 이름인 수정중 기록은 날짜로 읽어 준다. 진짜 이름은 마우스를 올리면 보인다
function getReadableName(name) {
    if (isPending(name)) return '자동 저장';
    const m = name.match(/^(\d{4})(\d{2})(\d{2})_(\d{2}:\d{2})(:\d{2})?( 수정중| 확정)?$/);
    if (!m || !m[6] && !isDraftVersion(name)) return name;
    return `${m[1]}.${m[2]}.${m[3]} ${m[4]}${isDraftVersion(name) ? '' : ' 확정'}`;
}

// 버전 한 줄. 줄에는 단추를 두지 않는다. 줄을 누르면 골라지고, 창 아래의 단추 한 벌이 고른 버전에 작동한다
function createVersionItem(name) {
    const data = versions[name];
    const metadata = data.metadata || {};
    const isCurrent = name === currentVersion;
    const archived = isArchived(name), draft = isDraftVersion(name);
    const saveDate = new Date(metadata.saveDate || metadata.timestamp || NaN);
    const dateString = isNaN(saveDate) ? '' : formatStamp(saveDate);
    const count = Object.keys(data.coursesTab?.courses || data.courses || {}).length;
    const start = describeStart(name), confirmed = getConfirmedAs(name);
    const summary = [
        metadata.description && escapeHtml(metadata.description), `교과목 ${count}개`, dateString && getReadableName(name) === name && `${dateString} 저장`,
        metadata.savedBy && escapeHtml(metadata.savedBy), start && `<span class="started-from">${escapeHtml(start)}</span>`,
        confirmed && `<b class="confirmed-as">'${escapeHtml(confirmed)}'(으)로 확정됨</b>`
    ].filter(Boolean).join(' · ');

    const item = document.createElement('div');
    item.className = `version-item${isCurrent ? ' current-version' : ''}${archived ? ' archived' : ''}${draft ? ' draft' : ''}`;
    item.dataset.versionName = name;
    item.innerHTML = `
        ${archived || draft && !isNamedProposal(name) ? '' : '<div class="version-drag-handle editor-only" title="끌어서 순서 바꾸기">⋮⋮</div>'}
        <div class="version-item-info">
            <div class="version-item-name" title="${escapeHtml(name)}"><span class="version-title">${escapeHtml(getReadableName(name))}</span>${draft ? isNamedProposal(name) ? ' <span class="version-status">안</span>' : '' : ' <span class="version-status final">확정</span>'}</div>
            <div class="version-item-summary">${summary}</div>
        </div>
        ${isCurrent ? '<b class="version-now">지금 보는 중</b>' : ''}`;
    makeSelectable(item);
    return item;
}

/* ---------- 고른 버전과 창 아래의 단추 ---------- */
let selectedVersion = ''; // 줄의 data-version-name

function makeSelectable(item) {
    const name = item.dataset.versionName;
    const select = () => { selectedVersion = name; renderVersionActions(); };
    item.tabIndex = 0;
    item.onclick = select;
    item.ondblclick = () => { if (!item.classList.contains('current-version')) restoreVersion(name); };
    item.onkeydown = event => { if (event.key === 'Enter') select(); };
}

function renderVersionActions() {
    const bar = document.getElementById('versionActions'), items = [...document.querySelectorAll('#versionList .version-item')];
    const item = items.find(i => i.dataset.versionName === selectedVersion) || items.find(i => i.classList.contains('current-version'));
    items.forEach(i => { i.classList.toggle('selected', i === item); i.setAttribute('aria-current', i === item); });
    bar.hidden = !item;
    if (!item) return;
    const name = item.dataset.versionName, isCurrent = item.classList.contains('current-version');
    const working = item.classList.contains('working'), archived = isArchived(name), draft = isDraftVersion(name);
    const actions = [
        !isCurrent && ['열기', () => restoreVersion(name), 'open'],
        working && [`기록 ${JSON.parse(item.dataset.records).filter(n => !isPending(n)).length}개 보기`, () => openWorkRecords(JSON.parse(item.dataset.records)), 'records'],
        working && isCurrent && ['확정', openConfirmDialog, 'confirm', '지금 보이는 모습으로 확정본을 만듭니다'],
        ['비교', () => isCurrent ? openVersionCompare() : openVersionCompare(name), 'compare', isCurrent ? '다른 버전과 비교' : '지금 화면과 비교'],
        ...working ? [] : [
            [getReadableName(name) !== name ? '이름 붙이기' : '이름·설명', () => openVersionRename(name), 'rename'],
            !archived && [draft ? '확정본으로' : '안으로', () => setVersionStatus(name, draft ? 'final' : 'draft'), 'status', draft ? '논의가 끝나 확정된 버전으로 표시합니다' : '확정본이 아니라 논의하던 안으로 표시합니다'],
            (!isCurrent || archived) && [archived ? '꺼내기' : '보관', () => setVersionsArchived([name], !archived), 'archive', archived ? '목록으로 다시 꺼냅니다' : '지우지 않고 목록 아래 보관함으로 옮깁니다'],
            name !== '기본' && ['삭제', () => deleteVersion(name), 'delete']
        ]
    ].filter(Boolean);
    bar.innerHTML = `<b>${escapeHtml(item.querySelector('.version-title').textContent)}</b>`;
    actions.forEach(([text, run, key, title = '']) => {
        const button = Object.assign(document.createElement('button'), { type: 'button', textContent: text, title, onclick: run });
        button.dataset.action = key;
        if (['confirm', 'rename', 'status', 'archive', 'delete'].includes(key)) button.className = 'editor-only';
        bar.append(button);
    });
}

// 이름을 따로 짓지 않아 저장 시각이 그대로 이름이 된 버전
function getUnnamedVersions() {
    const names = getVersionOrder();
    return names.filter(name => name !== currentVersion && name !== names[0] && !isArchived(name)
        && /^\d{8}_\d{2}:\d{2}:\d{2}$/.test(name) && !versions[name].metadata?.description);
}

// 버전 목록 렌더링
function renderVersionList() {
    const versionList = document.getElementById('versionList');
    if (!versionList) return;
    const keepOpen = versionList.querySelector('.version-archive')?.open;
    versionList.innerHTML = '';
    
    deletedListTicket++; // 앞서 부른 '지운 버전'이 뒤늦게 붙지 않게
    const names = getVersionOrder();
    if (!names.length) {
        versionList.innerHTML = '<p style="text-align: center; color: #6c757d; padding: 20px;">저장된 버전이 없습니다.</p>';
        return;
    }
    
    const tools = document.createElement('div');
    tools.className = 'version-tools';
    const unnamed = getUnnamedVersions();
    if (unnamed.length) {
        const button = document.createElement('button');
        button.className = 'btn btn-sm editor-only';
        button.textContent = `이름 없는 버전 ${unnamed.length}개 보관`;
        button.title = '저장 시각이 그대로 이름인 버전을 보관함으로 옮깁니다. 지우지 않으며 언제든 꺼낼 수 있습니다.';
        button.onclick = async () => {
            if (await askUser(`저장 시각이 그대로 이름인 버전 ${unnamed.length}개를 보관함으로 옮깁니다.\n지우는 것이 아니며, 목록 아래 보관함에서 꺼낼 수 있습니다.\n\n${unnamed.join('\n')}`, { yes: '보관' })) setVersionsArchived(unnamed, true);
        };
        tools.appendChild(button);
    }
    if (tools.children.length) versionList.appendChild(tools);
    
    // 맨 위의 수정중은 지금 고치는 것이고, 확정본 아래의 수정중은 그 확정본이 나오기까지의 안이다
    const heading = text => versionList.appendChild(Object.assign(document.createElement('h3'), { className: 'version-heading', textContent: text }));
    getVersionGroups(names.filter(name => !isArchived(name))).forEach((group, i, groups) => {
        const working = !i && group.draft;
        if (working) heading('지금 고치는 중');
        else if (i === (groups[0].draft ? 1 : 0)) heading('확정본');
        versionList.append(...group.draft ? createDraftGroup(group.names, working) : [createVersionItem(group.names[0])]);
    });
    
    const archivedNames = names.filter(isArchived);
    if (archivedNames.length) {
        const box = document.createElement('details');
        box.className = 'version-archive';
        box.open = !!keepOpen || archivedNames.includes(currentVersion);
        box.innerHTML = `<summary>보관함 (${archivedNames.length}개)</summary>`;
        archivedNames.forEach(name => box.appendChild(createVersionItem(name)));
        versionList.appendChild(box);
    }
    
    // 드래그 앤 드롭 이벤트 핸들러 추가
    setupVersionDragAndDrop();
    renderVersionActions();
    renderDeletedVersions(versionList);
}

// 버전 보관하기·꺼내기. 데이터는 그대로 두고 표시만 바꾼다
async function setVersionsArchived(names, archived) {
    if (!requireEditor()) return;
    try {
        await updateFirebase(Object.fromEntries(names.map(name => [`versions/${name}/metadata/archived`, archived || null])));
    } catch (error) {
        tellUser(`바꾸지 못했습니다.\n${error.message}`);
        return;
    }
    names.forEach(name => {
        if (!versions[name].metadata) versions[name].metadata = {};
        if (archived) versions[name].metadata.archived = true;
        else delete versions[name].metadata.archived;
    });
    renderVersionList();
    updateVersionNavigationButtons();
    showToast(names.length > 1 ? `버전 ${names.length}개를 보관했습니다.` : `'${names[0]}' 버전을 ${archived ? '보관했습니다' : '꺼냈습니다'}.`);
}

// 확정본과 안을 서로 바꾼다. 내용은 그대로다
async function setVersionStatus(name, status) {
    if (!requireEditor()) return;
    const isOpen = name === currentVersion;
    if (isOpen && hasUnsavedChanges()) return tellUser('저장되지 않은 수정이 있습니다.\n저장한 뒤 다시 눌러 주세요.');
    const text = status === 'final' ? `'${name}'을(를) 확정본으로 바꿀까요?\n목록에 따로 한 칸으로 나오고, 그 아래에 있던 안은 이 확정본의 안이 됩니다.` : `'${name}'을(를) 안으로 바꿀까요?\n바로 위 확정본 아래에 묶입니다. 내용은 바뀌지 않습니다.`;
    if (!await askUser(text, { yes: '바꾸기' })) return;
    // 안으로 바꾸면 어느 버전에서 시작했는지도 적는다. 확정할 때 함께 남긴 기록이 알고 있다
    const source = Object.values(versions).find(v => v.metadata?.confirmedAs === name && v.metadata.startedFrom)?.metadata.startedFrom;
    const startedFrom = status === 'draft' && !versions[name].metadata?.startedFrom && source !== name && versions[source] ? { startedFrom: source } : {};
    try {
        await updateFirebase({ [`versions/${name}/metadata/status`]: status, ...(startedFrom.startedFrom ? { [`versions/${name}/metadata/startedFrom`]: source } : {}) });
    } catch (error) {
        return tellUser(`바꾸지 못했습니다.\n${error.message}`);
    }
    versions[name].metadata = { ...versions[name].metadata, status, ...startedFrom };
    if (isOpen && status === 'final') { // 확정본은 제 내용이 기준이다
        startFromHere(name);
        markDataSaved();
        redrawBaseline();
    }
    renderVersionList();
    updateVersionNavigationButtons();
    showToast(status === 'final' ? '확정본으로 바꿨습니다.' : '안으로 바꿨습니다.');
}

// 버전 이름과 설명 바꾸기
async function renameVersion(oldName, newName, description) {
    if (!requireEditor()) return false;
    const renamed = newName !== oldName;
    const nameError = renamed && getVersionNameError(newName);
    if (nameError) throw new Error(nameError);
    if (!isOnline) throw new Error('인터넷 연결이 끊겨 있습니다.');
    
    const changes = {};
    let records = [], started = []; // 이 버전의 이름을 적어 둔 수정중 기록
    if (renamed) {
        // 서버에 있는 내용을 옮긴다 (다른 곳에서 저장한 내용을 덮어쓰지 않게)
        const [data, taken, versionList, order, serverCurrent] = await Promise.all([
            loadDataFromFirebase(`versions/${oldName}`), loadDataFromFirebase(`versions/${newName}/metadata`),
            loadServerVersionList(), loadDataFromFirebase('versionOrder'), loadDataFromFirebase('currentVersion')
        ]);
        if (!data) throw new Error('서버에서 이 버전을 찾지 못했습니다. 새로고침 뒤 다시 해주세요.');
        if (taken || versionList.includes(newName) || versions[newName]) throw new Error('같은 이름의 버전이 이미 있습니다.');
        const swap = name => name === oldName ? newName : name;
        changes[`versions/${newName}`] = { ...data, metadata: { ...data.metadata, description } };
        changes[`versions/${oldName}`] = null;
        changes.versionList = versionList.map(swap);
        if (Array.isArray(order)) changes.versionOrder = order.map(swap);
        if (serverCurrent === oldName) changes.currentVersion = newName;
        Object.assign(changes, await getBackupMoveChanges(oldName, newName));
        records = Object.keys(versions).filter(name => versions[name].metadata?.confirmedAs === oldName);
        records.forEach(name => { changes[`versions/${name}/metadata/confirmedAs`] = newName; });
        started = Object.keys(versions).filter(name => versions[name].metadata?.startedFrom === oldName);
        started.forEach(name => { changes[`versions/${name}/metadata/startedFrom`] = newName; });
    } else {
        changes[`versions/${oldName}/metadata/description`] = description;
    }
    await updateFirebase(changes);
    
    const version = versions[oldName];
    version.metadata = { ...version.metadata, description };
    if (renamed) {
        delete versions[oldName];
        versions[newName] = version;
        records.forEach(name => { versions[name].metadata.confirmedAs = newName; });
        started.forEach(name => { versions[name].metadata.startedFrom = newName; });
        if (Array.isArray(window.versionOrder)) window.versionOrder = window.versionOrder.map(name => name === oldName ? newName : name);
        if (currentVersion === oldName) currentVersion = newName;
        if (selectedVersion === oldName) selectedVersion = newName;
        if (baselineVersion === oldName) baselineVersion = newName;
    }
    updateCurrentVersionDisplay();
    renderVersionList();
    updateVersionNavigationButtons();
    return true;
}

// '저장'을 누르면 이름부터 묻는다. 채워 둔 날짜·시각을 그대로 두면 보통 기록이고, 이름을 적으면 안이 된다
function openSaveDialog() {
    if (!requireEditor() || document.querySelector('dialog[open]')) return;
    if (!hasUnsavedChanges() && !isPending(currentVersion)) return showToast('바뀐 내용이 없습니다.');
    askVersionName('저장', '그대로 저장하면 날짜와 시각으로 남고, 이름을 적으면 안으로 표시됩니다.', name => saveCurrentVersion(name, true));
}

// 확정할 것이 있는가: 수정중을 보고 있거나, 확정본을 고쳤는데 아직 저장하지 않았을 때
const canConfirm = () => isDraftVersion(currentVersion) || hasUnsavedChanges();

function openConfirmDialog() {
    if (!requireEditor() || document.querySelector('dialog[open]')) return;
    if (!canConfirm()) return showToast('이미 확정본입니다. 고친 뒤에 다시 확정할 수 있습니다.');
    askVersionName('확정', '지금 보이는 모습으로 확정본을 만듭니다. 시작한 버전은 그대로 있고, 저장한 기록은 이 확정본 아래에 묶입니다.', name => confirmAllChanges({ name }));
}

// 날짜와 시각을 채운 이름 창. 그대로 두면 run('')을, 고쳐 적으면 run(이름)을 부른다. run이 true를 돌려주면 닫는다
function askVersionName(action, note, run) {
    const stamp = formatStamp(new Date()), dialog = document.createElement('dialog');
    dialog.id = 'versionRenameDialog';
    dialog.innerHTML = `
        <form>
            <h2>${action}</h2>
            <label>이름<input type="text" name="name" required maxlength="80" autocomplete="off"></label>
            <p>${note}</p>
            <div class="edit-lock-error" role="alert"></div>
            <div class="edit-lock-actions">
                <button type="button" class="btn btn-secondary">취소</button>
                <button type="submit" class="btn btn-primary">${action}</button>
            </div>
        </form>`;
    const form = dialog.querySelector('form'), input = form.elements.name, error = dialog.querySelector('.edit-lock-error');
    input.value = stamp;
    dialog.querySelector('[type=button]').onclick = () => dialog.close();
    dialog.addEventListener('close', () => dialog.remove());
    form.addEventListener('submit', async event => {
        event.preventDefault();
        const name = input.value.trim() === stamp ? '' : cleanVersionName(input.value), submit = form.querySelector('[type=submit]');
        error.textContent = input.value.trim() ? name && getVersionNameError(name) : '이름을 적어 주세요.';
        if (error.textContent) return;
        submit.disabled = true;
        try {
            if (name && (versions[name] || (await loadServerVersionList()).includes(name))) error.textContent = '같은 이름이 이미 있습니다. 다른 이름을 적어 주세요.';
            else if (await run(name)) dialog.close();
        } catch (problem) {
            error.textContent = `저장하지 못했습니다. ${problem.message}`;
        } finally {
            submit.disabled = false;
        }
    });
    document.body.appendChild(dialog);
    dialog.showModal();
    input.select();
}

// 이름이 없는 수정중 기록에 이름을 붙이면 안이 된다
function openVersionRename(name) {
    if (!requireEditor() || !versions[name]) return;
    const final = !isDraftVersion(name), naming = getReadableName(name) !== name;
    const dialog = document.createElement('dialog');
    dialog.id = 'versionRenameDialog';
    dialog.innerHTML = `
        <form>
            <h2>${naming ? '이름 붙이기' : '버전 이름과 설명'}</h2>
            ${naming ? `<p>${final ? '확정본의 이름을 적어 주세요.' : '이름을 붙이면 안으로 표시되어 나중에 찾기 쉽습니다.'}</p>` : ''}
            <label>이름<input type="text" name="name" required maxlength="80" placeholder="예: ${final ? '2027 최종' : '3월 교수회의안'}"></label>
            <label>설명 (선택)<textarea name="description" rows="3" placeholder="예: 2025-2학기 교과과정위원회 검토안"></textarea></label>
            <div class="edit-lock-error" role="alert"></div>
            <div class="edit-lock-actions">
                <button type="button" class="btn btn-secondary">취소</button>
                <button type="submit" class="btn btn-primary">${naming ? '붙이기' : '바꾸기'}</button>
            </div>
        </form>`;
    const form = dialog.querySelector('form');
    form.elements.name.value = naming ? '' : name;
    form.elements.description.value = versions[name].metadata?.description || '';
    dialog.querySelector('[type=button]').onclick = () => dialog.close();
    dialog.addEventListener('close', () => dialog.remove());
    form.addEventListener('submit', async event => {
        event.preventDefault();
        const submit = form.querySelector('[type=submit]');
        submit.disabled = true;
        try {
            if (await renameVersion(name, cleanVersionName(form.elements.name.value), form.elements.description.value.trim())) {
                dialog.close();
                showToast(naming ? '이름을 붙였습니다.' : '버전 이름과 설명을 바꿨습니다.');
            }
        } catch (error) {
            dialog.querySelector('.edit-lock-error').textContent = error.message;
        } finally {
            submit.disabled = false;
        }
    });
    document.body.appendChild(dialog);
    dialog.showModal();
    form.elements.name.select();
}

// 버전 드래그 앤 드롭 설정
function setupVersionDragAndDrop() {
    const versionList = document.getElementById('versionList');
    if (!versionList) return;
    
    let draggedItem = null;
    
    const versionItems = versionList.querySelectorAll('.version-item:not(.archived)');
    
    versionItems.forEach(item => {
        item.draggable = isEditor && !item.classList.contains('working');
        item.addEventListener('dragstart', function(e) {
            draggedItem = this;
            this.style.opacity = '0.5';
            e.dataTransfer.effectAllowed = 'move';
        });
        
        item.addEventListener('dragend', function(e) {
            this.style.opacity = '';
            draggedItem = null;
        });
        
        item.addEventListener('dragover', function(e) {
            if (e.preventDefault) {
                e.preventDefault();
            }
            e.dataTransfer.dropEffect = 'move';
            
            const afterElement = getDragAfterElement(versionList, e.clientY);
            if (!draggedItem) return;
            if (afterElement == null) {
                versionList.insertBefore(draggedItem, versionList.querySelector('.version-archive'));
            } else {
                versionList.insertBefore(draggedItem, afterElement);
            }
        });
        
        item.addEventListener('drop', function(e) {
            if (e.stopPropagation) {
                e.stopPropagation();
            }
            
            // 새로운 순서 저장
            saveVersionOrder();
            // 순서가 바뀌면 묶음도 달라진다. 끌기가 끝난 뒤 다시 그린다
            setTimeout(() => { renderVersionList(); updateVersionNavigationButtons(); }, 0);
            
            return false;
        });
    });
}

// 드래그 위치 계산 헬퍼 함수
function getDragAfterElement(container, y) {
    const draggableElements = [...container.querySelectorAll('.version-item:not(.archived), .draft-group')];
    
    return draggableElements.reduce((closest, child) => {
        const box = child.getBoundingClientRect();
        const offset = y - box.top - box.height / 2;
        
        if (offset < 0 && offset > closest.offset) {
            return { offset: offset, element: child };
        } else {
            return closest;
        }
    }, { offset: Number.NEGATIVE_INFINITY }).element;
}

// 버전 순서 저장
async function saveVersionOrder() {
    if (!requireEditor()) return;
    const versionList = document.getElementById('versionList');
    if (!versionList) return;
    
    const versionItems = versionList.querySelectorAll('.version-item');
    const order = Array.from(versionItems).flatMap(item => item.dataset.records ? JSON.parse(item.dataset.records) : item.dataset.versionName);
    
    // 메모리에 저장
    window.versionOrder = order;
    
    try {
        await saveDataToFirebase('versionOrder', order);
        showToast('버전 순서가 저장되었습니다.');
    } catch (error) {
        showToast(`버전 순서를 저장하지 못했습니다.\n${error.message}`);
    }
}

// 버전 관리 모달 닫기
function closeVersionManager() {
    const modal = document.getElementById('versionManagerModal');
    if (modal) {
        modal.style.display = 'none';
    }
}
