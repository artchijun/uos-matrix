
/**
 * jsPDF 라이브러리 정규화 및 확인
 * @returns {boolean}
 */

/**
 * HTML 요소를 PDF로 변환하는 공통 함수
 * @param {HTMLElement} element - 변환할 HTML 요소
 * @param {string} title - PDF 제목
 * @param {string} filename - 저장할 파일명
 * @param {Object} options - 추가 옵션
 * @returns {Promise<void>}
 */

/**
 * 현재 날짜/시간 기반 파일명 생성
 * @param {string} prefix - 파일명 접두사
 * @returns {string}
 */

// ============================================================================
// PDF Export Main Functions - 각 탭의 PDF 내보내기 함수
// ============================================================================

/**
 * PDF 드롭다운 토글 함수
 */




/**
 * HTML 테이블을 SVG로 변환
 * @param {HTMLTableElement} table - 변환할 테이블 엘리먼트
 * @returns {string} SVG 문자열
 */


// 이수모형 제목 편집 가능 여부 설정
function setCurriculumTitleEditable(editable) {
    setTitleEditable('curriculumTitle', editable, handleCurriculumTitleInput, tempCurriculumCellTexts, {}, '건축학전공 교과과정 이수모형');
}

// 이수모형 제목 입력 처리
function handleCurriculumTitleInput() {
    handleTitleInput('curriculumTitle', tempCurriculumCellTexts, '건축학전공 교과과정 이수모형');
}

// 이수모형 셀 편집 활성화
function enableCurriculumCellEditing() {
    const curriculumTable = document.querySelector('.curriculum-table');
    if (!curriculumTable) return;
    
    const cells = curriculumTable.querySelectorAll('td');
    cells.forEach(cell => {
        // 교과목 블록이 있는 셀은 편집 불가
        if (cell.querySelector('.course-block')) {
            return;
        }
        
        cell.classList.add('editable-cell');
        cell.addEventListener('click', handleCurriculumCellClick);
    });
}

// 이수모형 셀 편집 비활성화
function disableCurriculumCellEditing() {
    const curriculumTable = document.querySelector('.curriculum-table');
    if (!curriculumTable) return;
    
    const cells = curriculumTable.querySelectorAll('td');
    cells.forEach(cell => {
        cell.classList.remove('editable-cell');
        cell.removeEventListener('click', handleCurriculumCellClick);
        
        // 편집 중인 셀이 있다면 편집 취소
        if (cell.querySelector('input')) {
            cancelCurriculumCellEdit(cell);
        }
    });
}

// 이수모형 셀 클릭 처리
function handleCurriculumCellClick(event) {
    const cell = event.target;
    if (cell.classList.contains('editable-cell') && !cell.querySelector('input')) {
        startCurriculumCellEdit(cell);
    }
}

// 이수모형 셀 편집 시작
function startCurriculumCellEdit(cell) {
    const originalContent = cell.textContent;
    cell.setAttribute('data-original-content', originalContent);
    cell.classList.add('editing-cell');
    
    // textarea 생성 (셀 전체 영역 사용)
    const textarea = document.createElement('textarea');
    textarea.value = originalContent;
    textarea.className = 'cell-edit-textarea';
    textarea.style.width = '100%';
    textarea.style.height = '100%';
    textarea.style.minHeight = '100%';
    textarea.style.maxHeight = '300px';
    textarea.style.boxSizing = 'border-box';
    textarea.style.overflow = 'auto';
    textarea.style.padding = '4px';
    textarea.style.margin = '0';
    textarea.style.borderRadius = '4px';
    textarea.style.border = '1.5px solid #bdbdbd';
    textarea.style.background = '#bdbdbd';
    textarea.style.fontSize = 'inherit';
    textarea.style.fontFamily = 'inherit';
    textarea.style.resize = 'none';
    textarea.style.outline = 'none';
    textarea.style.position = 'absolute';
    textarea.style.top = '0';
    textarea.style.left = '0';
    textarea.style.right = '0';
    textarea.style.bottom = '0';
    
    // autosize
    function autosize(el) {
        el.style.height = 'auto';
        el.style.height = (el.scrollHeight) + 'px';
    }
    textarea.addEventListener('input', function() { autosize(textarea); });
    setTimeout(function() { autosize(textarea); }, 0);
    
    // 이벤트
    textarea.addEventListener('blur', () => saveCurriculumCellEdit(cell, textarea.value, originalContent));
    textarea.addEventListener('keydown', (e) => {
        if (e.key === 'Escape') {
            e.preventDefault();
            cancelCurriculumCellEdit(cell, originalContent);
        }
        // Enter는 줄바꿈만, 저장은 blur로
    });
    
    cell.innerHTML = '';
    cell.appendChild(textarea);
    textarea.focus();
    textarea.select();
}

