
// 매트릭스 탭 수정모드 토글
function toggleEditMode() {
    if (!requireEditor()) return;
    isEditModeMatrix = !isEditModeMatrix;
    const button = document.getElementById('editModeToggle');
    const textSpan = document.getElementById('editModeText');
    if (button && textSpan) {
        if (isEditModeMatrix) {
            button.classList.add('active');
            textSpan.textContent = '표 수정 끄기';
        } else {
            button.classList.remove('active');
            textSpan.textContent = '표 수정 켜기';
        }
    }
    
    if (isEditModeMatrix) {
        enableCellEditing();
        addMatrixCellClickListeners();
        // matrix-extra-table 편집 모드 활성화
        toggleMatrixExtraTableEditMode();
        // 매트릭스 제목 편집 모드 활성화
        setMatrixTitleEditable(true);
    } else {
        disableCellEditing();
        // matrix-extra-table 편집 모드 비활성화
        toggleMatrixExtraTableEditMode();
        // 매트릭스 제목 편집 모드 비활성화
        setMatrixTitleEditable(false);
    }
}

// 교과목 관리 탭 수정모드 토글
function toggleEditModeCourses() {
    if (!requireEditor()) return;
    isEditMode = !isEditMode;
    const button = document.getElementById('editModeToggleCourses');
    const textSpan = document.getElementById('editModeTextCourses');
    
    if (isEditMode) {
        // 수정모드 활성화
        button.classList.add('active');
        textSpan.textContent = '표 수정 끄기';
        enableCellEditing();
    } else {
        // 수정모드 비활성화
        button.classList.remove('active');
        textSpan.textContent = '표 수정 켜기';
        disableCellEditing();
    }
}

// 셀 편집 활성화 (이벤트 리스너 중복 등록 방지)
function enableCellEditing() {
    const tables = document.querySelectorAll('table');
    tables.forEach(table => {
        // matrix-extra-table은 별도 처리하므로 제외
        if (table.classList.contains('matrix-extra-table')) {
            return;
        }
        
        const cells = table.querySelectorAll('td');
        cells.forEach((cell, index) => {
            // 매트릭스 테이블의 데이터 셀(data-course-name 속성이 있는 셀)은 건드리지 않음
            // 이미 개별적으로 이벤트 리스너가 추가되어 있음
            if (cell.hasAttribute('data-course-name')) {
                return;
            }
            
            // onclick 속성이 이미 설정된 셀도 건드리지 않음
            if (cell.onclick) {
                return;
            }
            
            if (!cell.classList.contains('no-edit')) {
                cell.classList.add('editable-cell');
                
                // 이벤트 리스너 중복 등록 방지: 동일한 함수 참조 사용
                const existingHandler = cell._clickHandler;
                if (existingHandler) {
                    cell.removeEventListener('click', existingHandler);
                }
                
                // 새로운 핸들러 함수 생성 및 저장
                const clickHandler = function(event) {
                    handleCellClick(event);
                };
                cell._clickHandler = clickHandler;
                cell.addEventListener('click', clickHandler);
                
            } else {
            }
        });
    });
}

// 매트릭스 테이블에 직접 클릭 이벤트 추가 (더 이상 사용하지 않음)
function addMatrixCellClickListeners() {
    // 이 함수는 더 이상 사용하지 않습니다.
    // 매트릭스 셀에 직접 이벤트 리스너가 추가되므로 불필요합니다.
}


// 간단한 매트릭스 셀 클릭 처리 (삭제된 과목 포함)
function handleMatrixCellClickSimple(cell) {
    if (!isEditModeMatrix) {
        return;
    }
    
    // 데이터 속성에서 정보 가져오기
    const courseName = cell.getAttribute('data-course-name');
    const colIndex = parseInt(cell.getAttribute('data-col-index'));
    const courseId = cell.getAttribute('data-course-id');
    const isDeleted = cell.getAttribute('data-is-deleted') === 'true';
    
    if (!courseName || colIndex === undefined) {
        return;
    }
    
    // 삭제된 과목이면 deletedCoursesData에서, 아니면 courses에서 찾기
    let course;
    if (isDeleted && courseId) {
        course = deletedCoursesData[courseId];
        
        // deletedCoursesData에 없으면 getCurrentDiffSummary에서 찾기
        if (!course) {
            const diffSummary = getCurrentDiffSummary();
            const deletedEntry = diffSummary.find(entry => 
                entry.type === '삭제' && entry.course && entry.course.id === courseId
            );
            if (deletedEntry) {
                course = deletedEntry.course;
                // deletedCoursesData에 추가
                deletedCoursesData[courseId] = course;
                if (!course.matrixValues && matrixData[course.courseName]) {
                    course.matrixValues = [...matrixData[course.courseName]];
                } else if (!course.matrixValues) {
                    course.matrixValues = new Array(18).fill(0);
                }
            }
        }
        
        if (!course) {
            return;
        }
    } else {
        course = courses.find(c => c.id === courseId || c.courseName === courseName);
        
        // 과목을 찾지 못한 경우 추가 시도
        if (!course && courseName) {
            // 과목명으로만 다시 시도
            course = courses.find(c => c.courseName === courseName);
        }
    }
    
    if (!course) {
        // 과목을 찾지 못한 경우 기본 과목 객체 생성
        if (courseName) {
            course = { 
                courseName: courseName, 
                id: courseId || courseName,
                matrixValues: new Array(18).fill(0)
            };
        } else {
            return;
        }
    }
    
    // 순환 편집: 빈 값 → ● → ◐ → 빈 값
    let currentValue = 0;
    
    // 삭제된 과목의 경우 deletedCoursesData에서 현재 값을 가져옴
    if (isDeleted && course.id && deletedCoursesData[course.id]) {
        // matrixValues가 없으면 초기화
        if (!deletedCoursesData[course.id].matrixValues) {
            deletedCoursesData[course.id].matrixValues = new Array(18).fill(0);
        }
        
        // 먼저 data-current-value 속성 확인
        const storedValue = cell.getAttribute('data-current-value');
        if (storedValue !== null) {
            currentValue = parseFloat(storedValue);
        } else {
            currentValue = deletedCoursesData[course.id].matrixValues[colIndex] || 0;
        }
    } else {
        // 일반 과목의 경우 cell의 내용에서 판단
        const originalContent = cell.innerHTML;
        console.log('originalContent:', originalContent);
        
        // matrix-mark-removed 클래스가 있으면 삭제된 상태로 간주 (값이 0)
        if (originalContent.includes('matrix-mark-removed')) {
            currentValue = 0;
        } else if (originalContent.includes('●')) {
            currentValue = 1;
        } else if (originalContent.includes('◐')) {
            currentValue = 0.5;
        } else {
            // data-current-value 속성도 확인
            const storedValue = cell.getAttribute('data-current-value');
            if (storedValue !== null) {
                currentValue = parseFloat(storedValue);
            }
        }
    }
    
    
    let newMatrixValue = 0;
    let newDisplayContent = '';
    let markClass = '';
    
    // 색상 결정 - 추가된/수정된 과목인지 확인
    const diffSummary = getCurrentDiffSummary();
    const courseDiff = diffSummary.find(entry => 
        entry.course && entry.course.id === course.id
    );
    const isAddedCourse = courseDiff && courseDiff.type === '추가';
    const isModifiedCourse = courseDiff && courseDiff.type === '수정';
    
    let colorStyle = '';
    
    // 삭제된 과목은 빨간색
    if (isDeleted) {
        colorStyle = 'style="color: #e74c3c;"';
    }
    // 추가된 과목은 녹색
    else if (isAddedCourse) {
        colorStyle = 'style="color: #27ae60;"';
    }
    // 수정된 과목은 검은색
    else if (isModifiedCourse) {
        colorStyle = 'style="color: #000000;"';
    }
    // 일반 과목은 카테고리별 색상
    else {
        if (colIndex >= 0 && colIndex <= 3) {
            markClass = 'matrix-mark-thinking';
        } else if (colIndex >= 4 && colIndex <= 10) {
            markClass = 'matrix-mark-design';
        } else if (colIndex >= 11 && colIndex <= 15) {
            markClass = 'matrix-mark-tech';
        } else if (colIndex >= 16 && colIndex <= 17) {
            markClass = 'matrix-mark-practice';
        }
    }
    
    // 초기 값 확인 (수정 흔적 표시용)
    let initialValue = 0;
    if (initialMatrixData[courseName] && initialMatrixData[courseName][colIndex] !== undefined) {
        initialValue = initialMatrixData[courseName][colIndex];
    }
    
    // 순환 토글: 빈 값(0) → ●(1) → ◐(0.5) → 빈 값(0)
    let popupMessage = '';
    let additionalClass = '';
    
    console.log('handleMatrixCellClickSimple - currentValue:', currentValue, 'courseName:', courseName, 'colIndex:', colIndex);
    
    if (currentValue === 0) {
        newMatrixValue = 1;  // ●
        
        // 초기에 값이 없었던 곳에 새로 추가된 점인지 확인
        if (initialValue === 0) {
            additionalClass = 'matrix-mark-new';  // 새로 추가된 점 - 파란색
        }
        
        newDisplayContent = colorStyle ? 
            `<span class="matrix-mark ${additionalClass}" ${colorStyle}>●</span>` : 
            `<span class="matrix-mark ${markClass} ${additionalClass}">●</span>`;
        popupMessage = `${course.courseName} - ${performanceCriteria[colIndex]}: ● (주요)`;
    } else if (currentValue === 1) {
        newMatrixValue = 0.5;  // ◐
        
        // 초기에 값이 없었던 곳에 새로 추가된 점인지 확인
        if (initialValue === 0) {
            additionalClass = 'matrix-mark-new';  // 새로 추가된 점 - 파란색
        }
        
        newDisplayContent = colorStyle ? 
            `<span class="matrix-mark ${additionalClass}" ${colorStyle}>◐</span>` : 
            `<span class="matrix-mark ${markClass} ${additionalClass}">◐</span>`;
        popupMessage = `${course.courseName} - ${performanceCriteria[colIndex]}: ◐ (보조)`;
    } else if (currentValue === 0.5) {
        newMatrixValue = 0;  // 빈 값
        
        // 초기에 값이 있었는데 삭제된 경우 회색으로 흔적 표시
        if (initialValue > 0) {
            const removedSymbol = (initialValue === 1 || initialValue === 2) ? '●' : '◐';
            newDisplayContent = `<span class="matrix-mark matrix-mark-removed" style="color: #999999;">${removedSymbol}</span>`;
            popupMessage = `${course.courseName} - ${performanceCriteria[colIndex]}: 삭제됨 (원래: ${removedSymbol})`;
        } else {
            newDisplayContent = '';
            popupMessage = `${course.courseName} - ${performanceCriteria[colIndex]}: 비어있음`;
        }
    } else {
        newMatrixValue = 0;  // 빈 값
        
        // 초기에 값이 있었는데 삭제된 경우 회색으로 흔적 표시
        if (initialValue > 0) {
            const removedSymbol = (initialValue === 1 || initialValue === 2) ? '●' : '◐';
            newDisplayContent = `<span class="matrix-mark matrix-mark-removed" style="color: #999999;">${removedSymbol}</span>`;
            popupMessage = `${course.courseName} - ${performanceCriteria[colIndex]}: 삭제됨 (원래: ${removedSymbol})`;
        } else {
            newDisplayContent = '';
            popupMessage = `${course.courseName} - ${performanceCriteria[colIndex]}: 비어있음`;
        }
    }
    
    
    // 매트릭스 데이터 업데이트
    if (colIndex >= 0 && colIndex < 18) {
        // 삭제된 과목인 경우 deletedCoursesData를 직접 업데이트
        if (isDeleted && course.id && deletedCoursesData[course.id]) {
            if (!deletedCoursesData[course.id].matrixValues) {
                // 기존 값이 없으면 새로 생성
                deletedCoursesData[course.id].matrixValues = new Array(18).fill(0);
            }
            deletedCoursesData[course.id].matrixValues[colIndex] = newMatrixValue;
            
            // localStorage에 저장
            localStorage.setItem('deletedCoursesData', JSON.stringify(deletedCoursesData));
        } else {
            // 일반 과목의 경우 기존 로직 사용
            // 임시 저장소에 먼저 저장
            if (!tempMatrixData[courseName]) {
                // 기존 데이터가 있으면 복사, 없으면 새로 생성
                tempMatrixData[courseName] = matrixData[courseName] ? 
                    [...matrixData[courseName]] : new Array(18).fill(0);
            }
            tempMatrixData[courseName][colIndex] = newMatrixValue;
            
            // 실제 데이터에도 반영
            if (!matrixData[courseName]) {
                matrixData[courseName] = new Array(18).fill(0);
            }
            matrixData[courseName][colIndex] = newMatrixValue;
        }
    }
    
    // 셀 내용 업데이트
    cell.innerHTML = newDisplayContent;
    
    // 시각적 피드백 (임시로 배경색 변경)
    cell.style.backgroundColor = '#fff3cd';
    setTimeout(() => {
        cell.style.backgroundColor = '';
    }, 300);
    
    // 셀의 속성 업데이트 (모든 과목에 대해)
    cell.setAttribute('data-current-value', newMatrixValue);
    
    // 삭제된 과목인 경우 변경사항이 지속되도록 확인
    
    // 매트릭스 변경이력 추가
    const criteriaName = performanceCriteria[colIndex];
    const oldValueText = (currentValue === 1 || currentValue === 2) ? '●' : currentValue === 0.5 ? '◐' : '없음';
    const newValueText = (newMatrixValue === 1 || newMatrixValue === 2) ? '●' : newMatrixValue === 0.5 ? '◐' : '없음';
    
    if (currentValue !== newMatrixValue) {
        // 초기값과 비교하여 실제 변경사항인지 확인
        const initialValue = initialMatrixData[course.courseName] ? 
            initialMatrixData[course.courseName][colIndex] : 0;
        
        // 초기값과 다른 경우에만 임시 변경이력에 추가
        if (newMatrixValue !== initialValue) {
            const tempEntry = {
                timestamp: new Date().toLocaleString('ko-KR'),
                type: '매트릭스 수정',
                courseName: course.courseName,
                courseId: course.id,
                changes: [{
                    field: criteriaName,
                    before: oldValueText,
                    after: newValueText,
                    colIndex: colIndex,
                    oldValue: currentValue,
                    newValue: newMatrixValue
                }]
            };
            
            // 같은 과목의 같은 컬럼에 대한 기존 임시 변경이력이 있으면 제거
            tempMatrixChangeHistory = tempMatrixChangeHistory.filter(item => 
                !(item.courseId === course.id && 
                  item.changes[0].colIndex === colIndex)
            );
            
            tempMatrixChangeHistory.unshift(tempEntry);
        } else {
            // 초기값으로 되돌아간 경우 임시 변경이력에서 제거
            tempMatrixChangeHistory = tempMatrixChangeHistory.filter(item => 
                !(item.courseId === course.id && 
                  item.changes[0].colIndex === colIndex)
            );
        }
        
        // 변경이력 패널 즉시 업데이트
        renderChangeHistoryPanel();
    }
    
    // 수정 내용 팝업 표시
    showToast(popupMessage);
    
    // 교과목 테이블 업데이트 (필요한 경우만)
    // renderCourses();
    
    // 매트릭스 테이블 다시 렌더링하지 않음
    // 셀만 업데이트했으므로 전체를 다시 그릴 필요 없음
    // renderMatrix();
    
}

