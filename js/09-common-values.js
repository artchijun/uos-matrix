
// 공통가치대응 테이블 렌더링 (교과목 블럭 포함, 실제 데이터 연동)
function renderCommonValuesTable() {
    // 셀 편집 중일 때는 렌더링하지 않음 (복원 시에는 제외)
    if (isCommonValuesCellEditing && !window.isRestoringVersion) {
        return;
    }
    
    // 편집 중인 셀이 있는지 확인 (복원 시에는 제외)
    const editingCells = document.querySelectorAll('#commonValuesTable .editing-cell');
    if (editingCells.length > 0 && !window.isRestoringVersion) {
        return;
    }
    
    // 공통가치대응 탭이 활성화되어 있지 않으면 렌더링하지 않음 (복원 시에는 제외)
    const commonValuesTab = document.getElementById('commonValuesTab');
    if (commonValuesTab && !commonValuesTab.classList.contains('active') && !window.isRestoringVersion) {
        return;
    }
    
    // 공통가치대응 제목 업데이트 (편집 중이 아닐 때만)
    const titleElement = document.getElementById('commonValuesTitle');
    if (titleElement && titleElement.contentEditable !== 'true') {
        // localStorage 사용 안 함 - 버전 데이터에서 가져오기
        const versionTitle = versions[currentVersion]?.commonValuesTab?.commonValuesTitleText;
        if (versionTitle) {
            titleElement.textContent = versionTitle;
        } else {
            titleElement.textContent = '공통가치대응';
        }
    }

    // 과목분류별 행 정의 (미분류 제외)
    const subjectTypes = [
        '설계', '디지털', '역사', '이론', '도시', '사회', '기술', '실무', '비교과'
    ];

    subjectTypes.forEach(subjectType => {
        // 전공필수 (교과목 블럭)


        // 비교과인 경우 2~5열 병합 처리
        if (subjectType === '비교과') {
            const activityNames = getActivityNames();
            // 전공필수 셀을 병합된 셀로 사용
            const tdRequired = document.getElementById(`commonValues-cell-${subjectType}-필수`);
            if (tdRequired) {
                tdRequired.innerHTML = '';
                tdRequired.colSpan = 4; // 2~5열 병합
                tdRequired.classList.add('activity-list'); // 한 줄에 여러 개
                tdRequired.style.textAlign = 'left';
                tdRequired.style.backgroundColor = '#f8f9fa';
                
                if (isEditModeCommonValues) {
                    // 수정모드에서도 블럭으로 표시, 클릭 시에만 편집 가능
                    tdRequired.style.cursor = 'pointer';
                    tdRequired.style.padding = '4px';
                    
                    const wrap = document.createElement('div');
                    wrap.className = 'block-wrap';
                    wrap.style.justifyContent = 'flex-start';
                    
                    // 기존 텍스트를 블럭으로 표시
                    if (activityNames.length) {
                        activityNames.forEach(text => {
                            const block = createExtracurricularBlock(text);
                            wrap.appendChild(block);
                        });
                    }
                    // 비어있을 때도 안내 텍스트 표시하지 않음
                    
                    if (activityNames.length) {
                        tdRequired.appendChild(wrap);
                    }
                    
                    // 클릭 이벤트로 편집 모드 진입
                    tdRequired.onclick = function() { // 칸은 다시 쓰이므로 하나만 둔다
                        if (tdRequired.dataset.editing === 'true') return; // 이미 편집 중이면 무시
                        
                        tdRequired.dataset.editing = 'true';
                        tdRequired.innerHTML = '';
                        tdRequired.contentEditable = 'true';
                        tdRequired.style.padding = '8px';
                        tdRequired.style.textAlign = 'left';
                        tdRequired.style.fontWeight = 'normal';
                        
                        // 한 줄에 하나씩 고친다
                        const activityNames = getActivityNames();
                        tdRequired.innerHTML = activityNames.map(escapeHtml).join('<br>');
                        
                        tdRequired.focus();
                        
                        // blur 이벤트로 텍스트 저장
                        const handleBlur = function() {
                            setActivityNames(activityNames, [...new Set(this.innerText.split('\n').map(text => text.trim()).filter(Boolean))]);
                            
                            // 편집 상태 해제
                            tdRequired.dataset.editing = 'false';
                            tdRequired.contentEditable = 'false';
                            
                            // 테이블 다시 렌더링
                            renderCommonValuesTable();
                            
                            // 이벤트 리스너 제거
                            tdRequired.removeEventListener('blur', handleBlur);
                        };
                        
                        tdRequired.addEventListener('blur', handleBlur);
                    };
                } else {
                    // 일반모드: 텍스트를 블록으로 표시
                    tdRequired.onclick = null;
                    tdRequired.classList.remove('editable-cell');
                    tdRequired.style.cursor = '';
                    tdRequired.contentEditable = 'false';
                    tdRequired.style.padding = '4px';
                    
                    const wrap = document.createElement('div');
                    wrap.className = 'block-wrap';
                    wrap.style.justifyContent = 'flex-start';
                    
                    if (activityNames.length) {
                        activityNames.forEach(text => {
                            const block = createExtracurricularBlock(text);
                            wrap.appendChild(block);
                        });
                    }
                    // 비어있을 때는 아무것도 표시하지 않음 (안내 텍스트 제거)
                    
                    tdRequired.appendChild(wrap);
                }
            }
            
            // 나머지 셀들은 숨기기
            const tdRequiredCredit = document.getElementById(`commonValues-cell-${subjectType}-필수-학점`);
            if (tdRequiredCredit) tdRequiredCredit.style.display = 'none';
            
            const tdElective = document.getElementById(`commonValues-cell-${subjectType}-선택`);
            if (tdElective) tdElective.style.display = 'none';
            
            const tdElectiveCredit = document.getElementById(`commonValues-cell-${subjectType}-선택-학점`);
            if (tdElectiveCredit) tdElectiveCredit.style.display = 'none';
        } else {
            // 일반 과목분류 처리
            // 전공필수 (교과목 블럭)
            const tdRequired = document.getElementById(`commonValues-cell-${subjectType}-필수`);
            if (tdRequired) {
                tdRequired.innerHTML = '';
                tdRequired.colSpan = 1; // 병합 해제
                tdRequired.style.textAlign = '';
                tdRequired.style.fontWeight = '';
                tdRequired.style.backgroundColor = '';
                const requiredCourses = courses.filter(c => c.subjectType === subjectType && c.isRequired === '필수');
                const wrap = document.createElement('div');
                wrap.className = 'block-wrap';
                requiredCourses.forEach(course => {
                    const block = createCourseBlock(course, false, false);
                    wrap.appendChild(block);
                });
                tdRequired.appendChild(wrap);
                tdRequired.addEventListener('dragover', handleCommonValuesDragOver);
                tdRequired.addEventListener('drop', handleCommonValuesDrop);
            }

            // 전공필수 학점 표시 복원
            const tdRequiredCredit = document.getElementById(`commonValues-cell-${subjectType}-필수-학점`);
            if (tdRequiredCredit) {
                tdRequiredCredit.style.display = '';
                const requiredCourses = courses.filter(c => c.subjectType === subjectType && c.isRequired === '필수');
                tdRequiredCredit.textContent = requiredCourses.reduce((sum, c) => sum + (c.credits || 0), 0);
            }

            // 전공선택 (교과목 블럭)
            const tdElective = document.getElementById(`commonValues-cell-${subjectType}-선택`);
            if (tdElective) {
                tdElective.innerHTML = '';
                tdElective.style.display = '';
                const electiveCourses = courses.filter(c => c.subjectType === subjectType && c.isRequired === '선택');
                const wrap = document.createElement('div');
                wrap.className = 'block-wrap';
                electiveCourses.forEach(course => {
                    const block = createCourseBlock(course, false, false);
                    wrap.appendChild(block);
                });
                tdElective.appendChild(wrap);
                tdElective.addEventListener('dragover', handleCommonValuesDragOver);
                tdElective.addEventListener('drop', handleCommonValuesDrop);
            }
            // 전공선택 학점
            const tdElectiveCredit = document.getElementById(`commonValues-cell-${subjectType}-선택-학점`);
            if (tdElectiveCredit) {
                tdElectiveCredit.style.display = '';
                const electiveCourses = courses.filter(c => c.subjectType === subjectType && c.isRequired === '선택');
                tdElectiveCredit.textContent = electiveCourses.reduce((sum, c) => sum + (c.credits || 0), 0);
            }
        }
        // 공통가치대응I, II, III (여러 줄 표시 지원)
        const tdValue1 = document.getElementById(`commonValues-cell-${subjectType}-value1`);
        if (tdValue1) {
            // 모든 행(비교과 포함)에서 블럭 드롭 가능하도록 설정
            let wrap = tdValue1.querySelector('.block-wrap');
            if (!wrap) {
                wrap = document.createElement('div');
                wrap.className = 'block-wrap';
                tdValue1.appendChild(wrap);
            }
            wrap.innerHTML = '';
            
            // 비교과 행도 일반 행과 동일하게 처리
            tdValue1.style.backgroundColor = ''; // 배경색 제거
            tdValue1.style.cursor = 'default';
            tdValue1.contentEditable = 'false';
            tdValue1.classList.remove('editable-cell');
            
            // [수정] 복사된 블럭 정보로 렌더링 (교과목 + 비교과)
            if (commonValuesCopiedBlocks[subjectType] && Array.isArray(commonValuesCopiedBlocks[subjectType].value1)) {
                commonValuesCopiedBlocks[subjectType].value1.forEach(id => {
                    if (id.startsWith('extracurricular-')) {
                        // 비교과 블럭 처리
                        const name = window.extracurricularNameMap?.[id] || id.replace('extracurricular-', '');
                        const block = createExtracurricularBlock(name);
                        wrap.appendChild(block);
                    } else {
                        // 일반 교과목 처리
                        const course = courses.find(c => c.id === id);
                        if (course) {
                            const block = createCourseBlock(course, false, false);
                            wrap.appendChild(block);
                        }
                    }
                });
            }
            
            // 비교과 행의 경우 extracurricularBlocks도 확인 (하위 호환성)
            if (subjectType === '비교과' && extracurricularBlocks && extracurricularBlocks.value1) {
                extracurricularBlocks.value1.forEach(name => {
                    const block = createExtracurricularBlock(name);
                    wrap.appendChild(block);
                });
            }
            
            tdValue1.addEventListener('dragover', handleCommonValuesDragOver);
            tdValue1.addEventListener('drop', handleCommonValuesDrop);
            
            // 셀이 편집 중이면 건드리지 않음
            if (!tdValue1.classList.contains('editing-cell')) {
                // 버전 복원 시에도 교과목 블럭이 이미 렌더링되었으므로 텍스트를 설정하지 않음
                if (!window.isRestoringVersion) {
                    // 기존 내용이 있으면 보존, 없으면 데이터에서 가져오기
                    const existingContent = wrap.innerHTML.trim();
                    if (!existingContent) {
                        const value = (commonValuesCellTexts?.[subjectType]?.value1 || '').replace(/\n/g, '<br>');
                        wrap.innerHTML = value;
                    }
                }
            }
            
            if (isEditModeCommonValues) {
                // [수정] VALUE1,2,3 셀은 텍스트 편집 불가능하도록 설정
                tdValue1.classList.remove('editable-cell');
                tdValue1.style.cursor = '';
                tdValue1.style.position = '';
                tdValue1.onclick = null;
            } else {
                tdValue1.classList.remove('editable-cell');
                tdValue1.style.cursor = '';
                tdValue1.style.position = '';
                tdValue1.onclick = null;
            }
        }
        const tdValue2 = document.getElementById(`commonValues-cell-${subjectType}-value2`);
        if (tdValue2) {
            // 모든 행(비교과 포함)에서 블럭 드롭 가능하도록 설정
            let wrap = tdValue2.querySelector('.block-wrap');
            if (!wrap) {
                wrap = document.createElement('div');
                wrap.className = 'block-wrap';
                tdValue2.appendChild(wrap);
            }
            wrap.innerHTML = '';
            
            // 비교과 행도 일반 행과 동일하게 처리
            tdValue2.style.backgroundColor = ''; // 배경색 제거
            tdValue2.style.cursor = 'default';
            tdValue2.contentEditable = 'false';
            tdValue2.classList.remove('editable-cell');
            
            // [수정] 복사된 블럭 정보로 렌더링 (교과목 + 비교과)
            if (commonValuesCopiedBlocks[subjectType] && Array.isArray(commonValuesCopiedBlocks[subjectType].value2)) {
                commonValuesCopiedBlocks[subjectType].value2.forEach(id => {
                    if (id.startsWith('extracurricular-')) {
                        // 비교과 블럭 처리
                        const name = window.extracurricularNameMap?.[id] || id.replace('extracurricular-', '');
                        const block = createExtracurricularBlock(name);
                        wrap.appendChild(block);
                    } else {
                        // 일반 교과목 처리
                        const course = courses.find(c => c.id === id);
                        if (course) {
                            const block = createCourseBlock(course, false, false);
                            wrap.appendChild(block);
                        }
                    }
                });
            }
            
            // 비교과 행의 경우 extracurricularBlocks도 확인 (하위 호환성)
            if (subjectType === '비교과' && extracurricularBlocks && extracurricularBlocks.value2) {
                extracurricularBlocks.value2.forEach(name => {
                    const block = createExtracurricularBlock(name);
                    wrap.appendChild(block);
                });
            }
            
            tdValue2.addEventListener('dragover', handleCommonValuesDragOver);
            tdValue2.addEventListener('drop', handleCommonValuesDrop);
            
            // 셀이 편집 중이면 건드리지 않음
            if (!tdValue2.classList.contains('editing-cell')) {
                // 버전 복원 시에도 교과목 블럭이 이미 렌더링되었으므로 텍스트를 설정하지 않음
                if (!window.isRestoringVersion) {
                    // 기존 내용이 있으면 보존, 없으면 데이터에서 가져오기
                    const existingContent = wrap.innerHTML.trim();
                    if (!existingContent) {
                        const value = (commonValuesCellTexts?.[subjectType]?.value2 || '').replace(/\n/g, '<br>');
                        wrap.innerHTML = value;
                    }
                }
            }
            
            if (isEditModeCommonValues) {
                // [수정] VALUE1,2,3 셀은 텍스트 편집 불가능하도록 설정
                tdValue2.classList.remove('editable-cell');
                tdValue2.style.cursor = '';
                tdValue2.style.position = '';
                tdValue2.onclick = null;
            } else {
                tdValue2.classList.remove('editable-cell');
                tdValue2.style.cursor = '';
                tdValue2.style.position = '';
                tdValue2.onclick = null;
            }
        }
        const tdValue3 = document.getElementById(`commonValues-cell-${subjectType}-value3`);
        if (tdValue3) {
            // 모든 행(비교과 포함)에서 블럭 드롭 가능하도록 설정
            let wrap = tdValue3.querySelector('.block-wrap');
            if (!wrap) {
                wrap = document.createElement('div');
                wrap.className = 'block-wrap';
                tdValue3.appendChild(wrap);
            }
            wrap.innerHTML = '';
            
            // 비교과 행도 일반 행과 동일하게 처리
            tdValue3.style.backgroundColor = ''; // 배경색 제거
            tdValue3.style.cursor = 'default';
            tdValue3.contentEditable = 'false';
            tdValue3.classList.remove('editable-cell');
            
            // [수정] 복사된 블럭 정보로 렌더링 (교과목 + 비교과)
            if (commonValuesCopiedBlocks[subjectType] && Array.isArray(commonValuesCopiedBlocks[subjectType].value3)) {
                commonValuesCopiedBlocks[subjectType].value3.forEach(id => {
                    if (id.startsWith('extracurricular-')) {
                        // 비교과 블럭 처리
                        const name = window.extracurricularNameMap?.[id] || id.replace('extracurricular-', '');
                        const block = createExtracurricularBlock(name);
                        wrap.appendChild(block);
                    } else {
                        // 일반 교과목 처리
                        const course = courses.find(c => c.id === id);
                        if (course) {
                            const block = createCourseBlock(course, false, false);
                            wrap.appendChild(block);
                        }
                    }
                });
            }
            
            // 비교과 행의 경우 extracurricularBlocks도 확인 (하위 호환성)
            if (subjectType === '비교과' && extracurricularBlocks && extracurricularBlocks.value3) {
                extracurricularBlocks.value3.forEach(name => {
                    const block = createExtracurricularBlock(name);
                    wrap.appendChild(block);
                });
            }
            
            tdValue3.addEventListener('dragover', handleCommonValuesDragOver);
            tdValue3.addEventListener('drop', handleCommonValuesDrop);
            
            // 셀이 편집 중이면 건드리지 않음
            if (!tdValue3.classList.contains('editing-cell')) {
                // 복원 시에는 기존 내용을 무시하고 데이터에서 가져오기
                if (window.isRestoringVersion) {
                    const value = (commonValuesCellTexts?.[subjectType]?.value3 || '').replace(/\n/g, '<br>');
                    wrap.innerHTML = value;
                } else {
                    // 기존 내용이 있으면 보존, 없으면 데이터에서 가져오기
                    const existingContent = wrap.innerHTML.trim();
                    if (!existingContent) {
                        const value = (commonValuesCellTexts?.[subjectType]?.value3 || '').replace(/\n/g, '<br>');
                        wrap.innerHTML = value;
                    }
                }
            }
            
            if (isEditModeCommonValues) {
                // [수정] VALUE1,2,3 셀은 텍스트 편집 불가능하도록 설정
                tdValue3.classList.remove('editable-cell');
                tdValue3.style.cursor = '';
                tdValue3.style.position = '';
                tdValue3.onclick = null;
            } else {
                tdValue3.classList.remove('editable-cell');
                tdValue3.style.cursor = '';
                tdValue3.style.position = '';
                tdValue3.onclick = null;
            }
        }
        // 전공필수 학점 (교과목 블럭 드롭 불가, 학점 합계만 표시)
        const tdRequiredCredit = document.getElementById(`commonValues-cell-${subjectType}-필수-학점`);
        if (tdRequiredCredit) {
            const requiredCourses = courses.filter(c => c.subjectType === subjectType && c.isRequired === '필수');
            tdRequiredCredit.textContent = requiredCourses.reduce((sum, c) => sum + (c.credits || 0), 0);
        }
    });

    // 미분류 교과목 별도 표 렌더링(기존 방식 유지)
    const unclassifiedTbody = document.getElementById('unclassifiedTableBody');
    if (unclassifiedTbody) {
        unclassifiedTbody.innerHTML = '';
        const unclassifiedCourses = courses.filter(c => c.subjectType === '미분류' && c.category !== '교양');
        if (unclassifiedCourses.length > 0) {
            const tr = document.createElement('tr');
            const tdType = document.createElement('td');
            tdType.className = 'col-type';
            tdType.textContent = '미분류';
            tr.appendChild(tdType);
            const tdRequired = document.createElement('td');
            tdRequired.className = 'col-major-required';
            tdRequired.id = 'commonValues-cell-미분류-필수';
            const requiredUnclassified = unclassifiedCourses.filter(c => c.isRequired === '필수');
            requiredUnclassified.forEach(course => {
                const block = createCourseBlock(course, false, false);
                // 드래그 가능 여부는 createCourseBlock 내부에서 처리되므로 별도 설정 불필요
                tdRequired.appendChild(block);
            });
            // 드래그 이벤트 리스너 설정
            tdRequired.addEventListener('dragover', handleCommonValuesDragOver);
            tdRequired.addEventListener('drop', handleCommonValuesDrop);
            tr.appendChild(tdRequired);
            const tdRequiredCredit = document.createElement('td');
            tdRequiredCredit.className = 'col-major-required-credit';
            tdRequiredCredit.id = 'commonValues-cell-미분류-필수-학점';
            tdRequiredCredit.textContent = requiredUnclassified.reduce((sum, c) => sum + (c.credits || 0), 0);
            tr.appendChild(tdRequiredCredit);
            const tdElective = document.createElement('td');
            tdElective.className = 'col-major-elective';
            tdElective.id = 'commonValues-cell-미분류-선택';
            const electiveUnclassified = unclassifiedCourses.filter(c => c.isRequired === '선택');
            electiveUnclassified.forEach(course => {
                const block = createCourseBlock(course, false, false);
                // 드래그 가능 여부는 createCourseBlock 내부에서 처리되므로 별도 설정 불필요
                tdElective.appendChild(block);
            });
            // 드래그 이벤트 리스너 설정
            tdElective.addEventListener('dragover', handleCommonValuesDragOver);
            tdElective.addEventListener('drop', handleCommonValuesDrop);
            tr.appendChild(tdElective);
            const tdElectiveCredit = document.createElement('td');
            tdElectiveCredit.className = 'col-major-elective-credit';
            tdElectiveCredit.id = 'commonValues-cell-미분류-선택-학점';
            tdElectiveCredit.textContent = electiveUnclassified.reduce((sum, c) => sum + (c.credits || 0), 0);
            tr.appendChild(tdElectiveCredit);
            
            unclassifiedTbody.appendChild(tr);
        }
    }

    // 표 아래에 배치되지 않은 교과목 블럭 나열 (미분류 제외)
    const assignedIds = new Set();
    subjectTypes.forEach(subjectType => {
        courses.forEach(c => {
            if (c.subjectType === subjectType) {
                assignedIds.add(c.id);
            }
        });
    });
    courses.forEach(c => {
        if (c.subjectType === '미분류') {
            assignedIds.add(c.id);
        }
    });
    const unassigned = courses.filter(c => !assignedIds.has(c.id));
    const unassignedDiv = document.getElementById('commonValuesUnassignedBlocks');
    if (unassignedDiv) {
        unassignedDiv.innerHTML = '';
        if (unassigned.length > 0) {
            const label = document.createElement('div');
            label.textContent = '표에 배치되지 않은 교과목';
            label.style.fontWeight = 'bold';
            label.style.marginBottom = '8px';
            unassignedDiv.appendChild(label);
            unassigned.forEach(course => {
                const block = createCourseBlock(course, false, false);
                unassignedDiv.appendChild(block);
            });
        }
    }
    
    // 모든 렌더링 작업 끝난 후 그래프도 갱신
    renderCommonValuesNetworkGraph();
}