function saveCurriculumCellEdit(cell, newValue, originalContent) {
    if (newValue !== originalContent) {
        // 줄바꿈 <br>로 변환
        cell.innerHTML = newValue.replace(/\r\n|\r|\n/g, '<br>');
        
        // 임시 저장소에 저장
        tempCurriculumCellTexts[cell.id] = newValue.replace(/\r\n|\r|\n/g, '\n');
        
        // 실제 데이터에도 반영 (임시 데이터는 버전 저장 시 사용)
        curriculumCellTexts[cell.id] = newValue.replace(/\r\n|\r|\n/g, '\n');
        
        showToast('변경사항이 임시 저장되었습니다. 저장 버튼을 눌러주세요.');
    } else {
        cell.innerHTML = originalContent;
    }
    cell.classList.remove('editing-cell');
    cell.removeAttribute('data-original-content');
}

// 이수모형 셀 편집 취소
function cancelCurriculumCellEdit(cell, originalContent) {
    cell.textContent = originalContent;
}

// 이수모형 버전 라벨 업데이트 - 제거됨 (updateAllVersionLabels로 통합)

// 수행평가 기준 텍스트 생성
function getPerformanceCriteria(matrixValues) {
    const criteriaNames = [
        '건축과 예술 및 과학기술', '세계 건축의 역사와 문화', '한국 건축과 전통', '건축과 사회',
        '형태 및 공간구성', '대지와 외부공간 계획', '안전 설계', '건축재료와 구성방법',
        '건물시스템 통합설계', '건축과 도시설계', '연구기반 종합설계', '구조원리',
        '구조시스템', '환경조절 시스템', '건축설비 시스템', '시공 및 건설관리',
        '프로젝트수행과 건축사무소운영', '건축사법과 건축법 및 관계법령'
    ];
    
    const activeCriteria = [];
    matrixValues.forEach((value, index) => {
        if (value > 0) {
            const criteriaName = criteriaNames[index];
            // plain text로만 추가
            activeCriteria.push(`${index + 1}.${criteriaName}`);
        }
    });
    
    const shortText = activeCriteria.length > 0 ? `${activeCriteria.length}개 기준` : '없음';
    // fullText, detailedText는 plain text로 반환
    const fullText = activeCriteria.length > 0 ? activeCriteria.join(', ') : '할당된 수행평가 기준이 없습니다.';
    const detailedText = activeCriteria.length > 0 ? activeCriteria.join(', ') : '없음';
    
    return { shortText, fullText, detailedText };
}

// 페이지 로드 시 초기화 (중복 제거 - window.onload에서 처리함)

// 정렬 기능 처리
function handleSort(column) {
    const table = document.getElementById('coursesTable');
    const headers = table.querySelectorAll('th.sortable');
    
    // 기존 정렬 상태 제거
    headers.forEach(header => {
        header.classList.remove('asc', 'desc');
    });
    
    // 같은 컬럼을 클릭한 경우 방향 전환
    if (currentSortColumn === column) {
        currentSortDirection = currentSortDirection === 'asc' ? 'desc' : 'asc';
    } else {
        currentSortColumn = column;
        currentSortDirection = 'asc';
    }
    
    // 데이터 정렬
    sortCourses(column, currentSortDirection);
    
    // 현재 정렬 상태 표시
    const currentHeader = table.querySelector(`th[data-sort="${column}"]`);
    if (currentHeader) {
        currentHeader.classList.add(currentSortDirection);
    }
    
    // 테이블 내용만 업데이트 (전체 렌더링 대신)
    updateTableContent();
}