// 셀 편집 비활성화 (이벤트 리스너 중복 등록 방지)
function disableCellEditing() {
    const tables = document.querySelectorAll('table');
    tables.forEach(table => {
        const cells = table.querySelectorAll('td');
        cells.forEach(cell => {
            cell.classList.remove('editable-cell');
            
            // 저장된 핸들러 함수로 이벤트 리스너 제거
            const existingHandler = cell._clickHandler;
            if (existingHandler) {
                cell.removeEventListener('click', existingHandler);
                delete cell._clickHandler;
            }
        });
    });
    
    // 모든 편집 중인 셀을 원래 상태로 복원
    const editingCells = document.querySelectorAll('.editing-cell');
    editingCells.forEach(cell => {
        const originalContent = cell.getAttribute('data-original-content');
        if (originalContent !== null) {
            cell.innerHTML = originalContent;
            cell.classList.remove('editing-cell');
            cell.removeAttribute('data-original-content');
        }
    });
}

// 셀 클릭 처리
function handleCellClick(event) {
    const cell = event.target;
    if (cell.classList.contains('editing-cell')) return;
    
    // 매트릭스 테이블의 경우 순환 편집
    if (cell.closest('#matrixTable')) {
        // 매트릭스 편집 모드가 아니면 리턴
        if (!isEditModeMatrix) return;
        
        // 과목명 셀은 편집하지 않음
        const cellIndex = Array.from(cell.parentNode.children).indexOf(cell);
        if (cellIndex === 3) return; // 과목명 셀 (4번째)
        
        // 매트릭스 셀만 순환 편집
        if (cellIndex >= 5) { // 매트릭스 데이터 셀들 (6번째부터)
            // 삭제된 과목인 경우 handleMatrixCellClickSimple 사용
            const isDeleted = cell.getAttribute('data-is-deleted') === 'true';
            if (isDeleted) {
                handleMatrixCellClickSimple(cell);
            } else {
                handleMatrixCellClick(cell);
            }
            return;
        }
        return; // 매트릭스 테이블의 다른 셀들은 편집하지 않음
    }
    
    // 일반 테이블의 경우 isEditMode 체크
    if (!isEditMode) return;
    
    // 이미 편집 중인 다른 셀이 있다면 저장
    const currentEditingCell = document.querySelector('.editing-cell');
    if (currentEditingCell && currentEditingCell !== cell) {
        saveCellEdit(currentEditingCell);
    }
    
    // 일반 테이블 셀 편집 모드 시작
    startCellEdit(cell);
}

// 교과목 관리 셀 편집 시작
function startCellEdit(cell) {
    const originalContent = cell.innerHTML;
    cell.setAttribute('data-original-content', originalContent);
    cell.classList.add('editing-cell');
    
    // 편집 가능한 입력 필드 생성 (셀 전체 영역 사용)
    const input = document.createElement('input');
    input.type = 'text';
    input.value = cell.textContent.trim();
    input.className = 'cell-edit-input';
    

    
    // 입력 필드 이벤트 리스너
    input.addEventListener('blur', () => saveCellEdit(cell));
    input.addEventListener('keydown', (e) => {
        if (e.key === 'Enter') {
            saveCellEdit(cell);
        } else if (e.key === 'Escape') {
            cancelCellEdit(cell);
        }
    });
    
    cell.innerHTML = '';
    cell.appendChild(input);
    input.focus();
    input.select();
}

// 매트릭스 셀 클릭 처리 (임시 저장)
function handleMatrixCellClick(cell) {
    
    const originalContent = cell.innerHTML;
    const row = cell.closest('tr');
    
    // 실제 셀 인덱스 계산 (rowSpan 고려)
    const cells = Array.from(row.children);
    const cellIndex = cells.indexOf(cell);
    
    // 매트릭스 데이터 셀인지 확인 (6번째 셀부터)
    if (cellIndex < 5) {
        return;
    }
    
    // 과목명 찾기 (rowSpan 고려하여 실제 위치 계산)
    let courseName = '';
    let course = null;
    
    // 현재 행에서 과목명 셀 찾기
    const nameCell = row.querySelector('td:nth-child(4)');
    if (nameCell) {
        courseName = nameCell.textContent;
        course = courses.find(c => c.courseName === courseName);
    }
    
    
    if (!course) {
        return;
    }
    
    // 순환 편집: 빈 값 → ● → ◐ → 빈 값 (2점 제거)
    let currentValue = 0;
    if (originalContent.includes('●')) {
        currentValue = 1;
    } else if (originalContent.includes('◐')) {
        currentValue = 0.5;
    }
    
    
    let newMatrixValue = 0;
    let newDisplayContent = '';
    let markClass = '';
    
    // 실제 매트릭스 컬럼 인덱스 계산 (첫 5개 컬럼 제외)
    const matrixColIndex = cellIndex - 5;
    
    if (matrixColIndex >= 0 && matrixColIndex <= 3) {
        markClass = 'matrix-mark-thinking';
    } else if (matrixColIndex >= 4 && matrixColIndex <= 10) {
        markClass = 'matrix-mark-design';
    } else if (matrixColIndex >= 11 && matrixColIndex <= 15) {
        markClass = 'matrix-mark-tech';
    } else if (matrixColIndex >= 16 && matrixColIndex <= 17) {
        markClass = 'matrix-mark-practice';
    }
    
    // 순환 토글: 빈 값(0) → ●(1) → ◐(0.5) → 빈 값(0)
    if (currentValue === 0) {
        newMatrixValue = 1;  // ●
        newDisplayContent = `<span class="matrix-mark ${markClass}">●</span>`;
    } else if (currentValue === 1) {
        newMatrixValue = 0.5;  // ◐
        newDisplayContent = `<span class="matrix-mark ${markClass}">◐</span>`;
    } else if (currentValue === 0.5) {
        newMatrixValue = 0;  // 빈 값
        newDisplayContent = '';
    } else if (currentValue === 2) {
        // 기존 2점 데이터가 있으면 1점으로 변경
        newMatrixValue = 1;  // ●
        newDisplayContent = `<span class="matrix-mark ${markClass}">●</span>`;
    } else {
        newMatrixValue = 0;  // 빈 값
        newDisplayContent = '';
    }
    
    
    // 임시 매트릭스 데이터 업데이트
    if (matrixColIndex >= 0 && matrixColIndex < 18) {
        if (!tempMatrixData[courseName]) {
            // 기존 데이터가 있으면 복사, 없으면 새로 생성
            tempMatrixData[courseName] = matrixData[courseName] ? 
                [...matrixData[courseName]] : new Array(18).fill(0);
        }
        tempMatrixData[courseName][matrixColIndex] = newMatrixValue;
        
        // 실제 데이터에도 반영 (임시 데이터는 버전 저장 시 사용)
        if (!matrixData[courseName]) {
            matrixData[courseName] = new Array(18).fill(0);
        }
        matrixData[courseName][matrixColIndex] = newMatrixValue;
    }
    
    // 셀 내용 업데이트
    cell.innerHTML = newDisplayContent;
    
    // 시각적 피드백 (임시로 배경색 변경)
    cell.style.backgroundColor = '#fff3cd';
    setTimeout(() => {
        cell.style.backgroundColor = '';
    }, 300);
    
    // 매트릭스 변경이력 추가
    const criteriaName = performanceCriteria[matrixColIndex];
    const oldValueText = (currentValue === 2 || currentValue === 1) ? '●' : currentValue === 0.5 ? '◐' : '없음';
    const newValueText = (newMatrixValue === 2 || newMatrixValue === 1) ? '●' : newMatrixValue === 0.5 ? '◐' : '없음';
    
    if (currentValue !== newMatrixValue) {
        // 초기값과 비교하여 실제 변경사항인지 확인
        const initialValue = initialMatrixData[course.courseName] ? 
            initialMatrixData[course.courseName][matrixColIndex] : 0;
        
        // 초기값과 다른 경우에만 임시 변경이력에 추가
        if (newMatrixValue !== initialValue) {
            const tempEntry = {
                timestamp: new Date().toLocaleString('ko-KR'),
                type: '매트릭스 수정',
                courseName: course.courseName,
                courseId: course.id,
                changes: [{
                    field: criteriaName,
                    before: oldValueText,
                    after: newValueText,
                    colIndex: matrixColIndex,
                    oldValue: currentValue,
                    newValue: newMatrixValue
                }]
            };
            
            // 같은 과목의 같은 컬럼에 대한 기존 임시 변경이력이 있으면 제거
            tempMatrixChangeHistory = tempMatrixChangeHistory.filter(item => 
                !(item.courseId === course.id && 
                  item.changes[0].colIndex === matrixColIndex)
            );
            
            tempMatrixChangeHistory.unshift(tempEntry);
        } else {
            // 초기값으로 되돌아간 경우 임시 변경이력에서 제거
            tempMatrixChangeHistory = tempMatrixChangeHistory.filter(item => 
                !(item.courseId === course.id && 
                  item.changes[0].colIndex === matrixColIndex)
            );
        }
        
        // 변경이력 패널 즉시 업데이트
        renderChangeHistoryPanel();
    }
    
    showToast('변경사항이 임시 저장되었습니다. 저장 버튼을 눌러주세요.');
}

// 키보드 단축키로 매트릭스 셀 편집
function handleMatrixKeyboardEdit(event) {
    if (!isEditMode) return;
    
    const activeElement = document.activeElement;
    if (!activeElement || !activeElement.closest('#matrixTable')) return;
    
    const cell = activeElement.closest('td');
    if (!cell) return;
    
    const cellIndex = Array.from(cell.parentNode.children).indexOf(cell);
    if (cellIndex < 5) return; // 매트릭스 데이터 셀만 처리
    
    switch(event.key) {
        case '0':
        case ' ':
            // 빈 값으로 설정
            setMatrixCellValue(cell, 0);
            break;
        case '1':
            // 완전 체크로 설정
            setMatrixCellValue(cell, 1);
            break;
        case '2':
        case '5':
            // 부분 체크로 설정
            setMatrixCellValue(cell, 0.5);
            break;
    }
}

// 매트릭스 셀 값 설정
function setMatrixCellValue(cell, value) {
    const row = cell.closest('tr');
    
    // 실제 셀 인덱스 계산 (rowSpan 고려)
    const cells = Array.from(row.children);
    const cellIndex = cells.indexOf(cell);
    
    // 매트릭스 데이터 셀인지 확인 (6번째 셀부터)
    if (cellIndex < 5) {
        return;
    }
    
    // 과목명 찾기 (rowSpan 고려하여 실제 위치 계산)
    let courseName = '';
    let course = null;
    
    // 현재 행에서 과목명 셀 찾기
    const nameCell = row.querySelector('td:nth-child(4)');
    if (nameCell) {
        courseName = nameCell.textContent;
        course = courses.find(c => c.courseName === courseName);
    }
    
    if (!course) return;
    
    let displayContent = '';
    let markClass = '';
    
    // 실제 매트릭스 컬럼 인덱스 계산 (첫 5개 컬럼 제외)
    const matrixColIndex = cellIndex - 5;
    
    if (matrixColIndex >= 0 && matrixColIndex <= 3) {
        markClass = 'matrix-mark-thinking';
    } else if (matrixColIndex >= 4 && matrixColIndex <= 10) {
        markClass = 'matrix-mark-design';
    } else if (matrixColIndex >= 11 && matrixColIndex <= 15) {
        markClass = 'matrix-mark-tech';
    } else if (matrixColIndex >= 16 && matrixColIndex <= 17) {
        markClass = 'matrix-mark-practice';
    }
    
    if (value === 1) {
        displayContent = `<span class="matrix-mark ${markClass}">●</span>`;
    } else if (value === 0.5) {
        displayContent = `<span class="matrix-mark ${markClass}">◐</span>`;
    }
    
    // 매트릭스 데이터 업데이트
    if (matrixColIndex >= 0 && matrixColIndex < 18) {
        // 임시 저장소에 먼저 저장
        if (!tempMatrixData[courseName]) {
            // 기존 데이터가 있으면 복사, 없으면 새로 생성
            tempMatrixData[courseName] = matrixData[courseName] ? 
                [...matrixData[courseName]] : new Array(18).fill(0);
        }
        tempMatrixData[courseName][matrixColIndex] = value;
        
        // 실제 데이터에도 반영 (임시 데이터는 버전 저장 시 사용)
        if (!matrixData[courseName]) {
            matrixData[courseName] = new Array(18).fill(0);
        }
        matrixData[courseName][matrixColIndex] = value;
    }
    
    cell.innerHTML = displayContent;
    renderCourses();
    renderMatrix();
}