// 공통가치대응 드래그 오버/드롭 이벤트 (curriculum과 유사하게)
function handleCommonValuesDragOver(e) {
    e.preventDefault();
    
    // 드래그 중인 데이터가 없으면 드롭 불가
    if (!currentDraggedData) {
        e.dataTransfer.dropEffect = 'none';
        return;
    }
    
    // 드롭 대상 셀 확인
    let td = e.target.closest('td');
    if (!td || !td.id.startsWith('commonValues-cell-')) {
        e.dataTransfer.dropEffect = 'none';
        return;
    }
    
    const idParts = td.id.replace('commonValues-cell-', '').split('-');
    const targetSubjectType = idParts[0];
    const targetColumn = idParts[1]; // 필수, 선택, value1, value2, value3
    
    // VALUE 컬럼이 아닌 경우 (전공필수/전공선택)
    if (!targetColumn || !targetColumn.startsWith('value')) {
        e.dataTransfer.dropEffect = 'none';
        return;
    }
    
    // 일반 교과목인 경우 원래 행이 아니면 드롭 불가
    if (currentDraggedData.type === 'course' && currentDraggedData.course.subjectType !== targetSubjectType) {
        e.dataTransfer.dropEffect = 'none';
        return;
    }
    
    // 비교과 블럭인 경우 비교과 행이 아니면 드롭 불가
    if (currentDraggedData.type === 'extracurricular' && targetSubjectType !== '비교과') {
        e.dataTransfer.dropEffect = 'none';
        return;
    }
    
    // 드롭 가능한 경우
    e.dataTransfer.dropEffect = 'move';
}
function handleCommonValuesDrop(e) {
    e.preventDefault();
    // 수정모드가 아닐 때는 무시
    const editModeButton = document.getElementById('editModeToggleCommonValues');
    const isEditMode = editModeButton && editModeButton.classList.contains('active');
    if (!isEditMode) return;

    const data = e.dataTransfer.getData('text/plain');
    let parsedData;
    try {
        parsedData = JSON.parse(data);
    } catch {
        // JSON 파싱 실패시 기존 방식으로 처리 (일반 교과목)
        const course = courses.find(c => c.id === data);
        if (!course) return;
        parsedData = { type: 'course', course: course };
    }

    // td의 id에서 subjectType, isRequired 추출
    let td = e.target.closest('td');
    if (!td || !td.id.startsWith('commonValues-cell-')) return;
    // [추가] 드래그 대상 셀의 주요 속성 로그 출력
    // id 예시: commonValues-cell-설계-필수, commonValues-cell-설계-선택, ...
    const idParts = td.id.replace('commonValues-cell-', '').split('-');
    const subjectType = idParts[0];
    const isRequired = idParts[1] === '필수';
    const valueColumn = idParts[1] && idParts[1].startsWith('value');

    // VALUE1,2,3 컬럼에 드롭하는 경우 복사 동작
    if (idParts[1] && idParts[1].startsWith('value')) {
        const valueKey = idParts[1]; // value1, value2, value3
        
        // 일반 교과목의 경우 원래 분류와 다른 행에는 드롭 불가
        if (parsedData.type === 'course' && parsedData.course.subjectType !== subjectType) {
            showToast(`"${parsedData.course.courseName}" 교과목은 ${parsedData.course.subjectType} 행에만 배치할 수 있습니다.`);
            return;
        }
        
        // 비교과 블럭 처리
        if (parsedData.type === 'extracurricular') {
            // 비교과 블럭은 비교과 행에만 배치 가능
            if (subjectType !== '비교과') {
                showToast('비교과 블럭은 비교과 행에만 배치할 수 있습니다.');
                return;
            }
            
            // commonValuesCopiedBlocks에 비교과 블럭도 저장 (과목분류별로 관리)
            if (!commonValuesCopiedBlocks[subjectType]) {
                commonValuesCopiedBlocks[subjectType] = { value1: [], value2: [], value3: [] };
            }
            if (!commonValuesCopiedBlocks[subjectType][valueKey]) {
                commonValuesCopiedBlocks[subjectType][valueKey] = [];
            }
            
            // 비교과 블럭을 고유 ID로 저장 (extracurricular- 접두사 사용)
            const extracurricularId = `extracurricular-${parsedData.name}`;
            if (!commonValuesCopiedBlocks[subjectType][valueKey].includes(extracurricularId)) {
                commonValuesCopiedBlocks[subjectType][valueKey].push(extracurricularId);
            }
            
            // 비교과 블럭 정보를 별도로 저장 (이름 매핑용)
            if (!window.extracurricularNameMap) {
                window.extracurricularNameMap = {};
            }
            window.extracurricularNameMap[extracurricularId] = parsedData.name;
            
            // 표 즉시 재렌더링
            setTimeout(() => {
                renderCommonValuesTable();
            }, 0);
            return;
        }
        
        // 일반 교과목 블럭 처리
        const course = parsedData.course;
        if (!commonValuesCopiedBlocks[subjectType]) {
            commonValuesCopiedBlocks[subjectType] = { value1: [], value2: [], value3: [] };
        }
        if (!commonValuesCopiedBlocks[subjectType][valueKey]) {
            commonValuesCopiedBlocks[subjectType][valueKey] = [];
        }
        if (!commonValuesCopiedBlocks[subjectType][valueKey].includes(course.id)) {
            commonValuesCopiedBlocks[subjectType][valueKey].push(course.id);
        }
        // DOM에만 추가하지 않고, 전체 렌더링에서 반영되도록 함
        // 표 즉시 재렌더링
        setTimeout(() => {
            renderCommonValuesTable();
        }, 0);
        return;
    }

    // 비교과 블럭은 VALUE 컬럼이 아닌 곳으로는 드롭할 수 없음
    if (parsedData.type === 'extracurricular') {
        showToast('비교과 블럭은 공통가치대응 컬럼에만 배치할 수 있습니다.');
        return;
    }

    // 공통가치대응 탭에서는 전공필수/전공선택 컬럼의 수정을 막음
    showToast('공통가치대응 탭에서는 전공필수/전공선택 컬럼을 수정할 수 없습니다.\n교과목 관리 탭에서 수정해주세요.');
    return;
    
    // 아래 코드는 실행되지 않음 (전공필수/전공선택 수정 불가)
    /*
    // 변경 전 값들 저장
    const course = parsedData.course;
    const oldSubjectType = course.subjectType;
    const oldIsRequired = course.isRequired;

    // 교과목의 과목분류와 필수여부 변경
    course.subjectType = subjectType;
    course.isRequired = isRequired ? '필수' : '선택';

    // 변경이력 기록
    const changes = [];
    if (oldSubjectType !== subjectType) {
        changes.push({field: '과목분류', before: oldSubjectType, after: subjectType});
    }
    if (oldIsRequired !== course.isRequired) {
        changes.push({field: '필수여부', before: oldIsRequired, after: course.isRequired});
    }

    if (changes.length > 0) {
        addChangeHistory('수정', course.courseName, changes);
        // [추가] 변경이력 팝업(토스트) 알림
        const changeMsg = `교과목 "${course.courseName}" 속성 변경됨:\n` + changes.map(c => `- ${c.field}: ${c.before} → ${c.after}`).join('\n');
        showToast(changeMsg);
    }

    // 테이블 다시 렌더링
    renderCommonValuesTable();
    renderCourses();
    renderMatrix();
    renderChangeHistoryPanel();
    */
}