// 테이블 내용만 업데이트 (성능 최적화)
function updateTableContent() {
    const tbody = document.getElementById('coursesTableBody');
    if (!tbody) return;
    
    tbody.innerHTML = '';
    const list = filteredCourses || courses;
    
    list.forEach((course, idx) => {
        // 원본 배열에서의 인덱스 찾기
        const originalIndex = courses.findIndex(c => c === course);
        
        // 매트릭스 데이터 가져오기
        const matrixValues = matrixData[course.courseName] || new Array(18).fill(0);
        const performanceCriteria = getPerformanceCriteria(matrixValues);
        
        const row = tbody.insertRow();
        row.innerHTML = `
            <td class="no-edit">${course.yearSemester}</td>
            <td class="no-edit">${course.courseNumber}</td>
            <td><strong ondblclick="editCourse(${originalIndex})">${course.courseName}</strong></td>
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
                <button class="btn btn-sm" onclick="editCourse(${originalIndex})" style="font-size: 12px; padding: 5px 10px;">수정</button>
                <button class="btn btn-sm btn-secondary" onclick="deleteCourse(${originalIndex})" style="font-size: 12px; padding: 5px 10px;">삭제</button>
            </td>
        `;
    });
}

// 교과목 데이터 정렬
function sortCourses(column, direction) {
    const coursesToSort = filteredCourses || courses;
    
    // 정렬 전에 데이터 복사 (원본 배열 보호)
    const sortedCourses = [...coursesToSort];
    
    sortedCourses.sort((a, b) => {
        let aValue, bValue;
        
        switch (column) {
            case 'yearSemester':
                aValue = a.yearSemester;
                bValue = b.yearSemester;
                break;
            case 'courseNumber':
                aValue = a.courseNumber;
                bValue = b.courseNumber;
                break;
            case 'courseName':
                aValue = a.courseName;
                bValue = b.courseName;
                break;
            case 'professor':
                aValue = a.professor || '';
                bValue = b.professor || '';
                break;
            case 'credits':
                aValue = parseInt(a.credits);
                bValue = parseInt(b.credits);
                break;
            case 'category':
                aValue = a.category;
                bValue = b.category;
                break;
            case 'subjectType':
                aValue = a.subjectType;
                bValue = b.subjectType;
                break;
            case 'isRequired':
                aValue = a.isRequired;
                bValue = b.isRequired;
                break;
            case 'performanceCriteria':
                // 수행평가기준은 매트릭스 데이터 기반으로 정렬
                const aMatrix = matrixData[a.courseName] || new Array(18).fill(0);
                const bMatrix = matrixData[b.courseName] || new Array(18).fill(0);
                const aCount = aMatrix.filter(v => v > 0).length;
                const bCount = bMatrix.filter(v => v > 0).length;
                aValue = aCount;
                bValue = bCount;
                break;
            default:
                return 0;
        }
        
        // 문자열 비교
        if (typeof aValue === 'string' && typeof bValue === 'string') {
            aValue = aValue.toLowerCase();
            bValue = bValue.toLowerCase();
        }
        
        if (aValue < bValue) {
            return direction === 'asc' ? -1 : 1;
        } else if (aValue > bValue) {
            return direction === 'asc' ? 1 : -1;
        }
        return 0;
    });
    
    // 정렬된 결과를 filteredCourses에 저장
    if (filteredCourses) {
        filteredCourses.length = 0;
        filteredCourses.push(...sortedCourses);
    } else {
        // 전체 데이터를 정렬할 때는 임시로 filteredCourses 사용
        filteredCourses = sortedCourses;
    }
}