// 셀 편집 저장
function saveCellEdit(cell) {
    const input = cell.querySelector('.cell-edit-input');
    if (!input) return;
    
    const newValue = input.value.trim();
    const originalContent = cell.getAttribute('data-original-content');
    
    // 값이 변경되었는지 확인
    if (newValue !== cell.textContent.trim()) {
        // 매트릭스 테이블의 경우 특별한 처리
        if (cell.closest('#matrixTable')) {
            handleMatrixCellEdit(cell, newValue, originalContent);
        } else {
            // 일반 테이블의 경우
            handleCourseTableEdit(cell, newValue, originalContent);
        }
    } else {
        cell.innerHTML = originalContent;
    }
    
    cell.classList.remove('editing-cell');
    cell.removeAttribute('data-original-content');
}

// 교과목 관리 셀 편집 처리 (임시 저장)
function handleCourseTableEdit(cell, newValue, originalContent) {
    const row = cell.closest('tr');
    const courseIndex = Array.from(row.parentNode.children).indexOf(row);
    const cellIndex = Array.from(row.children).indexOf(cell);
    
    // 필터링된 목록에서 원본 인덱스 찾기
    const list = filteredCourses || courses;
    const course = list[courseIndex];
    if (!course) {
        cell.innerHTML = originalContent;
        return;
    }
    
    // 원본 배열에서 해당 교과목 찾기
    const originalIndex = courses.findIndex(c => 
        c.courseName === course.courseName && 
        c.courseNumber === course.courseNumber
    );
    
    if (originalIndex === -1) {
        cell.innerHTML = originalContent;
        return;
    }
    
    // 임시 저장소에 교과목 데이터 복사 (없으면)
    if (tempCourses.length === 0) {
        tempCourses = JSON.parse(JSON.stringify(courses));
    }
    
    // 셀 위치에 따라 업데이트할 필드 결정
    switch(cellIndex) {
        case 0: // 학년-학기
            tempCourses[originalIndex].yearSemester = newValue;
            break;
        case 1: // 교과목번호
            tempCourses[originalIndex].courseNumber = newValue;
            break;
        case 2: // 과목명
            tempCourses[originalIndex].courseName = newValue;
            // 매트릭스 데이터도 임시 업데이트
            if (tempMatrixData[originalContent]) {
                tempMatrixData[newValue] = tempMatrixData[originalContent];
                delete tempMatrixData[originalContent];
            }
            break;
        case 3: // 담당교수
            tempCourses[originalIndex].professor = newValue;
            break;
        case 4: // 학점
            const credits = parseInt(newValue);
            if (isNaN(credits) || credits < 1) {
                cell.innerHTML = originalContent;
                alert('학점은 1 이상의 숫자여야 합니다.');
                return;
            }
            tempCourses[originalIndex].credits = credits;
            break;
        case 5: // 구분 (카테고리)
            if (!['건축적사고', '설계', '기술', '실무', '기타'].includes(newValue)) {
                cell.innerHTML = originalContent;
                alert('구분은 건축적사고, 설계, 기술, 실무, 기타 중 하나여야 합니다.');
                return;
            }
            tempCourses[originalIndex].category = newValue;
            break;
        case 6: // 필수여부
            if (!['필수', '선택'].includes(newValue)) {
                cell.innerHTML = originalContent;
                alert('필수여부는 필수 또는 선택이어야 합니다.');
                return;
            }
            tempCourses[originalIndex].isRequired = newValue;
            break;
        case 7: // 수행평가기준 (편집 불가)
            cell.innerHTML = originalContent;
            return;
        default:
            cell.innerHTML = originalContent;
            return;
    }
    
    // 성공 메시지
    cell.innerHTML = newValue;
    showToast('변경사항이 임시 저장되었습니다. 저장 버튼을 눌러주세요.');
}

// 셀 편집 취소
function cancelCellEdit(cell) {
    const originalContent = cell.getAttribute('data-original-content');
    if (originalContent !== null) {
        cell.innerHTML = originalContent;
    }
    cell.classList.remove('editing-cell');
    cell.removeAttribute('data-original-content');
}
// 매트릭스 셀 편집 처리 (순환 편집)
function handleMatrixCellEdit(cell, newValue, originalContent) {
    const row = cell.closest('tr');
    const courseName = row.querySelector('td:nth-child(4)').textContent;
    const course = courses.find(c => c.courseName === courseName);
    
    if (!course) {
        cell.innerHTML = originalContent;
        return;
    }
    
    // 행/열 인덱스 계산
    const rowIndex = Array.from(row.parentNode.children).indexOf(row);
    const colIndex = Array.from(cell.parentNode.children).indexOf(cell) - 5; // 첫 5개 컬럼 제외
    
    // 순환 편집: 빈 값 → ● → ◐ → 빈 값
    let currentValue = 0;
    if (originalContent.includes('●')) {
        currentValue = 1;
    } else if (originalContent.includes('◐')) {
        currentValue = 0.5;
    }
    
    let newMatrixValue = 0;
    let newDisplayContent = '';
    
    if (currentValue === 0) {
        newMatrixValue = 1;
        newDisplayContent = '<span class="matrix-mark">●</span>';
    } else if (currentValue === 1) {
        newMatrixValue = 0.5;
        newDisplayContent = '<span class="matrix-mark">◐</span>';
    } else if (currentValue === 0.5) {
        newMatrixValue = 0;
        newDisplayContent = '';
    } else {
        newMatrixValue = 0;
        newDisplayContent = '';
    }
    
    // 매트릭스 셀 수정 로그 출력
    
    // 매트릭스 데이터 업데이트 (임시 저장소와 실제 데이터 모두 업데이트)
    if (colIndex >= 0 && colIndex < 18) {
        // 임시 저장소에 먼저 저장
        if (!tempMatrixData[courseName]) {
            // 기존 데이터가 있으면 복사, 없으면 새로 생성
            tempMatrixData[courseName] = matrixData[courseName] ? 
                [...matrixData[courseName]] : new Array(18).fill(0);
        }
        tempMatrixData[courseName][colIndex] = newMatrixValue;
        
        // 실제 데이터에도 반영
        if (!matrixData[courseName]) {
            matrixData[courseName] = new Array(18).fill(0);
        }
        matrixData[courseName][colIndex] = newMatrixValue;
    }
    
    cell.innerHTML = newDisplayContent;
    showToast('변경사항이 임시 저장되었습니다. 저장 버튼을 눌러주세요.');
}

// 디자인 설정 업데이트
function updateTableDesign() {
    const tableBgColor = document.getElementById('tableBgColor').value;
    const headerBgColor = document.getElementById('headerBgColor').value;
    const headerTextColor = document.getElementById('headerTextColor').value;
    const borderColor = document.getElementById('borderColor').value;
    const fontSize = document.getElementById('fontSize').value + 'px';
    const fontFamily = document.getElementById('fontFamily').value;
    const rowHeight = document.getElementById('rowHeight').value + 'px';
    const cellPadding = document.getElementById('cellPadding').value + 'px';
    const borderWidth = document.getElementById('borderWidth').value + 'px';
    const hoverEffect = document.getElementById('hoverEffect').value;
    
    // 값 표시 업데이트
    document.getElementById('fontSizeValue').textContent = fontSize;
    document.getElementById('rowHeightValue').textContent = rowHeight;
    document.getElementById('cellPaddingValue').textContent = cellPadding;
    document.getElementById('borderWidthValue').textContent = borderWidth;
    
    // CSS 변수로 스타일 적용
    const style = document.documentElement.style;
    style.setProperty('--table-bg-color', tableBgColor);
    style.setProperty('--header-bg-color', headerBgColor);
    style.setProperty('--header-text-color', headerTextColor);
    style.setProperty('--border-color', borderColor);
    style.setProperty('--font-size', fontSize);
    style.setProperty('--font-family', fontFamily);
    style.setProperty('--row-height', rowHeight);
    style.setProperty('--cell-padding', cellPadding);
    style.setProperty('--border-width', borderWidth);
    
    // 호버 효과 적용
    applyHoverEffect(hoverEffect);
    
    // 설정 저장
    designSettings = {
        tableBgColor,
        headerBgColor,
        headerTextColor,
        borderColor,
        fontSize,
        fontFamily,
        rowHeight,
        cellPadding,
        borderWidth,
        hoverEffect
    };
}

// 호버 효과 적용
function applyHoverEffect(effect) {
    const tables = document.querySelectorAll('table');
    tables.forEach(table => {
        const rows = table.querySelectorAll('tr');
        rows.forEach(row => {
            row.classList.remove('hover-shadow', 'hover-border', 'hover-none');
            if (effect === 'shadow') {
                row.classList.add('hover-shadow');
            } else if (effect === 'border') {
                row.classList.add('hover-border');
            } else if (effect === 'none') {
                row.classList.add('hover-none');
            }
        });
    });
}

// 디자인 설정 저장
function saveDesignSettings() {
    // localStorage 사용하지 않음 - 메모리에만 유지하고 버전 저장 시 Firebase에 저장됨
    // designSettings 객체는 이미 updateTableDesign()에서 업데이트됨
    
    showToast('디자인 설정이 저장되었습니다.');
}

// 디자인 설정 불러오기
function loadDesignSettings() {
    // localStorage 사용하지 않음 - Firebase에서만 로드
    // designSettings는 Firebase에서 로드되거나 기본값 사용
    applyDesignSettings();
}

// 디자인 설정 적용
function applyDesignSettings() {
    document.getElementById('tableBgColor').value = designSettings.tableBgColor;
    document.getElementById('headerBgColor').value = designSettings.headerBgColor;
    document.getElementById('headerTextColor').value = designSettings.headerTextColor;
    document.getElementById('borderColor').value = designSettings.borderColor;
    document.getElementById('fontSize').value = parseInt(designSettings.fontSize);
    document.getElementById('fontFamily').value = designSettings.fontFamily;
    document.getElementById('rowHeight').value = parseInt(designSettings.rowHeight);
    document.getElementById('cellPadding').value = parseInt(designSettings.cellPadding);
    document.getElementById('borderWidth').value = parseInt(designSettings.borderWidth);
    document.getElementById('hoverEffect').value = designSettings.hoverEffect;
    
    updateTableDesign();
}

// 디자인 설정 초기화
function resetDesignSettings() {
    if (confirm('기본 디자인으로 복원하시겠습니까?')) {
        designSettings = {
            tableBgColor: '#ffffff',
            headerBgColor: '#2c3e50',
            headerTextColor: '#ffffff',
            borderColor: '#dee2e6',
            fontSize: '14px',
            fontFamily: "'Noto Sans KR', sans-serif",
            rowHeight: '50px',
            cellPadding: '12px',
            borderWidth: '1px',
            hoverEffect: 'background'
        };
        applyDesignSettings();
        // localStorage.removeItem('designSettings'); // localStorage 사용하지 않음
        alert('기본 디자인으로 복원되었습니다.');
    }
}

// 디자인 설정 내보내기
function exportDesignSettings() {
    const dataStr = JSON.stringify(designSettings, null, 2);
    const dataBlob = new Blob([dataStr], {type: 'application/json'});
    const url = URL.createObjectURL(dataBlob);
    const link = document.createElement('a');
    link.href = url;
    link.download = 'design-settings.json';
    link.click();
    URL.revokeObjectURL(url);
}

// 디자인 설정 가져오기
function importDesignSettings() {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = '.json';
    input.onchange = function(e) {
        const file = e.target.files[0];
        if (file) {
            const reader = new FileReader();
            reader.onload = function(e) {
                try {
                    const settings = JSON.parse(e.target.result);
                    designSettings = settings;
                    applyDesignSettings();
                    alert('디자인 설정을 가져왔습니다.');
                } catch (error) {
                    alert('파일 형식이 올바르지 않습니다.');
                }
            };
            reader.readAsText(file);
        }
    };
    input.click();
}

// 탭 전환
function showTab(tabName, event) {
    // 기존 탭 비활성화
    const tabs = document.querySelectorAll('.tab');
    tabs.forEach(tab => tab.classList.remove('active'));
    const contents = document.querySelectorAll('.content');
    contents.forEach(content => content.classList.remove('active'));
    // 선택한 탭 활성화
    document.getElementById(tabName).classList.add('active');
    if (event && event.currentTarget) {
        event.currentTarget.classList.add('active');
    } else {
        // 이벤트 없이(프로그램/초기 로드) 호출돼도 해당 탭 버튼을 활성 표시한다.
        const activeBtn = [...document.querySelectorAll('.tabs .tab')]
            .find(b => (b.getAttribute('onclick') || '').includes("'" + tabName + "'"));
        if (activeBtn) activeBtn.classList.add('active');
    }

    // 탭 전환 시 수정모드 UI만 초기화 (임시 데이터는 유지)
    // resetAllEditModes() 대신 UI만 초기화하는 함수 호출
    resetEditModeUIOnly();

    // 공통가치대응 탭이면 테이블 렌더링
    if (tabName === 'commonValues') {
        // 제목 복원
        const titleElement = document.getElementById('commonValuesTitle');
        if (titleElement && versions[currentVersion]?.commonValuesTab?.commonValuesTitleText) {
            titleElement.textContent = versions[currentVersion].commonValuesTab.commonValuesTitleText;
        }
        // 셀 편집 중이 아닐 때만 테이블 렌더링
        if (!isCommonValuesCellEditing) {
        renderCommonValuesTable();
        }
        updateCommonValuesFontSize(); // 폰트 크기 동기화
        updateColorLegendCommonValues(); // 색상 범례 업데이트
        
        // 🌟 물리 효과 패널 표시 및 효과 재개
        const physicsPanel = document.getElementById('physicsControlPanel');
        if (physicsPanel) {
            physicsPanel.style.display = 'block';
        }
        if (window.physicsEffects) {
            window.physicsEffects.resumeEffects();
        }
        
        // 보기 모드 버튼 초기 상태 설정
        const button = document.getElementById('viewModeToggleCommonValues');
        const text = document.getElementById('viewModeTextCommonValues');
        if (button && text) {
            if (showChangesModeCommonValues) {
                text.textContent = '변경 표시 끄기';
                button.style.background = '#6c757d';
            } else {
                text.textContent = '변경 표시 켜기';
                button.style.background = '#28a745';
            }
        }
    } else {
        // 다른 탭에서는 물리 효과 패널 숨김
        const physicsPanel = document.getElementById('physicsControlPanel');
        if (physicsPanel) {
            physicsPanel.style.display = 'none';
        }
        
        // 물리 효과 일시 정지
        if (window.physicsEffects) {
            window.physicsEffects.pauseEffects();
        }
    }
    
    // 매트릭스 탭 클릭 시 제목 복원
    if (tabName === 'matrix') {
        const titleElement = document.getElementById('matrixTitle');
        if (titleElement && versions[currentVersion]?.matrixTab?.matrixTitleText) {
            titleElement.textContent = versions[currentVersion].matrixTab.matrixTitleText;
        }
        renderMatrix();
    }
    
    // 이수모형 탭 클릭 시 변경이력 처리
    if (tabName === 'curriculum') {
        // 변경이력이 있을 때만 모달 팝업 + 표 갱신
        if (Array.isArray(changeHistory) && changeHistory.length > 0) {
            getCurrentDiffSummary();
            setTimeout(() => {
                renderCurriculumTable();
            }, 100);
        } else {
            getCurrentDiffSummary();
            renderCurriculumTable();
        }
        
        // 색상 기준 스위치 UI 동기화
        const slider = document.getElementById('toggleSliderCurriculum');
        const text = document.getElementById('colorModeTextCurriculum');
        updateColorLegendCurriculum(); // 색상 범례 업데이트
        if (slider && text) {
            if (colorModeBySubjectTypeCurriculum) {
                slider.style.left = '3px';
                slider.style.background = '#6c757d';
                text.textContent = '분야';
            } else {
                slider.style.left = '51px';
                slider.style.background = '#28a745';
                text.textContent = '구분';
            }
        }
        
        // 이동된 교과목이 있으면 화살표 그리기
        setTimeout(() => {
            requestAnimationFrame(() => {
                requestAnimationFrame(() => {
                    const movedCoursesForGhost = getMovedCoursesForGhost();
                    if (movedCoursesForGhost.length > 0) {
                        clearMoveArrows();
                        drawMoveArrows(movedCoursesForGhost);
                    }
                });
            });
        }, 0);
        
        // ResizeObserver 초기화 (탭 전환 시 크기 변경 감지를 위해)
        initResizeObserver();
    }
    
    // 분석 탭 전환 시 차트 재렌더링
    if (tabName === 'analysis') {
        // 약간의 지연을 두어 DOM 렌더링 완료 후 차트 그리기
        setTimeout(() => {
            drawChart();
            drawSubjectTypeChart();
        }, 100);
    }
    
    // 마지막 탭 정보 저장
}