// 공통가치대응 수정모드 상태 변수 (전역에서 이미 선언됨)

// 공통가치대응 수정모드 토글 함수
function toggleEditModeCommonValues() {
    if (!requireEditor()) return;
    isEditModeCommonValues = !isEditModeCommonValues;
    const btn = document.getElementById('editModeToggleCommonValues');
    const text = document.getElementById('editModeTextCommonValues');
    if (btn && text) {
        if (isEditModeCommonValues) {
            btn.classList.add('active');
            text.textContent = '표 수정 끄기';
            // 수정모드에서 제목 편집 가능하게 설정
            setCommonValuesTitleEditable(true);
        } else {
            btn.classList.remove('active');
            text.textContent = '표 수정 켜기';
            // 일반모드에서 제목 편집 비활성화
            setCommonValuesTitleEditable(false);
        }
    }
    
    // 셀 편집 중이 아닐 때만 테이블 재렌더링
    if (!isCommonValuesCellEditing) {
    // 테이블 재렌더링(드래그 가능 여부 반영)
    renderCommonValuesTable();
    }
    // 모든 교과목 블럭의 드래그 가능 여부 업데이트
    updateCommonValuesCourseBlocksDraggable();
}

// 과목분류별 배지 클래스 반환
function getSubjectTypeClass(subjectType) {
    switch(subjectType) {
        case '미분류': return 'type-unclassified';
        case '설계': return 'type-design';
        case '디지털': return 'type-digital';
        case '역사': return 'type-history';
        case '이론': return 'type-theory';
        case '도시': return 'type-urban';
        case '사회': return 'type-social';
        case '기술': return 'type-tech';
        case '실무': return 'type-practice';
        case '비교과': return 'type-extracurricular';
        default: return 'type-default';
    }
}