// 정렬 이벤트 리스너 초기화
function initSortListeners() {
    const table = document.getElementById('coursesTable');
    if (!table) return;
    
    const sortableHeaders = table.querySelectorAll('th.sortable');
    sortableHeaders.forEach(header => {
        header.addEventListener('click', function(e) {
            // 리사이즈 핸들러 클릭 시 정렬 방지
            if (e.target.classList.contains('column-resizer')) {
                return;
            }
            
            const column = this.getAttribute('data-sort');
            if (column) {
                handleSort(column);
            }
        });
    });
}
// 매트릭스 필터링
function filterMatrix() {
    // 선택된 학년들 가져오기
    const selectedYears = [];
    document.querySelectorAll('.matrix-filters input[type="checkbox"][value^="1"], .matrix-filters input[type="checkbox"][value^="2"], .matrix-filters input[type="checkbox"][value^="3"], .matrix-filters input[type="checkbox"][value^="4"], .matrix-filters input[type="checkbox"][value^="5"]').forEach(checkbox => {
        if (checkbox.checked) {
            selectedYears.push(checkbox.value);
        }
    });
    
    // 선택된 필수여부들 가져오기
    const selectedRequired = [];
    document.querySelectorAll('.matrix-filters input[type="checkbox"][value="필수"], .matrix-filters input[type="checkbox"][value="선택"]').forEach(checkbox => {
        if (checkbox.checked) {
            selectedRequired.push(checkbox.value);
        }
    });
    
    // 선택된 변경 상태들 가져오기
    const selectedChangeStatus = [];
    document.querySelectorAll('.matrix-filters input[type="checkbox"][value="added"], .matrix-filters input[type="checkbox"][value="modified"], .matrix-filters input[type="checkbox"][value="deleted"], .matrix-filters input[type="checkbox"][value="unchanged"]').forEach(checkbox => {
        if (checkbox.checked) {
            selectedChangeStatus.push(checkbox.value);
        }
    });
    
    // 현재 버전의 변경 사항 가져오기
    const diffSummary = getCurrentDiffSummary();
    
    // 모든 변경 상태 필터가 해제되어 있으면 빈 결과
    if (selectedChangeStatus.length === 0) {
        filteredMatrixCourses = [];
        const tbody = document.querySelector('#matrixTable tbody');
        if (tbody) {
            tbody.innerHTML = '<tr><td colspan="24" style="text-align: center; padding: 20px; color: #999;">필터 조건에 맞는 교과목이 없습니다.</td></tr>';
        }
        updateFontSize();
        return;
    }
    
    filteredMatrixCourses = courses.filter(course => {
        const [year] = course.yearSemester.split('-');
        
        // 학년 필터링: 선택된 학년이 없으면 모든 학년 표시, 있으면 선택된 학년만
        const yearMatch = selectedYears.length === 0 || selectedYears.includes(year);
        
        // 필수여부 필터링: 선택된 필수여부가 없으면 모든 과목 표시, 있으면 선택된 것만
        const requiredMatch = selectedRequired.length === 0 || selectedRequired.includes(course.isRequired);
        
        // 변경 상태 필터링
        let changeStatusMatch = false;
        const courseDiff = diffSummary.find(diff => diff.course.id === course.id);
        if (courseDiff) {
            if (courseDiff.type === '추가' && selectedChangeStatus.includes('added')) {
                changeStatusMatch = true;
            } else if (courseDiff.type === '수정' && selectedChangeStatus.includes('modified')) {
                changeStatusMatch = true;
            }
        } else if (selectedChangeStatus.includes('unchanged')) {
            // 변경사항이 없는 경우
            changeStatusMatch = true;
        }
        
        return yearMatch && requiredMatch && changeStatusMatch;
    });
    
    // 삭제된 교과목 필터링
    const deletedCourses = diffSummary.filter(entry => entry.type === '삭제').map(entry => entry.course);
    if (selectedChangeStatus.includes('deleted')) {
        deletedCourses.forEach(deletedCourse => {
            const [year] = deletedCourse.yearSemester.split('-');
            const yearMatch = selectedYears.length === 0 || selectedYears.includes(year);
            const requiredMatch = selectedRequired.length === 0 || selectedRequired.includes(deletedCourse.isRequired);
            
            if (yearMatch && requiredMatch) {
                filteredMatrixCourses.push(deletedCourse);
            }
        });
    }
    
    renderMatrix();
    updateFontSize(); // 필터 적용 후 글씨 크기 재적용
}