// 교과목 테이블 렌더링
function renderCourses() {
    // 담당교수가 모두 비어 있으면 보기 전용 화면에서 열을 감춘다
    document.getElementById('coursesTable')?.classList.toggle('no-professor', !courses.some(course => course.professor));
    const tbody = document.getElementById('coursesTableBody');
    tbody.innerHTML = '';
    
    // 필터가 적용된 경우 filteredCourses 사용, 아니면 전체 과목 + 삭제된 과목 표시
    let list;
    const diffSummary = getCurrentDiffSummary();
    const deletedCourses = diffSummary.filter(entry => entry.type === '삭제').map(entry => entry.course);
    
    if (filteredCourses !== null && filteredCourses !== undefined) {
        // 필터링이 적용된 경우 - filteredCourses에 이미 삭제된 교과목이 포함되어 있음
        list = filteredCourses;
    } else {
        // 필터링이 적용되지 않은 경우 - 현재 교과목 + 삭제된 교과목 모두 표시
        list = [...courses, ...deletedCourses];
    }
    
    list.forEach((course, idx) => {
        // 원본 배열에서의 인덱스 찾기
        const originalIndex = courses.findIndex(c => c.id === course.id);
        const isDeleted = deletedCourses.some(d => d.id === course.id); // 삭제된 과목인지 확인
        
        // 매트릭스 데이터 가져오기
        const matrixValues = matrixData[course.courseName] || new Array(18).fill(0);
        const performanceCriteria = getPerformanceCriteria(matrixValues);
        
        const row = tbody.insertRow();
        
        // 삭제된 과목인 경우 스타일 적용
        if (isDeleted) {
            row.classList.add('deleted-course-row');
        }
        
        // 변경 상태 확인
        const diffSummary = getCurrentDiffSummary();
        const courseDiff = diffSummary.find(diff => diff.course.id === course.id);
        let courseNameClass = '';
        let rowClass = '';
        if (courseDiff) {
            if (courseDiff.type === '추가') {
                courseNameClass = 'course-added';
                rowClass = 'added-course';
            } else if (courseDiff.type === '수정') {
                courseNameClass = 'course-modified';
                rowClass = 'modified-course';
            } else if (courseDiff.type === '삭제') {
                courseNameClass = 'course-deleted';
                rowClass = 'deleted-course';
            }
        } else if (isDeleted) {
            // 삭제된 교과목인 경우
            courseNameClass = 'course-deleted';
            rowClass = 'deleted-course';
        }
        
        // 행에 클래스 추가
        if (rowClass) {
            row.classList.add(rowClass);
        }
        
        row.innerHTML = `
            <td class="no-edit">${course.yearSemester}</td>
            <td class="no-edit">${course.courseNumber}</td>
            <td class="no-edit course-title-cell"><strong class="${courseNameClass}" ${!isDeleted ? `ondblclick="editCourse(${originalIndex})"` : ''}>${course.courseName}</strong></td>
            <td>${course.professor || '-'}</td>
            <td class="no-edit">${course.credits}</td>
            <td class="no-edit">
                <span class="category-badge badge-${getCategoryClass(course.category)}">${course.category}</span>
            </td>
            <td class="no-edit">
                <span class="subject-type-badge badge-${getSubjectTypeClass(course.subjectType)}">${course.subjectType}</span>
            </td>
            <td class="no-edit">${course.isRequired}</td>
            <td class="performance-criteria no-edit" title="${performanceCriteria.fullText}">${performanceCriteria.detailedText}</td>
            <td class="no-edit">
                ${!isDeleted ? `
                    <button class="btn btn-sm" onclick="editCourse(${originalIndex})" style="font-size: 12px; padding: 5px 10px;">수정</button>
                    <button class="btn btn-sm btn-secondary" onclick="deleteCourse(${originalIndex})" style="font-size: 12px; padding: 5px 10px;">삭제</button>
                ` : ''}
            </td>
        `;
        // 수행평가기준 컬럼에 HTML 적용
        const criteriaCell = row.querySelector('.performance-criteria');
        if (criteriaCell) {
            criteriaCell.innerHTML = performanceCriteria.detailedText;
        }
    });
    
    // 호버 효과 재적용
    if (designSettings.hoverEffect) {
        applyHoverEffect(designSettings.hoverEffect);
    }
    
    // 수정모드가 활성화되어 있다면 셀 편집 기능 활성화
    if (isEditMode) {
        enableCellEditing();
    }
    
    // 컬럼 리사이즈 기능 초기화
    initCoursesTableResize();
    
    // 정렬 이벤트 리스너 초기화 (한 번만)
    if (!window.sortListenersInitialized) {
        initSortListeners();
        window.sortListenersInitialized = true;
    }
}

// 카테고리별 클래스 반환
function getCategoryClass(category) {
    switch(category) {
        case '교양': return 'category-liberal';
        case '건축적사고': return 'category-thinking';
        case '설계': return 'category-design';
        case '기술': return 'category-tech';
        case '실무': return 'category-practice';
        case '기타': return 'category-etc';
        default: return '';
    }
}

// 교과목 필터링
function filterCourses() {
    // 체크박스 필터에서 선택된 값들 가져오기
    const selectedYears = [];
    document.querySelectorAll('input[name="yearFilter"]:checked').forEach(cb => {
        selectedYears.push(cb.value);
    });
    
    const selectedSemesters = [];
    document.querySelectorAll('input[name="semesterFilter"]:checked').forEach(cb => {
        selectedSemesters.push(cb.value);
    });
    
    const selectedCategories = [];
    document.querySelectorAll('input[name="categoryFilter"]:checked').forEach(cb => {
        selectedCategories.push(cb.value);
    });
    
    const selectedSubjectTypes = [];
    document.querySelectorAll('input[name="subjectTypeFilter"]:checked').forEach(cb => {
        selectedSubjectTypes.push(cb.value);
    });
    
    const searchInput = document.getElementById('searchInput').value.toLowerCase();
    
    // 변경 상태 필터
    const showAdded = document.getElementById('showAdded').checked;
    const showModified = document.getElementById('showModified').checked;
    const showDeleted = document.getElementById('showDeleted').checked;
    const showUnchanged = document.getElementById('showUnchanged').checked;
    
    // 현재 버전의 변경 사항 가져오기
    const diffSummary = getCurrentDiffSummary();
    
    // 모든 변경 상태 필터가 해제되어 있으면 빈 배열 반환
    if (!showAdded && !showModified && !showDeleted && !showUnchanged) {
        filteredCourses = [];
        renderCourses();
        updateStats();
        return;
    }
    
    // 현재 교과목들 필터링
    const currentFilteredCourses = courses.filter(course => {
        const [year, semester] = course.yearSemester.split('-');
        const matchesYear = selectedYears.length === 0 || selectedYears.includes(year);
        const matchesSemester = selectedSemesters.length === 0 || selectedSemesters.includes(semester);
        const matchesCategory = selectedCategories.length === 0 || selectedCategories.includes(course.category);
        const matchesSubjectType = selectedSubjectTypes.length === 0 || selectedSubjectTypes.includes(course.subjectType);
        const matchesSearch = !searchInput || 
            course.courseName.toLowerCase().includes(searchInput) ||
            course.professor.toLowerCase().includes(searchInput) ||
            course.courseNumber.toLowerCase().includes(searchInput);
        
        // 변경 상태 필터링
        const courseDiff = diffSummary.find(diff => diff.course.id === course.id);
        let matchesChangeStatus = false;
        if (courseDiff) {
            if (courseDiff.type === '추가' && showAdded) matchesChangeStatus = true;
            else if (courseDiff.type === '수정' && showModified) matchesChangeStatus = true;
        } else if (showUnchanged) {
            matchesChangeStatus = true;
        }
        
        return matchesYear && matchesSemester && matchesCategory && matchesSubjectType && matchesSearch && matchesChangeStatus;
    });
    
    // 삭제된 교과목들 필터링
    const deletedFilteredCourses = showDeleted ? diffSummary
        .filter(diff => diff.type === '삭제')
        .map(diff => diff.course)
        .filter(course => {
            const [year, semester] = course.yearSemester.split('-');
            const matchesYear = selectedYears.length === 0 || selectedYears.includes(year);
            const matchesSemester = selectedSemesters.length === 0 || selectedSemesters.includes(semester);
            const matchesCategory = selectedCategories.length === 0 || selectedCategories.includes(course.category);
            const matchesSubjectType = selectedSubjectTypes.length === 0 || selectedSubjectTypes.includes(course.subjectType);
            const matchesSearch = !searchInput || 
                course.courseName.toLowerCase().includes(searchInput) ||
                course.professor.toLowerCase().includes(searchInput) ||
                course.courseNumber.toLowerCase().includes(searchInput);
            
            return matchesYear && matchesSemester && matchesCategory && matchesSubjectType && matchesSearch;
        }) : [];
    
    // 현재 과목과 삭제된 과목을 합치기
    filteredCourses = [...currentFilteredCourses, ...deletedFilteredCourses];
    
    renderCourses();
    updateStats();
}

// 필터 초기화
function resetFilters() {
    // 체크박스 필터 초기화
    document.querySelectorAll('input[name="yearFilter"]').forEach(cb => cb.checked = false);
    document.querySelectorAll('input[name="semesterFilter"]').forEach(cb => cb.checked = false);
    document.querySelectorAll('input[name="categoryFilter"]').forEach(cb => cb.checked = false);
    document.querySelectorAll('input[name="subjectTypeFilter"]').forEach(cb => cb.checked = false);
    
    // 필터 텍스트 업데이트
    document.getElementById('yearFilterText').textContent = '전체';
    document.getElementById('semesterFilterText').textContent = '전체';
    document.getElementById('categoryFilterText').textContent = '전체';
    document.getElementById('subjectTypeFilterText').textContent = '전체';
    
    document.getElementById('searchInput').value = '';
    
    // 변경 상태 체크박스 모두 체크
    document.getElementById('showAdded').checked = true;
    document.getElementById('showModified').checked = true;
    document.getElementById('showDeleted').checked = true;
    document.getElementById('showUnchanged').checked = true;
    
    filteredCourses = null;
    
    // 정렬 상태도 초기화
    currentSortColumn = null;
    currentSortDirection = 'asc';
    
    // 정렬 아이콘 초기화
    const table = document.getElementById('coursesTable');
    if (table) {
        const headers = table.querySelectorAll('th.sortable');
        headers.forEach(header => {
            header.classList.remove('asc', 'desc');
        });
    }
    
    // 화살표 초기화
    clearMoveArrows();
    
    // 필터 적용
    filterCourses();
}

