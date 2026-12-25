// ... existing code ...

// 이수모형표에 교과목 배치 (삭제 diff 교과목도 별도로 배치)
function renderCurriculumTable() {
    // 이수모형 제목 업데이트 (편집 중이 아닐 때만)
    const titleElement = document.getElementById('curriculumTitle');
    if (titleElement && titleElement.contentEditable !== 'true') {
        // localStorage 사용 안 함 - 버전 데이터에서 가져오기
        const versionTitle = versions[currentVersion]?.curriculumTab?.curriculumTitleText;
        if (versionTitle) {
            titleElement.textContent = versionTitle;
        } else {
            titleElement.textContent = '건축학전공 교과과정 이수모형';
        }
    }
    
    // 화살표 초기화
    clearMoveArrows();
    
    // 기존 블록들과 화살표 제거
    const cells = document.querySelectorAll('[id^="cell-"]');
    cells.forEach(cell => {
        cell.innerHTML = '';
    });
    
    // 기존 화살표 제거 (레거시)
    const existingArrows = document.querySelectorAll('.move-arrow');
    existingArrows.forEach(arrow => arrow.remove());
    
    const diffSummary = getCurrentDiffSummary();
    const movedCoursesForGhost = []; // 이동된 교과목 저장용
    
    // 현재 교과목들 배치
    courses.forEach(course => {
        const cellId = getCurriculumCellId(course);
        const cell = document.getElementById(cellId);
        if (cell) {
            const block = createCourseBlock(course, false, false); // 일반 교과목
            // 여러 블럭이 들어가는 셀은 block-wrap으로 감싸서 추가
            // (셀에 이미 block-wrap이 있으면 그 안에 추가, 없으면 새로 생성)
            let blockWrap = cell.querySelector('.block-wrap');
            if (!blockWrap) {
                blockWrap = document.createElement('div');
                blockWrap.className = 'block-wrap';
                cell.appendChild(blockWrap);
            }
            blockWrap.appendChild(block);
            
            // 학년학기가 변경된 교과목인지 확인
            const courseChange = diffSummary.find(entry => 
                entry.course && entry.course.id === course.id && entry.type === '수정'
            );
            
            if (courseChange) {
                const yearSemesterChange = courseChange.changes.find(c => c.field === 'yearSemester');
                const isRequiredChange = courseChange.changes.find(c => c.field === 'isRequired');
                const categoryChange = courseChange.changes.find(c => c.field === 'category');
                
                // 학년학기 변경, 필수여부 변경, 또는 분야 변경이 있는 경우
                if (yearSemesterChange || isRequiredChange || categoryChange) {
                    const oldCourse = { ...course };
                    courseChange.changes.forEach(change => {
                        oldCourse[change.field] = change.before;
                    });
                    
                    // 학년학기 변경이 있는 경우 해당 값도 복원
                    if (yearSemesterChange) {
                        oldCourse.yearSemester = yearSemesterChange.before;
                    }
                    
                    movedCoursesForGhost.push({
                        initialCourse: oldCourse,
                        currentCourse: course
                    });
                }
            }
        }
    });
    
    


    // 삭제된 교과목들 배치 (변경사항 표시 모드에서만)
    if (showChangesModeCurriculum) {
        const deletedCourses = diffSummary.filter(entry => entry.type === '삭제');
        deletedCourses.forEach(entry => {
            const course = entry.course;
            const cellId = getCurriculumCellId(course);
            const cell = document.getElementById(cellId);
            if (cell) {
                let blockWrap = cell.querySelector('.block-wrap');
                if (!blockWrap) {
                    blockWrap = document.createElement('div');
                    blockWrap.className = 'block-wrap';
                    cell.appendChild(blockWrap);
                }
                const block = createCourseBlock(course, true, false); // 삭제된 교과목
                blockWrap.appendChild(block);
            }
        });
    }
    
    // 고스트 블럭 생성 (변경사항 표시 모드에서만)
    if (showChangesModeCurriculum) {
        movedCoursesForGhost.forEach((moveInfo, index) => {
            const initialCellId = getCurriculumCellId(moveInfo.initialCourse);
            const initialCell = document.getElementById(initialCellId);
            if (initialCell) {
                let blockWrap = initialCell.querySelector('.block-wrap');
                if (!blockWrap) {
                    blockWrap = document.createElement('div');
                    blockWrap.className = 'block-wrap';
                    initialCell.appendChild(blockWrap);
                }
                const ghostBlock = createCourseBlock(moveInfo.initialCourse, false, true);
                blockWrap.appendChild(ghostBlock);
            }
        });
    }
    // 학점 합계 계산 및 표시
    calculateAndDisplayCredits();
    
    // 모든 교과목 블록의 드래그 가능 여부 업데이트
    updateAllCourseBlocksDraggable();
    
    // block-wrap 드래그 이벤트 연결
    setupBlockWrapDragEvents();
    
    // 화살표 그리기 (DOM 렌더링이 확실히 끝난 뒤 실행) - 변경사항 표시 모드에서만
    if (showChangesModeCurriculum) {
        setTimeout(() => {
            requestAnimationFrame(() => {
                requestAnimationFrame(() => {
                    drawMoveArrows(movedCoursesForGhost);
                });
            });
        }, 0);
    }
    
    // 교과목 블록 배치 후 셀 텍스트 복원 (교과목 블록이 없는 셀들만)
    let restoredCellCount = 0;
    cells.forEach(cell => {
        if (curriculumCellTexts[cell.id]) {
            const savedContent = curriculumCellTexts[cell.id];
            if (savedContent && savedContent.trim() !== '') {
                // 교과목 블록이 없는 셀만 텍스트 복원
                const courseBlocks = cell.querySelectorAll('.course-block');
                if (courseBlocks.length === 0) {
                    // 줄바꿈을 <br>로 변환하여 표시
                    cell.innerHTML = savedContent.replace(/\n/g, '<br>');
                    restoredCellCount++;
                } else {
                    // 교과목 블록이 있는 셀의 경우, 블록 뒤에 텍스트 추가
                    const textContent = savedContent.replace(/\n/g, '<br>');
                    if (textContent.trim() !== '') {
                        cell.innerHTML += textContent;
                        restoredCellCount++;
                    }
                }
            }
        }
    });
    
    // 수정모드가 활성화되어 있다면 셀 편집 기능 다시 설정
    const editModeButton = document.getElementById('editModeToggleCurriculum');
    if (editModeButton && editModeButton.classList.contains('active')) {
        enableCurriculumCellEditing();
    }
    
    // 생성된 모든 교과목 블록에 현재 설정된 글씨 크기 적용
    setTimeout(() => {
        const allCourseBlocks = document.querySelectorAll('.course-block');
        allCourseBlocks.forEach(block => {
            block.style.fontSize = currentCurriculumFontSize + 'px';
            
            const title = block.querySelector('.course-block-title');
            const info = block.querySelector('.course-block-info');
            
            if (title) {
                title.style.fontSize = currentCurriculumFontSize + 'px';
            }
            if (info) {
                info.style.fontSize = (currentCurriculumFontSize - 2) + 'px';
            }
        });
    }, 50);
}