// 매트릭스 필터 초기화
function resetMatrixFilters() {
    // 모든 체크박스 해제
    document.querySelectorAll('.matrix-filters input[type="checkbox"]').forEach(checkbox => {
        checkbox.checked = false;
    });
    
    // 변경 상태 체크박스는 다시 체크
    document.querySelectorAll('.matrix-filters input[value="added"], .matrix-filters input[value="modified"], .matrix-filters input[value="deleted"], .matrix-filters input[value="unchanged"]').forEach(checkbox => {
        checkbox.checked = true;
    });
    
    filteredMatrixCourses = null;
    renderMatrix();
    updateFontSize(); // 필터 초기화 후 글씨 크기 재적용
}

// =========================
// 매트릭스 버전 관리 기능
// =========================

let currentMatrixVersion = '기본';



// 토스트 메시지 함수
function showToast(msg, type = 'info') {
    let toast = document.getElementById('globalToast');
    if (!toast) {
        toast = document.createElement('div');
        toast.id = 'globalToast';
        toast.style.position = 'fixed';
        toast.style.bottom = '28px';
        toast.style.left = '50%';
        toast.style.transform = 'translateX(-50%)';
        toast.style.color = '#fff';
        toast.style.padding = '12px 22px';
        toast.style.borderRadius = '10px';
        toast.style.fontSize = '14px';
        toast.style.zIndex = 9999;
        toast.style.boxShadow = '0 4px 16px rgba(0,0,0,0.15)';
        toast.style.display = 'none';
        toast.style.maxWidth = '600px';
        toast.style.whiteSpace = 'pre-line';
        toast.style.textAlign = 'left';
        toast.style.lineHeight = '1.4';
        document.body.appendChild(toast);
    }
    
    // 타입에 따른 스타일 설정
    switch(type) {
        case 'success':
            toast.style.background = 'linear-gradient(135deg, #27ae60 0%, #2ecc71 100%)';
            break;
        case 'error':
            toast.style.background = 'linear-gradient(135deg, #c0392b 0%, #e74c3c 100%)';
            break;
        case 'warning':
            toast.style.background = 'linear-gradient(135deg, #d35400 0%, #e67e22 100%)';
            break;
        default: // info
            toast.style.background = 'linear-gradient(135deg, #2c3e50 0%, #34495e 100%)';
    }
    
    // 긴 메시지의 경우 줄바꿈을 유지
    toast.innerHTML = msg;
    toast.style.display = 'block';
    
    // 메시지 길이에 따라 표시 시간 조정
    const displayTime = msg.length > 100 ? 5000 : 3000;
    
    setTimeout(() => { 
        toast.style.display = 'none'; 
    }, displayTime);
}

// ============================================
// 제목 편집 공통 함수
// ============================================

// 공통 제목 편집 함수
function setTitleEditable(titleId, editable, handleInputFn, tempStorageObj, tempDataObj, defaultTitle) {
    const titleElement = document.getElementById(titleId);
    if (!titleElement) return;
    
    if (editable) {
        // 편집 모드로 설정
        titleElement.contentEditable = true;
        titleElement.style.border = '2px solid #007bff';
        titleElement.style.padding = '8px';
        titleElement.style.borderRadius = '4px';
        titleElement.style.backgroundColor = '#f8f9fa';
        titleElement.style.cursor = 'text';
        titleElement.focus();
        
        // 원본 제목 저장
        if (!titleElement.getAttribute('data-original-title')) {
            titleElement.setAttribute('data-original-title', titleElement.textContent);
        }
        
        // 편집 모드 시작 시 임시 저장소 초기화 (매트릭스 탭만 해당)
        if (titleId === 'matrixTitle' && Object.keys(tempDataObj).length === 0) {
            Object.assign(tempDataObj, matrixData);
        }
        
        // 기존 리스너 제거 후 새로 등록
        titleElement.removeEventListener('blur', handleInputFn);
        titleElement.removeEventListener('keydown', handleTitleKeydown);
        
        // 편집 완료 이벤트 리스너 추가
        titleElement.addEventListener('blur', handleInputFn);
        titleElement.addEventListener('keydown', handleTitleKeydown);
        
    } else {
        // 일반 모드로 설정
        titleElement.contentEditable = false;
        titleElement.style.border = '';
        titleElement.style.padding = '';
        titleElement.style.borderRadius = '';
        titleElement.style.backgroundColor = '';
        titleElement.style.cursor = '';
        
        // 이벤트 리스너 제거
        titleElement.removeEventListener('blur', handleInputFn);
        titleElement.removeEventListener('keydown', handleTitleKeydown);
    }
    
    // 키다운 이벤트 핸들러 (내부 함수)
    function handleTitleKeydown(e) {
        if (e.key === 'Enter') {
            e.preventDefault();
            e.target.blur();
        } else if (e.key === 'Escape') {
            e.preventDefault();
            e.target.textContent = e.target.getAttribute('data-original-title');
            e.target.blur();
        }
    }
}

