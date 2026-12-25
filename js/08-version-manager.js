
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

// ◀ ▶로 넘길 때는 보관한 버전을 건너뛴다 (지금 열어 둔 버전은 남긴다)
function getVisibleVersionOrder() {
    return getVersionOrder().filter(name => !isArchived(name) || name === currentVersion);
}

// 버전 목록은 최신 버전이 앞에 있다. 이전(◀) = 더 오래된 쪽, 다음(▶) = 더 최근 쪽
function moveVersion(step, edgeMessage) {
    const groups = getVersionGroups(); // 수정중 묶음은 가장 최근 기록을 연다
    const target = groups[groups.findIndex(group => group.names.includes(currentVersion)) + step]?.names[0];
    if (!target) {
        showToast(edgeMessage);
        return;
    }
    restoreVersion(target);
}

function previousVersion() {
    moveVersion(1, '가장 오래된 버전입니다.');
}

function nextVersion() {
    moveVersion(-1, '가장 최근 버전입니다.');
}

// 버전 네비게이션 버튼 상태 업데이트
function updateVersionNavigationButtons() {
    const versionNames = getVersionGroups();
    const currentIndex = versionNames.findIndex(group => group.names.includes(currentVersion));
    renderDraftRecords();

    const prevBtn = document.querySelector('[onclick="previousVersion()"]');
    const nextBtn = document.querySelector('[onclick="nextVersion()"]');

    if (prevBtn) {
        prevBtn.disabled = currentIndex >= versionNames.length - 1;
    }

    if (nextBtn) {
        nextBtn.disabled = currentIndex <= 0;
    }
}

// 수정중인 버전인가. 딱지가 생기기 전의 버전은 저장 시각이 그대로 이름이면 수정중으로 본다
function isDraftVersion(name) {
    const status = versions[name]?.metadata?.status;
    return status ? status === 'draft' : /^\d{8}_\d{2}:\d{2}(:\d{2})?$/.test(name);
}

/* 버전 관리의 탭: 확정 | 수정중 포함. 줄은 모두 그려 두고 숨기기만 한다. 끌어서 바꾼 순서를 저장할 때 숨은 버전이 빠지지 않게 하기 위해서다 */
let showDraftVersions = false;

function createVersionTabs(names) {
    const groups = getVersionGroups(names), finals = groups.filter(group => !group.draft).length;
    const tabs = document.createElement('div');
    tabs.className = 'version-tabs';
    tabs.setAttribute('role', 'tablist');
    tabs.innerHTML = [[false, '확정', finals], [true, '수정중 포함', groups.length]].map(([drafts, label, count]) => `<button type="button" role="tab" data-drafts="${drafts}">${label} <span>${count}</span></button>`).join('');
    const apply = () => {
        document.getElementById('versionList').classList.toggle('hide-drafts', !showDraftVersions);
        tabs.querySelectorAll('button').forEach(b => b.setAttribute('aria-selected', String(b.dataset.drafts === String(showDraftVersions))));
    };
    tabs.onclick = event => {
        const button = event.target.closest('button');
        if (!button) return;
        showDraftVersions = button.dataset.drafts === 'true';
        apply();
    };
    apply();
    return tabs;
}