// 학점 합계 계산 및 표시
function calculateAndDisplayCredits() {
    // 삭제된 교과목과 고스트 블록을 제외한 활성 교과목만 필터링
    const activeCourses = courses.filter(course => {
        const isDeleted = course.isDeleted === true;
        const isGhost = course.isGhost === true;
        return !isDeleted && !isGhost;
    });
    
    // 학년-학기별 전체 학점 합계 계산
    const creditSums = {};
    
    activeCourses.forEach(course => {
        let [year, semester] = course.yearSemester.split('-');
        if (semester === '계절') semester = '2'; // 계절학기는 2학기로 취급
        const key = `${year}-${semester}`;
        if (!creditSums[key]) {
            creditSums[key] = { required: 0, elective: 0, total: 0 };
        }
        const credits = parseInt(course.credits) || 0;
        creditSums[key].total += credits;
        if (course.isRequired === '필수' && course.category !== '교양') {
            creditSums[key].required += credits;
        } else if (course.isRequired === '선택' && course.category !== '교양') {
            creditSums[key].elective += credits;
        }
    });
    
    // 이수모형표 업데이트
    const curriculumTable = document.querySelector('.curriculum-table');
    if (curriculumTable) {
        const rows = curriculumTable.querySelectorAll('tbody tr');
        rows.forEach(row => {
            const firstCell = row.querySelector('td');
            if (!firstCell) return;
            
            const cells = row.querySelectorAll('td');
            
            // 각 행의 과목들 학점 합계 계산
            let rowTotal = 0;
            cells.forEach((cell) => {
                // 실제로 교과목 블록이 들어가는 셀만 계산 (rowspan 등으로 인덱스가 달라져도 무관)
                if (cell.querySelector('.course-block')) {
                    const courseBlocks = cell.querySelectorAll('.course-block');
                    courseBlocks.forEach(block => {
                        // 고스트 블록과 삭제된 블록은 제외
                        if (block.classList.contains('ghost') || block.classList.contains('deleted')) {
                            return;
                        }
                        const course = activeCourses.find(c => c.id === block.dataset.courseId);
                        if (course) {
                            rowTotal += parseInt(course.credits) || 0;
                        }
                    });
                }
            });
            
            // 마지막 셀(학점열)에 행의 총 학점 표시
            const lastCell = cells[cells.length - 1];
            if (lastCell) {
                lastCell.textContent = rowTotal > 0 ? rowTotal : '';
            }
            
            // 전공필수 소계 행에 학점 표시
            if (firstCell.textContent.includes('개설 전공필수 소계')) {
                let requiredTotal = 0;
                let requiredCount = 0;
                cells.forEach((cell, index) => {
                    if (index >= 1) { // 2번째 셀부터 (colspan="3" 고려)
                        const year = Math.floor((index - 1) / 2) + 1;
                        const semester = (index - 1) % 2 + 1;
                        const key = `${year}-${semester}`;
                        // 교양을 제외한 전공필수만 합산 (삭제된 교과목과 고스트 블록 제외)
                        const credits = activeCourses.filter(c => {
                            let [y, s] = c.yearSemester.split('-');
                            if (s === '계절') s = '2';
                            return `${y}-${s}` === key && c.isRequired === '필수' && c.category !== '교양';
                        }).reduce((sum, c) => sum + (parseInt(c.credits) || 0), 0);
                        cell.textContent = credits > 0 ? credits : '';
                        requiredTotal += credits;
                        const semesterCourses = activeCourses.filter(c => {
                            let [y, s] = c.yearSemester.split('-');
                            if (s === '계절') s = '2';
                            return `${y}-${s}` === key && c.isRequired === '필수' && c.category !== '교양';
                        });
                        requiredCount += semesterCourses.length;
                    }
                });
                if (lastCell) {
                    if (requiredTotal > 0) {
                        lastCell.textContent = `${requiredTotal}(${requiredCount}과목)`;
                    } else {
                        lastCell.textContent = '';
                    }
                }
            }
            
            // 전공선택 소계 행에 학점 표시
            if (firstCell.textContent.includes('개설 전공선택 소계')) {
                let electiveTotal = 0;
                let electiveCount = 0;
                cells.forEach((cell, index) => {
                    if (index >= 1) { // 2번째 셀부터 (colspan="3" 고려)
                        const year = Math.floor((index - 1) / 2) + 1;
                        const semester = (index - 1) % 2 + 1;
                        const key = `${year}-${semester}`;
                        const credits = creditSums[key]?.elective || 0;
                        cell.textContent = credits > 0 ? credits : '';
                        electiveTotal += credits;
                        if (credits > 0) {
                            const semesterCourses = activeCourses.filter(c => 
                                c.yearSemester === key && c.isRequired === '선택' && c.category !== '교양'
                            );
                            electiveCount += semesterCourses.length;
                        }
                    }
                });
                
                if (lastCell) {
                    if (electiveTotal > 0) {
                        lastCell.textContent = `${electiveTotal}(${electiveCount}과목)`;
                    } else {
                        lastCell.textContent = '';
                    }
                }
            }
            
            // 졸업 최저이수학점 행에 전체 학점 표시
            if (firstCell.textContent.includes('졸업 최저이수학점')) {
                let totalCredits = 0;
                let totalCourses = 0;
                
                // 전체 학점과 과목 수 계산
                Object.keys(creditSums).forEach(key => {
                    totalCredits += creditSums[key].total;
                    const semesterCourses = activeCourses.filter(c => c.yearSemester === key);
                    totalCourses += semesterCourses.length;
                });
                
                // 각 학년-학기별 전체 학점 표시
                cells.forEach((cell, index) => {
                    if (index >= 1) { // 2번째 셀부터 (colspan="3" 고려)
                        const year = Math.floor((index - 1) / 2) + 1;
                        const semester = (index - 1) % 2 + 1;
                        const key = `${year}-${semester}`;
                        const credits = creditSums[key]?.total || 0;
                        cell.textContent = credits > 0 ? credits : '';
                    }
                });
                
                // 마지막 셀에 전체 학점 표시
                if (lastCell) {
                    if (totalCredits > 0) {
                        lastCell.textContent = `${totalCredits}(${totalCourses}과목)`;
                    } else {
                        lastCell.textContent = '';
                    }
                }
            }
        });
    }
}