// 공통 제목 입력 처리 함수
function handleTitleInput(titleId, tempStorageObj, defaultTitle) {
    const titleElement = document.getElementById(titleId);
    if (!titleElement) return;
    
    const newTitle = titleElement.textContent.trim();
    const originalTitle = titleElement.getAttribute('data-original-title') || '';
    
    if (newTitle && newTitle !== originalTitle) {
        // 제목 변경사항을 임시 저장소에 저장
        if (!tempStorageObj._titleChanged) {
            tempStorageObj._titleChanged = true;
            tempStorageObj._oldTitle = originalTitle;
            tempStorageObj._newTitle = newTitle;
        } else {
            tempStorageObj._newTitle = newTitle;
        }
        
        // 현재 버전에 메모리에만 저장 (버전 저장 시 Firebase에 저장됨)
        if (versions[currentVersion]) {
            if (titleId === 'matrixTitle') {
                if (!versions[currentVersion].matrixTab) {
                    versions[currentVersion].matrixTab = {};
                }
                versions[currentVersion].matrixTab.matrixTitleText = newTitle;
            } else if (titleId === 'curriculumTitle') {
                if (!versions[currentVersion].curriculumTab) {
                    versions[currentVersion].curriculumTab = {};
                }
                versions[currentVersion].curriculumTab.curriculumTitleText = newTitle;
            } else if (titleId === 'commonValuesTitle') {
                if (!versions[currentVersion].commonValuesTab) {
                    versions[currentVersion].commonValuesTab = {};
                }
                versions[currentVersion].commonValuesTab.commonValuesTitleText = newTitle;
            }
        }
        
        // data-original-title 업데이트
        titleElement.setAttribute('data-original-title', newTitle);
        
        showToast('제목이 저장되었습니다.');
    }
    
    // 편집 모드 비활성화
    const setEditableFn = titleId === 'matrixTitle' ? setMatrixTitleEditable :
                          titleId === 'curriculumTitle' ? setCurriculumTitleEditable :
                          titleId === 'commonValuesTitle' ? setCommonValuesTitleEditable : null;
    
    if (setEditableFn) {
        setEditableFn(false);
    }
}

// ============================================
// 탭별 제목 편집 함수 (공통 함수 활용)
// ============================================

// 매트릭스 제목 인라인 편집 (수정모드에서만)
function setMatrixTitleEditable(editable) {
    setTitleEditable('matrixTitle', editable, handleMatrixTitleInput, tempMatrixData, tempMatrixData, '수행평가 매트릭스');
}

// 제목 변경 시 저장
function handleMatrixTitleInput() {
    handleTitleInput('matrixTitle', tempMatrixData, '수행평가 매트릭스');
}

// ... existing code ...


// ... existing code ...