// 교과목 수정
function editCourse(index) {
    if (!requireEditor()) return;
    editingIndex = index;
    const course = courses[index];
    const form = document.getElementById('courseForm');
    // 학년-학기 분리
    const parts = course.yearSemester.split('-');
    const year = parts[0];
    let semester = parts[1] || '';
    
    // "1/2" 또는 "1,2" 형식 처리
    if (semester === '1/2' || semester === '1,2') {
        semester = '구분없음';
    }
    
    form.year.value = year;
    form.semester.value = semester;
    form.courseNumber.value = course.courseNumber;
    form.courseName.value = course.courseName;
    form.credits.value = course.credits;
    form.category.value = course.category;
    form.subjectType.value = course.subjectType;
    form.isRequired.value = course.isRequired;
    form.professor.value = course.professor || '';
    form.description.value = course.description || '';
    // 모달 제목 항상 '교과목 수정'
    document.querySelector('#courseModal .modal-header h2').textContent = '교과목 수정';
    // 수행평가기준 리스트 표시
    const matrixValues = matrixData[course.courseName] || new Array(18).fill(0);
    const criteriaNames = [
        '건축과 예술 및 과학기술', '세계 건축의 역사와 문화', '한국 건축과 전통', '건축과 사회',
        '형태 및 공간구성', '대지와 외부공간 계획', '안전 설계', '건축재료와 구성방법',
        '건물시스템 통합설계', '건축과 도시설계', '연구기반 종합설계', '구조원리',
        '구조시스템', '환경조절 시스템', '건축설비 시스템', '시공 및 건설관리',
        '프로젝트수행과 건축사무소운영', '건축사법과 건축법 및 관계법령'
    ];
    let listHtml = '<ul style="margin:0; padding-left:18px;">';
    let hasAny = false;
    matrixValues.forEach((value, idx) => {
        if (value > 0) {
            hasAny = true;
            if (value === 1) {
                listHtml += `<li><b>${idx+1}. ${criteriaNames[idx]}</b></li>`;
            } else {
                listHtml += `<li><span class='criteria-partial'>${idx+1}. ${criteriaNames[idx]}</span></li>`;
            }
        }
    });
    if (!hasAny) listHtml += '<li style="color:#bbb;">없음</li>';
    listHtml += '</ul>';
    const criteriaDiv = document.getElementById('coursePerformanceCriteria');
    if (criteriaDiv) criteriaDiv.innerHTML = listHtml;
    showModal('교과목 수정');
}

// 교과목 삭제
function deleteCourse(index) {
    if (!requireEditor()) return;
    const course = courses[index];
    if (confirm(`'${course.courseName}' 과목을 정말 삭제하시겠습니까?`)) {
        // 공통가치대응 표의 셀 데이터 보존
        const currentCommonValuesData = collectCommonValuesTableData();
        
        // 삭제된 과목의 전체 데이터를 보존 (ID를 키로 사용)
        deletedCoursesData[course.id] = JSON.parse(JSON.stringify(course));
        
        // 매트릭스 데이터도 함께 저장
        if (matrixData[course.courseName]) {
            deletedCoursesData[course.id].matrixValues = [...matrixData[course.courseName]];
        } else {
            // 매트릭스 데이터가 없으면 빈 배열로 초기화
            deletedCoursesData[course.id].matrixValues = new Array(18).fill(0);
        }
        
        // localStorage에 저장
        localStorage.setItem('deletedCoursesData', JSON.stringify(deletedCoursesData));
        
        // 삭제 이력 기록
        addChangeHistory('삭제', course.courseName, Object.keys(course).map(k => ({field: k, before: course[k], after: ''})));
        courses.splice(index, 1);
        
        // 공통가치대응 표의 셀 데이터 복원
        commonValuesCellTexts = currentCommonValuesData;
        
        renderCourses();
        renderMatrix();
        // 셀 편집 중이 아닐 때만 테이블 렌더링
        if (!isCommonValuesCellEditing) {
        renderCommonValuesTable(); // 공통가치대응 탭도 즉시 갱신
        }
        updateStats();
        alert('교과목이 삭제되었습니다.');
        renderChangeHistoryPanel();
        
        // 화살표 즉시 업데이트
        setTimeout(() => {
            const movedCoursesForGhost = getMovedCoursesForGhost();
            drawMoveArrows(movedCoursesForGhost);
        }, 10);
    }
}

// 통계 업데이트
function updateStats() {
    // 삭제된 교과목과 고스트 블록을 제외한 활성 교과목만 필터링
    const activeCourses = courses.filter(course => {
        // 삭제된 교과목 제외
        const isDeleted = course.isDeleted === true;
        // 고스트 블록 제외 (원래 위치에서 이동된 교과목의 흔적)
        const isGhost = course.isGhost === true;
        return !isDeleted && !isGhost;
    });
    
    const categoryStats = {
        '교양': activeCourses.filter(c => c.category === '교양').length,
        '건축적사고': activeCourses.filter(c => c.category === '건축적사고').length,
        '설계': activeCourses.filter(c => c.category === '설계').length,
        '기술': activeCourses.filter(c => c.category === '기술').length,
        '실무': activeCourses.filter(c => c.category === '실무').length,
        '기타': activeCourses.filter(c => c.category === '기타').length
    };
    
    // 분석 및 통계 탭의 통계 업데이트
    const totalCreditsEl = document.getElementById('totalCredits');
    const requiredCoursesEl = document.getElementById('requiredCourses');
    const electiveCoursesEl = document.getElementById('electiveCourses');
    const designCoursesEl = document.getElementById('designCourses');
    const designRatioEl = document.getElementById('designRatio');
    
    if (totalCreditsEl) {
        const totalCredits = activeCourses.reduce((sum, course) => sum + course.credits, 0);
        totalCreditsEl.textContent = totalCredits;
    }
    
    if (requiredCoursesEl) {
        const requiredCount = activeCourses.filter(c => c.isRequired === '필수').length;
        requiredCoursesEl.textContent = requiredCount;
    }
    
    if (electiveCoursesEl) {
        const electiveCount = activeCourses.filter(c => c.isRequired === '선택').length;
        electiveCoursesEl.textContent = electiveCount;
    }
    
    if (designCoursesEl) {
        const designCount = activeCourses.filter(c => c.category === '설계').length;
        designCoursesEl.textContent = designCount;
    }
    
    if (designRatioEl) {
        const designCount = activeCourses.filter(c => c.category === '설계').length;
        const ratio = activeCourses.length > 0 ? Math.round((designCount / activeCourses.length) * 100) : 0;
        designRatioEl.textContent = ratio + '%';
    }
    
    drawChart();
    drawSubjectTypeChart();
}
// 매트릭스 테이블 렌더링 (카테고리별 그룹화 반영, 학년-학기 순 정렬)
function renderMatrix() {
    // 매트릭스 제목 업데이트 (편집 중이 아닐 때만)
    const titleElement = document.getElementById('matrixTitle');
    if (titleElement && titleElement.contentEditable !== 'true') {
        // 제목은 버전 데이터에서 가져옴
        const versionTitle = versions[currentVersion]?.matrixTab?.matrixTitleText;
        if (versionTitle) {
            titleElement.textContent = versionTitle;
        } else {
            titleElement.textContent = '수행평가 매트릭스';
        }
    }
    
    const tbody = document.getElementById('matrixTableBody');
    if (!tbody) return;
    tbody.innerHTML = '';
    
    // 필터링된 데이터 사용
    const coursesToRender = filteredMatrixCourses || courses;
    
    // 선택된 학년들 가져오기 (필터링용)
    const selectedYears = [];
    document.querySelectorAll('.matrix-filters input[type="checkbox"][value^="1"], .matrix-filters input[type="checkbox"][value^="2"], .matrix-filters input[type="checkbox"][value^="3"], .matrix-filters input[type="checkbox"][value^="4"], .matrix-filters input[type="checkbox"][value^="5"]').forEach(checkbox => {
        if (checkbox.checked) {
            selectedYears.push(checkbox.value);
        }
    });
    
    // 선택된 필수여부들 가져오기 (필터링용)
    const selectedRequired = [];
    document.querySelectorAll('.matrix-filters input[type="checkbox"][value="필수"], .matrix-filters input[type="checkbox"][value="선택"]').forEach(checkbox => {
        if (checkbox.checked) {
            selectedRequired.push(checkbox.value);
        }
    });
    
    // 삭제된 교과목들 가져오기
    const diffSummary = getCurrentDiffSummary();
    const deletedCourses = diffSummary.filter(entry => entry.type === '삭제').map(entry => entry.course);
    
    // 삭제된 교과목 필터가 선택되어 있는지 확인
    const showDeleted = document.querySelector('.matrix-filters input[value="deleted"]:checked') !== null;
    
    // 삭제된 교과목들도 필터링 적용
    // 단, 이미 coursesToRender에 있는 과목은 제외 (중복 방지)
    const courseIds = new Set(coursesToRender.map(c => c.id));
    const filteredDeletedCourses = showDeleted ? deletedCourses.filter(course => {
        // 이미 렌더링 목록에 있는 과목은 제외
        if (courseIds.has(course.id)) {
            return false;
        }
        const [year] = course.yearSemester.split('-');
        const yearMatch = selectedYears.length === 0 || selectedYears.includes(year);
        const requiredMatch = selectedRequired.length === 0 || selectedRequired.includes(course.isRequired);
        return yearMatch && requiredMatch;
    }) : [];
    
    // 현재 교과목들과 필터링된 삭제된 교과목들을 합치기
    const allCoursesToRender = [...coursesToRender, ...filteredDeletedCourses];
    
    const coursesByCategory = {
        '건축적사고': [],
        '설계': [],
        '기술': [],
        '실무': []
    };
    allCoursesToRender.forEach(course => {
        // 교양과목은 매트릭스에서 제외
        if (course.category === '교양') {
            return;
        }
        if (coursesByCategory[course.category]) {
            coursesByCategory[course.category].push(course);
        }
    });
    
    // 각 카테고리 내에서 학년-학기 순으로 정렬
    Object.keys(coursesByCategory).forEach(category => {
        coursesByCategory[category].sort((a, b) => {
            const [aYear, aSemester] = a.yearSemester.split('-');
            const [bYear, bSemester] = b.yearSemester.split('-');
            
            // 학년 비교
            if (aYear !== bYear) {
                return parseInt(aYear) - parseInt(bYear);
            }
            
            // 학기 비교 (1학기 < 2학기 < 계절학기)
            const semesterOrder = { '1': 1, '2': 2, '계절': 3 };
            return semesterOrder[aSemester] - semesterOrder[bSemester];
        });
    });
    
    // 변경사항 표시 모드에서만 이동된 과목 정보 수집
    let movedCoursesForMatrix = [];
    if (showChangesModeMatrix) {
        movedCoursesForMatrix = getMovedCoursesForMatrix();
    }
    
    Object.entries(coursesByCategory).forEach(([category, categoryCourses]) => {
        if (categoryCourses.length === 0) return;
        
        // 변경사항 적용 모드에서 실제 표시될 과목 수 계산
        let visibleCoursesCount = categoryCourses.length;
        if (!showChangesModeMatrix) {
            visibleCoursesCount = categoryCourses.filter(course => {
                const isDeleted = deletedCourses.some(deletedCourse => deletedCourse.id === course.id);
                return !isDeleted;
            }).length;
            
            // 표시할 과목이 없으면 카테고리 전체 건너뛰기
            if (visibleCoursesCount === 0) return;
        }
        
        let visibleIndex = 0;
        categoryCourses.forEach((course, index) => {
            // 삭제된 교과목인지 먼저 확인
            const isDeleted = deletedCourses.some(deletedCourse => deletedCourse.id === course.id);
            
            // 변경사항 적용 모드에서는 삭제된 과목 건너뛰기
            if (!showChangesModeMatrix && isDeleted) {
                return;
            }
            
            // 추가된 교과목인지 확인
            const courseDiff = diffSummary.find(diff => diff.course.id === course.id);
            const isAdded = courseDiff && courseDiff.type === '추가';
            
            const row = tbody.insertRow();
            const categoryClass = getCategoryClass(course.category);
            row.classList.add(`category-${categoryClass}`);
            if (course.isRequired === '필수') row.classList.add('major-required-row');
            row.setAttribute('data-course-id', course.id);

            // 카테고리 셀: 첫 번째 표시되는 행에만 실제 값
            if (visibleIndex === 0) {
                const categoryCell = row.insertCell();
                categoryCell.textContent = category;
                categoryCell.rowSpan = visibleCoursesCount;
                categoryCell.style.fontWeight = 'bold';
                categoryCell.style.textAlign = 'center';
                categoryCell.style.verticalAlign = 'middle';
            } else {
                // 숨김셀 추가
                const hiddenCell = row.insertCell();
                hiddenCell.style.display = 'none';
            }
            
            visibleIndex++;

            // 이하 기존과 동일하게 셀 추가
            const yearSemCell = row.insertCell();
            yearSemCell.textContent = course.yearSemester;
            const numCell = row.insertCell();
            numCell.textContent = course.courseNumber;
            const nameCell = row.insertCell();
            
            // 변경사항 표시 모드에서 이전 과목명 표시
            if (showChangesModeMatrix) {
                const initialCourse = initialCourses.find(ic => ic.id === course.id);
                if (initialCourse && initialCourse.courseName !== course.courseName) {
                    // 과목명이 변경된 경우
                    nameCell.innerHTML = `
                        <div style="line-height: 1.2;">${course.courseName}</div>
                        <div style="font-size: 10px; color: #999; margin-top: 1px; line-height: 1;">
                            (이전: ${initialCourse.courseName})
                        </div>
                    `;
                } else {
                    nameCell.textContent = course.courseName;
                }
            } else {
                nameCell.textContent = course.courseName;
            }
            
            nameCell.style.cursor = 'pointer';
            nameCell.title = ``;
            nameCell.addEventListener('mouseenter', (e) => showCourseTooltip(e, course));
            nameCell.addEventListener('mouseleave', hideCourseTooltip);
            nameCell.addEventListener('mousemove', moveCourseTooltip);
            
            // 삭제된 과목도 편집 가능하도록 수정
            nameCell.onclick = () => editCourseFromMatrix(course, isDeleted);
            nameCell.classList.add('no-edit');
            
            // 변경사항 표시 모드에서만 교과목 변경 상태에 따른 색상 적용
            if (showChangesModeMatrix) {
                if (courseDiff) {
                    if (courseDiff.type === '추가') {
                        nameCell.classList.add('course-added');
                    } else if (courseDiff.type === '삭제') {
                        nameCell.classList.add('course-deleted');
                    } else if (courseDiff.type === '수정') {
                        nameCell.classList.add('course-modified');
                    }
                } else if (isDeleted) {
                    // 삭제된 교과목 스타일 적용
                    nameCell.classList.add('course-deleted');
                    row.classList.add('deleted-course-row');
                }
            }
            const creditsCell = row.insertCell();
            creditsCell.textContent = course.credits;
            creditsCell.style.textAlign = 'center';

            // 매트릭스 데이터 셀들 추가
            // 삭제된 과목인 경우 deletedCoursesData에서 matrixValues를 가져옴
            let matrixValues;
            if (isDeleted && deletedCoursesData[course.id]) {
                // 삭제된 과목의 매트릭스 값이 없으면 초기화
                if (!deletedCoursesData[course.id].matrixValues) {
                    // 기존 matrixData에서 가져오거나 새로 생성
                    deletedCoursesData[course.id].matrixValues = matrixData[course.courseName] || new Array(18).fill(0);
                }
                matrixValues = deletedCoursesData[course.id].matrixValues;
            } else {
                matrixValues = matrixData[course.courseName] || new Array(18).fill(0);
            }
            matrixValues.forEach((value, colIndex) => {
                const cell = row.insertCell();
                let markClass = '';
                if (colIndex >= 0 && colIndex <= 3) {
                    markClass = 'matrix-mark-thinking';
                } else if (colIndex >= 4 && colIndex <= 10) {
                    markClass = 'matrix-mark-design';
                } else if (colIndex >= 11 && colIndex <= 15) {
                    markClass = 'matrix-mark-tech';
                } else if (colIndex >= 16 && colIndex <= 17) {
                    markClass = 'matrix-mark-practice';
                }
                
                // 초기값 확인 (삭제된 점 흔적 표시용)
                let initialValue = 0;
                if (initialMatrixData[course.courseName] && initialMatrixData[course.courseName][colIndex] !== undefined) {
                    initialValue = initialMatrixData[course.courseName][colIndex];
                }
                
                // 디버그: 변경된 셀 로그 (첫 번째만)
                if (value !== initialValue && !window.matrixDebugLogged) {
                    console.log(`렌더링 시점 - 과목: ${course.courseName}, 컬럼: ${colIndex}`);
                    console.log(`현재값: ${value}, 초기값: ${initialValue}`);
                    console.log(`showChangesModeMatrix: ${showChangesModeMatrix}`);
                    console.log(`파란색 표시 조건: ${showChangesModeMatrix && initialValue !== value}`);
                    window.matrixDebugLogged = true;
                }
                
                // 값이 0이고 초기값이 있었다면 회색으로 흔적 표시 (변경사항 표시 모드에서만)
                if (showChangesModeMatrix && value === 0 && initialValue > 0) {
                    const removedSymbol = (initialValue === 2 || initialValue === 1) ? '●' : '◐';
                    cell.innerHTML = `<span class="matrix-mark matrix-mark-removed" style="color: #999999; opacity: 0.4;">${removedSymbol}</span>`;
                }
                // 값 표시 로직 수정: 2점도 1점으로 표시, 1=●, 0.5=◐
                else if (value === 2 || value === 1) {
                    // 삭제된 과목은 빨간색으로 표시
                    if (isDeleted) {
                        cell.innerHTML = `<span class=\"matrix-mark\" style=\"color: #e74c3c;\">●</span>`;
                    }
                    // 새로 추가된 점은 파란색으로 표시 (변경사항 표시 모드에서만)
                    else if (showChangesModeMatrix && initialValue !== 1 && initialValue !== 2) {
                        cell.innerHTML = `<span class=\"matrix-mark matrix-mark-new\" style=\"color: #007bff;\">●</span>`;
                    }
                    // 추가된 과목은 녹색으로 표시 (변경사항 표시 모드에서만)
                    else if (showChangesModeMatrix && courseDiff && courseDiff.type === '추가') {
                        cell.innerHTML = `<span class=\"matrix-mark\" style=\"color: #27ae60;\">●</span>`;
                    } else {
                        cell.innerHTML = `<span class=\"matrix-mark ${markClass}\">●</span>`;
                    }
                } else if (value === 0.5) {
                    // 삭제된 과목은 빨간색으로 표시
                    if (isDeleted) {
                        cell.innerHTML = `<span class=\"matrix-mark\" style=\"color: #e74c3c;\">◐</span>`;
                    }
                    // 새로 추가된 점은 파란색으로 표시 (변경사항 표시 모드에서만)
                    else if (showChangesModeMatrix && initialValue !== 0.5) {
                        cell.innerHTML = `<span class=\"matrix-mark matrix-mark-new\" style=\"color: #007bff;\">◐</span>`;
                    }
                    // 추가된 과목은 녹색으로 표시 (변경사항 표시 모드에서만)
                    else if (showChangesModeMatrix && courseDiff && courseDiff.type === '추가') {
                        cell.innerHTML = `<span class=\"matrix-mark\" style=\"color: #27ae60;\">◐</span>`;
                    } else {
                        cell.innerHTML = `<span class=\"matrix-mark ${markClass}\">◐</span>`;
                    }
                } else {
                    cell.innerHTML = '';
                }
                cell.setAttribute('data-course-name', course.courseName);
                cell.setAttribute('data-col-index', colIndex);
                cell.setAttribute('data-course-id', course.id);
                cell.setAttribute('data-is-deleted', isDeleted ? 'true' : 'false');
                cell.setAttribute('data-current-value', value);
                
                // onclick 속성 직접 설정 - 모든 과목에 동일한 함수 사용
                cell.style.cursor = 'pointer';
                cell.onclick = function(e) {
                    if (isEditModeMatrix) {
                        // 모든 과목(삭제된 과목 포함)에 대해 handleMatrixCellClickSimple 사용
                        handleMatrixCellClickSimple(this);
                    }
                };
                const headerCell = document.querySelector(`#matrixTable thead tr:last-child th:nth-child(${colIndex + 6})`);
                if (headerCell && headerCell.style.width) {
                    cell.style.width = headerCell.style.width;
                    cell.style.minWidth = headerCell.style.minWidth;
                    cell.style.maxWidth = headerCell.style.maxWidth;
                }
            });
            // 전공필수여부 셀 추가
            const requiredCell = row.insertCell();
            if (course.isRequired === '필수') {
                // 삭제된 교과목인 경우 빨간색으로 표시
                if (isDeleted) {
                    requiredCell.innerHTML = '<span class="major-required-dot" style="color: #e74c3c;">●</span>';
                } else if (showChangesModeMatrix && isAdded) {
                    // 변경사항 표시 모드에서 추가된 교과목인 경우 녹색으로 표시
                    requiredCell.innerHTML = '<span class="major-required-dot matrix-mark-added">●</span>';
                } else {
                    requiredCell.innerHTML = '<span class="major-required-dot">●</span>';
                }
            } else {
                requiredCell.innerHTML = '';
            }
            requiredCell.style.textAlign = 'center';
            requiredCell.classList.add('no-edit');
            requiredCell.style.cursor = 'pointer';
            
            // 필수/선택 토글 핸들러 - 항상 설정하고 내부에서 편집모드 체크
            requiredCell.onclick = function() {
                // 편집 모드일 때만 토글 가능
                if (!isEditModeMatrix) return;
                
                course.isRequired = (course.isRequired === '필수') ? '선택' : '필수';
                
                // 삭제된 과목인 경우 deletedCoursesData도 업데이트
                if (isDeleted && deletedCoursesData[course.id]) {
                    deletedCoursesData[course.id].isRequired = course.isRequired;
                }
                
                // tempCourses에도 업데이트 (임시 저장)
                if (!isDeleted) {
                    const tempCourse = tempCourses.find(c => c.id === course.id);
                    if (tempCourse) {
                        tempCourse.isRequired = course.isRequired;
                    }
                }
                
                // 셀 내용만 업데이트
                if (course.isRequired === '필수') {
                    if (isDeleted) {
                            requiredCell.innerHTML = '<span class="major-required-dot" style="color: #e74c3c;">●</span>';
                        } else {
                            requiredCell.innerHTML = '<span class="major-required-dot">●</span>';
                        }
                    } else {
                        requiredCell.innerHTML = '';
                    }
                    
                    // 전체를 다시 그리지 않고 필요한 부분만 업데이트
                    // renderMatrix();
                    // renderCourses();
                    updateStats();
                    
                    // 임시 저장 메시지
                    showToast('변경사항이 임시 저장되었습니다. 저장 버튼을 눌러주세요.');
                };
        });
    });
    
    // 변경사항 표시 모드에서는 고스트 행과 화살표 기능 일시 비활성화
    // (카테고리 그룹화와 충돌 문제로 인해)
    /*
    if (showChangesModeMatrix && movedCoursesForMatrix.length > 0) {
        // 추후 카테고리 구조를 고려한 고스트 행 구현 필요
    }
    */
    
    // 호버 효과 재적용
    if (designSettings.hoverEffect) {
        applyHoverEffect(designSettings.hoverEffect);
    }
    
    // 수정모드가 활성화되어 있다면 셀 편집 기능 활성화
    if (isEditMode) {
        enableCellEditing();
    }
}