// 공통가치대응 교과목 블록의 드래그 가능 여부 업데이트
function updateCommonValuesCourseBlocksDraggable() {
    // 공통가치대응 탭의 수정모드 상태 변수 사용
    const isEditMode = isEditModeCommonValues;
    
    // 공통가치대응 테이블 내의 모든 교과목 블록
    const commonValuesBlocks = document.querySelectorAll('#commonValuesTable .course-block');
    commonValuesBlocks.forEach(block => {
        block.draggable = isEditMode;
    });
    
    // 미분류 테이블 내의 모든 교과목 블록
    const unclassifiedBlocks = document.querySelectorAll('#unclassifiedTable .course-block');
    unclassifiedBlocks.forEach(block => {
        block.draggable = isEditMode;
    });
    
    // 배치되지 않은 교과목 블럭들
    const unassignedBlocks = document.querySelectorAll('#commonValuesUnassignedBlocks .course-block');
    unassignedBlocks.forEach(block => {
        block.draggable = isEditMode;
    });
}
// 색상 기준 전환 상태 변수 (true: 과목분류, false: 구분)
let colorModeBySubjectType = true;
// 색상 기준 전환 함수
function toggleColorMode() {
    colorModeBySubjectType = !colorModeBySubjectType;
    const slider = document.getElementById('toggleSlider');
    const text = document.getElementById('colorModeText');
    
    if (slider && text) {
        if (colorModeBySubjectType) {
            // 과목분류 모드: 슬라이더를 왼쪽으로, 회색
            slider.style.left = '3px';
            slider.style.background = '#6c757d';
            text.textContent = '분야';
        } else {
            // 구분 모드: 슬라이더를 오른쪽으로, 녹색
            slider.style.left = '51px';
            slider.style.background = '#28a745';
            text.textContent = '구분';
        }
    }
    
    // 색상 범례 업데이트
    updateColorLegendCommonValues();
    
    // 공통가치대응 탭이 활성화된 경우에만 테이블 재렌더링
    const commonValuesTab = document.getElementById('commonValues');
    if (commonValuesTab && commonValuesTab.classList.contains('active')) {
        // 셀 편집 중이 아닐 때만 테이블 재렌더링
        if (!isCommonValuesCellEditing) {
        renderCommonValuesTable();
        }
        

    }
    
    // 이수모형 탭도 함께 갱신 (동기화)
    const curriculumTab = document.getElementById('curriculum');
    if (curriculumTab && curriculumTab.classList.contains('active')) {
        renderCurriculumTable();
    }
}