// ... existing code ...
function updateAnalysisStats() {
    // 삭제된 교과목과 고스트 블록을 제외한 활성 교과목만 필터링
    const activeCourses = courses.filter(course => {
        const isDeleted = course.isDeleted === true;
        const isGhost = course.isGhost === true;
        return !isDeleted && !isGhost;
    });
    
    // 총학점
    const totalCredits = activeCourses.reduce((sum, c) => sum + (parseInt(c.credits) || 0), 0);
    // 전공필수과목
    const requiredCourses = activeCourses.filter(c => c.isRequired === '필수' && c.category !== '교양').length;
    // 전공선택과목
    const electiveCourses = activeCourses.filter(c => c.isRequired === '선택' && c.category !== '교양').length;
    // 설계과목
    const designCourses = activeCourses.filter(c => c.category === '설계').length;
    // 설계과목 비율
    const designRatio = activeCourses.length > 0 ? ((designCourses / activeCourses.length) * 100).toFixed(1) + '%' : '0%';
    
    // 학년별 교과목 분포 계산
    const yearDistribution = {};
    activeCourses.forEach(course => {
        const [year, semester] = course.yearSemester.split('-');
        const key = `${year}-${semester}`;
        if (!yearDistribution[key]) {
            yearDistribution[key] = { count: 0, credits: 0 };
        }
        yearDistribution[key].count++;
        yearDistribution[key].credits += parseInt(course.credits) || 0;
    });
    
    // 학년별 합계 계산
    const yearTotals = {};
    for (let year = 1; year <= 5; year++) {
        yearTotals[year] = { count: 0, credits: 0 };
        for (let semester = 1; semester <= 2; semester++) {
            const key = `${year}-${semester}`;
            if (yearDistribution[key]) {
                yearTotals[year].count += yearDistribution[key].count;
                yearTotals[year].credits += yearDistribution[key].credits;
            }
        }
        // 계절학기 추가
        const summerKey = `${year}-계절`;
        if (yearDistribution[summerKey]) {
            yearTotals[year].count += yearDistribution[summerKey].count;
            yearTotals[year].credits += yearDistribution[summerKey].credits;
        }
    }
    
    // DOM에 반영
    const set = (id, val) => { const el = document.getElementById(id); if (el) el.textContent = val; };
    set('totalCredits', totalCredits);
    set('requiredCourses', requiredCourses);
    set('electiveCourses', electiveCourses);
    set('designCourses', designCourses);
    set('designRatio', designRatio);
    
    // 학년별 교과목 분포 표 업데이트
    const updateYearDistributionTable = () => {
        const tbody = document.querySelector('#analysis .table-container table tbody');
        if (!tbody) return;
        
        const rows = tbody.querySelectorAll('tr');
        rows.forEach((row, index) => {
            const year = index + 1;
            const cells = row.querySelectorAll('td');
            
            // 1학기
            const semester1Key = `${year}-1`;
            const semester1Data = yearDistribution[semester1Key] || { count: 0, credits: 0 };
            cells[1].textContent = semester1Data.count > 0 ? `${semester1Data.count}과목 (${semester1Data.credits}학점)` : '-';
            
            // 2학기
            const semester2Key = `${year}-2`;
            const semester2Data = yearDistribution[semester2Key] || { count: 0, credits: 0 };
            cells[2].textContent = semester2Data.count > 0 ? `${semester2Data.count}과목 (${semester2Data.credits}학점)` : '-';
            
            // 계절학기
            const summerKey = `${year}-계절`;
            const summerData = yearDistribution[summerKey] || { count: 0, credits: 0 };
            cells[3].textContent = summerData.count > 0 ? `${summerData.count}과목 (${summerData.credits}학점)` : '-';
            
            // 합계
            const totalData = yearTotals[year];
            cells[4].textContent = totalData.count > 0 ? `${totalData.count}과목 (${totalData.credits}학점)` : '-';
        });
    };
    
    updateYearDistributionTable();
    
    // 차트들 업데이트
    drawChart();
    drawSubjectTypeChart();
}
// 주요 렌더링 후 updateAnalysisStats 호출
const origRenderCourses = renderCourses;
renderCourses = function() {
    origRenderCourses.apply(this, arguments);
    updateAnalysisStats();
    const tbody = document.querySelector('#coursesTable tbody');
    if (tbody && !tbody.rows.length) tbody.innerHTML = '<tr><td colspan="10" class="empty-row">조건에 맞는 과목이 없습니다.</td></tr>';
};
const origRenderMatrix = renderMatrix;
renderMatrix = function() { origRenderMatrix.apply(this, arguments); updateAnalysisStats(); };
// 페이지 최초 로딩 시에도 호출
if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', updateAnalysisStats);
} else {
    updateAnalysisStats();
}