// 교과목의 이수모형표 셀 ID 생성
function getCurriculumCellId(course) {
    const [year, semester] = course.yearSemester.split('-');
    let category = course.category;
    let subCategory = '';
    
    // --- 추가: 표시 강제 플래그가 있으면 무조건 기타 행에 배치 ---
    if (course.forceCurriculumRow === '기타' && course.isRequired === '선택') {
        return `cell-전공선택-기타-${year}-${semester === '계절' ? '2' : semester}`;
    }
    // --- 기존 코드 ...
    // 전공선택 과목 중 설계가 아닌 것은 이론으로 분류 (기타 카테고리 추가)
    if (course.isRequired === '선택' && category !== '설계' && category !== '교양' && category !== '기타') {
        category = '이론';
    }
    
    // 기술 카테고리의 세부 분류. 매트릭스에서는 건축적사고여도 이수모형에서는 기술 줄에 놓는 필수과목(디지털미디어 등)은 techField를 적어 둔다
    if (category === '기술' || (course.techField && course.isRequired === '필수' && category === '건축적사고')) {
        // 기술분야가 이미 설정되어 있으면 그것을 사용
        if (course.techField) {
            subCategory = course.techField;
        } else {
            // 과목명으로 자동 분류
            if (course.courseName.includes('구조')) subCategory = '구조';
            else if (course.courseName.includes('환경')) subCategory = '환경';
            else if (course.courseName.includes('시공')) subCategory = '시공';
            else if (course.courseName.includes('디지털')) subCategory = '디지털';
            else subCategory = '구조'; // 기본값
        }
    }
    
    // 필수/선택에 따른 구분
    const requiredType = course.isRequired === '필수' ? '전공필수' : '전공선택';
    
    // 계절학기 속성을 갖는 교과목은 2학기 셀에 배치
    let targetSemester = semester;
    if (semester === '계절') {
        targetSemester = '2';
    }
    
    // 교양 과목 처리
    if (category === '교양') {
        if (course.isRequired === '선택') {
            return `cell-교양-교양선택-merged`;
        } else {
            return `cell-교양-교양필수-${year}-${targetSemester}`;
        }
    }
    
    // 전공 과목 처리
    if (subCategory) {
        return `cell-${requiredType}-${subCategory}-${year}-${targetSemester}`;
    } else {
        return `cell-${requiredType}-${category}-${year}-${targetSemester}`;
    }
}
// 교과목 블록 생성 (diff/삭제/이동(ghost) 기반)
function createCourseBlock(course, isDeleted = false, isGhost = false) {
    const block = document.createElement('div');
    block.className = 'course-block';
    block.dataset.courseName = course.courseName;
    block.dataset.courseId = course.id;
    block.dataset.field = course.subjectType || '';
    block.dataset.category = course.category || '';
    
    // 현재 활성화된 탭 확인 (함수 상단에서 선언)
    const commonValuesTab = document.getElementById('commonValues');
    const curriculumTab = document.getElementById('curriculum');
    const isCommonValuesActive = commonValuesTab && commonValuesTab.classList.contains('active');
    const isCurriculumActive = curriculumTab && curriculumTab.classList.contains('active');
    
    // 삭제된 교과목인 경우
    if (isDeleted) {
        block.classList.add('deleted');
    } 
    // 원래 위치 흔적(ghost)인 경우
    else if (isGhost) {
        block.classList.add('ghost');
    } 
    // 일반 교과목인 경우
    else {
        
        // 변경사항 표시 모드일 때만 변경 유형 확인
        if ((isCurriculumActive && showChangesModeCurriculum) || 
            (isCommonValuesActive && showChangesModeCommonValues)) {
            const diffSummary = getCurrentDiffSummary();
            const courseChange = diffSummary.find(entry => 
                entry.course && entry.course.id === course.id
            );
            
            // 변경 유형에 따른 클래스 적용
            if (courseChange) {
                switch(courseChange.type) {
                    case '추가':
                        block.classList.add('highlighted'); // 초록색 강조
                        break;
                    case '수정':
                        // 학년학기가 변경된 경우 moved 클래스 추가
                        const yearSemesterChanged = courseChange.changes.some(c => c.field === 'yearSemester');
                        if (yearSemesterChanged) {
                            block.classList.add('moved');
                        }
                        block.classList.add('modified'); // 파란색 강조
                        break;
                }
            }
        }
    }
    
    // 카테고리별 색상 클래스 추가
    // 공통가치대응 탭이 활성화된 경우 색상 기준 전환 스위치에 따라 결정
    if (isCommonValuesActive) {
        if (colorModeBySubjectType) {
            // 과목분류 기준 색상
            const subjectTypeClass = getSubjectTypeClass(course.subjectType);
            if (subjectTypeClass) {
                block.classList.add(`course-block-${subjectTypeClass}`);
            }
        } else {
            // 구분 기준 색상
            const categoryClass = getCategoryClass(course.category);
            if (categoryClass) {
                block.classList.add(`course-block-${categoryClass}`);
            }
        }
    } else if (isCurriculumActive) {
        if (colorModeBySubjectTypeCurriculum) {
            // 과목분류 기준 색상
            const subjectTypeClass = getSubjectTypeClass(course.subjectType);
            if (subjectTypeClass) {
                block.classList.add(`course-block-${subjectTypeClass}`);
            }
        } else {
            // 구분 기준 색상
            const categoryClass = getCategoryClass(course.category);
            if (categoryClass) {
                block.classList.add(`course-block-${categoryClass}`);
            }
        }
    } else {
        // 다른 탭에서는 기존대로 구분 기준 색상
        const categoryClass = getCategoryClass(course.category);
        if (categoryClass) {
            block.classList.add(`course-block-${categoryClass}`);
        }
    }
    
    // 설계 교과목의 경우 색상 기준 전환을 위한 추가 클래스 적용
    if (course.category === '설계' && course.subjectType === '설계') {
        if (isCommonValuesActive) {
            if (colorModeBySubjectType) {
                // 과목분류 모드에서는 subjectType 기준으로 이미 적용됨
                block.classList.add('color-mode-subject-type');
            } else {
                // 구분 모드에서는 category 기준으로 이미 적용됨
                block.classList.add('color-mode-category');
            }
        } else if (isCurriculumActive) {
            if (colorModeBySubjectTypeCurriculum) {
                // 과목분류 모드에서는 subjectType 기준으로 이미 적용됨
                block.classList.add('color-mode-subject-type');
            } else {
                // 구분 모드에서는 category 기준으로 이미 적용됨
                block.classList.add('color-mode-category');
            }
        }
    }
    
    // 교과목 이름 변경 이력 확인 (변경사항 표시 모드일 때만)
    let originalCourseName = '';
    
    if ((isCurriculumActive && showChangesModeCurriculum) || 
        (isCommonValuesActive && showChangesModeCommonValues)) {
        const diffSummary = getCurrentDiffSummary();
        const courseChange = diffSummary.find(entry => 
            entry.course && entry.course.id === course.id
        );
        
        if (courseChange && courseChange.type === '수정') {
            const nameChange = courseChange.changes.find(change => change.field === 'courseName');
            if (nameChange) {
                originalCourseName = nameChange.before;
            }
        }
    }
    
    // 블록 내용 설정 - 상세내용을 작은 글씨로 표시
    let blockContent = `
        <div class="course-block-title">${course.courseName}<span class="course-credits-text">(${course.credits})</span></div>
    `;
    
    // 이전 교과목 이름이 있으면 표시 (변경사항 표시 모드일 때만)
    if (originalCourseName && originalCourseName !== course.courseName) {
        blockContent += `
            <div class="course-block-original-name">이전: ${originalCourseName}</div>
        `;
    }
    
    blockContent += `
        <div class="course-block-info">
            ${course.description ? `<span class="course-description">${course.description}</span>` : ''}
        </div>
    `;
    
    block.innerHTML = blockContent;
    
    // 커스텀 툴팁 이벤트 추가 (ghost 블록 제외)
    if (!isGhost) {
        block.addEventListener('mouseenter', (e) => {
            showCourseTooltip(e, course);
            
            // 변경된 블럭인 경우 변경이력 팝업의 해당 항목 하이라이트
            if (block.classList.contains('modified') || block.classList.contains('highlighted') || block.classList.contains('deleted')) {
                highlightChangeHistoryItem(course.id);
            }
        });
        block.addEventListener('mouseleave', () => {
            hideCourseTooltip();
            
            // 하이라이트 제거
            removeChangeHistoryHighlight();
        });
        block.addEventListener('mousemove', moveCourseTooltip);
    }

    // 삭제된 교과목이나 ghost 블록이 아닌 경우에만 드래그 가능
    if (!isDeleted && !isGhost) {
    updateCourseBlockDraggable(block);
    
    // 드래그 이벤트 리스너 추가
    block.addEventListener('dragstart', handleCourseBlockDragStart);
    block.addEventListener('dragend', handleCourseBlockDragEnd);
    
    // 더블클릭으로 편집
    block.addEventListener('dblclick', () => editCourseBlock(course));
    }
    
    // 현재 설정된 글씨 크기 적용
    block.style.fontSize = currentCurriculumFontSize + 'px';
    
    // 블록 내부 텍스트 요소들의 폰트 사이즈도 업데이트
    const title = block.querySelector('.course-block-title');
    const info = block.querySelector('.course-block-info');
    const originalName = block.querySelector('.course-block-original-name');
    
    if (title) {
        title.style.fontSize = currentCurriculumFontSize + 'px';
    }
    if (info) {
        info.style.fontSize = (currentCurriculumFontSize - 2) + 'px'; // 정보 텍스트는 약간 작게
    }
    if (originalName) {
        originalName.style.fontSize = (currentCurriculumFontSize - 3) + 'px'; // 이전 이름은 더 작게
    }
    
    return block;
}