// 색상 기준 전환 상태 변수 (true: 과목분류, false: 구분)
let colorModeBySubjectTypeCurriculum = true;

// 보기 모드 상태 변수 (true: 변경사항 표시, false: 변경사항 적용)
let showChangesModeCurriculum = true;
let showChangesModeCommonValues = false; // 기본값을 변경사항 적용으로 변경

// 보기 모드 전환 함수 (이수모형 탭용)
function toggleViewModeCurriculum() {
    showChangesModeCurriculum = !showChangesModeCurriculum;
    const button = document.getElementById('viewModeToggleCurriculum');
    const text = document.getElementById('viewModeTextCurriculum');
    
    if (button && text) {
        if (showChangesModeCurriculum) {
            // 변경사항 표시 모드
            text.textContent = '변경 표시 끄기';
            button.style.background = '#6c757d';
        } else {
            // 변경사항 적용 모드
            text.textContent = '변경 표시 켜기';
            button.style.background = '#28a745';
        }
    }
    
    // 이수모형 탭이 활성화된 경우에만 테이블 재렌더링
    const curriculumTab = document.getElementById('curriculum');
    if (curriculumTab && curriculumTab.classList.contains('active')) {
        renderCurriculumTable();
    }
}

// 보기 모드 전환 함수 (공통가치대응 탭용)
function toggleViewModeCommonValues() {
    showChangesModeCommonValues = !showChangesModeCommonValues;
    const button = document.getElementById('viewModeToggleCommonValues');
    const text = document.getElementById('viewModeTextCommonValues');
    
    if (button && text) {
        if (showChangesModeCommonValues) {
            // 변경사항 표시 모드
            text.textContent = '변경 표시 끄기';
            button.style.background = '#6c757d';
        } else {
            // 변경사항 적용 모드
            text.textContent = '변경 표시 켜기';
            button.style.background = '#28a745';
        }
    }
    
    // 공통가치대응 탭이 활성화된 경우에만 테이블 재렌더링
    const commonValuesTab = document.getElementById('commonValues');
    if (commonValuesTab && commonValuesTab.classList.contains('active')) {
        renderCommonValuesTable();
    }
}

// 보기 모드 전환 함수 (매트릭스 탭용)
function toggleViewModeMatrix() {
    showChangesModeMatrix = !showChangesModeMatrix;
    const button = document.getElementById('viewModeToggleMatrix');
    const text = document.getElementById('viewModeTextMatrix');
    
    if (button && text) {
        if (showChangesModeMatrix) {
            // 변경사항 표시 모드
            text.textContent = '변경 표시 끄기';
            button.style.background = '#6c757d';
        } else {
            // 변경사항 적용 모드
            text.textContent = '변경 표시 켜기';
            button.style.background = '#28a745';
        }
    }
    
    // 매트릭스 테이블 다시 렌더링
    renderMatrix();
}

// 색상 기준 전환 함수 (이수모형 탭용)
function toggleColorModeCurriculum() {
    colorModeBySubjectTypeCurriculum = !colorModeBySubjectTypeCurriculum;
    const slider = document.getElementById('toggleSliderCurriculum');
    const text = document.getElementById('colorModeTextCurriculum');
    
    if (slider && text) {
        if (colorModeBySubjectTypeCurriculum) {
            // 과목분류 모드: 슬라이더를 왼쪽으로, 회색
            slider.style.left = '3px';
            slider.style.background = '#6c757d';
            text.textContent = '분야';
        } else {
            // 구분 모드: 슬라이더를 오른쪽으로, 녹색
            slider.style.left = '51px';
            slider.style.background = '#28a745';
            text.textContent = '구분';
        }
    }
    
    // 색상 범례 업데이트
    updateColorLegendCurriculum();
    
    // 이수모형 탭이 활성화된 경우에만 테이블 재렌더링
    const curriculumTab = document.getElementById('curriculum');
    if (curriculumTab && curriculumTab.classList.contains('active')) {
        renderCurriculumTable();
    }
    
    // 공통가치대응 탭도 함께 갱신 (동기화)
    const commonValuesTab = document.getElementById('commonValues');
    if (commonValuesTab && commonValuesTab.classList.contains('active')) {
        // 셀 편집 중이 아닐 때만 테이블 재렌더링
        if (!isCommonValuesCellEditing) {
        renderCommonValuesTable();
        
        }
    }


}