// 차트 그리기
// 캔버스 폭에 맞춰 막대 배치를 계산한다.
// 데스크톱처럼 넉넉한 폭에서는 기존 값(baseMargin/minBar 등)을 그대로 사용하고,
// 모바일처럼 좁아 막대 전체 폭이 캔버스를 넘치는 경우에만 비율을 축소하여 잘림을 방지한다.
function computeBarLayout(canvasWidth, n, baseMargin, spacingRatio, minSpacing, minBar) {
    const sideMargin = baseMargin;
    const availableWidth = canvasWidth - sideMargin * 2;
    let barSpacing = Math.max(minSpacing, availableWidth * spacingRatio);
    let barWidth = Math.max(minBar, (availableWidth - (n - 1) * barSpacing) / n);
    let totalWidth = n * barWidth + (n - 1) * barSpacing;
    const minEdge = 14; // 좁은 화면에서 좌우 최소 여백
    const maxTotal = canvasWidth - minEdge * 2;
    if (totalWidth > maxTotal) {
        const scale = maxTotal / totalWidth; // 전체를 균일 축소해 캔버스 안에 맞춤
        barWidth *= scale;
        barSpacing *= scale;
        totalWidth = n * barWidth + (n - 1) * barSpacing;
    }
    const startX = (canvasWidth - totalWidth) / 2;
    // 라벨 폰트도 좁은 화면에서 축소(데스크톱 폭에서는 16px 유지)
    const labelFont = Math.max(10, Math.round(16 * Math.min(1, canvasWidth / 620)));
    return { startX, barWidth, barSpacing, totalWidth, labelFont };
}

function drawChart() {
    const canvas = document.getElementById('chartCanvas');
    if (!canvas) return;
    
    // 캔버스 크기 동적 조절 - 지연 실행으로 컨테이너 크기 확정 후 계산
    const container = canvas.parentElement;
    if (!container) return;
    
    // 컨테이너가 보이지 않는 경우 지연 실행
    if (container.offsetWidth === 0) {
        setTimeout(() => drawChart(), 100);
        return;
    }
    
    const containerWidth = container.clientWidth - 40; // 패딩 고려
    canvas.width = containerWidth;
    canvas.height = 400;
    
    const ctx = canvas.getContext('2d');
    const categories = ['건축적사고', '설계', '기술', '실무', '기타'];
    
    // 삭제된 교과목과 고스트 블록을 제외한 활성 교과목만 필터링
    const activeCourses = courses.filter(course => {
        const isDeleted = course.isDeleted === true;
        const isGhost = course.isGhost === true;
        return !isDeleted && !isGhost;
    });
    
    // 과목수와 학점수 계산
    const data = [
        activeCourses.filter(c => c.category === '건축적사고').length,
        activeCourses.filter(c => c.category === '설계').length,
        activeCourses.filter(c => c.category === '기술').length,
        activeCourses.filter(c => c.category === '실무').length,
        activeCourses.filter(c => c.category === '기타').length
    ];
    
    const creditsData = [
        activeCourses.filter(c => c.category === '건축적사고').reduce((sum, c) => sum + (parseInt(c.credits) || 0), 0),
        activeCourses.filter(c => c.category === '설계').reduce((sum, c) => sum + (parseInt(c.credits) || 0), 0),
        activeCourses.filter(c => c.category === '기술').reduce((sum, c) => sum + (parseInt(c.credits) || 0), 0),
        activeCourses.filter(c => c.category === '실무').reduce((sum, c) => sum + (parseInt(c.credits) || 0), 0),
        activeCourses.filter(c => c.category === '기타').reduce((sum, c) => sum + (parseInt(c.credits) || 0), 0)
    ];
    
    const colors = ['#1976d2', '#d32f2f', '#f57c00', '#388e3c', '#7b1fa2'];
    const layout = computeBarLayout(canvas.width, data.length, 100, 0.05, 20, 60);
    const { startX, barWidth, barSpacing, labelFont } = layout;
    const valueFont = `bold ${labelFont}px "Noto Sans KR", sans-serif`;
    const maxHeight = 250;
    const maxValue = Math.max(...data, 1);

    ctx.clearRect(0, 0, canvas.width, canvas.height);

    data.forEach((value, index) => {
        const barHeight = (value / maxValue) * maxHeight;
        const x = startX + index * (barWidth + barSpacing);
        const y = canvas.height - 100 - barHeight;

        ctx.fillStyle = colors[index];
        ctx.fillRect(x, y, barWidth, barHeight);

        ctx.fillStyle = '#2c3e50';
        ctx.font = valueFont;
        // 과목수와 학점수를 줄바꿈해서 표시
        const subjectText = `${value}과목`;
        const creditText = `(${creditsData[index]}학점)`;
        const subjectTextWidth = ctx.measureText(subjectText).width;
        const creditTextWidth = ctx.measureText(creditText).width;

        ctx.fillText(subjectText, x + barWidth/2 - subjectTextWidth/2, y - 25);
        ctx.fillText(creditText, x + barWidth/2 - creditTextWidth/2, y - 8);

        ctx.font = valueFont;
        const categoryText = categories[index];
        const categoryTextWidth = ctx.measureText(categoryText).width;
        ctx.fillText(categoryText, x + barWidth/2 - categoryTextWidth/2, canvas.height - 75);
    });
}

