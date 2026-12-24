// 공통가치대응 테이블 엑셀 내보내기 (실제 엑셀 파일로 내보내기, 표 구조 보존)



// 모든 버전 데이터를 파일로 내보내기 (다운로드)
function exportVersionsToFile() {
    // 현재 메모리의 모든 버전 데이터를 새로운 탭별 구조로 변환
    const exportData = {
        versions: {},
        currentVersion: currentVersion,
        exportDate: new Date().toISOString(),
        structure: "tab-based" // 새로운 구조임을 명시
    };
    
    // 각 버전을 새로운 탭별 구조로 변환
    Object.keys(versions).forEach(versionName => {
        const oldVersion = versions[versionName];
        const newVersion = {
            // 1. 교과목 관리 탭
            coursesTab: {
                courses: oldVersion.courses || oldVersion.coursesTab?.courses || [],
                initialCourses: oldVersion.initialCourses || oldVersion.coursesTab?.initialCourses || []
            },
            
            // 2. 수행평가 매트릭스 탭
            matrixTab: {
                matrixData: oldVersion.matrixData || oldVersion.matrixTab?.matrixData || {},
                matrixTitleText: oldVersion.matrixTitleText || oldVersion.matrixTab?.matrixTitleText || '',
                matrixExtraTableData: oldVersion.matrixExtraTableData || oldVersion.matrixTab?.matrixExtraTableData || {}
            },
            
            // 3. 이수모형 탭
            curriculumTab: {
                curriculumCellTexts: oldVersion.curriculumCellTexts || oldVersion.curriculumTab?.curriculumCellTexts || {},
                curriculumTitleText: oldVersion.curriculumTitleText || oldVersion.curriculumTab?.curriculumTitleText || ''
            },
            
            // 4. 공통가치대응 탭
            commonValuesTab: {
                commonValuesCellTexts: oldVersion.commonValuesCellTexts || oldVersion.commonValuesTab?.commonValuesCellTexts || {},
                commonValuesTitleText: oldVersion.commonValuesTitleText || oldVersion.commonValuesTab?.commonValuesTitleText || ''
            },
            
            // 공통 설정
            settings: {
                designSettings: oldVersion.designSettings || oldVersion.settings?.designSettings || {},
                changeHistory: oldVersion.changeHistory || oldVersion.settings?.changeHistory || []
            },
            
            // 메타데이터
            metadata: {
                description: oldVersion.description || oldVersion.metadata?.description || '',
                saveDate: oldVersion.saveDate || oldVersion.metadata?.saveDate || new Date().toISOString()
            }
        };
        
        exportData.versions[versionName] = newVersion;
    });
    
    const dataStr = JSON.stringify(exportData, null, 2);
    const blob = new Blob([dataStr], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'uosmatrix_version.json';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    
    showToast('모든 버전이 새로운 탭별 구조로 내보내졌습니다.');
}

// 버전 파일 불러오기 (Import) 기능 추가
function importVersionsFromFile() {
    if (!requireEditor()) return;
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = '.json';
    input.onchange = function(e) {
        const file = e.target.files[0];
        if (!file) return;
        
        const reader = new FileReader();
        reader.onload = async function(e) {
            let imported;
            try {
                const importData = JSON.parse(e.target.result);
                imported = importData.versions || importData;
            } catch (error) {
                tellUser('파일 형식이 올바르지 않습니다.');
                return;
            }
            try {
                const serverVersionList = await loadServerVersionList();
                const isVersion = v => v && typeof v === 'object' && (v.coursesTab || v.courses);
                const names = Object.keys(imported || {}).filter(name => isVersion(imported[name]) && !getVersionNameError(name));
                const newNames = names.filter(name => !serverVersionList.includes(name) && !versions[name]);
                if (newNames.length === 0) {
                    tellUser(names.length ? '파일의 버전이 모두 이미 있습니다. 바뀐 것은 없습니다.' : '파일에서 버전을 찾지 못했습니다.');
                    return;
                }
                const skipped = names.length - newNames.length;
                if (!await askUser(`새 버전 ${newNames.length}개를 추가합니다.${skipped ? `\n이름이 같은 ${skipped}개는 건너뜁니다.` : ''}\n계속하시겠습니까?`, { yes: '추가' })) return;
                const changes = { versionList: [...serverVersionList, ...newNames] };
                newNames.forEach(name => { changes[`versions/${name}`] = imported[name]; });
                await updateFirebase(changes);
                newNames.forEach(name => { versions[name] = imported[name]; });
                loadAllVersions();
                renderVersionList();
                updateVersionNavigationButtons();
                showToast(`버전 ${newNames.length}개를 추가했습니다.`);
            } catch (error) {
                tellUser(`버전을 추가하지 못했습니다.\n${error.message}`);
            }
        };
        reader.readAsText(file);
    };
    input.click();
}

// window에 함수 등록 (index.html에서 호출 가능)
window.exportVersionsToFile = exportVersionsToFile;
window.importVersionsFromFile = importVersionsFromFile;

// matrix-extra-table(하부 안내 표) 별도 데이터 구조
let matrixExtraTableData = {};

// matrix-extra-table 렌더링 함수 (셀 id 기준)
function renderMatrixExtraTable() {
    const table = document.querySelector('.matrix-extra-table');
    if (!table) return;
    
    const cells = table.querySelectorAll('td');
    
    // 항상 같은 순서로 id 부여
    cells.forEach((cell, idx) => {
        cell.id = 'matrix-extra-cell-' + idx;
        
        // 데이터가 있으면 표시, 빈 문자열도 <br>로 명확히 표시
        if (matrixExtraTableData && cell.id in matrixExtraTableData) {
            const cellData = matrixExtraTableData[cell.id];
            cell.innerHTML = cellData === '' ? '<br>' : cellData.replace(/\n/g, '<br>');
        } else {
            cell.innerHTML = '<br>';
        }
        
        // 편집 모드에 따라 이벤트 연결
        if (isEditModeMatrix) {
            cell.style.cursor = 'pointer';
            cell.onclick = function() {
                startMatrixExtraCellEdit(cell);
            };
        } else {
            cell.style.cursor = '';
            cell.onclick = null;
        }
    });
    
}

// 매트릭스 하부 안내 표 셀 편집 시작
function startMatrixExtraCellEdit(cell) {
    if (cell.querySelector('textarea')) return;
    
    // 셀 ID 확인
    if (!cell.id) {
        const idx = Array.from(cell.parentNode.children).indexOf(cell);
        cell.id = 'matrix-extra-cell-' + idx;
    }
    
    const original = cell.innerText;
    cell.innerHTML = '';
    
    // 데이터 확인 로깅
    
    // textarea 생성 (셀 전체 영역 사용)
    const textarea = document.createElement('textarea');
    // 저장된 데이터가 있으면 우선 사용, 없으면 현재 셀 내용 사용
    const savedData = matrixExtraTableData && matrixExtraTableData[cell.id];
    textarea.value = savedData !== undefined ? savedData : original;
    
    textarea.style.width = '100%';
    textarea.style.height = '100%';
    textarea.style.minHeight = '100%';
    textarea.style.fontSize = 'inherit';
    textarea.style.fontFamily = 'inherit';
    textarea.style.resize = 'none';
    textarea.style.padding = '4px';
    textarea.style.margin = '0';
    textarea.style.border = '1.5px solid #bdbdbd';
    textarea.style.borderRadius = '4px';
    textarea.style.background = '#fffbe7';
    textarea.style.position = 'absolute';
    textarea.style.top = '0';
    textarea.style.left = '0';
    textarea.style.right = '0';
    textarea.style.bottom = '0';
    
    // 자동 높이 조절
    function autosize(el) {
        el.style.height = 'auto';
        el.style.height = (el.scrollHeight) + 'px';
    }
    textarea.addEventListener('input', function() { autosize(textarea); });
    
    textarea.onblur = function() {
        saveMatrixExtraCellEdit(cell, textarea.value);
    };
    
    textarea.onkeydown = function(e) {
        if (e.key === 'Enter' && !e.shiftKey) {
            e.preventDefault();
            textarea.blur();
        } else if (e.key === 'Escape') {
            e.preventDefault();
            cell.innerHTML = original;
        }
    };
    
    cell.appendChild(textarea);
    setTimeout(function() { autosize(textarea); }, 0);
    textarea.focus();
    textarea.select();
}

// ============================================
// 임시 저장소 (버전 저장 전까지 임시 보관)
// ============================================
// 각 탭별 제목 변경사항과 데이터를 임시로 보관
// 버전 저장 시 실제 데이터로 이동됨
//
// 제목 관련 임시 저장 구조:
// - tempMatrixData._titleChanged, _oldTitle, _newTitle
// - tempCurriculumCellTexts._titleChanged, _oldTitle, _newTitle  
// - tempCommonValuesCellTexts._titleChanged, _oldTitle, _newTitle
// ============================================

let tempMatrixExtraTableData = {};
let tempCourses = [];
let tempCurriculumCellTexts = {};
let tempCommonValuesCellTexts = {};
let tempMatrixData = {};
let tempMatrixChangeHistory = []; // 임시 매트릭스 변경이력

// 임시 저장소 초기화 함수
function clearTempStorage() {
    tempMatrixExtraTableData = {};
    tempCourses = [];
    tempCurriculumCellTexts = {};
    tempCommonValuesCellTexts = {};
    tempMatrixData = {};
    tempMatrixChangeHistory = [];
    
    // 매트릭스 제목 변경사항도 초기화
    const titleElement = document.getElementById('matrixTitle');
    if (titleElement && titleElement.getAttribute('data-original-title')) {
        titleElement.textContent = titleElement.getAttribute('data-original-title');
        titleElement.removeAttribute('data-original-title');
    }
    
    // 공통가치대응 제목 변경사항도 초기화
    const commonValuesTitleElement = document.getElementById('commonValuesTitle');
    if (commonValuesTitleElement && commonValuesTitleElement.getAttribute('data-original-title')) {
        commonValuesTitleElement.textContent = commonValuesTitleElement.getAttribute('data-original-title');
        commonValuesTitleElement.removeAttribute('data-original-title');
    }
}

// 탭 전환 시 UI만 초기화 (임시 데이터는 유지)
function resetEditModeUIOnly() {
    // 수정모드 상태는 유지하되, UI만 비활성화
    
    // 각 탭의 수정모드 버튼 상태만 초기화
    const buttons = [
        { id: 'editModeToggleCourses', textId: 'editModeTextCourses' },
        { id: 'editModeToggle', textId: 'editModeText' },
        { id: 'editModeToggleCurriculum', textId: 'editModeTextCurriculum' },
        { id: 'editModeToggleCommonValues', textId: 'editModeTextCommonValues' }
    ];
    
    buttons.forEach(btn => {
        const button = document.getElementById(btn.id);
        const text = document.getElementById(btn.textId);
        if (button) {
            button.classList.remove('active');
        }
        if (text) {
            text.textContent = '표 수정 켜기';
        }
    });
    
    // 편집 UI만 비활성화 (임시 데이터는 그대로 유지)
    disableCellEditing();
    setMatrixTitleEditable(false);
    setCurriculumTitleEditable(false);
    setCommonValuesTitleEditable(false);
    toggleMatrixExtraTableEditMode();
    updateAllCourseBlocksDraggable();
    updateCommonValuesCourseBlocksDraggable();
    
    // 수정모드 플래그도 false로 설정
    isEditMode = false;
    isEditModeMatrix = false;
    isEditModeCurriculum = false;
    isEditModeCommonValues = false;
}

// 모든 탭의 수정모드 상태 초기화 (임시 데이터도 초기화)
function resetAllEditModes() {
    isEditMode = false;
    isEditModeMatrix = false;
    isEditModeCurriculum = false;
    isEditModeCommonValues = false;
    
    // 각 탭의 수정모드 버튼 상태 초기화
    const buttons = [
        { id: 'editModeToggleCourses', textId: 'editModeTextCourses' },
        { id: 'editModeToggle', textId: 'editModeText' },
        { id: 'editModeToggleCurriculum', textId: 'editModeTextCurriculum' },
        { id: 'editModeToggleCommonValues', textId: 'editModeTextCommonValues' }
    ];
    
    buttons.forEach(btn => {
        const button = document.getElementById(btn.id);
        const text = document.getElementById(btn.textId);
        if (button) {
            button.classList.remove('active');
        }
        if (text) {
            text.textContent = '표 수정 켜기';
        }
    });
    
    // 각 탭별 편집 기능 비활성화
    disableCellEditing();
    setMatrixTitleEditable(false);
    setCurriculumTitleEditable(false);
    setCommonValuesTitleEditable(false);
    toggleMatrixExtraTableEditMode();
    updateAllCourseBlocksDraggable();
    updateCommonValuesCourseBlocksDraggable();
}

// 매트릭스 하부 안내 표 셀 편집 저장 (임시 저장)
function saveMatrixExtraCellEdit(cell, value) {
    // 임시 저장소에 저장
    tempMatrixExtraTableData[cell.id] = value;
    
    // 실제 데이터에도 반영 (임시 데이터는 버전 저장 시 사용)
    matrixExtraTableData[cell.id] = value;
    
    // 현재 셀만 업데이트하고 다른 셀들은 그대로 유지
    cell.innerHTML = value.replace(/\n/g, '<br>');
    
    // 디버깅을 위한 로그
    
    showToast('변경사항이 임시 저장되었습니다. 저장 버튼을 눌러주세요.');
}

// matrix extra 표의 모든 셀 내용을 수집하는 함수
function collectMatrixExtraTableData() {
    const table = document.querySelector('.matrix-extra-table');
    if (!table) return {};
    const collectedData = {};
    const cells = table.querySelectorAll('td');
    
    
    // 항상 같은 순서로 id 부여
    cells.forEach((cell, idx) => {
        cell.id = 'matrix-extra-cell-' + idx;
        
        // 셀 내용 가져오기 (innerHTML을 사용하고 <br> 태그를 줄바꿈으로 변환)
        let cellContent = cell.innerHTML || '';
        
        // <br> 태그가 있으면 줄바꿈으로 변환
        cellContent = cellContent.replace(/<br\s*\/?>/gi, '\n');
        
        // HTML 태그 제거 (하지만 내용은 보존)
        cellContent = cellContent.replace(/<[^>]*>/g, '');
        
        // 모든 셀을 반드시 저장 (빈 셀도 빈 문자열로 저장)
        collectedData[cell.id] = cellContent;
        
        // 디버깅: 각 셀의 내용 확인
    });
    
    return collectedData;
}

// 디버깅용: 현재 이수모형 표의 모든 셀 데이터 확인
function debugCurriculumCells() {
    const data = collectCurriculumTableData();
    
    // 빈 셀과 내용이 있는 셀 분류
    const emptyCells = [];
    const filledCells = [];
    
    Object.entries(data).forEach(([cellId, content]) => {
        if (!content || content.trim() === '') {
            emptyCells.push(cellId);
        } else {
            filledCells.push({ cellId, content });
        }
    });
    
    
    if (filledCells.length > 0) {
        filledCells.forEach(({ cellId, content }) => {
        });
    }
    
    if (emptyCells.length > 0 && emptyCells.length <= 20) {
        emptyCells.forEach(cellId => {
        });
    } else if (emptyCells.length > 20) {
    }
    
    // 저장된 curriculumCellTexts와 비교
    
    const savedEmptyCells = [];
    const savedFilledCells = [];
    
    Object.entries(curriculumCellTexts).forEach(([cellId, content]) => {
        if (!content || content.trim() === '') {
            savedEmptyCells.push(cellId);
        } else {
            savedFilledCells.push({ cellId, content });
        }
    });
    
    
    if (savedFilledCells.length > 0) {
        savedFilledCells.forEach(({ cellId, content }) => {
        });
    }
    
    return data;
}

// 글로벌 함수로 등록 (콘솔에서 사용 가능)
window.debugCurriculumCells = debugCurriculumCells;

// 디버깅용: 현재 매트릭스 데이터 상태 확인
function debugMatrixData() {
    
    if (tempMatrixData._titleChanged) {
        // 매트릭스 제목이 변경됨
    }
    
    return {
        matrixData: matrixData,
        tempMatrixData: tempMatrixData
    };
}

// 글로벌 함수로 등록 (콘솔에서 사용 가능)
window.debugMatrixData = debugMatrixData;

// 이수모형 탭의 현재 셀 데이터를 수집하는 함수
function collectCurriculumTableData() {
    const table = document.querySelector('.curriculum-table');
    if (!table) {
        return {};
    }
    const collectedData = {};
    
    // 모든 td 셀을 선택 (id가 있는 것만)
    const cells = table.querySelectorAll('td[id]');
    
    
    cells.forEach((cell) => {
        if (cell.id) {
            // 셀 내용 가져오기 (innerHTML을 사용하고 <br> 태그를 줄바꿈으로 변환)
            let cellContent = cell.innerHTML || '';
            
            // 교과목 블록이 있는 경우는 블록 제외하고 텍스트만 추출
            const courseBlocks = cell.querySelectorAll('.course-block');
            if (courseBlocks.length > 0) {
                // 교과목 블록이 있는 셀에서 블록을 제외한 텍스트 추출
                const tempDiv = document.createElement('div');
                tempDiv.innerHTML = cellContent;
                
                // 교과목 블록들 제거
                tempDiv.querySelectorAll('.course-block').forEach(block => block.remove());
                
                // 남은 텍스트 내용 추출
                cellContent = tempDiv.innerHTML || '';
                cellContent = cellContent.replace(/<br\s*\/?>/gi, '\n');
                cellContent = cellContent.replace(/<[^>]*>/g, '');
                cellContent = cellContent.trim();
            } else {
                // 일반 텍스트 셀
                // <br> 태그가 있으면 줄바꿈으로 변환
                cellContent = cellContent.replace(/<br\s*\/?>/gi, '\n');
                
                // HTML 태그 제거 (하지만 내용은 보존)
                cellContent = cellContent.replace(/<[^>]*>/g, '');
                cellContent = cellContent.trim();
            }
            
            // 모든 셀을 반드시 저장 (빈 셀도 빈 문자열로 저장)
            collectedData[cell.id] = cellContent;
            
            // 디버깅: 각 셀의 내용 확인
            if (cellContent) {
            }
        }
    });
    
    return collectedData;
}

// 디버깅용: 현재 공통가치대응 표의 모든 셀 데이터 확인
function debugCommonValuesCells() {
    const data = collectCommonValuesTableData();
    
    // 빈 셀과 내용이 있는 셀 분류
    const emptyCells = [];
    const filledCells = [];
    
    Object.entries(data).forEach(([cellId, content]) => {
        if (!content || content.trim() === '') {
            emptyCells.push(cellId);
        } else {
            filledCells.push({ cellId, content });
        }
    });
    
    
    if (filledCells.length > 0) {
        filledCells.forEach(({ cellId, content }) => {
        });
    }
    
    if (emptyCells.length > 0 && emptyCells.length <= 20) {
        emptyCells.forEach(cellId => {
        });
    } else if (emptyCells.length > 20) {
    }
    
    return data;
}
// 글로벌 함수로 등록 (콘솔에서 사용 가능)
window.debugCommonValuesCells = debugCommonValuesCells;

// 🔧 스플라인 클릭 디버깅 활성화/비활성화




// 공통가치대응 탭의 현재 셀 데이터를 수집하는 함수
function collectCommonValuesTableData() {
    const table = document.querySelector('#commonValuesTable');
    if (!table) {
        return {};
    }
    const collectedData = {};
    
    // 수정모드에서 텍스트 입력이 가능한 셀만 수집
    // 공통가치대응I, II, III 셀들만 수집 (value1, value2, value3)
    const subjectTypes = [
        '설계', '디지털', '역사', '이론', '도시', '사회', '기술', '실무', '비교과'
    ];
    
    
    subjectTypes.forEach(subjectType => {
        // 공통가치대응I, II, III 셀들만 수집
        const value1Cell = document.getElementById(`commonValues-cell-${subjectType}-value1`);
        const value2Cell = document.getElementById(`commonValues-cell-${subjectType}-value2`);
        const value3Cell = document.getElementById(`commonValues-cell-${subjectType}-value3`);
        
        // 2차원 구조로 데이터 수집
        if (!collectedData[subjectType]) {
            collectedData[subjectType] = {};
        }
        
        // value1 셀 수집
        if (value1Cell) {
            const blockWrap = value1Cell.querySelector('.block-wrap');
            let cellContent = '';
            
            if (blockWrap) {
                cellContent = blockWrap.innerHTML || '';
                cellContent = cellContent.replace(/<br\s*\/?>/gi, '\n');
                cellContent = cellContent.replace(/<[^>]*>/g, '');
                cellContent = cellContent.trim();
            } else {
                cellContent = value1Cell.innerHTML || '';
                cellContent = cellContent.replace(/<br\s*\/?>/gi, '\n');
                cellContent = cellContent.replace(/<[^>]*>/g, '');
                cellContent = cellContent.trim();
            }
            
            collectedData[subjectType].value1 = cellContent;
        }
        
        // value2 셀 수집
        if (value2Cell) {
            const blockWrap = value2Cell.querySelector('.block-wrap');
            let cellContent = '';
            
            if (blockWrap) {
                cellContent = blockWrap.innerHTML || '';
                cellContent = cellContent.replace(/<br\s*\/?>/gi, '\n');
                cellContent = cellContent.replace(/<[^>]*>/g, '');
                cellContent = cellContent.trim();
            } else {
                cellContent = value2Cell.innerHTML || '';
                cellContent = cellContent.replace(/<br\s*\/?>/gi, '\n');
                cellContent = cellContent.replace(/<[^>]*>/g, '');
                cellContent = cellContent.trim();
            }
            
            collectedData[subjectType].value2 = cellContent;
        }
        
        // value3 셀 수집
        if (value3Cell) {
            const blockWrap = value3Cell.querySelector('.block-wrap');
            let cellContent = '';
            
            if (blockWrap) {
                cellContent = blockWrap.innerHTML || '';
                cellContent = cellContent.replace(/<br\s*\/?>/gi, '\n');
                cellContent = cellContent.replace(/<[^>]*>/g, '');
                cellContent = cellContent.trim();
            } else {
                cellContent = value3Cell.innerHTML || '';
                cellContent = cellContent.replace(/<br\s*\/?>/gi, '\n');
                cellContent = cellContent.replace(/<[^>]*>/g, '');
                cellContent = cellContent.trim();
            }
            
            collectedData[subjectType].value3 = cellContent;
        }
    });
    
    // 미분류 테이블의 편집 가능한 셀들도 수집 (필요한 경우)
    const unclassifiedTable = document.querySelector('#unclassifiedTable');
    if (unclassifiedTable) {
        const unclassifiedCells = unclassifiedTable.querySelectorAll('td');
        
        // 미분류 테이블에서도 편집 가능한 셀만 수집 (필요시)
        // 현재는 미분류 테이블에는 편집 가능한 텍스트 셀이 없으므로 제외
    }
    
    // 빈 셀과 내용이 있는 셀 분류
    const emptyCells = [];
    const filledCells = [];
    
    Object.entries(collectedData).forEach(([subjectType, values]) => {
        Object.entries(values).forEach(([valueKey, content]) => {
            if (!content || content.trim() === '') {
                emptyCells.push(`${subjectType}.${valueKey}`);
            } else {
                filledCells.push({ cellId: `${subjectType}.${valueKey}`, content });
            }
        });
    });
    
    
    return collectedData;
}

// 공통가치대응 제목 편집 가능하게 설정
function setCommonValuesTitleEditable(editable) {
    setTitleEditable('commonValuesTitle', editable, handleCommonValuesTitleInput, tempCommonValuesCellTexts, {}, '공통가치대응');
}

// 공통가치대응 제목 입력 처리
function handleCommonValuesTitleInput() {
    handleTitleInput('commonValuesTitle', tempCommonValuesCellTexts, '공통가치대응');
}
// 버전 저장/복원에 matrixExtraTableData 포함
// saveVersionData, saveCurrentVersion, restoreVersion 등에서 matrixExtraTableData를 함께 저장/복원
// ... existing code ...

// 매트릭스 하부 안내 표 편집 모드 토글
function toggleMatrixExtraTableEditMode() {
    const table = document.querySelector('.matrix-extra-table');
    if (!table) return;
    
    const cells = table.querySelectorAll('td');
    cells.forEach((cell, idx) => {
        // 셀에 고유 id 부여 (없으면)
        if (!cell.id) cell.id = 'matrix-extra-cell-' + idx;
        
        if (isEditModeMatrix) {
            // 편집 모드: 클릭 이벤트 연결
            cell.style.cursor = 'pointer';
            cell.onclick = function() {
                startMatrixExtraCellEdit(cell);
            };
        } else {
            // 일반 모드: 클릭 이벤트 제거
            cell.style.cursor = '';
            cell.onclick = null;
        }
    });
}

// 테스트용: 교과목 이름 변경 함수
function testChangeCourseName() {
    if (courses.length > 0) {
        const firstCourse = courses[0];
        const oldName = firstCourse.courseName;
        firstCourse.courseName = oldName + '_수정됨';
        
        // 변경 이력 추가
        addChangeHistory('수정', oldName, [{field: 'courseName', before: oldName, after: firstCourse.courseName}]);
        
        // UI 업데이트
        renderCourses();
        renderCurriculumTable();
        renderChangeHistoryPanel();
        
    }
}
window.testChangeCourseName = testChangeCourseName;

// 색상 범례 생성 함수들
function generateColorLegend() {
    // 과목분류별 색상 정의
    const subjectTypeColors = {
        '설계': '#e8e8e8',
        '디지털': '#f5f2e5', 
        '역사': '#ffece1',
        '이론': '#e0f2f1',
        '도시': '#fce4ec',
        '사회': '#e8eaf6',
        '기술': '#fff3e0',
        '실무': '#e8f5e8',
        '비교과': '#f1f8e9'
    };
    
    // 구분별 색상 정의
    const categoryColors = {
        '교양': '#e9ecef',
        '건축적사고': '#e3f2fd',
        '설계': '#ffebee',
        '기술': '#fff3e0',
        '실무': '#e8f5e8',
        '기타': '#f3e5f5'
    };
    
    return { subjectTypeColors, categoryColors };
}

function updateColorLegendCurriculum() {
    const legendContainer = document.getElementById('colorLegendCurriculum');
    if (!legendContainer) return;
    
    const { subjectTypeColors, categoryColors } = generateColorLegend();
    const colors = colorModeBySubjectTypeCurriculum ? subjectTypeColors : categoryColors;
    
    legendContainer.innerHTML = '';
    legendContainer.className = 'color-legend';
    
    Object.entries(colors).forEach(([key, color]) => {
        const legendItem = document.createElement('div');
        legendItem.className = 'color-legend-item';
        legendItem.dataset.key = key;
        legendItem.tabIndex = 0;
        legendItem.setAttribute('role', 'button');
        
        const colorBox = document.createElement('div');
        colorBox.className = 'color-legend-box';
        colorBox.style.background = color;
        
        const label = document.createElement('span');
        label.className = 'color-legend-label';
        label.textContent = key;
        
        legendItem.appendChild(colorBox);
        legendItem.appendChild(label);
        legendContainer.appendChild(legendItem);
    });
    applyLegendFocus();
}

function updateColorLegendCommonValues() {
    const legendContainer = document.getElementById('colorLegendCommonValues');
    if (!legendContainer) return;
    
    const { subjectTypeColors, categoryColors } = generateColorLegend();
    const colors = colorModeBySubjectType ? subjectTypeColors : categoryColors;
    
    legendContainer.innerHTML = '';
    legendContainer.className = 'color-legend';
    
    Object.entries(colors).forEach(([key, color]) => {
        const legendItem = document.createElement('div');
        legendItem.className = 'color-legend-item';
        legendItem.dataset.key = key;
        legendItem.tabIndex = 0;
        legendItem.setAttribute('role', 'button');
        
        const colorBox = document.createElement('div');
        colorBox.className = 'color-legend-box';
        colorBox.style.background = color;
        
        const label = document.createElement('span');
        label.className = 'color-legend-label';
        label.textContent = key;
        
        legendItem.appendChild(colorBox);
        legendItem.appendChild(label);
        legendContainer.appendChild(legendItem);
    });
    applyLegendFocus();
}

// 중복 함수 제거 - 위에 이미 정의됨

// 체크박스 드롭다운 토글 함수
function toggleFilterDropdown(event, dropdownId) {
    event.stopPropagation();
    const dropdown = document.getElementById(dropdownId);
    const isOpen = dropdown.classList.contains('show');
    
    // 모든 드롭다운 닫기
    document.querySelectorAll('.filter-dropdown-content').forEach(d => d.classList.remove('show'));
    
    // 클릭한 드롭다운만 토글
    if (!isOpen) {
        dropdown.classList.add('show');
    }
}

// 학년 필터 업데이트 함수
function updateYearFilter() {
    const selectedYears = [];
    document.querySelectorAll('input[name="yearFilter"]:checked').forEach(cb => {
        selectedYears.push(cb.value + '학년');
    });
    
    const yearFilterText = document.getElementById('yearFilterText');
    if (selectedYears.length === 0) {
        yearFilterText.textContent = '전체';
    } else if (selectedYears.length === 1) {
        yearFilterText.textContent = selectedYears[0];
    } else {
        yearFilterText.textContent = `${selectedYears[0]} 외 ${selectedYears.length - 1}개`;
    }
    
    filterCourses();
}

// 학기 필터 업데이트 함수
function updateSemesterFilter() {
    const selectedSemesters = [];
    document.querySelectorAll('input[name="semesterFilter"]:checked').forEach(cb => {
        const value = cb.value === '계절' ? '계절학기' : cb.value + '학기';
        selectedSemesters.push(value);
    });
    
    const semesterFilterText = document.getElementById('semesterFilterText');
    if (selectedSemesters.length === 0) {
        semesterFilterText.textContent = '전체';
    } else if (selectedSemesters.length === 1) {
        semesterFilterText.textContent = selectedSemesters[0];
    } else {
        semesterFilterText.textContent = `${selectedSemesters[0]} 외 ${selectedSemesters.length - 1}개`;
    }
    
    filterCourses();
}

// 구분 필터 업데이트 함수
function updateCategoryFilter() {
    const selectedCategories = [];
    document.querySelectorAll('input[name="categoryFilter"]:checked').forEach(cb => {
        selectedCategories.push(cb.value);
    });
    
    const categoryFilterText = document.getElementById('categoryFilterText');
    if (selectedCategories.length === 0) {
        categoryFilterText.textContent = '전체';
    } else if (selectedCategories.length === 1) {
        categoryFilterText.textContent = selectedCategories[0];
    } else {
        categoryFilterText.textContent = `${selectedCategories[0]} 외 ${selectedCategories.length - 1}개`;
    }
    
    filterCourses();
}

// 과목분류 필터 업데이트 함수
function updateSubjectTypeFilter() {
    const selectedSubjectTypes = [];
    document.querySelectorAll('input[name="subjectTypeFilter"]:checked').forEach(cb => {
        selectedSubjectTypes.push(cb.value);
    });
    
    const subjectTypeFilterText = document.getElementById('subjectTypeFilterText');
    if (selectedSubjectTypes.length === 0) {
        subjectTypeFilterText.textContent = '전체';
    } else if (selectedSubjectTypes.length === 1) {
        subjectTypeFilterText.textContent = selectedSubjectTypes[0];
    } else {
        subjectTypeFilterText.textContent = `${selectedSubjectTypes[0]} 외 ${selectedSubjectTypes.length - 1}개`;
    }
    
    filterCourses();
}

// 드롭다운 외부 클릭 시 닫기
document.addEventListener('click', function(event) {
    if (!event.target.closest('.checkbox-filter-dropdown')) {
        document.querySelectorAll('.filter-dropdown-content').forEach(dropdown => {
            dropdown.classList.remove('show');
        });
    }
});

// 파일 끝에서 init 함수를 전역으로 노출
window.init = init;