// 공통가치대응 VALUE1,2,3 셀의 복사된 블럭 정보를 관리하는 전역 객체
let commonValuesCopiedBlocks = {};

// 비교과 VALUE 셀의 텍스트 정보를 관리하는 전역 객체
let extracurricularTexts = { value1: [], value2: [], value3: [] };

// 비교과 블럭 정보를 관리하는 전역 객체
let extracurricularBlocks = { value1: [], value2: [], value3: [] };

// 비교과 병합 셀의 텍스트 정보를 관리하는 전역 배열
let extracurricularMergedTexts = [];

/* 비교과 활동. 과목 목록에 없고 이름으로만 저장된다: 직접 적은 목록(extracurricularMergedTexts)과
   공통가치 배정(commonValuesCopiedBlocks의 'extracurricular-이름', 옛 자료는 extracurricularBlocks·extracurricularTexts) */
const ACTIVITY = 'extracurricular-', ACTIVITY_KEYS = ['value1', 'value2', 'value3'];
const getActivityIds = key => (commonValuesCopiedBlocks['비교과']?.[key] || []).filter(id => String(id).startsWith(ACTIVITY));

function getAssignedActivities(key) {
    return [...getActivityIds(key).map(id => id.replace(ACTIVITY, '').trim()), ...(extracurricularBlocks?.[key] || []), ...(extracurricularTexts?.[key] || [])].filter(Boolean);
}

function getActivityNames() {
    return [...new Set([...(extracurricularMergedTexts || []), ...ACTIVITY_KEYS.flatMap(getAssignedActivities)])];
}

// 한 가치의 비교과 배정을 names로 바꾼다. 옛 자리에 있던 것도 지금 자리로 모은다
function setAssignedActivities(key, names) {
    const cells = commonValuesCopiedBlocks['비교과'] = commonValuesCopiedBlocks['비교과'] || {};
    cells[key] = [...new Set(names)].map(name => ACTIVITY + name);
    [extracurricularBlocks, extracurricularTexts].forEach(old => { if (old?.[key]?.length) old[key] = []; });
}

function toggleActivityValue(name, key) {
    extracurricularMergedTexts = getActivityNames(); // 배정을 모두 빼도 목록에는 남긴다
    const names = getAssignedActivities(key);
    setAssignedActivities(key, names.includes(name) ? names.filter(n => n !== name) : [...names, name]);
}

// 목록을 고친 결과를 배정에도 맞춘다. 줄 수가 같으면 이름을 바꾼 것으로, 없어진 줄은 지운 것으로 본다
function setActivityNames(before, after) {
    if (JSON.stringify(before) === JSON.stringify(after)) return;
    const next = name => after.includes(name) || !before.includes(name) ? name : before.length === after.length ? after[before.indexOf(name)] : null;
    ACTIVITY_KEYS.forEach(key => {
        const names = getAssignedActivities(key);
        if (names.length) setAssignedActivities(key, names.map(next).filter(Boolean));
    });
    extracurricularMergedTexts = after;
}

// [추가] 드래그 시작한 셀 정보를 저장하는 전역 변수
let draggedFromCell = null;

// 드래그 중인 요소의 데이터를 저장하는 전역 변수
let currentDraggedData = null;

// 비교과 텍스트를 임시 교과목 블록으로 생성하는 함수
function createExtracurricularBlock(text) {
    const block = document.createElement('div');
    block.className = 'course-block course-block-type-extracurricular';
    block.dataset.extracurricularText = text;
    block.dataset.field = '비교과';
    block.dataset.category = '기타';
    
    // 블록 내용 설정 - 이름만 표시
    let blockContent = `<div class="course-block-title">${text}</div>`;
    
    block.innerHTML = blockContent;
    
    // 현재 설정된 글씨 크기 적용
    block.style.fontSize = commonValuesFontSize + 'px';
    
    // 블록 내부 텍스트 요소들의 폰트 사이즈도 업데이트
    const title = block.querySelector('.course-block-title');
    
    if (title) {
        title.style.fontSize = commonValuesFontSize + 'px';
    }
    
    // 드래그 기능 추가
    block.draggable = true;
    block.style.cursor = 'move';
    
    // 드래그 이벤트 핸들러
    block.addEventListener('dragstart', function(e) {
        e.dataTransfer.effectAllowed = 'move';
        const dragData = {
            type: 'extracurricular',
            name: text
        };
        e.dataTransfer.setData('text/plain', JSON.stringify(dragData));
        
        // 드래그 중인 비교과 데이터를 전역 변수에 저장
        currentDraggedData = dragData;
        
        // 드래그 시작 셀 정보 저장 (VALUE 컬럼에서 드래그 시)
        draggedFromCell = null;
        const td = block.closest('td');
        if (td && td.id) {
            const idParts = td.id.replace('commonValues-cell-', '').split('-');
            if (idParts[1] && idParts[1].startsWith('value')) {
                draggedFromCell = {
                    subjectType: idParts[0],
                    valueKey: idParts[1]
                };
            }
        }
        
        block.classList.add('dragging');
        if (draggedFromCell) setTimeout(() => showDeleteZone(), 0); // 왼쪽 목록에서 끌 때는 뺄 배정이 없다
    });
    
    block.addEventListener('dragend', function(e) {
        block.classList.remove('dragging');
        hideDeleteZone();
    });
    
    return block;
}

// 삭제 ZONE 표시 함수
function showDeleteZone() {
    let deleteZone = document.getElementById('deleteZone');
    if (!deleteZone) {
        deleteZone = document.createElement('div');
        deleteZone.id = 'deleteZone';
        deleteZone.innerHTML = '<b>여기에 놓으면 배정에서 뺍니다</b>';
        document.body.appendChild(deleteZone);
        
        // 드롭 이벤트 설정
        deleteZone.addEventListener('dragover', (e) => {
            e.preventDefault();
            e.dataTransfer.dropEffect = 'move';
            deleteZone.classList.add('over');
        });
        
        deleteZone.addEventListener('dragleave', (e) => {
            deleteZone.classList.remove('over');
        });
        
        deleteZone.addEventListener('drop', (e) => {
            e.preventDefault();
            const data = e.dataTransfer.getData('text/plain');
            let parsedData;
            try {
                parsedData = JSON.parse(data);
            } catch {
                // JSON 파싱 실패시 기존 방식으로 처리 (일반 교과목)
                const course = courses.find(c => c.id === data);
                if (course) {
                    parsedData = { type: 'course', course: course, name: course.courseName };
                }
            }
            
            if (parsedData && draggedFromCell) {
                const { subjectType, valueKey } = draggedFromCell;
                
                if (parsedData.type === 'extracurricular') {
                    // 비교과 블럭 삭제
                    extracurricularMergedTexts = getActivityNames(); // 배정에서 빼도 왼쪽 목록에는 남긴다
                    const extracurricularId = `extracurricular-${parsedData.name}`;
                    if (commonValuesCopiedBlocks[subjectType] && commonValuesCopiedBlocks[subjectType][valueKey]) {
                        const index = commonValuesCopiedBlocks[subjectType][valueKey].indexOf(extracurricularId);
                        if (index > -1) {
                            commonValuesCopiedBlocks[subjectType][valueKey].splice(index, 1);
                        }
                    }
                    
                    // 하위 호환성을 위한 extracurricularBlocks에서도 삭제
                    if (subjectType === '비교과' && extracurricularBlocks && extracurricularBlocks[valueKey]) {
                        const index = extracurricularBlocks[valueKey].indexOf(parsedData.name);
                        if (index > -1) {
                            extracurricularBlocks[valueKey].splice(index, 1);
                        }
                    }
                    
                    // 셀의 텍스트도 제거
                    if (commonValuesCellTexts && commonValuesCellTexts[subjectType] && commonValuesCellTexts[subjectType][valueKey]) {
                        commonValuesCellTexts[subjectType][valueKey] = '';
                    }
                    
                    showToast(`"${parsedData.name}" 비교과 블럭이 삭제되었습니다.`);
                } else if (parsedData.type === 'course') {
                    // 일반 교과목 블럭 삭제
                    if (commonValuesCopiedBlocks[subjectType] && commonValuesCopiedBlocks[subjectType][valueKey]) {
                        const index = commonValuesCopiedBlocks[subjectType][valueKey].indexOf(parsedData.course.id);
                        if (index > -1) {
                            commonValuesCopiedBlocks[subjectType][valueKey].splice(index, 1);
                        }
                    }
                    
                    // 셀의 텍스트도 제거
                    if (commonValuesCellTexts && commonValuesCellTexts[subjectType] && commonValuesCellTexts[subjectType][valueKey]) {
                        commonValuesCellTexts[subjectType][valueKey] = '';
                    }
                    
                    showToast(`"${parsedData.course.courseName}" 블럭이 삭제되었습니다.`);
                }
                
                // 테이블 다시 렌더링
                renderCommonValuesTable();
            }
            // 드래그 시작 셀 정보 초기화
            draggedFromCell = null;
            hideDeleteZone();
        });
    }
    deleteZone.classList.remove('over');
    deleteZone.style.display = 'flex';
    placeDeleteZone(deleteZone);
}