// --- 커스텀 툴팁 함수들 (최상단에 위치) ---
let tooltipTimer = null;
let isCourseBlockDragging = false; // 드래그 중 여부 플래그 추가

function showCourseTooltip(event, course) {
    if (isCourseBlockDragging) return; // 드래그 중에는 툴팁 표시 안함
    
    // 수정모드일 때는 툴팁 표시 안함
    const curriculumEditModeButton = document.getElementById('editModeToggleCurriculum');
    const commonValuesEditModeButton = document.getElementById('editModeToggleCommonValues');
    const isCurriculumEditMode = curriculumEditModeButton && curriculumEditModeButton.classList.contains('active');
    const isCommonValuesEditMode = commonValuesEditModeButton && commonValuesEditModeButton.classList.contains('active');
    
    if (isCurriculumEditMode || isCommonValuesEditMode) return;
    
    window.hideCourseTooltip(); // 기존 툴팁 제거 및 타이머 취소
    tooltipTimer = setTimeout(() => {
        const tooltip = document.createElement('div');
        tooltip.className = 'custom-course-tooltip';
        tooltip.innerHTML = getCourseTooltipHTML(course);
        document.body.appendChild(tooltip);
        positionCourseTooltip(event, tooltip);
    }, 800);
}
window.showCourseTooltip = showCourseTooltip;

function hideCourseTooltip() {
    if (tooltipTimer) {
        clearTimeout(tooltipTimer);
        tooltipTimer = null;
    }
    const existing = document.querySelector('.custom-course-tooltip');
    if (existing) existing.remove();
}
window.hideCourseTooltip = hideCourseTooltip;

function moveCourseTooltip(event) {
    const tooltip = document.querySelector('.custom-course-tooltip');
    if (tooltip) positionCourseTooltip(event, tooltip);
}
window.moveCourseTooltip = moveCourseTooltip;

function positionCourseTooltip(event, tooltip) {
    const padding = 12;
    const mouseX = event.clientX;
    const mouseY = event.clientY;
    const scrollY = window.scrollY || document.documentElement.scrollTop;
    const scrollX = window.scrollX || document.documentElement.scrollLeft;
    tooltip.style.left = (mouseX + 20 + scrollX) + 'px';
    tooltip.style.top = (mouseY + 20 + scrollY) + 'px';
}

// 교과목 툴팁 HTML 생성 (diff 기반 상태표시 포함)
function getCourseTooltipHTML(course) {
    const matrixValues = matrixData[course.id] || emptyMarks();
    const performanceCriteria = getPerformanceCriteria(matrixValues);
    
    // 변경 상태 확인
    const diffSummary = getCurrentDiffSummary();
    const courseChange = diffSummary.find(entry => 
        entry.course && entry.course.id === course.id
    );
    
    let statusInfo = '';
    
    if (courseChange) {
        switch(courseChange.type) {
            case '삭제':
                statusInfo = '<div class="tooltip-row" style="color: #f44336; font-weight: bold;">🗑️ 삭제된 교과목</div>';
                break;
            case '추가':
                statusInfo = '<div class="tooltip-row" style="color: #4caf50; font-weight: bold;">✨ 새로 추가된 교과목</div>';
                break;
            case '수정':
                const yearSemesterChange = courseChange.changes.find(c => c.field === 'yearSemester');
                if (yearSemesterChange) {
                    statusInfo = `<div class="tooltip-row" style="color: #2196f3; font-weight: bold;">📍 ${yearSemesterChange.before} → ${yearSemesterChange.after}로 이동됨</div>`;
                } else {
                    statusInfo = '<div class="tooltip-row" style="color: #2196f3; font-weight: bold;">✏️ 수정된 교과목</div>';
                }
                break;
        }
    }
    
    return `
        <div class="tooltip-title">${course.courseName}</div>
        ${statusInfo}
        <div class="tooltip-row"><b>담당교수</b>: ${course.professor ? course.professor : '-'}</div>
        <div class="tooltip-row"><b>교과목번호</b>: ${course.courseNumber}</div>
        <div class="tooltip-row"><b>학점</b>: ${course.credits}학점</div>
        <div class="tooltip-row"><b>학년-학기</b>: ${course.yearSemester}</div>
        <div class="tooltip-row"><b>구분</b>: ${course.category}</div>
        <div class="tooltip-row"><b>필수여부</b>: ${course.isRequired}</div>
        ${course.description ? `<div class="tooltip-row"><b>상세내용</b>: ${course.description}</div>` : ''}
        <div class="tooltip-row"><b>수행평가기준</b>:<br>${performanceCriteria.fullText.replace(/, /g, '<br>')}</div>
    `;
}

// --- 변경이력 팝업 하이라이트 함수들 ---
function highlightChangeHistoryItem(courseId) {
    // 변경이력 패널이 열려있는지 확인
    const changeHistoryPanel = document.getElementById('changeHistoryPanel');
    if (!changeHistoryPanel || changeHistoryPanel.style.display === 'none') {
        return;
    }
    
    // 변경이력 리스트 가져오기
    const panelList = document.getElementById('changeHistoryPanelList');
    if (!panelList) return;
    
    // 현재 diff summary 가져오기
    const diffSummary = getCurrentDiffSummary();
    if (!baselineVersion && !diffSummary?.length) return;
    
    // 해당 courseId와 일치하는 항목 찾기
    const historyItems = panelList.querySelectorAll('li');
    historyItems.forEach((item, index) => {
        const entry = diffSummary[index];
        const id = baselineVersion ? item.dataset.id : entry?.course?.id;
        if (id === courseId) {
            // 하이라이트 적용
            item.classList.add('highlighted-history-item');
            item.style.backgroundColor = '#fff3cd';
            item.style.border = '2px solid #ffc107';
            item.style.borderRadius = '4px';
            item.style.padding = '8px';
            item.style.transition = 'all 0.3s ease';
            
            // 스크롤하여 해당 항목이 보이도록
            item.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
        }
    });
}

function removeChangeHistoryHighlight() {
    // 변경이력 패널의 모든 하이라이트 제거
    const panelList = document.getElementById('changeHistoryPanelList');
    if (!panelList) return;
    
    const highlightedItems = panelList.querySelectorAll('.highlighted-history-item');
    highlightedItems.forEach(item => {
        item.classList.remove('highlighted-history-item');
        item.style.backgroundColor = '';
        item.style.border = '';
        item.style.borderRadius = '';
        item.style.padding = '';
    });
}

// --- 기존 코드(createCourseBlock 등) 아래에 유지 ---

