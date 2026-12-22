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
                alert('파일 형식이 올바르지 않습니다.');
                return;
            }
            try {
                const serverVersionList = await loadServerVersionList();
                const isVersion = v => v && typeof v === 'object' && (v.coursesTab || v.courses);
                const names = Object.keys(imported || {}).filter(name => isVersion(imported[name]) && !getVersionNameError(name));
                const newNames = names.filter(name => !serverVersionList.includes(name) && !versions[name]);
                if (newNames.length === 0) {
                    alert(names.length ? '파일의 버전이 모두 이미 있습니다. 바뀐 것은 없습니다.' : '파일에서 버전을 찾지 못했습니다.');
                    return;
                }
                const skipped = names.length - newNames.length;
                if (!confirm(`새 버전 ${newNames.length}개를 추가합니다.${skipped ? `\n이름이 같은 ${skipped}개는 건너뜁니다.` : ''}\n계속하시겠습니까?`)) return;
                const changes = { versionList: [...serverVersionList, ...newNames] };
                newNames.forEach(name => { changes[`versions/${name}`] = imported[name]; });
                await updateFirebase(changes);
                newNames.forEach(name => { versions[name] = imported[name]; });
                loadAllVersions();
                renderVersionList();
                updateVersionNavigationButtons();
                showToast(`버전 ${newNames.length}개를 추가했습니다.`);
            } catch (error) {
                alert(`버전을 추가하지 못했습니다.\n${error.message}`);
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
window.enableSplineClickDebug = function() {
    window.DEBUG_SPLINE_CLICKS = true;
    console.log('스플라인 클릭 디버깅이 활성화되었습니다. 스플라인을 클릭해보세요.');
};

window.disableSplineClickDebug = function() {
    window.DEBUG_SPLINE_CLICKS = false;
    console.log('스플라인 클릭 디버깅이 비활성화되었습니다.');
};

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

// ========================================
// 공통가치대응 Value 컬럼 그래프 하이라이트 시스템
// ========================================

// 선택된 value 그룹 상태 관리
let selectedValueGroup = null;
let originalValueGroupStyles = new Map();

// Value 컬럼 그래프 하이라이트 이벤트 시스템
function setupValueColumnEvents() {
    
    // 공통가치대응 테이블이 있는지 확인
    const table = document.getElementById('commonValuesTable');
    if (!table) {
        return;
    }
    
    // 모든 헤더 요소 확인 및 이벤트 추가
    const allHeaders = table.querySelectorAll('thead th');
    
    // Value 헤더 매핑
    const valueHeaderMap = {
        '환경의 지속가능성': { valueKey: 'value1', color: '#1976d2' },
        '미래기술의 활용': { valueKey: 'value2', color: '#d81b60' },
        '창의적 문제해결': { valueKey: 'value3', color: '#388e3c' }
    };
    
    allHeaders.forEach((header, index) => {
        const text = header.textContent.trim();
        
        // value 헤더인지 확인
        for (const [keyword, config] of Object.entries(valueHeaderMap)) {
            if (text.includes(keyword)) {
                
                // 이미 이벤트가 추가된 경우 스킵
                if (header.hasAttribute('data-value-events-added')) {
                    continue;
                }
                header.setAttribute('data-value-events-added', 'true');
                header.setAttribute('data-value-key', config.valueKey);
                
                // 헤더 기본 스타일은 CSS에서 관리
                
                // 호버 이벤트
                header.addEventListener('mouseenter', function() {
                    highlightValueGroupInGraph(config.valueKey, true); // 호버 효과
                    
                    // 스플라인 호버 상태 설정
                    window.hoveredBlob = config.valueKey;
                    
                    // 헤더 시각적 효과는 CSS에서 관리
                    header.style.cursor = 'pointer';
                });
                
                header.addEventListener('mouseleave', function() {
                    if (selectedValueGroup !== config.valueKey) {
                        unhighlightValueGroupInGraph();
                    }
                    
                    // 스플라인 호버 상태 해제
                    window.hoveredBlob = null;
                    
                    // 헤더 시각적 효과는 CSS에서 관리
                });
                
                // 클릭 이벤트
                header.addEventListener('click', function() {
                    
                    if (selectedValueGroup === config.valueKey) {
                        // 선택 해제
                        selectedValueGroup = null;
                        window.selectedCommonValuesBlob = null; // 스플라인 선택도 해제
                        unhighlightValueGroupInGraph();
                        updateHeaderSelectionState();
                        // 그래프 하이라이트도 업데이트
                        if (typeof window.updateNodeHighlight === 'function') {
                            window.updateNodeHighlight();
                        }
                        if (window.network) {
                            window.network.redraw();
                        }
                        showToast(`${keyword} 그룹 선택이 해제되었습니다.`);
                    } else {
                        // 새로운 그룹 선택
                        selectedValueGroup = config.valueKey;
                        window.selectedCommonValuesBlob = config.valueKey; // 스플라인 선택도 동기화
                        highlightValueGroupInGraph(config.valueKey, false);
                        updateHeaderSelectionState();
                        // 그래프 하이라이트도 업데이트
                        if (typeof window.updateNodeHighlight === 'function') {
                            window.updateNodeHighlight();
                        }
                        if (window.network) {
                            window.network.redraw();
                        }
                        showToast(`${keyword} 그룹이 선택되었습니다.`);
                    }
                });
                
                break; // 첫 번째 매칭만 처리
            }
        }
    });
    
    // Value 셀들 이벤트 추가
    const valueCells = table.querySelectorAll('.col-value1, .col-value2, .col-value3');
    
    valueCells.forEach((cell, index) => {
        // 이미 이벤트가 추가된 경우 스킵
        if (cell.hasAttribute('data-value-events-added')) return;
        cell.setAttribute('data-value-events-added', 'true');
        
        const valueKey = cell.classList.contains('col-value1') ? 'value1' : 
                        cell.classList.contains('col-value2') ? 'value2' : 'value3';
        
        
        // 호버 이벤트
        cell.addEventListener('mouseenter', function() {
            if (selectedValueGroup !== valueKey) {
                highlightValueGroupInGraph(valueKey, true); // 호버 효과
            }
            
            // 셀 시각적 효과
            cell.style.backgroundColor = 'rgba(100, 255, 218, 0.1)';
            cell.style.transition = 'background-color 0.2s ease, transform 0.2s ease';
            cell.style.transform = 'scale(1.01)';
        });
        
        cell.addEventListener('mouseleave', function() {
            if (selectedValueGroup !== valueKey) {
                unhighlightValueGroupInGraph();
            }
            
            // 셀 시각적 효과 복원
            if (selectedValueGroup !== valueKey) {
                cell.style.backgroundColor = '';
                cell.style.transform = 'scale(1)';
            }
        });
    });
    
}

// 그래프에서 value 그룹 하이라이트 (호버용)
function highlightValueGroupInGraph(valueKey, isTemporary = false) {
    
    if (!window.network) {
        return;
    }
    
    try {
        // 호버 상태를 별도로 저장
        window.hoveredCommonValuesBlob = valueKey;
        
        // 기존 선택된 스플라인이 있으면 우선 유지하되, 호버 효과를 위해 임시로 변경
        const originalSelectedBlob = window.selectedCommonValuesBlob;
        window.selectedCommonValuesBlob = valueKey;
        
        // updateNodeHighlight 함수 호출하여 동일한 효과 적용
        if (typeof window.updateNodeHighlight === 'function') {
            window.updateNodeHighlight();
        } else {
        }
        
        // 그래프 즉시 다시 그리기
        if (window.network) {
            window.network.redraw();
        }
        
        
    } catch (error) {
    }
}

// 그래프 하이라이트 해제 (호버 상태 복원)
function unhighlightValueGroupInGraph() {
    
    if (!window.network) {
        return;
    }
    
    try {
        // 호버 상태 해제
        window.hoveredCommonValuesBlob = null;
        
        // 원래 선택된 상태로 복원 (selectedValueGroup 기준)
        if (selectedValueGroup) {
            window.selectedCommonValuesBlob = selectedValueGroup;
        } else {
            window.selectedCommonValuesBlob = null;
        }
        
        // updateNodeHighlight 함수 호출하여 상태 복원
        if (typeof window.updateNodeHighlight === 'function') {
            window.updateNodeHighlight();
        } else {
        }
        
        // 그래프 즉시 다시 그리기
        if (window.network) {
            window.network.redraw();
        }
        
        
    } catch (error) {
    }
}

// 스플라인 선택 상태와 테이블 헤더 동기화
function syncSplineWithTableHeaders() {
    const selectedBlob = window.selectedCommonValuesBlob;
    
    // 공통가치대응 테이블이 있는지 확인
    const table = document.getElementById('commonValuesTable');
    if (!table) return;
    
    // 모든 value 헤더의 상태 업데이트
    const allHeaders = table.querySelectorAll('thead th[data-value-key]');
    allHeaders.forEach(header => {
        const valueKey = header.getAttribute('data-value-key');
        
        if (selectedBlob === valueKey) {
            // 선택된 스플라인에 해당하는 헤더 하이라이트
            header.classList.add('selected');
        } else {
            // 선택되지 않은 헤더 하이라이트 제거
            header.classList.remove('selected');
        }
    });
    
    // 셀들도 동기화 (기존 로직 유지)
    const valueCells = table.querySelectorAll('.col-value1, .col-value2, .col-value3');
    valueCells.forEach(cell => {
        const valueKey = cell.classList.contains('col-value1') ? 'value1' : 
                        cell.classList.contains('col-value2') ? 'value2' : 'value3';
        
        if (selectedBlob === valueKey) {
            cell.classList.add('selected-group');
        } else {
            cell.classList.remove('selected-group');
        }
    });
    
}

// 헤더 선택 상태 UI 업데이트
function updateHeaderSelectionState() {
    
    const table = document.getElementById('commonValuesTable');
    if (!table) return;
    
    const allHeaders = table.querySelectorAll('thead th[data-value-key]');
    allHeaders.forEach(header => {
        const valueKey = header.getAttribute('data-value-key');
        
        if (selectedValueGroup === valueKey) {
            // 선택된 헤더 - CSS 클래스 사용
            header.classList.add('selected');
        } else {
            // 선택되지 않은 헤더 - CSS 클래스 제거
            header.classList.remove('selected');
        }
    });
    
    // 셀들도 업데이트
    const valueCells = table.querySelectorAll('.col-value1, .col-value2, .col-value3');
    valueCells.forEach(cell => {
        const valueKey = cell.classList.contains('col-value1') ? 'value1' : 
                        cell.classList.contains('col-value2') ? 'value2' : 'value3';
        
        if (selectedValueGroup === valueKey) {
            cell.classList.add('selected-group');
        } else {
            cell.classList.remove('selected-group');
        }
    });
}

// 공통가치대응 탭 활성화 시 이벤트 설정
function initializeValueColumnEvents() {
    // 공통가치대응 탭 감시 (네트워크 그래프가 생성된 후에만 이벤트 설정)
    const commonValuesTab = document.querySelector('a[href="#commonValues"]');
    if (commonValuesTab) {
        commonValuesTab.addEventListener('click', function() {
            // 네트워크 그래프가 생성된 후에 이벤트가 설정되므로 여기서는 추가 설정 불필요
        });
    }
    
    // 페이지 로드 시 공통가치대응 탭이 이미 활성화된 경우
    const commonValuesContent = document.getElementById('commonValues');
    if (commonValuesContent && commonValuesContent.classList.contains('active')) {
        // 네트워크 그래프가 생성된 후에 이벤트가 설정되므로 여기서는 추가 설정 불필요
    }
}


// 물리 효과 시스템 제거됨
/*
class PhysicsEffectsSystem {
    constructor(network, nodes, valueCourseIds) {
        this.network = network;
        this.nodes = nodes;
        this.valueCourseIds = valueCourseIds;
        this.isActive = true;
        
        // 효과별 상태
        this.vibrationActive = false;
        this.magneticFieldActive = false;
        this.explosionInProgress = false;
        this.pulseActive = false;
        this.attractionActive = false;
        
        // 효과 매개변수
        this.vibrationIntensity = 2.0;
        this.magneticFieldStrength = 5.0;
        this.explosionForce = 20.0;
        
        // 애니메이션 루프 관리
        this.animationId = null;
        this.lastTime = 0;
        this.loopStarted = false;
        
        // 이벤트 핸들러 참조
        this.visibilityHandler = null;
        this.focusHandler = null;
        this.blurHandler = null;
        
        // 성능 관리 시스템
        this.frameCount = 0;
        this.performanceMode = 'adaptive'; // high, medium, low, adaptive
        this.targetFPS = 60;
        this.frameInterval = 1000 / this.targetFPS;
        this.lastFrameTime = 0;
        this.performanceStats = {
            averageFrameTime: 16.67,
            frameTimeHistory: [],
            memoryUsage: 0,
            lastOptimizationTime: Date.now()
        };
        
        // 장기 실행 관리
        this.startTime = Date.now();
        this.runTime = 0;
        this.lastCleanupTime = Date.now();
        this.cleanupInterval = 5 * 60 * 1000; // 5분마다 정리
        this.maxRunTime = 24 * 60 * 60 * 1000; // 24시간 최대 실행
        this.userInactiveTime = 0;
        this.lastUserActivity = Date.now();
        this.lastPhysicsUpdateTime = Date.now();
        
        // 배터리 최적화
        this.powerSaveMode = false;
        this.backgroundMode = false;
        
        // 노드별 물리 상태
        this.nodeStates = new Map();
        this.initializeNodeStates();
        
        // 지속적 물리 시뮬레이션 시작
        this.startAnimationLoop();
        
        // 자동 복구 시스템 설정
        this.setupAutoRecovery();
    }
    
    initializeNodeStates() {
        this.nodes.forEach(node => {
            this.nodeStates.set(node.id, {
                basePosition: null,
                velocity: { x: 0, y: 0 },
                force: { x: 0, y: 0 },
                vibrationPhase: Math.random() * Math.PI * 2,
                magneticCharge: Math.random() > 0.5 ? 1 : -1
            });
        });
    }
    
    startAnimationLoop() {
        // 기존 애니메이션 루프가 있다면 중단
        this.stopAnimationLoop();
        
        // 애니메이션 루프 시작 시간 초기화
        this.lastTime = performance.now();
        this.lastFrameTime = this.lastTime;
        this.loopStarted = true;
        this.frameCount = 0;
        
        const animate = (currentTime) => {
            try {
                // 루프가 중단되었다면 재시작하지 않음
                if (!this.loopStarted) return;
                
                const deltaTime = currentTime - this.lastTime;
                const frameElapsed = currentTime - this.lastFrameTime;
                
                // FPS 제한 및 적응형 성능 관리
                const shouldSkipFrame = this.shouldSkipFrame(frameElapsed, deltaTime);
                
                if (!shouldSkipFrame && this.isActive && deltaTime > 0 && deltaTime < 1000) {
                    this.lastFrameTime = currentTime;
                    this.frameCount++;
                    
                    // 성능 통계 업데이트
                    this.updatePerformanceStats(deltaTime);
                    
                    // 물리 업데이트 실행
                    this.updatePhysics(deltaTime);
                    
                    // 장기 실행 관리
                    this.manageLongTermExecution();
                }
                
                this.lastTime = currentTime;
                
                // 다음 프레임 예약
                this.animationId = requestAnimationFrame(animate);
                
            } catch (error) {
                console.warn('Physics animation loop error:', error);
                // 에러 발생 시 루프 재시작 시도
                this.restartAnimationLoop();
            }
        };
        
        this.animationId = requestAnimationFrame(animate);
        
        // 브라우저 탭 가시성 변경 시 처리
        this.setupVisibilityHandling();
        
        // 사용자 활동 추적 시작
        this.setupUserActivityTracking();
    }
    
    stopAnimationLoop() {
        this.loopStarted = false;
        if (this.animationId) {
            cancelAnimationFrame(this.animationId);
            this.animationId = null;
        }
    }
    
    restartAnimationLoop() {
        
        // 🔧 더 긴 대기 시간으로 안정성 확보
        setTimeout(() => {
            if (this.isActive) {
                this.startAnimationLoop();
            }
        }, 200);
    }
    
    setupVisibilityHandling() {
        // 페이지 가시성 변경 이벤트 처리
        if (typeof document !== 'undefined') {
            const handleVisibilityChange = () => {
                if (document.hidden) {
                    // 탭이 숨겨졌을 때 - 물리 효과 일시정지
                    this.pauseEffects();
                } else {
                    // 탭이 다시 보일 때 - 물리 효과 재개
                    this.resumeEffects();
                }
            };
            
            // 기존 이벤트 리스너 제거 후 새로 추가
            document.removeEventListener('visibilitychange', this.visibilityHandler);
            this.visibilityHandler = handleVisibilityChange;
            document.addEventListener('visibilitychange', this.visibilityHandler);
        }
        
        // 윈도우 포커스/블러 이벤트 처리
        if (typeof window !== 'undefined') {
            const handleFocus = () => this.resumeEffects();
            const handleBlur = () => this.pauseEffects();
            
            window.removeEventListener('focus', this.focusHandler);
            window.removeEventListener('blur', this.blurHandler);
            
            this.focusHandler = handleFocus;
            this.blurHandler = handleBlur;
            
            window.addEventListener('focus', this.focusHandler);
            window.addEventListener('blur', this.blurHandler);
        }
    }
    
    // 🔧 누락된 메소드: 사용자 활동 추적 설정
    setupUserActivityTracking() {
        const activityEvents = ['mousedown', 'mousemove', 'keydown', 'scroll', 'touchstart', 'click'];
        
        const updateActivity = () => {
            this.lastUserActivity = Date.now();
            this.userInactiveTime = 0;
        };
        
        // 이벤트 리스너 등록
        activityEvents.forEach(event => {
            document.addEventListener(event, updateActivity, { passive: true });
        });
    }
    
    // 🔧 누락된 메소드: 프레임 스킵 판단 로직 (개선됨)
    shouldSkipFrame(frameElapsed, deltaTime) {
        // 성능 기반 프레임 스킵 결정
        const targetFrameTime = this.frameInterval;
        
        // 🔧 더 관대한 프레임 스킵 조건 (0.8 → 0.5)
        if (frameElapsed < targetFrameTime * 0.5) {
            return true;
        }
        
        // 파워 세이브 모드에서 프레임 스킵 (더 관대하게)
        if (this.powerSaveMode && frameElapsed < targetFrameTime * 1.2) {
            return true;
        }
        
        // 백그라운드 모드에서 더 많은 프레임 스킵
        if (this.backgroundMode && frameElapsed < targetFrameTime * 1.5) {
            return true;
        }
        
        // 🔧 사용자 비활성 상태 조건 완화 (30초 → 2분)
        const inactiveTime = Date.now() - this.lastUserActivity;
        if (inactiveTime > 120000 && frameElapsed < targetFrameTime * 2) { // 2분 비활성
            return true;
        }
        
        // 🔧 극단적인 델타타임 방지
        if (deltaTime > 100 || deltaTime < 0) {
            return true;
        }
        
        return false;
    }
    
    // 🔧 누락된 메소드: 성능 통계 업데이트
    updatePerformanceStats(deltaTime) {
        // 프레임 시간 기록
        this.performanceStats.frameTimeHistory.push(deltaTime);
        
        // 최대 100개 기록 유지
        if (this.performanceStats.frameTimeHistory.length > 100) {
            this.performanceStats.frameTimeHistory.shift();
        }
        
        // 평균 프레임 시간 계산
        const total = this.performanceStats.frameTimeHistory.reduce((a, b) => a + b, 0);
        this.performanceStats.averageFrameTime = total / this.performanceStats.frameTimeHistory.length;
        
        // 메모리 사용량 추정 (간략한 계산)
        this.performanceStats.memoryUsage = this.nodeStates.size * 64 + this.performanceStats.frameTimeHistory.length * 8;
        
        // 성능 모드 자동 조정
        if (this.performanceStats.averageFrameTime > 33.33) { // 30fps 미만
            this.performanceMode = 'low';
        } else if (this.performanceStats.averageFrameTime > 20) { // 50fps 미만
            this.performanceMode = 'medium';
        } else {
            this.performanceMode = 'high';
        }
    }
    
    // 🔧 누락된 메소드: 장기 실행 관리
    manageLongTermExecution() {
        const currentTime = Date.now();
        this.runTime = currentTime - this.startTime;
        
        // 주기적 정리 (5분마다)
        if (currentTime - this.lastCleanupTime > this.cleanupInterval) {
            this.performCleanup();
            this.lastCleanupTime = currentTime;
        }
        
        // 최대 실행 시간 체크 (24시간)
        if (this.runTime > this.maxRunTime) {
            this.restartSystem();
        }
        
        // 사용자 비활성 상태 추적
        this.userInactiveTime = currentTime - this.lastUserActivity;
        
        // 1시간 이상 비활성 상태에서는 파워 세이브 모드 활성화
        if (this.userInactiveTime > 3600000) {
            this.powerSaveMode = true;
        } else {
            this.powerSaveMode = false;
        }
    }
    
    // 🔧 누락된 메소드: 안전한 효과 적용
    safeApplyEffect(effectFunction, effectName) {
        try {
            effectFunction();
        } catch (error) {
            console.warn(`Error applying ${effectName} effect:`, error);
            // 효과 실패 시 해당 효과만 비활성화
            this.disableEffect(effectName);
        }
    }
    
    // 🔧 헬퍼 메소드들
    performCleanup() {
        // 메모리 정리
        this.performanceStats.frameTimeHistory = this.performanceStats.frameTimeHistory.slice(-50);
        
        // 노드 상태 검증 및 정리
        const validNodeIds = new Set(this.nodes.map(n => n.id));
        for (const nodeId of this.nodeStates.keys()) {
            if (!validNodeIds.has(nodeId)) {
                this.nodeStates.delete(nodeId);
            }
        }
    }
    
    restartSystem() {
        this.startTime = Date.now();
        this.runTime = 0;
        this.frameCount = 0;
        this.performanceStats.frameTimeHistory = [];
    }
    
    disableEffect(effectName) {
        switch (effectName) {
            case 'vibration':
                this.vibrationActive = false;
                break;
            case 'magnetic field':
                this.magneticFieldActive = false;
                break;
            case 'pulse':
                this.pulseActive = false;
                break;
            case 'attraction':
                this.attractionActive = false;
                break;
            case 'forces':
                // 힘 적용은 비활성화하지 않음
                break;
        }
    }
    
    updatePhysics(deltaTime) {
        try {
            const dt = Math.min(deltaTime / 16.67, 2); // 60fps 기준 정규화
            
            // 🔧 더 엄격한 조건 확인
            if (dt < 0.1 || dt > 10 || !this.isActive) {
                return;
            }
            
            // 네트워크가 유효한지 확인
            if (!this.network || !this.network.body || !this.network.body.nodeIndices) {
                return;
            }
            
            // 🔧 노드 상태 확인
            if (!this.nodes || this.nodes.length === 0) {
                return;
            }
            
            // 물리 효과 적용
            if (this.vibrationActive) {
                this.safeApplyEffect(() => this.applyVibrationEffect(dt), 'vibration');
            }
            
            if (this.magneticFieldActive) {
                this.safeApplyEffect(() => this.applyMagneticField(dt), 'magnetic field');
            }
            
            if (this.pulseActive) {
                this.safeApplyEffect(() => this.applyPulseEffect(dt), 'pulse');
            }
            
            if (this.attractionActive) {
                this.safeApplyEffect(() => this.applyAttractionEffect(dt), 'attraction');
            }
            
            this.safeApplyEffect(() => this.applyForces(dt), 'forces');
            
            // 자동 복구 시스템을 위한 프레임 타임 업데이트
            this.lastPhysicsUpdateTime = Date.now();
            
            
        } catch (error) {
            console.warn('Physics update error:', error);
            // 에러가 발생해도 시뮬레이션을 완전히 중단하지 않음
        }
    }
    
    safeApplyEffect(effectFunction, effectName) {
        try {
            effectFunction();
        } catch (error) {
            console.warn(`Physics ${effectName} effect error:`, error);
            // 개별 효과 에러는 다른 효과들의 동작을 방해하지 않음
        }
    }
    
    // 🌪️ 진동 효과
    startContinuousVibration() {
        this.vibrationActive = true;
    }
    
    stopVibration() {
        this.vibrationActive = false;
    }
    
    applyVibrationEffect(deltaTime) {
        const time = Date.now() * 0.001; // 초 단위
        const globalTime = time * 0.5; // 전체적인 진동 리듬
        
        this.nodes.forEach(node => {
            const state = this.nodeStates.get(node.id);
            if (!state) return;
            
            // 🌟 그룹별 고유 진동 패턴과 강화된 설정
            let frequency = 0.5;
            let amplitude = this.vibrationIntensity;
            let vibrationPattern = 'sine'; // 기본 패턴
            
            switch(node.group) {
                case 'value1':
                    frequency = 0.9;
                    amplitude *= 1.4; // 🌟 더 강한 진동
                    vibrationPattern = 'pulse'; // 🌟 펄스 타입 진동
                    break;
                case 'value2':
                    frequency = 0.7;
                    amplitude *= 1.0;
                    vibrationPattern = 'wave'; // 🌟 파동 타입 진동
                    break;
                case 'value3':
                    frequency = 1.1;
                    amplitude *= 1.6; // 🌟 가장 강한 진동
                    vibrationPattern = 'circular'; // 🌟 원형 진동
                    break;
            }
            
            let vibrationX = 0, vibrationY = 0;
            
            // 🌟 진동 패턴별 다양한 효과
            switch(vibrationPattern) {
                case 'pulse': // 💓 펄스 진동 - 간헐적이고 강한 진동
                    const pulseIntensity = Math.max(0, Math.sin(time * frequency * 0.5)) * 2;
                    const pulseBase = Math.sin(time * frequency * 4 + state.vibrationPhase);
                    vibrationX = pulseBase * amplitude * pulseIntensity;
                    vibrationY = Math.cos(time * frequency * 3 + state.vibrationPhase) * amplitude * pulseIntensity * 0.7;
                    break;
                    
                case 'wave': // 🌊 파동 진동 - 부드럽고 연속적인 진동
                    const waveModulation = 1 + 0.5 * Math.sin(globalTime + state.vibrationPhase * 0.1);
                    vibrationX = Math.sin(time * frequency + state.vibrationPhase) * amplitude * waveModulation;
                    vibrationY = Math.sin(time * frequency * 1.3 + state.vibrationPhase + Math.PI/3) * amplitude * waveModulation * 0.8;
                    break;
                    
                case 'circular': // 🌀 원형 진동 - 회전하는 진동
                    const radius = amplitude * (1 + 0.3 * Math.sin(globalTime));
                    const angle = time * frequency * 2 + state.vibrationPhase;
                    vibrationX = Math.cos(angle) * radius;
                    vibrationY = Math.sin(angle) * radius;
                    break;
                    
                default: // 🎵 기본 사인파 진동 - 향상된 버전
                    const intensityModulation = 1 + 0.4 * Math.sin(globalTime * 0.3);
                    vibrationX = Math.sin(time * frequency + state.vibrationPhase) * amplitude * intensityModulation;
                    vibrationY = Math.cos(time * frequency * 0.7 + state.vibrationPhase) * amplitude * intensityModulation * 0.6;
                    break;
            }
            
            // 🌟 동적 강도 조절 - 시간에 따른 강도 변화
            const dynamicIntensity = 0.7 + 0.3 * Math.sin(globalTime * 0.2 + node.id * 0.1);
            
            // 🌟 최종 진동 힘 적용
            state.force.x += vibrationX * dynamicIntensity;
            state.force.y += vibrationY * dynamicIntensity;
            
            // 🌟 진동 잔향 효과 - 이전 진동이 점차 감쇠
            if (!state.vibrationDecay) state.vibrationDecay = {x: 0, y: 0};
            state.vibrationDecay.x = state.vibrationDecay.x * 0.95 + vibrationX * 0.05;
            state.vibrationDecay.y = state.vibrationDecay.y * 0.95 + vibrationY * 0.05;
            state.force.x += state.vibrationDecay.x * 0.2;
            state.force.y += state.vibrationDecay.y * 0.2;
        });
    }
    
    // 🧲 자기장 효과
    toggleMagneticField() {
        this.magneticFieldActive = !this.magneticFieldActive;
        return this.magneticFieldActive;
    }
    
    applyMagneticField(deltaTime) {
        const positions = this.network.getPositions();
        
        this.nodes.forEach(nodeA => {
            const stateA = this.nodeStates.get(nodeA.id);
            if (!stateA || !positions[nodeA.id]) return;
            
            this.nodes.forEach(nodeB => {
                if (nodeA.id === nodeB.id) return;
                
                const stateB = this.nodeStates.get(nodeB.id);
                if (!stateB || !positions[nodeB.id]) return;
                
                const dx = positions[nodeB.id].x - positions[nodeA.id].x;
                const dy = positions[nodeB.id].y - positions[nodeA.id].y;
                const distance = Math.sqrt(dx * dx + dy * dy);
                
                if (distance < 200 && distance > 10) {
                    const magneticForce = this.magneticFieldStrength * 
                        stateA.magneticCharge * stateB.magneticCharge / (distance * distance);
                    
                    const forceX = (dx / distance) * magneticForce;
                    const forceY = (dy / distance) * magneticForce;
                    
                    stateA.force.x += forceX;
                    stateA.force.y += forceY;
                }
            });
        });
    }
    
    // 🌊 파동 효과
    togglePulseEffect() {
        this.pulseActive = !this.pulseActive;
        return this.pulseActive;
    }
    
    applyPulseEffect(deltaTime) {
        const time = Date.now() * 0.002;
        const waveSpeed = 3.0;
        const waveAmplitude = 8.0;
        
        const positions = this.network.getPositions();
        
        this.nodes.forEach(node => {
            const state = this.nodeStates.get(node.id);
            if (!state || !positions[node.id]) return;
            
            // 중심점에서의 거리 계산
            const centerX = 0, centerY = 0;
            const dx = positions[node.id].x - centerX;
            const dy = positions[node.id].y - centerY;
            const distance = Math.sqrt(dx * dx + dy * dy);
            
            // 파동 효과 계산
            const wave = Math.sin(time * waveSpeed - distance * 0.01) * waveAmplitude;
            const angle = Math.atan2(dy, dx);
            
            state.force.x += Math.cos(angle) * wave;
            state.force.y += Math.sin(angle) * wave;
        });
    }
    
    // ⚡ 인력 효과
    toggleAttractionEffect() {
        this.attractionActive = !this.attractionActive;
        return this.attractionActive;
    }
    
    applyAttractionEffect(deltaTime) {
        const positions = this.network.getPositions();
        
        // 그룹별 중심점 계산
        const groupCenters = { value1: {x: 0, y: 0, count: 0}, value2: {x: 0, y: 0, count: 0}, value3: {x: 0, y: 0, count: 0} };
        
        this.nodes.forEach(node => {
            if (positions[node.id] && groupCenters[node.group]) {
                groupCenters[node.group].x += positions[node.id].x;
                groupCenters[node.group].y += positions[node.id].y;
                groupCenters[node.group].count++;
            }
        });
        
        // 중심점 평균 계산
        Object.keys(groupCenters).forEach(key => {
            if (groupCenters[key].count > 0) {
                groupCenters[key].x /= groupCenters[key].count;
                groupCenters[key].y /= groupCenters[key].count;
            }
        });
        
        // 각 노드를 그룹 중심으로 끌어당김
        this.nodes.forEach(node => {
            const state = this.nodeStates.get(node.id);
            if (!state || !positions[node.id] || !groupCenters[node.group]) return;
            
            const center = groupCenters[node.group];
            if (center.count === 0) return;
            
            const dx = center.x - positions[node.id].x;
            const dy = center.y - positions[node.id].y;
            const distance = Math.sqrt(dx * dx + dy * dy) || 1;
            
            if (distance > 20) { // 너무 가까우면 인력 중지
                const attractionForce = 3.0;
                state.force.x += (dx / distance) * attractionForce;
                state.force.y += (dy / distance) * attractionForce;
            }
        });
    }
    
    // 💥 폭발 효과
    triggerExplosion(groupKey, clickPosition) {
        if (this.explosionInProgress) return;
        
        const groupNodeIds = this.valueCourseIds[groupKey];
        if (!groupNodeIds || groupNodeIds.length === 0) return;
        
        this.explosionInProgress = true;
        
        // 폭발 중심점 계산
        let centerX = 0, centerY = 0;
        const positions = this.network.getPositions();
        
        groupNodeIds.forEach(nodeId => {
            if (positions[nodeId]) {
                centerX += positions[nodeId].x;
                centerY += positions[nodeId].y;
            }
        });
        
        centerX /= groupNodeIds.length;
        centerY /= groupNodeIds.length;
        
        // 폭발 애니메이션
        this.createExplosionWave(centerX, centerY);
        
        // 노드들에 폭발력 적용
        groupNodeIds.forEach(nodeId => {
            const state = this.nodeStates.get(nodeId);
            if (!state || !positions[nodeId]) return;
            
            const dx = positions[nodeId].x - centerX;
            const dy = positions[nodeId].y - centerY;
            const distance = Math.sqrt(dx * dx + dy * dy) || 1;
            
            const explosionMagnitude = this.explosionForce / distance;
            state.force.x += (dx / distance) * explosionMagnitude * 100;
            state.force.y += (dy / distance) * explosionMagnitude * 100;
        });
        
        // 2초 후 폭발 상태 리셋
        setTimeout(() => {
            this.explosionInProgress = false;
        }, 2000);
    }
    
    triggerExplosionAtPosition(canvasPos) {
        // 캔버스 좌표를 네트워크 좌표로 변환
        let networkPos;
        try {
            networkPos = this.network.canvasToDOM ? 
                this.network.canvasToDOM(canvasPos) : 
                canvasPos; // 변환 함수가 없으면 원본 좌표 사용
        } catch (e) {
            networkPos = canvasPos; // 오류 발생 시 원본 좌표 사용
        }
        
        this.explosionInProgress = true;
        
        // 폭발 애니메이션
        this.createExplosionWave(networkPos.x, networkPos.y);
        
        // 모든 노드에 폭발력 적용
        const positions = this.network.getPositions();
        
        this.nodes.forEach(node => {
            const state = this.nodeStates.get(node.id);
            if (!state || !positions[node.id]) return;
            
            const dx = positions[node.id].x - networkPos.x;
            const dy = positions[node.id].y - networkPos.y;
            const distance = Math.sqrt(dx * dx + dy * dy) || 1;
            
            if (distance < 300) {
                const explosionMagnitude = this.explosionForce * (300 - distance) / 300;
                state.force.x += (dx / distance) * explosionMagnitude * 50;
                state.force.y += (dy / distance) * explosionMagnitude * 50;
            }
        });
        
        setTimeout(() => {
            this.explosionInProgress = false;
        }, 2000);
    }
    
    createExplosionWave(centerX, centerY) {
        // 시각적 폭발 효과 생성
        const container = this.network.body.container;
        const rect = container.getBoundingClientRect();
        
        const wave = document.createElement('div');
        wave.style.position = 'absolute';
        wave.style.left = centerX + 'px';
        wave.style.top = centerY + 'px';
        wave.style.width = '10px';
        wave.style.height = '10px';
        wave.style.borderRadius = '50%';
        wave.style.border = '3px solid #ff6b35';
        wave.style.background = 'radial-gradient(circle, rgba(255,107,53,0.3) 0%, transparent 70%)';
        wave.style.pointerEvents = 'none';
        wave.style.zIndex = '1000';
        wave.style.transform = 'translate(-50%, -50%)';
        wave.style.animation = 'explosionWave 1s ease-out forwards';
        
        container.appendChild(wave);
        
        // 1초 후 제거
        setTimeout(() => {
            if (wave.parentNode) {
                wave.parentNode.removeChild(wave);
            }
        }, 1000);
    }
    
    // 힘 적용 - vis-network 호환 버전
    applyForces(deltaTime) {
        let needsSimulation = false;
        
        this.nodeStates.forEach((state, nodeId) => {
            const body = this.network.body.nodes[nodeId];
            if (!body || !body.options || !body.options.physics) return;
            
            // 속도 업데이트 (가속도 = 힘 / 질량)
            const mass = 1.0;
            const velocityDeltaX = (state.force.x / mass) * deltaTime * 0.01;
            const velocityDeltaY = (state.force.y / mass) * deltaTime * 0.01;
            
            // 감쇠 적용
            const damping = 0.98;
            state.velocity.x = (state.velocity.x + velocityDeltaX) * damping;
            state.velocity.y = (state.velocity.y + velocityDeltaY) * damping;
            
            // vis-network 물리 body에 직접 속도 적용 (작은 값으로)
            if (Math.abs(state.velocity.x) > 0.01 || Math.abs(state.velocity.y) > 0.01) {
                body.vx = (body.vx || 0) + state.velocity.x * 0.1;
                body.vy = (body.vy || 0) + state.velocity.y * 0.1;
                needsSimulation = true;
            }
            
            // 힘 리셋
            state.force.x = 0;
            state.force.y = 0;
        });
        
        // 물리 시뮬레이션 재시작 (필요한 경우에만)
        if (needsSimulation) {
            try {
                if (this.network.physics && this.network.physics.physicsEnabled) {
                    this.network.physics.startSimulation();
                } else if (this.network.startSimulation) {
                    this.network.startSimulation();
                }
            } catch (e) {
                console.warn('Physics simulation restart failed:', e);
            }
        }
    }
    
    // 효과 제어 메서드
    setVibrationIntensity(intensity) {
        this.vibrationIntensity = Math.max(0, Math.min(10, intensity));
    }
    
    setMagneticFieldStrength(strength) {
        this.magneticFieldStrength = Math.max(0, Math.min(20, strength));
    }
    
    setExplosionForce(force) {
        this.explosionForce = Math.max(5, Math.min(50, force));
    }
    
    // 시스템 제어
    toggleSystem() {
        this.isActive = !this.isActive;
        return this.isActive;
    }
    
    pauseEffects() {
        this.isActive = false;
        
        // 애니메이션 루프도 일시정지 (성능 최적화)
        this.stopAnimationLoop();
    }
    
    resumeEffects() {
        this.isActive = true;
        
        // 애니메이션 루프 재시작
        if (!this.loopStarted) {
            this.startAnimationLoop();
        }
        
        // 진동 효과가 활성화되어 있었다면 재시작
        if (this.vibrationActive) {
            this.startContinuousVibration();
        }
    }
    
    resetEffects() {
        this.vibrationActive = false;
        this.magneticFieldActive = false;
        this.explosionInProgress = false;
        this.pulseActive = false;
        this.attractionActive = false;
        
        // 모든 노드 상태 리셋
        this.nodeStates.forEach(state => {
            state.velocity = { x: 0, y: 0 };
            state.force = { x: 0, y: 0 };
        });
    }
    
    destroy() {
        
        // 애니메이션 루프 중단
        this.stopAnimationLoop();
        
        // 모든 효과 리셋
        this.resetEffects();
        
        // 이벤트 리스너 정리
        this.cleanupEventListeners();
        
        // 상태 정리
        this.isActive = false;
        this.nodeStates.clear();
    }
    
    cleanupEventListeners() {
        // 페이지 가시성 이벤트 리스너 제거
        if (this.visibilityHandler && typeof document !== 'undefined') {
            document.removeEventListener('visibilitychange', this.visibilityHandler);
            this.visibilityHandler = null;
        }
        
        // 윈도우 포커스/블러 이벤트 리스너 제거
        if (this.focusHandler && typeof window !== 'undefined') {
            window.removeEventListener('focus', this.focusHandler);
            this.focusHandler = null;
        }
        
        if (this.blurHandler && typeof window !== 'undefined') {
            window.removeEventListener('blur', this.blurHandler);
            this.blurHandler = null;
        }
        
        // 자동 복구 타이머 정리
        if (this.recoveryInterval) {
            clearInterval(this.recoveryInterval);
            this.recoveryInterval = null;
        }
    }
    
    setupAutoRecovery() {
        // 주기적으로 물리 시뮬레이션 상태 확인 및 복구
        this.lastPhysicsUpdateTime = Date.now();
        this.stuckCounter = 0;
        
        this.recoveryInterval = setInterval(() => {
            const now = Date.now();
            const timeSinceLastUpdate = now - this.lastPhysicsUpdateTime;
            
            // 🔧 더 관대한 시간 임계값으로 조정 (10초 → 15초)
            if (this.isActive && timeSinceLastUpdate > 15000) {
                this.stuckCounter++;
                console.warn(`Physics simulation appears stuck (${this.stuckCounter}). Last update: ${timeSinceLastUpdate}ms ago`);
                
                // 🔧 복구 시도 횟수 증가 (3 → 5)
                if (this.stuckCounter >= 5) {
                    this.fullRestart();
                    this.stuckCounter = 0;
                } else {
                    this.restartAnimationLoop();
                }
                
                this.lastPhysicsUpdateTime = now;
            } else if (timeSinceLastUpdate < 5000) {
                // 🔧 정상 작동 시 카운터 리셋 (더 관대한 임계값)
                this.stuckCounter = 0;
            }
        }, 15000); // 🔧 체크 간격 증가 (10초 → 15초)
    }
    
    fullRestart() {
        
        // 기존 시스템 정리
        this.stopAnimationLoop();
        
        // 상태 초기화
        this.initializeNodeStates();
        
        // 시스템 재시작
        this.isActive = true;
        this.startAnimationLoop();
        
        // 활성화된 효과들 복원
        if (this.vibrationActive) {
            this.startContinuousVibration();
        }
    }
}
*/

// 물리 효과 제어 패널 제거됨
/*
function createPhysicsControlPanel() {
    // 기존 패널이 있으면 제거
    const existingPanel = document.getElementById('physicsControlPanel');
    if (existingPanel) {
        existingPanel.remove();
    }
    
    const panel = document.createElement('div');
    panel.id = 'physicsControlPanel';
    panel.style.display = 'none'; // 처음에는 숨김
    panel.innerHTML = `
        <div style="
            position: fixed;
            top: 80px;
            right: 10px;
            background: linear-gradient(135deg, #667eea 0%, #764ba2 100%);
            border-radius: 12px;
            padding: 15px;
            box-shadow: 0 8px 32px rgba(0,0,0,0.3);
            z-index: 10001;
            color: white;
            font-family: 'Segoe UI', sans-serif;
            min-width: 250px;
            backdrop-filter: blur(10px);
            border: 1px solid rgba(255,255,255,0.2);
        ">
            <h4 style="margin: 0 0 12px 0; font-size: 16px; text-align: center;">🌟 물리 효과 제어</h4>
            
            <div style="margin-bottom: 10px;">
                <label style="display: block; font-size: 12px; margin-bottom: 5px;">진동 강도: <span id="vibrationValue">2.0</span></label>
                <input type="range" id="vibrationSlider" min="0" max="10" step="0.5" value="2.0" 
                       style="width: 100%; accent-color: #ff6b35;">
            </div>
            
            <div style="margin-bottom: 10px;">
                <label style="display: block; font-size: 12px; margin-bottom: 5px;">자기장 강도: <span id="magneticValue">5.0</span></label>
                <input type="range" id="magneticSlider" min="0" max="20" step="1" value="5.0" 
                       style="width: 100%; accent-color: #4ecdc4;">
            </div>
            
            <div style="margin-bottom: 10px;">
                <label style="display: block; font-size: 12px; margin-bottom: 5px;">폭발 강도: <span id="explosionValue">20.0</span></label>
                <input type="range" id="explosionSlider" min="5" max="50" step="2.5" value="20.0" 
                       style="width: 100%; accent-color: #ff6b35;">
            </div>
            
            <div style="display: flex; gap: 8px; margin-bottom: 10px;">
                <button id="toggleVibration" style="
                    flex: 1; 
                    padding: 8px; 
                    border: none; 
                    border-radius: 6px; 
                    background: #4ecdc4; 
                    color: white; 
                    cursor: pointer;
                    font-size: 11px;
                    transition: all 0.2s;
                ">🌪️ 진동 ON</button>
                <button id="toggleMagnetic" style="
                    flex: 1; 
                    padding: 8px; 
                    border: none; 
                    border-radius: 6px; 
                    background: #95a5a6; 
                    color: white; 
                    cursor: pointer;
                    font-size: 11px;
                    transition: all 0.2s;
                ">🧲 자기장 OFF</button>
            </div>
            
            <div style="display: flex; gap: 8px; margin-bottom: 8px;">
                <button id="randomExplosion" style="
                    flex: 1; 
                    padding: 8px; 
                    border: none; 
                    border-radius: 6px; 
                    background: #e74c3c; 
                    color: white; 
                    cursor: pointer;
                    font-size: 11px;
                    transition: all 0.2s;
                ">💥 랜덤 폭발</button>
                <button id="resetEffects" style="
                    flex: 1; 
                    padding: 8px; 
                    border: none; 
                    border-radius: 6px; 
                    background: #34495e; 
                    color: white; 
                    cursor: pointer;
                    font-size: 11px;
                    transition: all 0.2s;
                ">🔄 리셋</button>
            </div>
            
            <div style="display: flex; gap: 8px;">
                <button id="pulseEffect" style="
                    flex: 1; 
                    padding: 8px; 
                    border: none; 
                    border-radius: 6px; 
                    background: #9b59b6; 
                    color: white; 
                    cursor: pointer;
                    font-size: 11px;
                    transition: all 0.2s;
                ">🌊 파동</button>
                <button id="attractionMode" style="
                    flex: 1; 
                    padding: 8px; 
                    border: none; 
                    border-radius: 6px; 
                    background: #f39c12; 
                    color: white; 
                    cursor: pointer;
                    font-size: 11px;
                    transition: all 0.2s;
                ">⚡ 인력</button>
            </div>
            
            <div style="margin-top: 12px; font-size: 10px; opacity: 0.8; text-align: center;">
                💡 더블클릭으로 폭발 효과!
            </div>
        </div>
    `;
    
    document.body.appendChild(panel);
    
    // 이벤트 리스너 설정
    setupPhysicsControlEvents();
}

function setupPhysicsControlEvents() {
    // 슬라이더 이벤트
    document.getElementById('vibrationSlider').addEventListener('input', function(e) {
        const value = parseFloat(e.target.value);
        document.getElementById('vibrationValue').textContent = value.toFixed(1);
        if (window.physicsEffects) {
            window.physicsEffects.setVibrationIntensity(value);
        }
    });
    
    document.getElementById('magneticSlider').addEventListener('input', function(e) {
        const value = parseFloat(e.target.value);
        document.getElementById('magneticValue').textContent = value.toFixed(1);
        if (window.physicsEffects) {
            window.physicsEffects.setMagneticFieldStrength(value);
        }
    });
    
    document.getElementById('explosionSlider').addEventListener('input', function(e) {
        const value = parseFloat(e.target.value);
        document.getElementById('explosionValue').textContent = value.toFixed(1);
        if (window.physicsEffects) {
            window.physicsEffects.setExplosionForce(value);
        }
    });
    
    // 버튼 이벤트
    document.getElementById('toggleVibration').addEventListener('click', function() {
        if (window.physicsEffects) {
            if (window.physicsEffects.vibrationActive) {
                window.physicsEffects.stopVibration();
                this.innerHTML = '🌪️ 진동 OFF';
                this.style.background = '#95a5a6';
            } else {
                window.physicsEffects.startContinuousVibration();
                this.innerHTML = '🌪️ 진동 ON';
                this.style.background = '#4ecdc4';
            }
        }
    });
    
    document.getElementById('toggleMagnetic').addEventListener('click', function() {
        if (window.physicsEffects) {
            const isActive = window.physicsEffects.toggleMagneticField();
            this.innerHTML = isActive ? '🧲 자기장 ON' : '🧲 자기장 OFF';
            this.style.background = isActive ? '#3498db' : '#95a5a6';
        }
    });
    
    document.getElementById('randomExplosion').addEventListener('click', function() {
        if (window.physicsEffects) {
            const container = window.physicsEffects.network.body.container;
            const rect = container.getBoundingClientRect();
            const randomPos = {
                x: Math.random() * rect.width,
                y: Math.random() * rect.height
            };
            window.physicsEffects.triggerExplosionAtPosition(randomPos);
        }
    });
    
    document.getElementById('resetEffects').addEventListener('click', function() {
        if (window.physicsEffects) {
            window.physicsEffects.resetEffects();
            
            // 진동 버튼 상태 리셋
            const vibBtn = document.getElementById('toggleVibration');
            vibBtn.innerHTML = '🌪️ 진동 OFF';
            vibBtn.style.background = '#95a5a6';
            
            // 자기장 버튼 상태 리셋  
            const magBtn = document.getElementById('toggleMagnetic');
            magBtn.innerHTML = '🧲 자기장 OFF';
            magBtn.style.background = '#95a5a6';
            
            // 파동 버튼 상태 리셋
            const pulseBtn = document.getElementById('pulseEffect');
            pulseBtn.innerHTML = '🌊 파동 OFF';
            pulseBtn.style.background = '#95a5a6';
            
            // 인력 버튼 상태 리셋
            const attractBtn = document.getElementById('attractionMode');
            attractBtn.innerHTML = '⚡ 인력 OFF';
            attractBtn.style.background = '#95a5a6';
        }
    });
    
    // 파동 효과 버튼
    document.getElementById('pulseEffect').addEventListener('click', function() {
        if (window.physicsEffects) {
            const isActive = window.physicsEffects.togglePulseEffect();
            this.innerHTML = isActive ? '🌊 파동 ON' : '🌊 파동 OFF';
            this.style.background = isActive ? '#8e44ad' : '#95a5a6';
        }
    });
    
    // 인력 효과 버튼
    document.getElementById('attractionMode').addEventListener('click', function() {
        if (window.physicsEffects) {
            const isActive = window.physicsEffects.toggleAttractionEffect();
            this.innerHTML = isActive ? '⚡ 인력 ON' : '⚡ 인력 OFF';
            this.style.background = isActive ? '#e67e22' : '#95a5a6';
        }
    });
}
*/

// CSS 애니메이션 제거됨
/*
const styleSheet = document.createElement('style');
styleSheet.textContent = `
    @keyframes explosionWave {
        0% {
            width: 10px;
            height: 10px;
            opacity: 1;
            transform: translate(-50%, -50%) scale(1);
        }
        100% {
            width: 200px;
            height: 200px;
            opacity: 0;
            transform: translate(-50%, -50%) scale(1.5);
        }
    }
    
    #physicsControlPanel button:hover {
        transform: translateY(-2px);
        box-shadow: 0 4px 12px rgba(0,0,0,0.3);
    }
    
    #physicsControlPanel input[type="range"]::-webkit-slider-thumb {
        appearance: none;
        width: 16px;
        height: 16px;
        border-radius: 50%;
        background: white;
        cursor: pointer;
        box-shadow: 0 2px 6px rgba(0,0,0,0.3);
    }
    
    #physicsControlPanel {
        backdrop-filter: blur(15px);
        -webkit-backdrop-filter: blur(15px);
        animation: slideIn 0.3s ease-out;
    }
    
    @keyframes slideIn {
        from {
            transform: translateX(100%);
            opacity: 0;
        }
        to {
            transform: translateX(0);
            opacity: 1;
        }
    }
    
    #physicsControlPanel button:active {
        transform: translateY(-1px) scale(0.98);
    }
    
    .physics-particle {
        position: absolute;
        width: 4px;
        height: 4px;
        background: radial-gradient(circle, rgba(255,255,255,0.8) 0%, transparent 70%);
        border-radius: 50%;
        pointer-events: none;
        animation: particleFloat 2s ease-out forwards;
    }
    
    @keyframes particleFloat {
        0% {
            opacity: 1;
            transform: scale(1);
        }
        100% {
            opacity: 0;
            transform: scale(0.2) translateY(-50px);
        }
    }
`;
document.head.appendChild(styleSheet);
*/

// 🌟 인터랙티브 레전드 생성 함수
function createInteractiveLegend() {
    // 공통가치대응 탭이 활성화되어 있는지 확인
    const commonValuesTab = document.getElementById('commonValues');
    if (!commonValuesTab || !commonValuesTab.classList.contains('active')) {
        return; // 공통가치대응 탭이 활성화되지 않았으면 레전드 생성하지 않음
    }
    
    // 기존 레전드가 있으면 제거
    const existingLegend = document.getElementById('network-legend');
    if (existingLegend) {
        existingLegend.remove();
    }
    
    // 네트워크 그래프 컨테이너 찾기
    const networkContainer = document.getElementById('commonValuesNetworkGraph');
    if (!networkContainer) {
        return; // 네트워크 그래프가 없으면 레전드 생성하지 않음
    }
    
    // 네트워크 그래프 컨테이너의 위치를 relative로 설정 (absolute 포지셔닝을 위해)
    if (networkContainer.style.position !== 'relative') {
        networkContainer.style.position = 'relative';
    }
    
    // 레전드 컨테이너 생성
    const legend = document.createElement('div');
    legend.id = 'network-legend';
    legend.className = 'network-legend';
    legend.style.cssText = `
        position: absolute;
        bottom: 20px;
        right: 20px;
        background: rgba(255, 255, 255, 0.95);
        backdrop-filter: blur(10px);
        border: 1px solid #e0e0e0;
        border-radius: 12px;
        padding: 6px 12px;
        box-shadow: 0 4px 20px rgba(0, 0, 0, 0.1);
        z-index: 1000;
        display: flex;
        gap: 16px;
        align-items: center;
        font-family: 'Segoe UI', Tahoma, Geneva, Verdana, sans-serif;
        font-size: 14px;
        transition: all 0.3s ease;
        pointer-events: auto;
    `;
    
    // 레전드 제목
    const title = document.createElement('div');
    // title.style.cssText = `
    //     font-weight: 600;
    //     color: #333;
    //     margin-right: 16px;
    //     font-size: 15px;
    // `;
    // title.textContent = '연결';
    legend.appendChild(title);
    
    // 연결 유형별 레전드 아이템들
    const legendItems = [
        {
            type: 'year-semester',
            label: '학년-학기 연결',
            lineClass: 'legend-line-solid',
            description: '같은 학년-학기에 개설되는 교과목들'
        },
        {
            type: 'subject-type',
            label: '과목분류 연결',
            lineClass: 'legend-line-dashed',
            description: '같은 과목분류에 속하는 교과목들'
        }
    ];
    
    legendItems.forEach(item => {
        const itemContainer = document.createElement('div');
        itemContainer.className = 'legend-item';
        itemContainer.style.cssText = `
            display: flex;
            align-items: center;
            gap: 8px;
            padding: 8px 12px;
            border-radius: 8px;
            cursor: pointer;
            transition: all 0.2s ease;
            position: relative;
        `;
        
        // 호버 효과
        itemContainer.addEventListener('mouseenter', function() {
            this.style.background = '#f0f8ff';
            this.style.transform = 'translateY(-2px)';
            highlightEdgeType(item.type);
        });
        
        itemContainer.addEventListener('mouseleave', function() {
            this.style.background = 'transparent';
            this.style.transform = 'translateY(0)';
            unhighlightEdgeType();
        });
        
        // 선 스타일 표시
        const line = document.createElement('div');
        line.className = item.lineClass;
        line.style.cssText = `
            width: 40px;
            height: 3px;
            border-radius: 2px;
            background: ${item.type === 'year-semester' ? '#4CAF50' : '#2196F3'};
            ${item.type === 'subject-type' ? 'background: repeating-linear-gradient(to right, #2196F3 0, #2196F3 4px, transparent 4px, transparent 8px);' : ''}
        `;
        
        // 라벨
        const label = document.createElement('span');
        label.textContent = item.label;
        label.style.cssText = `
            color: #555;
            font-weight: 500;
            white-space: nowrap;
        `;
        
        // 툴팁
        const tooltip = document.createElement('div');
        tooltip.className = 'legend-tooltip';
        tooltip.textContent = item.description;
        tooltip.style.cssText = `
            position: absolute;
            bottom: 100%;
            left: 50%;
            transform: translateX(-50%);
            background: #333;
            color: white;
            padding: 8px 12px;
            border-radius: 6px;
            font-size: 12px;
            white-space: nowrap;
            opacity: 0;
            pointer-events: none;
            transition: opacity 0.2s ease;
            z-index: 1001;
            margin-bottom: 8px;
        `;
        
        // 툴팁 화살표
        const arrow = document.createElement('div');
        arrow.style.cssText = `
            position: absolute;
            top: 100%;
            left: 50%;
            transform: translateX(-50%);
            width: 0;
            height: 0;
            border-left: 6px solid transparent;
            border-right: 6px solid transparent;
            border-top: 6px solid #333;
        `;
        tooltip.appendChild(arrow);
        
        // 툴팁 표시/숨김
        itemContainer.addEventListener('mouseenter', function() {
            tooltip.style.opacity = '1';
        });
        
        itemContainer.addEventListener('mouseleave', function() {
            tooltip.style.opacity = '0';
        });
        
        itemContainer.appendChild(line);
        itemContainer.appendChild(label);
        itemContainer.appendChild(tooltip);
        legend.appendChild(itemContainer);
    });
    
    // 레전드를 네트워크 그래프 컨테이너에 추가
    networkContainer.appendChild(legend);
    
    // 레전드가 그래프 영역을 벗어나지 않도록 위치 조정
    setTimeout(() => {
        const legendRect = legend.getBoundingClientRect();
        const containerRect = networkContainer.getBoundingClientRect();
        
        // 레전드가 컨테이너를 벗어나는 경우 위치 조정
        if (legendRect.right > containerRect.right) {
            legend.style.right = '10px';
        }
        if (legendRect.bottom > containerRect.bottom) {
            legend.style.bottom = '10px';
        }
        if (legendRect.left < containerRect.left) {
            legend.style.left = '10px';
            legend.style.right = 'auto';
        }
        if (legendRect.top < containerRect.top) {
            legend.style.top = '10px';
            legend.style.bottom = 'auto';
        }
    }, 50);
    
    // 애니메이션 효과
    legend.style.opacity = '0';
    legend.style.transform = 'translateY(20px)';
    setTimeout(() => {
        legend.style.opacity = '1';
        legend.style.transform = 'translateY(0)';
    }, 100);
}

// 🌟 엣지 타입별 하이라이트 함수
function highlightEdgeType(edgeType) {
    if (!window.network) return;
    
    const edges = window.network.body.data.edges.get();
    const edgeUpdateArray = [];
    
    // 과목분류별 색상 정의
    const subjectTypeColors = {
        '설계': '#9e9e9e',
        '디지털': '#a1887f',
        '역사': '#d84315',
        '이론': '#00897b',
        '도시': '#c2185b',
        '사회': '#5e35b1',
        '기술': '#ef6c00',
        '실무': '#43a047',
        '비교과': '#757575'
    };
    
    edges.forEach(edge => {
        let shouldHighlight = false;
        
        if (edgeType === 'year-semester') {
            // 실선 엣지 (학년-학기 연결)
            shouldHighlight = !edge.dashes;
        } else if (edgeType === 'subject-type') {
            // 점선 엣지 (과목분류 연결)
            shouldHighlight = edge.dashes === true;
        }
        
        if (shouldHighlight) {
            let highlightColor = '#4CAF50'; // 기본 녹색 (학년-학기)
            
            if (edgeType === 'subject-type' && edge.title) {
                // 과목분류 연결인 경우 title에서 과목분류 추출
                let subjectType;
                const subjectTypeMatch = edge.title.match(/^([^\-]+)\s*-/);
                if (subjectTypeMatch) {
                    subjectType = subjectTypeMatch[1].trim();
                } else {
                    // 하이픈이 없으면 전체 title을 과목분류로 사용
                    subjectType = edge.title.trim();
                }
                
                // 해당 과목분류의 색상 사용
                if (subjectType && subjectTypeColors[subjectType]) {
                    highlightColor = subjectTypeColors[subjectType];
                }
            }
            
            // 🌟 원래 스타일 저장 (첫 번째 하이라이트 시에만) - 정확한 원본 그래프 스타일 보존
            if (!edge.originalColor && edge.originalWidth === undefined) {
                // 🎯 원본 그래프의 정확한 색상 정보 저장
                if (edge.color && typeof edge.color === 'object') {
                    // 현재 color 객체가 있으면 완전히 복사
                    edge.originalColor = {
                        color: edge.color.color,
                        opacity: edge.color.opacity !== undefined ? edge.color.opacity : 1
                    };
                } else if (edge.dashes) {
                    // 점선 엣지의 기본 원본 그래프 색상
                    edge.originalColor = {
                        color: '#9e9e9e',
                        opacity: 0.5
                    };
                } else {
                    // 실선 엣지의 기본 원본 그래프 색상 (#bdbdbd)
                    edge.originalColor = {
                        color: '#bdbdbd',
                        opacity: 1
                    };
                }
                
                // 🎯 원본 그래프의 정확한 width 저장
                edge.originalWidth = edge.width || (edge.dashes ? 1.5 : 3);
            }
            
            edgeUpdateArray.push({
                id: edge.id,
                width: edge.dashes ? 2 : 3, // 점선은 2px, 실선은 3px
                color: { 
                    color: edge.dashes ? highlightColor : '#595959ff', // 점선은 과목분류 색상, 실선은 검은색
                    opacity: 0.8
                }
            });
        } else {
            // 🌟 하이라이트되지 않는 엣지는 정확한 원본 그래프 스타일로 복원
            const originalStyle = {
                id: edge.id,
                width: edge.originalWidth || (edge.dashes ? 1.5 : 3)
            };
            
            // 🎯 원본 그래프의 정확한 색상 복원
            if (edge.originalColor && typeof edge.originalColor === 'object') {
                originalStyle.color = {
                    color: edge.originalColor.color,
                    opacity: edge.originalColor.opacity !== undefined ? edge.originalColor.opacity : 1
                };
            } else {
                // 기본 색상
                if (edge.dashes) {
                    originalStyle.color = {
                        color: '#9e9e9e',
                        opacity: 0.5
                    };
                } else {
                    // 실선 엣지는 원본 그래프 기본 색상 (#bdbdbd)
                    originalStyle.color = {
                        color: '#bdbdbd',
                        opacity: 1
                    };
                }
            }
            
            // 🎯 점선 엣지의 기타 속성들 복원
            if (edge.dashes) {
                originalStyle.dashes = true;
                originalStyle.arrows = { 
                    to: { enabled: true, scaleFactor: 0.35 },
                    from: { enabled: true, scaleFactor: 0.35 }
                };
                originalStyle.smooth = { type: 'curvedCW', roundness: 0.2 };
            }
            
            edgeUpdateArray.push(originalStyle);
        }
    });
    
    if (edgeUpdateArray.length > 0) {
        window.network.body.data.edges.update(edgeUpdateArray);
    }
}

// 🌟 엣지 하이라이트 해제 함수 - 완전한 원본 그래프 스타일 복원
function unhighlightEdgeType() {
    if (!window.network) return;
    
    const edges = window.network.body.data.edges.get();
    const edgeUpdateArray = [];
    
    edges.forEach(edge => {
        // 🌟 원래 그래프의 정확한 엣지 스타일로 완전 복원
        const originalStyle = {
            id: edge.id
        };
        
        // 🌟 저장된 원본 width 복원 또는 정확한 원본 그래프 기본값 사용
        if (edge.originalWidth !== undefined && edge.originalWidth !== null) {
            originalStyle.width = edge.originalWidth;
        } else {
            // 🎯 원본 그래프의 정확한 width: 점선 1.5px, 실선 3px
            originalStyle.width = edge.dashes ? 1.5 : 3;
        }
        
        // 🌟 저장된 원본 color 복원 또는 정확한 원본 그래프 기본값 사용
        if (edge.originalColor && typeof edge.originalColor === 'object') {
            // 원본 색상이 저장되어 있으면 완전히 복원
            originalStyle.color = {
                color: edge.originalColor.color,
                opacity: edge.originalColor.opacity !== undefined ? edge.originalColor.opacity : 1
            };
        } else {
            // 🎯 원본 그래프의 정확한 색상: 점선은 회색 0.5 투명도, 실선은 #bdbdbd
            if (edge.dashes) {
                originalStyle.color = {
                    color: '#9e9e9e',
                    opacity: 0.5
                };
            } else {
                // 실선 엣지는 원본 그래프 기본 색상 (#bdbdbd)
                originalStyle.color = {
                    color: '#bdbdbd',
                    opacity: 1
                };
            }
        }
        
        // 🌟 기타 원본 속성들도 복원
        if (edge.dashes) {
            originalStyle.dashes = true;
            // 점선 엣지의 경우 원본 그래프의 화살표와 smooth 설정 복원
            originalStyle.arrows = { 
                to: { enabled: true, scaleFactor: 0.35 },
                from: { enabled: true, scaleFactor: 0.35 }
            };
            originalStyle.smooth = { type: 'curvedCW', roundness: 0.2 };
        }
        
        edgeUpdateArray.push(originalStyle);
    });
    
    if (edgeUpdateArray.length > 0) {
        window.network.body.data.edges.update(edgeUpdateArray);
        
        // 🌟 복원 후 원본 스타일 정보 정리 (메모리 절약)
        setTimeout(() => {
            const updatedEdges = window.network.body.data.edges.get();
            const cleanupArray = [];
            
            updatedEdges.forEach(edge => {
                if (edge.originalColor || edge.originalWidth !== undefined) {
                    const cleanEdge = { ...edge };
                    delete cleanEdge.originalColor;
                    delete cleanEdge.originalWidth;
                    cleanupArray.push(cleanEdge);
                }
            });
            
            if (cleanupArray.length > 0) {
                window.network.body.data.edges.update(cleanupArray);
            }
        }, 100);
    }
}

// 전역 함수로 노출
window.setupValueColumnEvents = setupValueColumnEvents;
window.highlightValueGroupInGraph = highlightValueGroupInGraph;
window.unhighlightValueGroupInGraph = unhighlightValueGroupInGraph;

// 파일 끝에서 init 함수를 전역으로 노출
window.init = init;