// 표를 가리지 않는 자리: 공통가치 칸 바로 위의 빈 줄. 화면을 내려 그 줄이 없으면 왼쪽 그래프 위
function placeDeleteZone(zone) {
    const table = document.getElementById('commonValuesTable').getBoundingClientRect(), graph = document.getElementById('commonValuesNetworkGraph').getBoundingClientRect();
    const first = document.querySelector('#commonValuesTable td[id$="-value1"]')?.getBoundingClientRect(), tabs = document.querySelector('.tabs').getBoundingClientRect();
    const top = Math.max(4, tabs.bottom + 4), room = table.top - 5 - top;
    const box = room >= 44
        ? { left: first?.left ?? table.left, top, width: table.right - (first?.left ?? table.left), height: room }
        : graph.right <= table.left + 4
            ? { left: Math.max(graph.left + 8, graph.right - 268), top: Math.max(graph.top, 0) + 60, width: Math.min(260, graph.width - 16), height: 120 }
            : { left: table.left, top: 4, width: table.width, height: 44 };
    Object.entries(box).forEach(([key, value]) => { zone.style[key] = `${value}px`; });
}

// 삭제 ZONE 숨기기 함수
function hideDeleteZone() {
    const deleteZone = document.getElementById('deleteZone');
    if (deleteZone) {
        deleteZone.style.display = 'none';
    }
}

// 공통가치대응 탭 글씨크기 상태 변수
let commonValuesFontSize = 13;

function updateCommonValuesFontSize() {
    // CSS 변수로 폰트 크기 적용 (공통가치대응 탭에만 영향)
    document.documentElement.style.setProperty('--font-size', commonValuesFontSize + 'px');
    // 폰트 크기 표시 UI 동기화
    const display = document.getElementById('commonValues-font-size-display');
    if (display) display.textContent = commonValuesFontSize + 'px';
    
    // 화살표 즉시 업데이트
    setTimeout(() => {
        const movedCoursesForGhost = getMovedCoursesForGhost();
        drawMoveArrows(movedCoursesForGhost);
    }, 10);
}

function increaseCommonValuesFontSize() {
    if (commonValuesFontSize < 24) {
        commonValuesFontSize += 1;
        updateCommonValuesFontSize();
    }
}

function decreaseCommonValuesFontSize() {
    if (commonValuesFontSize > 10) {
        commonValuesFontSize -= 1;
        updateCommonValuesFontSize();
    }
}

// 공통가치대응 탭을 렌더링할 때 폰트 크기도 반영
const originalRenderCommonValuesTable = renderCommonValuesTable;
renderCommonValuesTable = function() {
    originalRenderCommonValuesTable.apply(this, arguments);
    updateCommonValuesFontSize();
}

window.increaseCommonValuesFontSize = increaseCommonValuesFontSize;
window.decreaseCommonValuesFontSize = decreaseCommonValuesFontSize;

function toggleCommonValuesFullscreen() {
    const commonValuesContent = document.getElementById('commonValues');
    const fullscreenText = document.getElementById('commonValues-fullscreen-text');
    if (!commonValuesContent || !fullscreenText) return;
    if (commonValuesContent.classList.contains('fullscreen-active')) {
        commonValuesContent.classList.remove('fullscreen-active');
        fullscreenText.textContent = '전체 화면';
    } else {
        commonValuesContent.classList.add('fullscreen-active');
        fullscreenText.textContent = '화면 축소';
    }
}
window.toggleCommonValuesFullscreen = toggleCommonValuesFullscreen;

// 공통가치대응 셀 텍스트 저장용 객체
let commonValuesCellTexts = {};