// 교과목 블록 드래그 시작
function handleCourseBlockDragStart(e) {
    // 수정모드가 아닌 경우 드래그 방지
    // 현재 활성화된 탭에 따라 적절한 수정모드 버튼 확인
    const curriculumEditModeButton = document.getElementById('editModeToggleCurriculum');
    const commonValuesEditModeButton = document.getElementById('editModeToggleCommonValues');
    
    const isCurriculumEditMode = curriculumEditModeButton && curriculumEditModeButton.classList.contains('active');
    const isCommonValuesEditMode = commonValuesEditModeButton && commonValuesEditModeButton.classList.contains('active');
    
    if (!isCurriculumEditMode && !isCommonValuesEditMode) {
        e.preventDefault();
        return;
    }
    
    // 드래그 시작 시 기존 placeholder 정리
    clearAllPlaceholders();
    
    const courseId = e.target.dataset.courseId;
    e.dataTransfer.setData('text/plain', courseId);
    e.target.classList.add('dragging');
    
    // 드래그 중인 교과목 데이터를 전역 변수에 저장
    const course = courses.find(c => c.id === courseId);
    if (course) {
        currentDraggedData = { type: 'course', course: course };
    }
    isCourseBlockDragging = true; // 드래그 시작 시 플래그 true
    
    // 드래그 시작 시 현재 DOM 순서 로그
    const blockWrap = e.target.closest('.block-wrap');
    if (blockWrap) {
        const currentOrder = Array.from(blockWrap.querySelectorAll('.course-block:not(.ghost):not(.deleted)'))
            .map(block => block.dataset.courseName);
    }
    
    
    // [추가] VALUE1,2,3 셀에서 드래그 시작 시 삭제 ZONE 표시 및 셀 정보 저장
    const courseBlock = e.target.closest('.course-block');
    if (courseBlock) {
        const parentCell = courseBlock.closest('td');
        if (parentCell && parentCell.id && parentCell.id.includes('-value')) {
            // 드래그 시작한 셀 정보 저장
            const cellId = parentCell.id;
            const idParts = cellId.replace('commonValues-cell-', '').split('-');
            draggedFromCell = {
                subjectType: idParts[0],
                valueKey: idParts[1] // value1, value2, value3
            };
            showDeleteZone();
        }
    }
}

// 교과목 블록 드래그 종료
function handleCourseBlockDragEnd(e) {
    // [추가] 드래그 종료 시 삭제 ZONE 숨기기 및 셀 정보 초기화
    hideDeleteZone();
    draggedFromCell = null;
    currentDraggedData = null; // 드래그 데이터 초기화
    
    e.target.classList.remove('dragging');
    isCourseBlockDragging = false; // 드래그 종료 시 플래그 false
    window.hideCourseTooltip(); // 혹시 남아있을 툴팁 제거
    
    // 드래그 종료 시 모든 placeholder 정리
    clearAllPlaceholders();
    
    // 모든 미리보기 효과 제거
    document.querySelectorAll('.block-wrap').forEach(wrap => {
        clearBlockWrapPreview(wrap);
    });
    
    // 드래그 종료 시 최종 DOM 순서 로그
    const blockWrap = e.target.closest('.block-wrap');
    if (blockWrap) {
        const finalOrder = Array.from(blockWrap.querySelectorAll('.course-block:not(.ghost):not(.deleted)'))
            .map(block => block.dataset.courseName);
    }
    
}

// 교과목 블록 편집
function editCourseBlock(course) {
    // 교과목 인덱스 찾기
    const courseIndex = courses.findIndex(c => c.id === course.id);
    if (courseIndex !== -1) {
        // editCourse 함수를 사용하여 모달 열기
        editCourse(courseIndex);
    } else {
        // id로 찾지 못한 경우 courseName으로 찾기
        const fallbackIndex = courses.findIndex(c => c.courseName === course.courseName);
        if (fallbackIndex !== -1) {
            editCourse(fallbackIndex);
        } else {
            tellUser('교과목을 찾을 수 없습니다.');
        }
    }
}

// 모달에서 교과목 삭제
async function deleteCourseFromModal() {
    if (!requireEditor()) return;
    const courseIndex = editingIndex;
    const courseName = courses[courseIndex]?.courseName;
    
    if (courseName) {
        if (await askUser(`'${courseName}' 과목을 삭제하시겠습니까?\n되돌리기(Ctrl+Z)로 다시 살릴 수 있습니다.`, { yes: '삭제', danger: true })) {
            // 공통가치대응 표의 셀 데이터 보존
            const currentCommonValuesData = collectCommonValuesTableData();
            
            // 변경이력 기록 추가
            addChangeHistory('삭제', courseName, []);
            courses.splice(courseIndex, 1);
            
            // 공통가치대응 표의 셀 데이터 복원
            commonValuesCellTexts = currentCommonValuesData;
            
            // 표들 다시 렌더링
            renderCurriculumTable();
            renderCourses();
            renderMatrix();
            renderCommonValuesTable(); // 공통가치대응 탭도 즉시 갱신
            updateStats();
            
            // 모달 닫기
            closeModal();
            
            showToast('교과목이 삭제되었습니다.');
            renderChangeHistoryPanel();
            renderCurriculumTable();
            
            // 화살표 즉시 업데이트
            setTimeout(() => {
                const movedCoursesForGhost = getMovedCoursesForGhost();
                drawMoveArrows(movedCoursesForGhost);
            }, 10);
        }
    } else {
        tellUser('삭제할 교과목을 찾을 수 없습니다.');
    }
}

// 이수모형 드롭 영역 설정
function setupCurriculumDropZones() {
    const cells = document.querySelectorAll('[id^="cell-"]');
    
    cells.forEach(cell => {
        cell.addEventListener('dragover', handleCurriculumDragOver);
        cell.addEventListener('drop', handleCurriculumDrop);
    });
    
    // 기술분야 특별 드롭존 설정
    const techDropZones = document.querySelectorAll('#curriculum td[id*="-구조-"], #curriculum td[id*="-환경-"], #curriculum td[id*="-시공-"], #curriculum td[id*="-디지털-"]');
    techDropZones.forEach(zone => {
        zone.addEventListener('dragover', handleTechDragOver);
        zone.addEventListener('drop', handleTechDrop);
        zone.addEventListener('dragenter', handleTechDragEnter);
        zone.addEventListener('dragleave', handleTechDragLeave);
    });
}

// 드래그 오버 처리
function handleCurriculumDragOver(e) {
    e.preventDefault();
    e.dataTransfer.dropEffect = 'move';
}