// 과목별분류 차트 그리기
function drawSubjectTypeChart() {
    const canvas = document.getElementById('subjectTypeChartCanvas');
    if (!canvas) return;
    
    // 캔버스 크기 동적 조절 - 지연 실행으로 컨테이너 크기 확정 후 계산
    const container = canvas.parentElement;
    if (!container) return;
    
    // 컨테이너가 보이지 않는 경우 지연 실행
    if (container.offsetWidth === 0) {
        setTimeout(() => drawSubjectTypeChart(), 100);
        return;
    }
    
    const containerWidth = container.clientWidth - 40; // 패딩 고려
    canvas.width = containerWidth;
    canvas.height = 400;
    
    const ctx = canvas.getContext('2d');
    
    // 삭제된 교과목과 고스트 블록을 제외한 활성 교과목만 필터링
    const activeCourses = courses.filter(course => {
        const isDeleted = course.isDeleted === true;
        const isGhost = course.isGhost === true;
        return !isDeleted && !isGhost;
    });
    
    // 과목별분류 목록 (실제 데이터에서 추출)
    const subjectTypes = [...new Set(activeCourses.map(c => c.subjectType))].filter(type => type && type.trim() !== '');
    const categories = subjectTypes.length > 0 ? subjectTypes : ['이론', '설계', '기술', '디지털', '역사', '사회', '도시', '실무'];
    
    // 과목수와 학점수 계산
    const data = categories.map(type => 
        activeCourses.filter(c => c.subjectType === type).length
    );
    
    const creditsData = categories.map(type => 
        activeCourses.filter(c => c.subjectType === type).reduce((sum, c) => sum + (parseInt(c.credits) || 0), 0)
    );
    
    const colors = ['#1976d2', '#d32f2f', '#f57c00', '#388e3c', '#7b1fa2', '#c2185b', '#ff6f00', '#2e7d32', '#1565c0', '#d84315'];
    const layout = computeBarLayout(canvas.width, categories.length, 100, 0.03, 15, 50);
    const { startX, barWidth, barSpacing, labelFont } = layout;
    const valueFont = `bold ${labelFont}px "Noto Sans KR", sans-serif`;
    const maxHeight = 250;
    const maxValue = Math.max(...data, 1);

    ctx.clearRect(0, 0, canvas.width, canvas.height);

    data.forEach((value, index) => {
        const barHeight = (value / maxValue) * maxHeight;
        const x = startX + index * (barWidth + barSpacing);
        const y = canvas.height - 100 - barHeight;

        ctx.fillStyle = colors[index % colors.length];
        ctx.fillRect(x, y, barWidth, barHeight);

        ctx.fillStyle = '#2c3e50';
        ctx.font = valueFont;
        // 과목수와 학점수를 줄바꿈해서 표시
        const subjectText = `${value}과목`;
        const creditText = `(${creditsData[index]}학점)`;
        const subjectTextWidth = ctx.measureText(subjectText).width;
        const creditTextWidth = ctx.measureText(creditText).width;

        ctx.fillText(subjectText, x + barWidth/2 - subjectTextWidth/2, y - 25);
        ctx.fillText(creditText, x + barWidth/2 - creditTextWidth/2, y - 8);

        ctx.font = valueFont;
        // 긴 텍스트는 줄바꿈 처리
        const categoryText = categories[index];
        if (categoryText.length > 4) {
            const midPoint = Math.ceil(categoryText.length / 2);
            const firstLine = categoryText.substring(0, midPoint);
            const secondLine = categoryText.substring(midPoint);
            const firstLineWidth = ctx.measureText(firstLine).width;
            const secondLineWidth = ctx.measureText(secondLine).width;
            ctx.fillText(firstLine, x + barWidth/2 - firstLineWidth/2, canvas.height - 75);
            ctx.fillText(secondLine, x + barWidth/2 - secondLineWidth/2, canvas.height - 60);
        } else {
            const categoryTextWidth = ctx.measureText(categoryText).width;
            ctx.fillText(categoryText, x + barWidth/2 - categoryTextWidth/2, canvas.height - 75);
        }
    });

    ctx.strokeStyle = '#ddd';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(Math.min(50, startX), canvas.height - 100);
    ctx.lineTo(canvas.width - Math.min(50, startX), canvas.height - 100);
    ctx.stroke();
}

// 모달 관련 함수
function showModal(title = '교과목 추가') {
    if (!requireEditor()) return;
    document.getElementById('courseModal').style.display = 'block';
    document.body.classList.add('modal-open');
    document.querySelector('#courseModal .modal-header h2').textContent = title;
}
function closeModal() {
    document.getElementById('courseModal').style.display = 'none';
    document.getElementById('courseForm').reset();
    document.querySelector('#courseModal .modal-header h2').textContent = '교과목 추가';
    editingIndex = -1;
}

// X 버튼 클릭 시 확인 없이 닫기
function confirmCloseModal() {
    closeModal();
}

// 교과목 추가/수정 처리
function handleCourseSubmit(e) {
    e.preventDefault();
    if (!requireEditor()) return;
    const formData = new FormData(e.target);
    const form = e.target;
    // 학년-학기 조합
    const year = formData.get('year');
    const semester = formData.get('semester');
    let yearSemesterDisplay = '';
    if (semester === '구분없음') {
        yearSemesterDisplay = `${year}-1/2`;
    } else if (semester === '계절') {
        yearSemesterDisplay = `${year}-계절`;
    } else {
        yearSemesterDisplay = `${year}-${semester}`;
    }
    const course = {
        yearSemester: yearSemesterDisplay,
        courseNumber: form.courseNumber.value,
        courseName: form.courseName.value,
        credits: parseInt(form.credits.value),
        category: form.category.value,
        subjectType: form.subjectType.value,
        isRequired: form.isRequired.value,
        professor: form.professor.value,
        description: form.description.value
    };
    
    // 삭제된 과목 편집 처리
    if (editingIndex === -999 && editingDeletedCourseId) {
        // 삭제된 과목의 데이터 업데이트
        const oldCourse = deletedCoursesData[editingDeletedCourseId];
        course.id = oldCourse.id; // ID 유지
        
        // 변경된 필드만 추출
        const changes = [];
        for (const key of Object.keys(course)) {
            if (course[key] !== oldCourse[key]) {
                changes.push({field: key, before: oldCourse[key], after: course[key]});
            }
        }
        
        // 삭제된 과목 데이터 업데이트
        deletedCoursesData[editingDeletedCourseId] = course;
        
        // 매트릭스 데이터도 함께 업데이트
        if (oldCourse.courseName !== course.courseName) {
            // 과목명이 변경된 경우
            if (matrixData[oldCourse.courseName]) {
                matrixData[course.courseName] = matrixData[oldCourse.courseName];
                // 이전 과목명의 데이터도 보존
            }
            // deletedCoursesData에도 매트릭스 데이터 업데이트
            if (deletedCoursesData[editingDeletedCourseId].matrixValues) {
                // 기존 매트릭스 값 유지
            } else if (matrixData[course.courseName]) {
                deletedCoursesData[editingDeletedCourseId].matrixValues = [...matrixData[course.courseName]];
            }
        }
        
        // 임시 저장소에도 저장 (버전 저장 시 반영되도록)
        localStorage.setItem('deletedCoursesData', JSON.stringify(deletedCoursesData));
        
        if (changes.length > 0) {
            addChangeHistory('수정(삭제된 과목)', oldCourse.courseName, changes);
        }
        
        // 렌더링 업데이트
        renderCourses();
        renderMatrix();
        renderCurriculumTable();
        if (!isCommonValuesCellEditing) {
            renderCommonValuesTable();
        }
        updateStats();
        closeModal();
        renderChangeHistoryPanel();
        
        showToast('삭제된 교과목이 수정되었습니다. 저장 버튼을 눌러주세요.');
        editingIndex = -1;
        editingDeletedCourseId = null;
        return; // 여기서 함수 종료
    } 
    // 기존 course 객체가 있으면 id 복사
    else if (typeof editingIndex !== 'undefined' && editingIndex !== null && courses[editingIndex] && courses[editingIndex].id) {
        course.id = courses[editingIndex].id;
    } else if (!course.id) {
        course.id = generateUniqueId();
    }
    
    if (editingIndex === -1) {
        courses.push(course);
        // 새 교과목에 대한 매트릭스 데이터 초기화
        matrixData[course.courseName] = new Array(18).fill(0);
        // 추가 이력 기록
        addChangeHistory('추가', course.courseName, Object.keys(course).map(k => ({field: k, before: '', after: course[k]})));
        alert('교과목이 추가되었습니다.');
    } else if (editingIndex >= 0) {
        const oldCourse = courses[editingIndex];
        const oldCourseName = oldCourse.courseName;
        // 변경된 필드만 추출
        const changes = [];
        for (const key of Object.keys(course)) {
            if (course[key] !== oldCourse[key]) {
                changes.push({field: key, before: oldCourse[key], after: course[key]});
            }
        }
        if (changes.length > 0) {
            addChangeHistory('수정', oldCourse.courseName, changes);
        }
        courses[editingIndex] = course;
        // 과목명이 변경된 경우 매트릭스 데이터도 업데이트
        if (oldCourseName !== course.courseName) {
            if (matrixData[oldCourseName]) {
                matrixData[course.courseName] = matrixData[oldCourseName];
                // 이전 과목명의 데이터도 보존 (삭제하지 않음)
                // delete matrixData[oldCourseName];
            } else {
                matrixData[course.courseName] = new Array(18).fill(0);
            }
        }
        alert('교과목이 수정되었습니다.');
        editingIndex = -1;
    }
    resetFilters();
    renderCourses();
    renderMatrix();
    renderCurriculumTable(); // 이수모형표 업데이트 추가
    // 셀 편집 중이 아닐 때만 테이블 렌더링
    if (!isCommonValuesCellEditing) {
    renderCommonValuesTable(); // 공통가치대응표 업데이트 추가
    }
    updateStats();
    closeModal();
    renderChangeHistoryPanel();
    
    // 새로 생성된 교과목 블록에 현재 설정된 글씨 크기 적용
    setTimeout(() => {
        updateCurriculumFontSize();
        
        // 화살표 즉시 업데이트
        const movedCoursesForGhost = getMovedCoursesForGhost();
        drawMoveArrows(movedCoursesForGhost);
    }, 100);
}

// 컬럼 리사이즈 기능 초기화 (최소폭 제한 없이 텍스트에 맞게)
function initColumnResize() {
    const table = document.getElementById('matrixTable');
    if (!table) return;
    // 기존 리사이저 제거
    const existingResizers = table.querySelectorAll('.column-resizer');
    existingResizers.forEach(r => r.remove());
    const resizableHeaders = table.querySelectorAll('th.resizable');
    resizableHeaders.forEach((th, index) => {
        const resizer = document.createElement('div');
        resizer.className = 'column-resizer';
        th.appendChild(resizer);
        let startX = 0;
        let startWidth = 0;
        let currentTh = th;
        let isResizing = false;
        resizer.addEventListener('mousedown', function(e) {
            e.preventDefault();
            e.stopPropagation();
            startX = e.pageX;
            startWidth = currentTh.offsetWidth;
            isResizing = true;
            document.body.classList.add('resizing');
            resizer.classList.add('active');
            document.addEventListener('mousemove', handleMouseMove);
            document.addEventListener('mouseup', handleMouseUp);
        });
        function handleMouseMove(e) {
            if (!isResizing) return;
            const diff = e.pageX - startX;
            const newWidth = Math.max(10, startWidth + diff); // 최소 10px
            // 해당 컬럼의 모든 셀 너비 조정
            const colIndex = Array.from(currentTh.parentNode.children).indexOf(currentTh);
            const allCells = table.querySelectorAll(`tbody tr td:nth-child(${colIndex + 1})`);
            allCells.forEach(cell => {
                cell.style.width = newWidth + 'px';
                cell.style.minWidth = 'unset';
                cell.style.maxWidth = 'unset';
            });
            currentTh.style.width = newWidth + 'px';
            currentTh.style.minWidth = 'unset';
            currentTh.style.maxWidth = 'unset';
        }
        function handleMouseUp() {
            isResizing = false;
            document.body.classList.remove('resizing');
            resizer.classList.remove('active');
            document.removeEventListener('mousemove', handleMouseMove);
            document.removeEventListener('mouseup', handleMouseUp);
        }
    });
}

// 교과목 관리 테이블 컬럼 리사이즈 기능 초기화
function initCoursesTableResize() {
    const table = document.getElementById('coursesTable');
    if (!table) return;
    
    // 기존 리사이저 제거
    const existingResizers = table.querySelectorAll('.column-resizer');
    existingResizers.forEach(r => r.remove());
    
    const resizableHeaders = table.querySelectorAll('th.resizable');
    resizableHeaders.forEach((th, index) => {
        const resizer = document.createElement('div');
        resizer.className = 'column-resizer';
        th.appendChild(resizer);
        
        let startX = 0;
        let startWidth = 0;
        let currentTh = th;
        let isResizing = false;
        
        resizer.addEventListener('mousedown', function(e) {
            e.preventDefault();
            e.stopPropagation();
            startX = e.pageX;
            startWidth = currentTh.offsetWidth;
            isResizing = true;
            document.body.classList.add('resizing');
            resizer.classList.add('active');
            document.addEventListener('mousemove', handleMouseMove);
            document.addEventListener('mouseup', handleMouseUp);
        });
        
        function handleMouseMove(e) {
            if (!isResizing) return;
            const diff = e.pageX - startX;
            const newWidth = Math.max(50, startWidth + diff); // 최소 50px
            
            // 해당 컬럼의 모든 셀 너비 조정
            const colIndex = Array.from(currentTh.parentNode.children).indexOf(currentTh);
            const allCells = table.querySelectorAll(`tbody tr td:nth-child(${colIndex + 1})`);
            allCells.forEach(cell => {
                cell.style.width = newWidth + 'px';
                cell.style.minWidth = 'unset';
                cell.style.maxWidth = 'unset';
            });
            currentTh.style.width = newWidth + 'px';
            currentTh.style.minWidth = 'unset';
            currentTh.style.maxWidth = 'unset';
        }
        
        function handleMouseUp() {
            isResizing = false;
            document.body.classList.remove('resizing');
            resizer.classList.remove('active');
            document.removeEventListener('mousemove', handleMouseMove);
            document.removeEventListener('mouseup', handleMouseUp);
        }
    });
}

// Ctrl+S: 편집 중이면 현재 버전에 저장
document.addEventListener('keydown', function(event) {
    if (!(event.ctrlKey || event.metaKey) || event.key.toLowerCase() !== 's' || !isEditor) return;
    event.preventDefault();
    if (document.activeElement) document.activeElement.blur(); // 입력 중인 칸을 먼저 반영
    saveCurrentVersion();
});