function startCommonValuesCellEdit(cell, subjectType, valueKey) {
    if (cell.classList.contains('editing-cell')) return;
    
    // 셀 편집 중 플래그 설정
    isCommonValuesCellEditing = true;
    
    // block-wrap에서 실제 내용 가져오기
    const blockWrap = cell.querySelector('.block-wrap');
    let originalContent = '';
    
    if (blockWrap) {
        originalContent = blockWrap.innerHTML || '';
        // <br> 태그를 줄바꿈으로 변환
        originalContent = originalContent.replace(/<br\s*\/?>/gi, '\n');
        // HTML 태그 제거
        originalContent = originalContent.replace(/<[^>]*>/g, '');
        originalContent = originalContent.trim();
    } else {
        originalContent = cell.textContent || '';
    }
    
    cell.setAttribute('data-original-content', originalContent);
    cell.classList.add('editing-cell');
    
    // textarea 생성 (셀 전체 영역 사용)
    const textarea = document.createElement('textarea');
    textarea.value = originalContent;
    textarea.className = 'cell-edit-textarea';
    textarea.style.width = '100%';
    textarea.style.height = '100%';
    textarea.style.minHeight = '100%';
    textarea.style.overflow = 'auto';
    textarea.style.padding = '4px';
    textarea.style.margin = '0';
    textarea.style.borderRadius = '4px';
    textarea.style.border = '1.5px solidrgb(250, 0, 0)';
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
    textarea.addEventListener('blur', () => saveCommonValuesCellEdit(cell, textarea.value, subjectType, valueKey));
    textarea.addEventListener('keydown', (e) => {
        if (e.key === 'Escape') {
            cancelCommonValuesCellEdit(cell);
        }
        // Enter는 줄바꿈만, 저장은 blur로
    });
    
    cell.innerHTML = '';
    cell.appendChild(textarea);
    textarea.focus();
    textarea.select();
}
function saveCommonValuesCellEdit(cell, newValue, subjectType, valueKey) {
    // 임시 저장소 초기화
    if (!tempCommonValuesCellTexts[subjectType]) tempCommonValuesCellTexts[subjectType] = {};
    
    // 실제 데이터 저장소 초기화
    if (!commonValuesCellTexts[subjectType]) commonValuesCellTexts[subjectType] = {};
    
    // 모든 줄바꿈을 \n으로 통일해서 저장
    const normalized = newValue.replace(/\r\n|\r|\n/g, '\n');
    
    // 임시 저장소에 저장
    tempCommonValuesCellTexts[subjectType][valueKey] = normalized;
    
    // 실제 데이터에도 반영 (임시 데이터는 버전 저장 시 사용)
    commonValuesCellTexts[subjectType][valueKey] = normalized;
    
    cell.classList.remove('editing-cell');
    cell.removeAttribute('data-original-content');
    
    // block-wrap에 내용 저장 (다른 셀에 영향 주지 않도록 직접 업데이트)
    const blockWrap = cell.querySelector('.block-wrap');
    if (blockWrap) {
        // 표시할 때는 \n을 <br>로 변환
        blockWrap.innerHTML = normalized.replace(/\n/g, '<br>');
    } else {
        // block-wrap이 없는 경우 셀에 직접 저장
        cell.innerHTML = normalized.replace(/\n/g, '<br>');
    }
    
    // 편집 모드 상태에 따라 셀 클래스 및 이벤트 리스너 복원
    if (isEditModeCommonValues) {
        cell.classList.add('editable-cell');
        cell.style.cursor = 'pointer';
        cell.style.position = 'relative';
        cell.onclick = function(e) {
            startCommonValuesCellEdit(cell, subjectType, valueKey);
        };
    } else {
        cell.classList.remove('editable-cell');
        cell.style.cursor = '';
        cell.style.position = '';
        cell.onclick = null;
    }
    
    // 셀 편집 완료 플래그 해제
    isCommonValuesCellEditing = false;
    
    // 같은 행의 다른 셀들이 영향을 받지 않도록 확인
    // 같은 subjectType의 다른 value 셀들이 편집 중이 아닌지 확인
    const valueKeys = ['value1', 'value2', 'value3'];
    let otherCellsEditing = false;
    
    valueKeys.forEach(key => {
        if (key !== valueKey) {
            const otherCell = document.getElementById(`commonValues-cell-${subjectType}-${key}`);
            if (otherCell && otherCell.classList.contains('editing-cell')) {
                otherCellsEditing = true;
            }
        }
    });
    
    // 다른 셀이 편집 중이 아니면 전체 테이블 렌더링 방지
    if (!otherCellsEditing) {
        // 셀 편집 완료 후 전체 테이블 렌더링을 방지하기 위해 플래그 설정
        isCommonValuesCellEditing = false;
        
        // 다른 셀들의 내용을 보존하기 위해 데이터를 업데이트
        valueKeys.forEach(key => {
            if (key !== valueKey) {
                const otherCell = document.getElementById(`commonValues-cell-${subjectType}-${key}`);
                if (otherCell) {
                    const wrap = otherCell.querySelector('.block-wrap');
                    if (wrap) {
                        const existingContent = wrap.innerHTML.trim();
                        if (existingContent) {
                            // 기존 내용을 데이터에 저장
                            if (!commonValuesCellTexts[subjectType]) {
                                commonValuesCellTexts[subjectType] = {};
                            }
                            const textContent = existingContent.replace(/<br\s*\/?>/gi, '\n').replace(/<[^>]*>/g, '');
                            commonValuesCellTexts[subjectType][key] = textContent;
                        }
                    }
                }
            }
        });
        
        // 임시 저장소에도 다른 셀들의 내용을 저장
        if (!tempCommonValuesCellTexts[subjectType]) {
            tempCommonValuesCellTexts[subjectType] = {};
        }
        valueKeys.forEach(key => {
            if (key !== valueKey) {
                const otherCell = document.getElementById(`commonValues-cell-${subjectType}-${key}`);
                if (otherCell) {
                    const wrap = otherCell.querySelector('.block-wrap');
                    if (wrap) {
                        const existingContent = wrap.innerHTML.trim();
                        if (existingContent) {
                            const textContent = existingContent.replace(/<br\s*\/?>/gi, '\n').replace(/<[^>]*>/g, '');
                            tempCommonValuesCellTexts[subjectType][key] = textContent;
                        }
                    }
                }
            }
        });
    }
    
    showToast('변경사항이 임시 저장되었습니다. 저장 버튼을 눌러주세요.');
}
function cancelCommonValuesCellEdit(cell) {
    const originalContent = cell.getAttribute('data-original-content');
    cell.classList.remove('editing-cell');
    cell.removeAttribute('data-original-content');
    
    // block-wrap에 원래 내용 복원
    const blockWrap = cell.querySelector('.block-wrap');
    if (blockWrap) {
        blockWrap.innerHTML = originalContent.replace(/\n/g, '<br>');
    } else {
        cell.textContent = originalContent;
    }
    
    // 편집 모드 상태에 따라 셀 클래스 및 이벤트 리스너 복원
    if (isEditModeCommonValues) {
        cell.classList.add('editable-cell');
        cell.style.cursor = 'pointer';
        cell.style.position = 'relative';
        // 셀의 id에서 subjectType과 valueKey 추출
        const cellId = cell.id;
        const match = cellId.match(/commonValues-cell-([^-]+)-value([123])/);
        if (match) {
            const subjectType = match[1];
            const valueKey = 'value' + match[2];
            cell.onclick = function(e) {
                startCommonValuesCellEdit(cell, subjectType, valueKey);
            };
        }
    } else {
        cell.classList.remove('editable-cell');
        cell.style.cursor = '';
        cell.style.position = '';
        cell.onclick = null;
    }
    
    // 셀 편집 완료 플래그 해제
    isCommonValuesCellEditing = false;
    
    // 같은 행의 다른 셀들이 영향을 받지 않도록 확인
    // 같은 subjectType의 다른 value 셀들이 편집 중이 아닌지 확인
    const cellId = cell.id;
    const match = cellId.match(/commonValues-cell-([^-]+)-value([123])/);
    if (match) {
        const subjectType = match[1];
        const valueKeys = ['value1', 'value2', 'value3'];
        let otherCellsEditing = false;
        
        valueKeys.forEach(key => {
            const otherCell = document.getElementById(`commonValues-cell-${subjectType}-${key}`);
            if (otherCell && otherCell.classList.contains('editing-cell')) {
                otherCellsEditing = true;
            }
        });
        
        // 다른 셀이 편집 중이 아니면 전체 테이블 렌더링 방지
        if (!otherCellsEditing) {
            // 셀 편집 완료 후 전체 테이블 렌더링을 방지하기 위해 플래그 설정
            isCommonValuesCellEditing = false;
            
            // 다른 셀들의 내용을 보존하기 위해 데이터를 업데이트
            valueKeys.forEach(key => {
                const otherCell = document.getElementById(`commonValues-cell-${subjectType}-${key}`);
                if (otherCell) {
                    const wrap = otherCell.querySelector('.block-wrap');
                    if (wrap) {
                        const existingContent = wrap.innerHTML.trim();
                        if (existingContent) {
                            // 기존 내용을 데이터에 저장
                            if (!commonValuesCellTexts[subjectType]) {
                                commonValuesCellTexts[subjectType] = {};
                            }
                            const textContent = existingContent.replace(/<br\s*\/?>/gi, '\n').replace(/<[^>]*>/g, '');
                            commonValuesCellTexts[subjectType][key] = textContent;
                        }
                    }
                }
            });
            
            // 임시 저장소에도 다른 셀들의 내용을 저장
            if (!tempCommonValuesCellTexts[subjectType]) {
                tempCommonValuesCellTexts[subjectType] = {};
            }
            valueKeys.forEach(key => {
                const otherCell = document.getElementById(`commonValues-cell-${subjectType}-${key}`);
                if (otherCell) {
                    const wrap = otherCell.querySelector('.block-wrap');
                    if (wrap) {
                        const existingContent = wrap.innerHTML.trim();
                        if (existingContent) {
                            const textContent = existingContent.replace(/<br\s*\/?>/gi, '\n').replace(/<[^>]*>/g, '');
                            tempCommonValuesCellTexts[subjectType][key] = textContent;
                        }
                    }
                }
            });
        }
    }
}