// 드롭 처리
function handleCurriculumDrop(e) {
    e.preventDefault();
    
    // 수정모드가 아닌 경우 드롭 방지
    const editModeButton = document.getElementById('editModeToggleCurriculum');
    const isEditMode = editModeButton && editModeButton.classList.contains('active');
    
    if (!isEditMode) {
        return;
    }
    
    const courseId = e.dataTransfer.getData('text/plain');
    const course = courses.find(c => c.id === courseId);
    
    if (!course) return;
    
    // 셀 ID에서 속성 추출
    const cellId = e.target.closest('[id^="cell-"]').id;
    const cellInfo = cellId.split('-'); // 예: ["cell", "전공필수", "설계", "3", "2"]
    let changes = [];
    if (cellInfo.length >= 5) {
        // type, category, year, semester
        const type = cellInfo[1]; // 전공필수/전공선택/교양 등
        let category = cellInfo[2];
        const year = cellInfo[3];
        const semester = cellInfo[4];

        // '기타' 또는 '이론' 셀은 category, techField, isRequired에 영향을 주지 않음
        if (category !== '기타' && category !== '이론') {
            // [명확화] 교양필수 행에 드롭된 경우 필수여부를 무조건 '필수'로 변경
            if (type === '교양필수') {
                if (course.isRequired !== '필수') {
                    const oldIsRequired = course.isRequired;
                    course.isRequired = '필수';
                    changes.push({field: '필수여부', before: oldIsRequired, after: '필수'});
                }
            } else if (type === '전공필수') {
                if (course.isRequired !== '필수') {
                    const oldIsRequired = course.isRequired;
                    course.isRequired = '필수';
                    changes.push({field: '필수여부', before: oldIsRequired, after: '필수'});
                }
            } else {
                if (course.isRequired !== '선택') {
                    const oldIsRequired = course.isRequired;
                    course.isRequired = '선택';
                    changes.push({field: '필수여부', before: oldIsRequired, after: '선택'});
                }
            }

            // 카테고리/기술분야
            const oldCategory = course.category;
            const oldTechField = course.techField;
            if (["설계", "기술", "실무", "건축적사고", "교양"].includes(category)) {
                course.category = category;
                if (oldCategory !== course.category) {
                    changes.push({field: '구분', before: oldCategory, after: course.category});
                }
                // 기술분야 초기화
                if (category !== '기술' && course.techField) {
                    changes.push({field: '기술분야', before: oldTechField, after: ''});
                    delete course.techField;
                }
            } else if (["구조", "환경", "시공", "디지털"].includes(category)) {
                course.category = '기술';
                if (oldCategory !== '기술') {
                    changes.push({field: '구분', before: oldCategory, after: '기술'});
                }
                course.techField = category;
                if (oldTechField !== category) {
                    changes.push({field: '기술분야', before: oldTechField, after: category});
                }
            }

            // 교양 처리
            if (type.startsWith('교양')) {
                const oldCategory2 = course.category;
                course.category = '교양';
                if (oldCategory2 !== '교양') {
                    changes.push({field: '구분', before: oldCategory2, after: '교양'});
                }
            }
        } else {
            // [추가] 이론 또는 기타 행에 드롭된 경우 필수여부를 무조건 '선택'으로 변경
            if (course.isRequired !== '선택') {
                const oldIsRequired = course.isRequired;
                course.isRequired = '선택';
                changes.push({field: '필수여부', before: oldIsRequired, after: '선택'});
            }
        }
        // 학년학기
        const newYearSemester = `${year}-${semester}`;
        const oldYearSemester = course.yearSemester;
        if (oldYearSemester !== newYearSemester) {
            changes.push({field: '학년학기', before: oldYearSemester, after: newYearSemester});
            course.yearSemester = newYearSemester;
        }
    }
    // 기타 행 드롭 여부 판별
    const 기타행매치 = cellId.match(/^cell-전공선택-기타-(\d+)-(\d+)$/);
    if (기타행매치) {
        course.forceCurriculumRow = '기타';
    } else if (course.forceCurriculumRow) {
        delete course.forceCurriculumRow;
    }
    // 변경이력 기록
    if (changes.length > 0) {
        addChangeHistory('수정', course.courseName, changes);
        // [추가] 변경이력 팝업(토스트) 알림
        const changeMsg = `교과목 "${course.courseName}" 속성 변경됨:\n` + changes.map(c => `- ${c.field}: ${c.before} → ${c.after}`).join('\n');
        showToast(changeMsg);
    }
    // 표 다시 렌더링
    renderCurriculumTable();
    renderCourses();
    renderMatrix();
    renderChangeHistoryPanel();
    // 화살표 즉시 업데이트
    setTimeout(() => {
        const movedCoursesForGhost = getMovedCoursesForGhost();
        drawMoveArrows(movedCoursesForGhost);
    }, 10);
}

// 기술분야 드래그 앤 드롭 처리 함수들
function handleTechDragOver(e) {
    e.preventDefault();
    e.dataTransfer.dropEffect = 'move';
    
    // 기술과목인지 확인
    const courseId = e.dataTransfer.getData('text/plain');
    const course = courses.find(c => c.id === courseId);
    
    if (course && course.category === '기술') {
        e.target.style.backgroundColor = '#e3f2fd';
        e.target.style.border = '2px dashed #1976d2';
    }
}

function handleTechDragEnter(e) {
    e.preventDefault();
    
    const courseId = e.dataTransfer.getData('text/plain');
    const course = courses.find(c => c.id === courseId);
    
    if (course && course.category === '기술') {
        e.target.style.backgroundColor = '#e3f2fd';
        e.target.style.border = '2px dashed #1976d2';
    }
}

function handleTechDragLeave(e) {
    e.target.style.backgroundColor = '';
    e.target.style.border = '';
}

function handleTechDrop(e) {
    e.preventDefault();
    
    // 수정모드가 아닌 경우 드롭 방지
    const editModeButton = document.getElementById('editModeToggleCurriculum');
    const isEditMode = editModeButton && editModeButton.classList.contains('active');
    
    if (!isEditMode) {
        return;
    }
    
    const courseId = e.dataTransfer.getData('text/plain');
    const course = courses.find(c => c.id === courseId);
    
    if (!course || course.category !== '기술') {
        e.target.style.backgroundColor = '';
        e.target.style.border = '';
        return;
    }
    
    // 셀 ID에서 기술분야와 학년-학기 정보 추출
    const cellId = e.target.closest('[id^="cell-"]').id;
    const match = cellId.match(/cell-.*?-(구조|환경|시공|디지털)-(\d+)-(\d+)/);
    
    if (match) {
        const [, techField, year, semester] = match;
        const newYearSemester = `${year}-${semester}`;
        const oldYearSemester = course.yearSemester;
        
        // 기술분야별 적절한 셀에 배치
        if (oldYearSemester !== newYearSemester) {
            // 변경 이력 기록
            addChangeHistory('수정', course.courseName, [
                {field: '학년학기', before: oldYearSemester, after: newYearSemester},
                {field: '기술분야', before: '일반', after: techField}
            ]);
        }
        
        // 기술분야별 과목 분류
        classifyTechCourse(course, techField);
        
        // 교과목의 학년-학기 정보 업데이트
        course.yearSemester = newYearSemester;
        
        // 표 다시 렌더링
        renderCurriculumTable();
        // 교과목 관리 테이블도 업데이트
        renderCourses();
        // 수행평가매트릭스도 업데이트
        renderMatrix();
        
        renderChangeHistoryPanel();
        
        // 화살표 즉시 업데이트
        setTimeout(() => {
            const movedCoursesForGhost = getMovedCoursesForGhost();
            drawMoveArrows(movedCoursesForGhost);
        }, 10);
        
        // 스타일 초기화
        e.target.style.backgroundColor = '';
        e.target.style.border = '';
    }
}

// 기술과목 분류 함수
function classifyTechCourse(course, techField) {
    // 기술과목들을 기술분야별로 분류
    const techCourseClassification = {
        '구조': ['건축구조의이해', '건축구조디자인'],
        '환경': ['건축환경계획', '건축설비계획'],
        '시공': ['건축재료와응용', '건축시공학개론'],
        '디지털': ['빌딩시스템']
    };
    
    // 과목이 해당 기술분야에 속하는지 확인
    if (techCourseClassification[techField] && techCourseClassification[techField].includes(course.courseName)) {
        course.techField = techField;
    } else {
        // 기본적으로는 구조분야로 분류 (필요시 수정)
        course.techField = techField;
    }
}