// 버전 한 줄
function createVersionItem(name) {
    const data = versions[name];
    const metadata = data.metadata || {};
    const isCurrent = name === currentVersion;
    const archived = isArchived(name);
    const saveDate = new Date(metadata.saveDate || metadata.timestamp || NaN);
    const dateString = isNaN(saveDate) ? '' : saveDate.toLocaleString('ko-KR', { year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hour12: false });
    const count = (data.coursesTab?.courses || data.courses || []).length;

    const item = document.createElement('div');
    item.className = `version-item${isCurrent ? ' current-version' : ''}${archived ? ' archived' : ''}`;
    item.dataset.versionName = name;
    item.classList.toggle('draft', isDraftVersion(name));
    item.innerHTML = `
        ${archived ? '' : '<div class="version-drag-handle editor-only" title="끌어서 순서 바꾸기">⋮⋮</div>'}
        <div class="version-item-info">
            <div class="version-item-name">${escapeHtml(name)}${VERSION_STATUS[metadata.status] && !name.includes(VERSION_STATUS[metadata.status]) ? ` <span class="version-status ${metadata.status}">${VERSION_STATUS[metadata.status]}</span>` : ''}${isCurrent ? ' <span class="badge bg-success">현재</span>' : ''}</div>
            ${metadata.description ? `<div class="version-item-description">${escapeHtml(metadata.description)}</div>` : ''}
            <div class="version-item-summary">교과목 ${count}개${dateString ? ` · ${dateString} 저장` : ''}${metadata.savedBy ? ` · ${escapeHtml(metadata.savedBy)}` : ''}${describeStart(name) ? ` · <span class="started-from">${escapeHtml(describeStart(name))}</span>` : ''}${getConfirmedAs(name) ? ` · <b class="confirmed-as">'${escapeHtml(getConfirmedAs(name))}'(으)로 확정됨</b>` : ''}</div>
        </div>
        <div class="version-item-actions">
            ${isCurrent ? '' : '<button class="btn btn-sm btn-primary" data-action="open">열기</button><button class="btn btn-sm" data-action="compare" title="지금 화면과 비교">비교</button>'}
            <button class="btn btn-sm" data-action="history" title="덮어쓰기 전 내용 보기">백업</button>
            <button class="btn btn-sm editor-only" data-action="rename">이름·설명</button>
            ${isCurrent && !archived ? '' : `<button class="btn btn-sm editor-only" data-action="archive">${archived ? '꺼내기' : '보관'}</button>`}
            <button class="btn btn-sm btn-secondary editor-only" data-action="delete" ${name === '기본' ? 'disabled' : ''}>삭제</button>
        </div>`;
    const actions = {
        open: () => restoreVersion(name),
        compare: () => openVersionCompare(name),
        history: () => openVersionHistory(name),
        rename: () => openVersionRename(name),
        archive: () => setVersionsArchived([name], !archived),
        delete: () => deleteVersion(name)
    };
    item.querySelectorAll('[data-action]').forEach(button => { button.onclick = actions[button.dataset.action]; });
    return item;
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
    
    versionList.appendChild(createVersionTabs(names.filter(name => !isArchived(name))));
    const tools = document.createElement('div');
    tools.className = 'version-tools';
    tools.innerHTML = '<button class="btn btn-sm" data-tool="compare">두 버전 비교</button>';
    tools.querySelector('[data-tool=compare]').onclick = () => openVersionCompare();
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
    versionList.appendChild(tools);
    
    getVersionGroups(names.filter(name => !isArchived(name))).forEach(group => versionList.append(...group.draft ? createDraftGroup(group.names) : [createVersionItem(group.names[0])]));
    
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
    }
    updateCurrentVersionDisplay();
    renderVersionList();
    updateVersionNavigationButtons();
    return true;
}

function openVersionRename(name) {
    if (!requireEditor()) return;
    const dialog = document.createElement('dialog');
    dialog.id = 'versionRenameDialog';
    dialog.innerHTML = `
        <form>
            <h2>버전 이름과 설명</h2>
            <label>이름<input type="text" name="name" required maxlength="80"></label>
            <label>설명 (선택)<textarea name="description" rows="3" placeholder="예: 2025-2학기 교과과정위원회 검토안"></textarea></label>
            <div class="edit-lock-error" role="alert"></div>
            <div class="edit-lock-actions">
                <button type="button" class="btn btn-secondary">취소</button>
                <button type="submit" class="btn btn-primary">바꾸기</button>
            </div>
        </form>`;
    const form = dialog.querySelector('form');
    form.elements.name.value = name;
    form.elements.description.value = versions[name].metadata?.description || '';
    dialog.querySelector('[type=button]').onclick = () => dialog.close();
    dialog.addEventListener('close', () => dialog.remove());
    form.addEventListener('submit', async event => {
        event.preventDefault();
        const submit = form.querySelector('[type=submit]');
        submit.disabled = true;
        try {
            if (await renameVersion(name, form.elements.name.value.trim(), form.elements.description.value.trim())) {
                dialog.close();
                showToast('버전 이름과 설명을 바꿨습니다.');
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
        item.draggable = isEditor;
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
    const order = Array.from(versionItems).map(item => item.dataset.versionName);
    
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
