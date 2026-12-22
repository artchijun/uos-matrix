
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
                        ${hasData ? `<button onclick="deleteVersionFromFirebase('${versionName}')" class="btn btn-sm btn-danger">완전 삭제</button>` : ''}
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
    if (!confirm(`'${versionName}' 버전을 Firebase에서 완전히 삭제하시겠습니까?\n이 작업은 되돌릴 수 없습니다.`)) {
        return;
    }
    
    try {
        const versionList = await loadServerVersionList();
        await updateFirebase({
            [`versions/${versionName}`]: null,
            versionList: versionList.filter(name => name !== versionName)
        });
        
        // 로컬 메모리에서도 제거
        if (versions[versionName]) {
            delete versions[versionName];
        }
        
        showToast(`'${versionName}' 버전이 완전히 삭제되었습니다.`);
        showFullVersionManager();
    } catch (error) {
        showToast(`버전 삭제에 실패했습니다.\n${error.message}`);
    }
}

// 버전 목록 동기화 (실제 데이터와 일치시키기)
async function syncVersionList() {
    if (!requireEditor()) return;
    if (!confirm('버전 목록을 실제 데이터와 동기화하시겠습니까?')) {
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

// 버전 목록은 최신 버전이 앞에 있다. 이전(◀) = 더 오래된 쪽, 다음(▶) = 더 최근 쪽
function moveVersion(step, edgeMessage) {
    const versionNames = getVersionOrder();
    const target = versionNames[versionNames.indexOf(currentVersion) + step];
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
    const versionNames = getVersionOrder();
    const currentIndex = versionNames.indexOf(currentVersion);

    const prevBtn = document.querySelector('[onclick="previousVersion()"]');
    const nextBtn = document.querySelector('[onclick="nextVersion()"]');

    if (prevBtn) {
        prevBtn.disabled = currentIndex >= versionNames.length - 1;
    }

    if (nextBtn) {
        nextBtn.disabled = currentIndex <= 0;
    }
}

// 버전 목록 렌더링
function renderVersionList() {
    const versionList = document.getElementById('versionList');
    if (!versionList) return;
    
    versionList.innerHTML = '';
    
    // 버전 순서가 저장되어 있으면 사용, 없으면 날짜순으로 정렬
    let versionEntries;
    const savedOrder = window.versionOrder;
    
    if (savedOrder) {
        const orderArray = Array.isArray(savedOrder) ? savedOrder : JSON.parse(savedOrder);
        
        // 저장된 순서에 없는 새 버전들을 먼저 수집 (최신순)
        const newVersions = [];
        Object.entries(versions).forEach(([name, data]) => {
            if (!orderArray.includes(name)) {
                const metadata = data.metadata || {};
                const timestamp = metadata.timestamp || new Date(metadata.saveDate || 0).getTime();
                newVersions.push({ name, data, timestamp });
            }
        });
        
        // 새 버전들을 날짜순으로 정렬 (최신이 위로)
        newVersions.sort((a, b) => b.timestamp - a.timestamp);
        
        // 기존 저장된 순서의 버전들
        const existingVersions = orderArray
            .filter(name => versions[name]) // 존재하는 버전만 필터링
            .map(name => {
                const data = versions[name];
                const metadata = data.metadata || {};
                const timestamp = metadata.timestamp || new Date(metadata.saveDate || 0).getTime();
                return { name, data, timestamp };
            });
        
        // 새 버전들을 맨 위에, 그 다음 기존 순서대로
        versionEntries = [...newVersions, ...existingVersions];
    } else {
        // 기본: 날짜순으로 정렬 (최신순)
        versionEntries = Object.entries(versions).map(([name, data]) => {
            const metadata = data.metadata || {};
            const timestamp = metadata.timestamp || new Date(metadata.saveDate || 0).getTime();
            return { name, data, timestamp };
        }).sort((a, b) => b.timestamp - a.timestamp);
    }
    
    if (versionEntries.length === 0) {
        versionList.innerHTML = '<p style="text-align: center; color: #6c757d; padding: 20px;">저장된 버전이 없습니다.</p>';
        return;
    }
    
    // 현재 버전 정보 표시
    const currentVersionInfo = document.createElement('div');
    currentVersionInfo.className = 'current-version-info';
    currentVersionInfo.innerHTML = `
        <div class="alert alert-info">
            <strong>현재 버전:</strong> ${currentVersion}
        </div>
    `;
    versionList.appendChild(currentVersionInfo);
    
    versionEntries.forEach(({ name, data }) => {
        const metadata = data.metadata || {};
        const saveDate = new Date(metadata.saveDate || metadata.timestamp);
        
        // 날짜/시간 포맷팅
        const dateString = saveDate.toLocaleString('ko-KR', {
            year: 'numeric',
            month: '2-digit',
            day: '2-digit',
            hour: '2-digit',
            minute: '2-digit',
            hour12: false
        });
        
        // 데이터 요약 정보 생성
        let courseCount = 0;
        let matrixDataCount = 0;
        let curriculumCellCount = 0;
        let commonValuesCount = 0;
        
        if (data.coursesTab && Array.isArray(data.coursesTab.courses)) {
            courseCount = data.coursesTab.courses.length;
        }
        
        if (data.matrixTab && data.matrixTab.matrixData) {
            matrixDataCount = Object.keys(data.matrixTab.matrixData).length;
        }
        
        if (data.curriculumTab && data.curriculumTab.curriculumCellTexts) {
            curriculumCellCount = Object.keys(data.curriculumTab.curriculumCellTexts).length;
        }
        
        if (data.commonValuesTab && data.commonValuesTab.commonValuesCellTexts) {
            commonValuesCount = Object.keys(data.commonValuesTab.commonValuesCellTexts).length;
        }
        
        const versionItem = document.createElement('div');
        versionItem.className = 'version-item';
        versionItem.draggable = true;
        versionItem.dataset.versionName = name;
        if (name === currentVersion) {
            versionItem.classList.add('current-version');
        }
        
        versionItem.innerHTML = `
            <div class="version-drag-handle" style="cursor: move; position: absolute; left: 0; top: 0; bottom: 0; width: 20px; display: flex; align-items: center; justify-content: center; color: #999;">
                <span style="font-size: 18px;">⋮⋮</span>
            </div>
            <div class="version-item-info" style="margin-left: 25px;">
                <div class="version-item-name">
                    ${name} <span style="color: #999; font-size: 0.75em; margin-left: 8px;">(${dateString})</span> ${name === currentVersion ? '<span class="badge bg-success">현재</span>' : ''}
                </div>
                ${metadata.description ? `<div class="version-item-description">${metadata.description}</div>` : ''}
                <div class="version-item-summary">
                    <small>
                        교과목 ${courseCount}개 | 
                        매트릭스 데이터 ${matrixDataCount}개 | 
                        이수모형 셀 ${curriculumCellCount}개 | 
                        공통가치 셀 ${commonValuesCount}개
                    </small>
                </div>
            </div>
            <div class="version-item-actions">
                <button class="btn btn-sm btn-primary" onclick="restoreVersion('${name}')" 
                    ${name === currentVersion ? 'disabled' : ''}>복원</button>
                <button class="btn btn-sm btn-secondary" onclick="deleteVersion('${name}')"
                    ${name === '기본' ? 'disabled' : ''}>삭제</button>
            </div>
        `;
        
        versionList.appendChild(versionItem);
    });
    
    // 드래그 앤 드롭 이벤트 핸들러 추가
    setupVersionDragAndDrop();
}

// 버전 드래그 앤 드롭 설정
function setupVersionDragAndDrop() {
    const versionList = document.getElementById('versionList');
    if (!versionList) return;
    
    let draggedItem = null;
    
    const versionItems = versionList.querySelectorAll('.version-item');
    
    versionItems.forEach(item => {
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
            if (afterElement == null) {
                versionList.appendChild(draggedItem);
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
            
            return false;
        });
    });
}

// 드래그 위치 계산 헬퍼 함수
function getDragAfterElement(container, y) {
    const draggableElements = [...container.querySelectorAll('.version-item:not(.dragging)')];
    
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