// --- 셀 내부 블럭 수동 정렬 기능 ---
function setupBlockWrapDragEvents() {
    // 기존 이벤트 리스너 제거 (중복 방지)
    document.querySelectorAll('.block-wrap').forEach(wrap => {
        wrap.removeEventListener('dragover', handleBlockWrapDragOver);
        wrap.removeEventListener('dragleave', handleBlockWrapDragLeave);
        wrap.removeEventListener('drop', handleBlockWrapDrop);
    });
    
    // 새로운 이벤트 리스너 추가
    document.querySelectorAll('.block-wrap').forEach(wrap => {
        wrap.addEventListener('dragover', handleBlockWrapDragOver);
        wrap.addEventListener('dragleave', handleBlockWrapDragLeave);
        wrap.addEventListener('drop', handleBlockWrapDrop);
    });
}
// block-wrap 드래그 오버 - 시각적 인디케이터만 표시 (셀 크기 변경 없음)
function handleBlockWrapDragOver(e) {
    e.preventDefault();
    e.dataTransfer.dropEffect = 'move';
    
    try {
        // 현재 드래그 중인 블록 확인
        const draggingBlock = document.querySelector('.course-block.dragging');
        if (!draggingBlock) return;
        
        // blockWrap 유효성 검사
        const blockWrap = e.currentTarget;
        if (!blockWrap || !blockWrap.isConnected) return;
        
        // 타겟 블록 안전하게 가져오기
        const targetBlock = e.target?.closest?.('.course-block');
        
        // 드래그 인디케이터 생성 또는 가져오기 (DOM에 영향 없는 absolute positioning)
        let previewIndicator = document.querySelector('.drag-preview-indicator');
        if (!previewIndicator) {
            previewIndicator = document.createElement('div');
            previewIndicator.className = 'drag-preview-indicator';
            previewIndicator.style.cssText = `
                position: fixed;
                height: 3px;
                background: #2196f3;
                width: 100%;
                z-index: 10000;
                pointer-events: none;
                transition: all 0.2s ease;
                box-shadow: 0 0 8px rgba(33, 150, 243, 0.6);
                display: none;
                border-radius: 2px;
            `;
            document.body.appendChild(previewIndicator);
        }
        
        // 드롭 위치를 계산하여 인디케이터 위치만 업데이트
        if (targetBlock && targetBlock.parentNode && targetBlock !== draggingBlock && blockWrap.contains(targetBlock)) {
            const rect = targetBlock.getBoundingClientRect();
            const mouseY = e.clientY;
            const blockCenterY = rect.top + rect.height / 2;
            const dropPosition = mouseY < blockCenterY ? 'before' : 'after';
            
            // 인디케이터 위치 설정 (fixed positioning 사용)
            if (dropPosition === 'before') {
                previewIndicator.style.top = (rect.top - 2) + 'px';
            } else {
                previewIndicator.style.top = (rect.bottom - 1) + 'px';
            }
            previewIndicator.style.left = rect.left + 'px';
            previewIndicator.style.width = rect.width + 'px';
            previewIndicator.style.display = 'block';
            
            // 드롭 위치 정보를 데이터 속성으로 저장 (실제 드롭 시 사용)
            blockWrap.dataset.dropTarget = targetBlock.dataset.courseId;
            blockWrap.dataset.dropPosition = dropPosition;
            
            // 타겟 블록에 시각적 강조 효과 (선택적)
            targetBlock.style.opacity = '0.7';
            targetBlock.style.transition = 'opacity 0.2s ease';
            
        } else if (blockWrap && !targetBlock) {
            // 빈 영역에 드래그 중 - 맨 끝에 추가될 것임을 표시
            const lastBlock = blockWrap.querySelector('.course-block:last-child');
            if (lastBlock) {
                const rect = lastBlock.getBoundingClientRect();
                previewIndicator.style.top = (rect.bottom - 1) + 'px';
                previewIndicator.style.left = rect.left + 'px';
                previewIndicator.style.width = rect.width + 'px';
                previewIndicator.style.display = 'block';
            } else {
                // 셀이 비어있는 경우
                const cellRect = blockWrap.getBoundingClientRect();
                previewIndicator.style.top = cellRect.top + 'px';
                previewIndicator.style.left = cellRect.left + 'px';
                previewIndicator.style.width = cellRect.width + 'px';
                previewIndicator.style.display = 'block';
            }
            
            blockWrap.dataset.dropTarget = 'end';
            blockWrap.dataset.dropPosition = 'append';
        }
        
        // 기존 초기화 플래그 설정 (드래그 종료 시 정리용)
        blockWrap.dataset.initialized = 'true';
        
    } catch (error) {
        console.error('Drag over error:', error);
        clearAllPlaceholders();
    }
}

// block-wrap 드래그 리브
function handleBlockWrapDragLeave(e) {
    try {
        const blockWrap = e.currentTarget;
        if (!blockWrap || !blockWrap.isConnected) return;
        
        const relatedTarget = e.relatedTarget;
        
        // block-wrap을 완전히 벗어났을 때만 처리
        if (!blockWrap.contains(relatedTarget)) {
            // 드롭 위치 데이터 초기화
            delete blockWrap.dataset.dropTarget;
            delete blockWrap.dataset.dropPosition;
            
            // 인디케이터 숨기기
            const indicator = document.querySelector('.drag-preview-indicator');
            if (indicator) {
                indicator.style.display = 'none';
            }
            
            // 타겟 블록 스타일 초기화
            blockWrap.querySelectorAll('.course-block').forEach(block => {
                block.style.opacity = '';
                block.style.transition = '';
            });
            
            clearBlockWrapPreview(blockWrap);
        }
    } catch (error) {
        console.error('Drag leave error:', error);
        clearAllPlaceholders();
    }
}

// 미리보기 효과 제거 함수 - 밀림 효과용 (깜박임 방지)
function clearBlockWrapPreview(blockWrap) {
    if (!blockWrap || !blockWrap.isConnected) return;
    
    try {
        // 프리뷰 블럭 제거
        const previewBlock = blockWrap.querySelector('.drag-preview-block');
        if (previewBlock && previewBlock.parentNode) {
            previewBlock.remove();
        }
        
        // 모든 블럭의 스타일 초기화
        const blocks = blockWrap.querySelectorAll('.course-block');
        blocks.forEach(block => {
            if (block && block.isConnected) {
                block.style.transform = '';
                block.style.transition = '';
                block.style.boxShadow = '';
                block.style.opacity = '';
                block.style.border = '';
                block.style.background = '';
            }
        });
        
        // 초기화 플래그 제거
        delete blockWrap.dataset.initialized;
        
        // 셀 하이라이트 제거
        const cell = blockWrap.closest('td');
        if (cell) {
            cell.classList.remove('cell-highlight');
            cell.style.background = '';
            cell.style.border = '';
        }
        
    } catch (error) {
        console.error('Clear preview error:', error);
    }
}

// block-wrap 드롭 (셀 내부 순서 변경)
function handleBlockWrapDrop(e) {
    e.preventDefault();
    
    try {
        const draggingBlock = document.querySelector('.course-block.dragging');
        if (!draggingBlock) return;
        
        const blockWrap = e.currentTarget;
        if (!blockWrap || !blockWrap.isConnected) return;
        
        // 저장된 드롭 위치 정보 가져오기
        const dropTargetId = blockWrap.dataset.dropTarget;
        const dropPosition = blockWrap.dataset.dropPosition;
        
        if (dropTargetId === 'end') {
            // 맨 끝에 추가
            blockWrap.appendChild(draggingBlock);
        } else if (dropTargetId) {
            // 특정 위치에 삽입
            const targetBlock = blockWrap.querySelector(`[data-course-id="${dropTargetId}"]`);
            if (targetBlock) {
                if (dropPosition === 'before') {
                    blockWrap.insertBefore(draggingBlock, targetBlock);
                } else {
                    const nextSibling = targetBlock.nextElementSibling;
                    if (nextSibling && nextSibling.classList.contains('course-block')) {
                        blockWrap.insertBefore(draggingBlock, nextSibling);
                    } else {
                        blockWrap.appendChild(draggingBlock);
                    }
                }
            }
        } else {
            // 폴백: 저장된 위치 정보가 없는 경우 기존 로직 사용
            const targetBlock = e.target.closest('.course-block');
            if (targetBlock && targetBlock !== draggingBlock && blockWrap.contains(targetBlock)) {
                const rect = targetBlock.getBoundingClientRect();
                const mouseY = e.clientY;
                const blockCenterY = rect.top + rect.height / 2;
                const dropPos = mouseY < blockCenterY ? 'before' : 'after';
                
                if (dropPos === 'before') {
                    blockWrap.insertBefore(draggingBlock, targetBlock);
                } else {
                    const nextSibling = targetBlock.nextElementSibling;
                    if (nextSibling && nextSibling.classList.contains('course-block')) {
                        blockWrap.insertBefore(draggingBlock, nextSibling);
                    } else {
                        blockWrap.appendChild(draggingBlock);
                    }
                }
            }
        }
        
        // 드롭 완료 후 부드러운 애니메이션 적용
        draggingBlock.style.animation = 'dropAnimation 0.3s ease';
        setTimeout(() => {
            draggingBlock.style.animation = '';
        }, 300);
        
        // courses 배열 순서 동기화
        updateCoursesOrderFromDOM();
        
    } catch (error) {
        console.error('Drop error:', error);
    } finally {
        // 드롭 완료 후 모든 placeholder 정리
        clearAllPlaceholders();
    }
}