// Esc로 버전 창 닫기 (과목 입력 창은 입력 내용이 사라지므로 제외)
document.addEventListener('keydown', function(event) {
    if (event.key !== 'Escape' || event.isComposing) return;
    if (document.getElementById('versionSaveModal').style.display === 'block') closeVersionSaveModal();
    else if (document.getElementById('versionManagerModal').style.display === 'block') closeVersionManager();
});

// 모달 외부 클릭 시 닫기 - 외부 클릭 시 아무 반응 없음
window.onclick = function(event) {
    const modal = document.getElementById('courseModal');
    if (event.target === modal) {
        // 외부 클릭 시 아무 작업도 하지 않음
        // 모달을 닫지 않고 유지
        return;
    }
}

// 페이지 로드 시 초기화
window.onload = function() {
    console.log('페이지 로드 시작');
    
    // init() 함수를 먼저 호출하여 데이터 로드
    init();
    
    // 🛡️ 전역 vis-network 오류 방지 시스템 활성화
    if (typeof window.setupGlobalVisNetworkErrorPrevention === 'function') {
        window.setupGlobalVisNetworkErrorPrevention();
    }
    
    // 디버깅용 함수 - 삭제된 과목 데이터 확인
    window.checkDeletedCourses = function() {
        return deletedCoursesData;
    };
    
    // 디버깅용 함수 - 초기 매트릭스 데이터 확인
    window.checkInitialMatrixData = function() {
        console.log('initialMatrixData:', initialMatrixData);
        console.log('currentMatrixData:', matrixData);
        return initialMatrixData;
    };
    
    // 삭제된 과목의 매트릭스 셀 테스트
    window.testDeletedCourseClick = function() {
        const deletedCells = document.querySelectorAll('td[data-is-deleted="true"]');
        if (deletedCells.length > 0 && deletedCells[0].onclick) {
            deletedCells[0].onclick();
        }
    };
    
    // 삭제된 과목 데이터 복구
    window.fixDeletedCourses = function() {
        const diffSummary = getCurrentDiffSummary();
        const deletedCourses = diffSummary.filter(entry => entry.type === '삭제');
        
        deletedCourses.forEach(entry => {
            const course = entry.course;
            if (course && course.id) {
                if (!deletedCoursesData[course.id]) {
                    deletedCoursesData[course.id] = JSON.parse(JSON.stringify(course));
                }
                
                // matrixValues 확인 및 초기화
                if (!deletedCoursesData[course.id].matrixValues) {
                    if (matrixData[course.courseName]) {
                        deletedCoursesData[course.id].matrixValues = [...matrixData[course.courseName]];
                    } else {
                        deletedCoursesData[course.id].matrixValues = new Array(18).fill(0);
                    }
                }
            }
        });
        
        // localStorage에 저장
        localStorage.setItem('deletedCoursesData', JSON.stringify(deletedCoursesData));
        
        // 매트릭스 다시 렌더링
        renderMatrix();
        
        return deletedCoursesData;
    };
    
    // 교과목 추가/수정 폼 이벤트 리스너
    const courseForm = document.getElementById('courseForm');
    if (courseForm) {
        courseForm.addEventListener('submit', handleCourseSubmit);
    }
    
    // 키보드 이벤트 리스너 추가
    document.addEventListener('keydown', handleMatrixKeyboardEdit);
    
    // 탭 버튼 이벤트 리스너 - onclick과 중복되지 않도록 제거
    // (HTML에 이미 onclick이 있으므로 추가 리스너 불필요)
    
    // 필터 이벤트 리스너 - null 체크 추가
    const yearFilter = document.getElementById('yearFilter');
    if (yearFilter) yearFilter.addEventListener('change', filterCourses);
    
    const semesterFilter = document.getElementById('semesterFilter');
    if (semesterFilter) semesterFilter.addEventListener('change', filterCourses);
    
    const categoryFilter = document.getElementById('categoryFilter');
    if (categoryFilter) categoryFilter.addEventListener('change', filterCourses);
    
    const subjectTypeFilter = document.getElementById('subjectTypeFilter');
    if (subjectTypeFilter) subjectTypeFilter.addEventListener('change', filterCourses);
    
    const searchInput = document.getElementById('searchInput');
    if (searchInput) searchInput.addEventListener('keyup', filterCourses);
    
    // 색상 범례 초기화 (페이지 로드 시)
    setTimeout(() => {
        if (typeof updateColorLegendCurriculum === 'function') {
            updateColorLegendCurriculum();
        }
        if (typeof updateColorLegendCommonValues === 'function') {
            updateColorLegendCommonValues();
        }
    }, 100);
    
    // 변경상태 필터 초기화 (모두 체크된 상태로 시작)
    const showAdded = document.getElementById('showAdded');
    if (showAdded) showAdded.checked = true;
    
    const showModified = document.getElementById('showModified');
    if (showModified) showModified.checked = true;
    
    const showDeleted = document.getElementById('showDeleted');
    if (showDeleted) showDeleted.checked = true;
    
    const showUnchanged = document.getElementById('showUnchanged');
    if (showUnchanged) showUnchanged.checked = true;
    initColumnResize();
    updateFontSize(); // 폰트 사이즈 초기화
    // 매트릭스 탭을 기본으로 표시
    showTab('matrix');
    
    // 화살표 스타일 설정 복원
    const arrowSelector = document.getElementById('arrowStyleSelector');
    if (arrowSelector) {
        arrowSelector.value = arrowStyle;
    }
    // 창 크기 변경 시 매트릭스 컬럼 폭 재조정
    window.addEventListener('resize', function() {
        if (document.getElementById('matrix').classList.contains('active')) {
            setTimeout(() => {
                initColumnResize();
            }, 100);
        }
    });
    // 최초 로딩 시 버전 버튼 숨김
    const verBtn1 = document.querySelector('button[onclick="showMatrixVersionSaveModal()"]');
    const verBtn2 = document.querySelector('button[onclick="showMatrixVersionManager()"]');
    if (verBtn1) verBtn1.style.display = 'none';
    if (verBtn2) verBtn2.style.display = 'none';
    // 최초 로딩 시 제목 불러오기
    const title = document.getElementById('matrixTitle');
    if (title) {
        // 제목은 버전 데이터에서 가져옴
        const versionTitle = versions[currentVersion]?.matrixTab?.matrixTitleText;
        if (versionTitle) title.textContent = versionTitle;
        // 초기 로드 시에는 편집 불가능 상태로만 설정 (이벤트 리스너 등록하지 않음)
        title.contentEditable = false;
    }
};
// 매트릭스에서 교과목 수정
function editCourseFromMatrix(course, isDeleted = false) {
    if (!requireEditor()) return;
    // 삭제된 과목인 경우 deletedCoursesData에서 찾기
    if (isDeleted) {
        // 삭제된 과목은 editingIndex를 -1로 설정하고 별도 플래그 사용
        editingIndex = -999; // 특수값으로 삭제된 과목 편집임을 표시
        editingDeletedCourseId = course.id;
    } else {
        // id 기준으로 editingIndex 찾기 (교과목명 변경에도 id 유지)
        editingIndex = courses.findIndex(c => c.id === course.id);
        editingDeletedCourseId = null;
    }
    const form = document.getElementById('courseForm');
    // 학년-학기 분리
    const parts = course.yearSemester.split('-');
    const year = parts[0];
    let semester = parts[1] || '';
    
    // "1/2" 또는 "1,2" 형식 처리
    if (semester === '1/2' || semester === '1,2') {
        semester = '구분없음';
    }
    
    form.year.value = year;
    form.semester.value = semester;
    form.courseNumber.value = course.courseNumber;
    form.courseName.value = course.courseName;
    form.credits.value = course.credits;
    form.category.value = course.category;
    form.subjectType.value = course.subjectType;
    form.isRequired.value = course.isRequired;
    form.professor.value = course.professor || '';
    form.description.value = course.description || '';
    // 수행평가기준 리스트 표시 (editCourse와 동일하게)
    const matrixValues = matrixData[course.courseName] || new Array(18).fill(0);
    const criteriaNames = [
        '건축과 예술 및 과학기술', '세계 건축의 역사와 문화', '한국 건축과 전통', '건축과 사회',
        '형태 및 공간구성', '대지와 외부공간 계획', '안전 설계', '건축재료와 구성방법',
        '건물시스템 통합설계', '건축과 도시설계', '연구기반 종합설계', '구조원리',
        '구조시스템', '환경조절 시스템', '건축설비 시스템', '시공 및 건설관리',
        '프로젝트수행과 건축사무소운영', '건축사법과 건축법 및 관계법령'
    ];
    let listHtml = '<ul style="margin:0; padding-left:18px;">';
    let hasAny = false;
    matrixValues.forEach((value, idx) => {
        if (value > 0) {
            hasAny = true;
            if (value === 1) {
                listHtml += `<li><b>${idx+1}. ${criteriaNames[idx]}</b></li>`;
            } else {
                listHtml += `<li><span class='criteria-partial'>${idx+1}. ${criteriaNames[idx]}</span></li>`;
            }
        }
    });
    if (!hasAny) listHtml += '<li style="color:#bbb;">없음</li>';
    listHtml += '</ul>';
    const criteriaDiv = document.getElementById('coursePerformanceCriteria');
    if (criteriaDiv) criteriaDiv.innerHTML = listHtml;
    document.querySelector('#courseModal .modal-header h2').textContent = '교과목 수정';
    showModal('교과목 수정');
}

// 전체 화면 토글
function toggleFullscreen() {
    const matrixContent = document.getElementById('matrix');
    const fullscreenText = document.getElementById('fullscreen-text');
    
    if (matrixContent.classList.contains('fullscreen-active')) {
        matrixContent.classList.remove('fullscreen-active');
        fullscreenText.textContent = '전체 화면';
    } else {
        matrixContent.classList.add('fullscreen-active');
        fullscreenText.textContent = '화면 축소';
    }
}

// Excel 내보내기 (실제 엑셀 파일로 내보내기, 표 구조 보존)

// 폰트 사이즈 조정 기능
let currentFontSize = 14;

function increaseFontSize() {
    if (currentFontSize < 20) {
        currentFontSize += 1;
        updateFontSize();
    }
}

function decreaseFontSize() {
    if (currentFontSize > 10) {
        currentFontSize -= 1;
        updateFontSize();
    }
}

function updateFontSize() {
    const matrixTable = document.getElementById('matrixTable');
    const extraTable = document.querySelector('.matrix-extra-table');
    const fontDisplay = document.getElementById('font-size-display');
    
    if (matrixTable) {
        matrixTable.style.fontSize = currentFontSize + 'px';
        // 헤더와 셀의 폰트 사이즈도 업데이트
        const headers = matrixTable.querySelectorAll('th');
        const cells = matrixTable.querySelectorAll('td');
        headers.forEach(header => {
            header.style.fontSize = currentFontSize + 'px';
        });
        cells.forEach(cell => {
            cell.style.fontSize = currentFontSize + 'px';
        });
    }
    // extra matrix table에도 동일하게 적용
    if (extraTable) {
        extraTable.style.fontSize = currentFontSize + 'px';
        const headers = extraTable.querySelectorAll('th');
        const cells = extraTable.querySelectorAll('td');
        headers.forEach(header => {
            header.style.fontSize = currentFontSize + 'px';
        });
        cells.forEach(cell => {
            cell.style.fontSize = currentFontSize + 'px';
        });
    }
    if (fontDisplay) {
        fontDisplay.textContent = currentFontSize + 'px';
    }
}

// ============================================================================
// PDF Export Utility Functions - 재사용 가능한 유틸리티 함수
// ============================================================================

/**
 * PDF 내보내기 설정 객체
 */
const PDFExportConfig = {
    quality: {
        scale: 3,           // 해상도 높임 (1-4) - 3으로 증가
        imageFormat: 'png', // png 또는 jpeg
        compression: 'SLOW' // FAST, SLOW, MEDIUM, NONE - 최고 품질
    },
    page: {
        format: 'a3',       // A3로 변경하여 적절한 크기
        orientation: 'landscape', // landscape, portrait
        margin: 15          // 페이지 여백 (mm) - 증가
    },
    ui: {
        showProgress: true, // 진행률 표시 여부
        autoClose: true,    // 완료 후 자동 닫기
        closeDelay: 800     // 자동 닫기 지연 시간 (ms) - 증가
    },
    font: {
        korean: true,       // 한글 폰트 지원
        family: 'Malgun Gothic, Noto Sans KR, sans-serif', // 한글 폰트
        size: {
            title: 16,      // 제목 크기
            header: 9,      // 헤더 크기
            body: 8,        // 본문 크기
            small: 7        // 작은 텍스트
        }
    },
    table: {
        autoWidth: true,    // 자동 너비 조정
        wrapText: true,     // 텍스트 자동 줄바꿈
        headerColor: [44, 62, 80],    // 헤더 배경색
        alternateRow: [248, 249, 250], // 교대로 나타나는 행 색상
        borderColor: [189, 195, 199]   // 테두리 색상
    }
};

/**
 * PDF 생성을 위한 로딩 UI 표시
 * @param {string} title - 탭 제목
 * @param {string} subtitle - 부제목
 * @returns {Object} 로딩 UI 요소와 메서드
 */

/**
 * HTML2Canvas 라이브러리 로드 보장
 * @returns {Promise<boolean>}
 */
function ensureHTML2Canvas() {
    return new Promise((resolve, reject) => {
        if (typeof html2canvas !== 'undefined') {
            resolve(true);
            return;
        }
        
        console.log('🔄 HTML2Canvas 동적 로드 시작...');
        const script = document.createElement('script');
        script.src = 'https://cdnjs.cloudflare.com/ajax/libs/html2canvas/1.4.1/html2canvas.min.js';
        script.onload = () => {
            console.log('✅ HTML2Canvas 로드 성공');
            resolve(true);
        };
        script.onerror = () => {
            reject(new Error('HTML2Canvas 라이브러리를 로드할 수 없습니다.'));
        };
        document.head.appendChild(script);
    });
}