// DOM 순서대로 courses 배열 재정렬
function updateCoursesOrderFromDOM() {
    const newOrder = [];
    const processedIds = new Set();
    
    // 모든 셀의 block-wrap을 순회하며, DOM 순서대로 courses 배열 재정렬
    document.querySelectorAll('.block-wrap').forEach(wrap => {
        const blocks = wrap.querySelectorAll('.course-block:not(.ghost):not(.deleted)');
        blocks.forEach(block => {
            const courseId = block.dataset.courseId;
            if (courseId && !processedIds.has(courseId)) {
                const course = courses.find(c => c.id === courseId);
                if (course) {
                    newOrder.push(course);
                    processedIds.add(courseId);
                }
            }
        });
    });
    
    // 기존 courses에 있지만 DOM에 없는 교과목(숨겨진 등)도 유지
    courses.forEach(course => { 
        if (!processedIds.has(course.id)) {
            newOrder.push(course);
        }
    });
    
    // courses 배열 업데이트
    const oldOrder = courses.map(c => c.id);
    courses = newOrder;
    const newOrderIds = courses.map(c => c.id);
}

// 이수모형 폰트 사이즈 조정 기능
let currentCurriculumFontSize = parseInt(localStorage.getItem('currentCurriculumFontSize')) || 12;

function increaseCurriculumFontSize() {
    if (currentCurriculumFontSize < 20) {
        currentCurriculumFontSize += 1;
        updateCurriculumFontSize();
    }
}

function decreaseCurriculumFontSize() {
    if (currentCurriculumFontSize > 10) {
        currentCurriculumFontSize -= 1;
        updateCurriculumFontSize();
    }
}

function updateCurriculumFontSize() {
    const curriculumTable = document.querySelector('.curriculum-table');
    const fontDisplay = document.getElementById('curriculum-font-size-display');
    
    if (curriculumTable) {
        curriculumTable.style.fontSize = currentCurriculumFontSize + 'px';
        // 헤더와 셀의 폰트 사이즈도 업데이트
        const headers = curriculumTable.querySelectorAll('th');
        const cells = curriculumTable.querySelectorAll('td');
        
        headers.forEach(header => {
            header.style.fontSize = currentCurriculumFontSize + 'px';
        });
        
        cells.forEach(cell => {
            cell.style.fontSize = currentCurriculumFontSize + 'px';
        });
        
        // 교과목 블록의 폰트 사이즈도 업데이트
        const courseBlocks = curriculumTable.querySelectorAll('.course-block');
        courseBlocks.forEach(block => {
            block.style.fontSize = currentCurriculumFontSize + 'px';
            
            // 블록 내부 텍스트 요소들의 폰트 사이즈도 업데이트
            const title = block.querySelector('.course-block-title');
            const info = block.querySelector('.course-block-info');
            const originalName = block.querySelector('.course-block-original-name');
            
            if (title) {
                title.style.fontSize = currentCurriculumFontSize + 'px';
            }
            if (info) {
                info.style.fontSize = (currentCurriculumFontSize - 2) + 'px'; // 정보 텍스트는 약간 작게
            }
            if (originalName) {
                originalName.style.fontSize = (currentCurriculumFontSize - 3) + 'px'; // 이전 이름은 더 작게
            }
        });
    }
    
    if (fontDisplay) {
        fontDisplay.textContent = currentCurriculumFontSize + 'px';
    }
    
    // localStorage에 저장
    // localStorage.setItem('currentCurriculumFontSize', currentCurriculumFontSize.toString());
    
    // 화살표 즉시 업데이트
    setTimeout(() => {
        const movedCoursesForGhost = getMovedCoursesForGhost();
        drawMoveArrows(movedCoursesForGhost);
    }, 10);
}

// 교과목 블록의 드래그 가능 여부 업데이트
function updateCourseBlockDraggable(block) {
    // 현재 활성화된 탭에 따라 적절한 수정모드 확인
    const curriculumEditModeButton = document.getElementById('editModeToggleCurriculum');
    const commonValuesEditModeButton = document.getElementById('editModeToggleCommonValues');
    
    const isCurriculumEditMode = curriculumEditModeButton && curriculumEditModeButton.classList.contains('active');
    const isCommonValuesEditMode = commonValuesEditModeButton && commonValuesEditModeButton.classList.contains('active');
    
    // 둘 중 하나라도 수정모드이면 드래그 가능
    block.draggable = isCurriculumEditMode || isCommonValuesEditMode;
}

// 모든 교과목 블록의 드래그 가능 여부 업데이트 (삭제/ghost 블록은 드래그 불가능)
function updateAllCourseBlocksDraggable() {
    const courseBlocks = document.querySelectorAll('.course-block');
    courseBlocks.forEach(block => {
        // 삭제된 블록이나 ghost 블록은 드래그 불가능
        if (block.classList.contains('deleted')) {
            block.draggable = false;
            block.style.cursor = 'not-allowed';
        } else if (block.classList.contains('ghost')) {
            block.draggable = false;
            block.style.cursor = 'default';
        } else {
        updateCourseBlockDraggable(block);
        }
    });
}

// 이수모형 탭 수정모드 토글
function toggleEditModeCurriculum() {
    if (!requireEditor()) return;
    isEditModeCurriculum = !isEditModeCurriculum;
    
    const button = document.getElementById('editModeToggleCurriculum');
    const textSpan = document.getElementById('editModeTextCurriculum');
    
    if (isEditModeCurriculum) {
        // 수정모드 활성화
        button.classList.add('active');
        textSpan.textContent = '표 수정 끄기';
    } else {
        // 수정모드 비활성화
        button.classList.remove('active');
        textSpan.textContent = '표 수정 켜기';
    }
    
    // 버전 버튼 토글
    const versionButtons = document.querySelectorAll('.curriculum-version-btn');
    versionButtons.forEach(btn => {
        btn.style.display = isEditModeCurriculum ? '' : 'none';
    });
    
    // 교과목 추가 버튼 토글
    const addButton = document.querySelector('.curriculum-add-btn');
    if (addButton) {
        addButton.style.display = isEditModeCurriculum ? '' : 'none';
    }
    
    // 제목 편집 가능 여부 설정
    setCurriculumTitleEditable(isEditModeCurriculum);
    
    // 셀 편집 가능 여부 설정
    if (isEditModeCurriculum) {
        enableCurriculumCellEditing();
    } else {
        disableCurriculumCellEditing();
    }
    
    // 모든 교과목 블록의 드래그 가능 여부 업데이트
    updateAllCourseBlocksDraggable();
}

// 이수모형 전체 화면 토글
function toggleCurriculumFullscreen() {
    const curriculumContent = document.getElementById('curriculum');
    const fullscreenText = document.getElementById('curriculum-fullscreen-text');
    
    if (curriculumContent.classList.contains('fullscreen-active')) {
        curriculumContent.classList.remove('fullscreen-active');
        fullscreenText.textContent = '전체 화면';
    } else {
        curriculumContent.classList.add('fullscreen-active');
        fullscreenText.textContent = '화면 축소';
    }
}
