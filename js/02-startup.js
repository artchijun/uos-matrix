
// 선택된 버전의 데이터를 메모리에 복원
function restoreSelectedVersionData() {
    if (typeof versions !== 'undefined' && currentVersion && versions[currentVersion]) {
        const v = versions[currentVersion];
        
        // 1. 교과목 관리 탭 데이터 복원
        if (v.coursesTab) {
            courses = v.coursesTab.courses || [];
            initialCourses = v.coursesTab.initialCourses || JSON.parse(JSON.stringify(courses));
        } else {
            // 기존 구조 호환성 (레거시 지원)
            courses = v.courses || [];
            initialCourses = v.initialCourses || JSON.parse(JSON.stringify(courses));
        }
        
        // 2. 수행평가 매트릭스 탭 데이터 복원 (깊은 복사 적용)
        if (v.matrixTab) {
            matrixData = v.matrixTab.matrixData ? 
                JSON.parse(JSON.stringify(v.matrixTab.matrixData)) : {};
            
            // 저장된 initialMatrixData가 있으면 복원, 없으면 현재 matrixData로 설정
            if (v.matrixTab.initialMatrixData) {
                initialMatrixData = JSON.parse(JSON.stringify(v.matrixTab.initialMatrixData));
            } else {
                // 이전 버전 호환성: initialMatrixData가 없으면 현재 데이터로 설정
                initialMatrixData = JSON.parse(JSON.stringify(matrixData));
            }
            
            if (v.matrixTab.matrixTitleText) {
                const titleElement = document.getElementById('matrixTitle');
                if (titleElement) {
                    titleElement.textContent = v.matrixTab.matrixTitleText;
                }
            }
            
            // matrixExtraTableData 복원 (깊은 복사 적용)
            if (v.matrixTab.matrixExtraTableData) {
                matrixExtraTableData = JSON.parse(JSON.stringify(v.matrixTab.matrixExtraTableData));
            } else {
                matrixExtraTableData = {};
            }
        } else {
            // 기존 구조 호환성 (깊은 복사 적용)
            matrixData = v.matrixData ? JSON.parse(JSON.stringify(v.matrixData)) : {};
            // 이전 버전 호환성: initialMatrixData가 없으면 현재 데이터로 설정
            initialMatrixData = JSON.parse(JSON.stringify(matrixData));
            
            // matrixExtraTableData 복원 (깊은 복사 적용)
            if (v.matrixExtraTableData) {
                matrixExtraTableData = JSON.parse(JSON.stringify(v.matrixExtraTableData));
            } else {
                matrixExtraTableData = {};
            }
        }
        
        // 3. 이수모형 탭 데이터 복원
        if (v.curriculumTab) {
            curriculumCellTexts = v.curriculumTab.curriculumCellTexts || {};
            if (v.curriculumTab.curriculumTitleText) {
                const titleElement = document.getElementById('curriculumTitle');
                if (titleElement) {
                    titleElement.textContent = v.curriculumTab.curriculumTitleText;
                }
            }
        } else {
            // 기존 구조 호환성
            curriculumCellTexts = v.curriculumCellTexts || {};
        }
        
        // 4. 공통가치대응 탭 데이터 복원
        if (v.commonValuesTab) {
            commonValuesCellTexts = v.commonValuesTab.commonValuesCellTexts || {};
            commonValuesCopiedBlocks = v.commonValuesTab.commonValuesCopiedBlocks || {};
            // 비교과 병합 텍스트 복원 추가
            extracurricularMergedTexts = v.commonValuesTab.extracurricularMergedTexts || [];
            if (v.commonValuesTab.commonValuesTitleText) {
                const titleElement = document.getElementById('commonValuesTitle');
                if (titleElement) {
                    titleElement.textContent = v.commonValuesTab.commonValuesTitleText;
                }
            }
        } else {
            // 기존 구조 호환성
            commonValuesCellTexts = v.commonValuesCellTexts || {};
            commonValuesCopiedBlocks = v.commonValuesCopiedBlocks || {};
            extracurricularMergedTexts = [];
        }
        
        // 공통 설정 복원
        if (v.settings) {
            designSettings = v.settings.designSettings || designSettings;
            // 변경이력 복원 추가
            changeHistory = v.settings.changeHistory || [];
        } else {
            // 기존 구조 호환성
            designSettings = v.designSettings || designSettings;
            // 변경이력 복원 추가 (레거시)
            changeHistory = v.changeHistory || [];
        }
        
    } else {
    }
    
    // 복원 후 curriculum 탭이 마지막 탭이면 diff가 올바르게 반영되도록 강제 showTab 호출
    const lastTab = 'courses';
    if (lastTab === 'curriculum') {
        setTimeout(() => {
            showTab('curriculum');
        }, 100);
    }
    // [추가] 변경이력 패널 즉시 갱신 및 변경이력 모달 자동 표시
    if (Array.isArray(changeHistory) && changeHistory.length > 0) {
        renderChangeHistoryPanel();
        // 변경이력이 있을 때 강제로 diff 갱신
        getCurrentDiffSummary();
    }
}


// 페이지 로드 시 이력 불러오기
loadChangeHistory();

// 디자인 설정 표시 함수
function updateDesignDisplay() {
    const designContainer = document.getElementById('designContainer');
    if (!designContainer) return;
    
    // designSettings이 있을 경우 설정 표시
    if (designSettings) {
        // 디자인 설정을 UI에 반영하는 로직
        Object.entries(designSettings).forEach(([key, value]) => {
            const element = document.getElementById(key);
            if (element) {
                if (element.type === 'checkbox') {
                    element.checked = value;
                } else {
                    element.value = value;
                }
            }
        });
    }
}

// 페이지 초기화
function init() {
    console.log('init() 함수 시작');
    
    // Firebase 초기화
    initializeFirebase();
    
    // Firebase에서 데이터 로드 시도
    loadAllDataFromFirebase().then(firebaseLoaded => {
        if (firebaseLoaded) {
            console.log('Firebase 데이터 로드 성공');
            // Firebase 로드 성공 시 최근 버전 자동 선택
            selectLatestVersion();
        } else {
            console.log('Firebase 데이터 로드 실패 또는 오프라인');
        }
        
        // 동기화 완료 후 로컬 버전 로드
        loadAllVersions();
        
        // 선택된 버전의 데이터를 메모리에 복원
        restoreSelectedVersionData();
        
        // UI 초기화
        initializeUI();
        
        // 모든 렌더링 함수 호출
        renderCourses();
        renderMatrix();
        renderCurriculumTable();
        renderCommonValuesTable();
        updateStats();
        // updateDesignDisplay 함수 호출
        updateDesignDisplay();
        
        // 디자인 설정 적용
        if (designSettings) {
            if (designSettings.curriculum) {
                applyCurriculumColorScheme();
                updateCurriculumFontSize();
            }
        }
        
        // 버전 정보 표시
        if (typeof updateVersionDisplay === 'function') {
            updateVersionDisplay();
        } else {
            // 버전 표시 업데이트
            const versionElement = document.getElementById('currentVersion');
            if (versionElement) {
                versionElement.textContent = currentVersion || '기본';
            }
        }
        
        // 첫 탭 활성화 (커리큘럼 탭을 기본으로)
        showTab('curriculum');
        
        markDataSaved();
        resumeEditing();
        console.log('초기화 완료');
        if (window.hideCloudLoading) window.hideCloudLoading();
    }).catch(error => {
        console.error('Firebase 데이터 로드 중 오류:', error);
        
        // 오류 발생 시 로컬 데이터로 폴백
        loadAllVersions();
        restoreSelectedVersionData();
        initializeUI();
        
        // 모든 렌더링 함수 호출
        renderCourses();
        renderMatrix();
        renderCurriculumTable();
        renderCommonValuesTable();
        updateStats();
        showTab('curriculum');
        
        markDataSaved();
        console.log('오프라인 모드로 초기화 완료');
        if (window.hideCloudLoading) window.hideCloudLoading();
    });

}
// UI 초기화 함수
function initializeUI() {
    // 제목들을 버전 데이터에서 복원
    if (versions[currentVersion]) {
        const matrixTitle = document.getElementById('matrixTitle');
        if (matrixTitle && versions[currentVersion].matrixTab?.matrixTitleText) {
            matrixTitle.textContent = versions[currentVersion].matrixTab.matrixTitleText;
        }
        
        const curriculumTitle = document.getElementById('curriculumTitle');
        if (curriculumTitle && versions[currentVersion].curriculumTab?.curriculumTitleText) {
            curriculumTitle.textContent = versions[currentVersion].curriculumTab.curriculumTitleText;
        }
        
        const commonValuesTitle = document.getElementById('commonValuesTitle');
        if (commonValuesTitle && versions[currentVersion].commonValuesTab?.commonValuesTitleText) {
            commonValuesTitle.textContent = versions[currentVersion].commonValuesTab.commonValuesTitleText;
        }
    }
    
    // id 보장
    ensureCourseIds(courses);

    // --- 최초 진입 시에만 초기 상태 저장 (버전 복원 후에는 덮어쓰지 않음) ---
    if (!Array.isArray(initialCourses) || initialCourses.length === 0) {
        initialCourses = JSON.parse(JSON.stringify(courses));
        ensureCourseIds(initialCourses);
    }
    
    // initialMatrixData가 비어있으면 현재 matrixData로 초기화
    if (!initialMatrixData || Object.keys(initialMatrixData).length === 0) {
        initialMatrixData = JSON.parse(JSON.stringify(matrixData));
    }
    
    // localStorage에서 deletedCoursesData 로드
    const savedDeletedCoursesData = localStorage.getItem('deletedCoursesData');
    if (savedDeletedCoursesData) {
        try {
            deletedCoursesData = JSON.parse(savedDeletedCoursesData);
            
            // 각 삭제된 과목의 matrixValues가 없으면 초기화
            for (const id in deletedCoursesData) {
                const course = deletedCoursesData[id];
                if (!course.matrixValues) {
                    // matrixData에서 과목명으로 찾아보기
                    if (matrixData[course.courseName]) {
                        course.matrixValues = [...matrixData[course.courseName]];
                    } else {
                        course.matrixValues = new Array(18).fill(0);
                    }
                }
            }
        } catch (e) {
            console.error('Failed to parse deletedCoursesData:', e);
            deletedCoursesData = {};
        }
    }

    loadDesignSettings();

    renderCourses();
    renderMatrix();
    updateStats();
    drawChart();
    drawSubjectTypeChart();
    renderCurriculumTable(); // 이수모형표 렌더링 추가
    // 변경이력 diff 강제 초기화 및 이수모형표 재렌더링 (최초 로딩시 diff 반영 보장)
    getCurrentDiffSummary();
    renderCurriculumTable();
    setupCurriculumDropZones(); // 드롭 영역 설정 추가
    updateCurriculumFontSize(); // 이수모형 폰트 크기 초기화 추가
    renderMatrixExtraTable(); // matrix-extra-table 렌더링 추가
    
    // 공통가치대응 Value 컬럼 이벤트 시스템 초기화
    initializeValueColumnEvents();
    
    // 🔧 공통가치대응 데이터 구조 초기화 (기존 데이터 보존)
    const subjectTypes = ['설계', '디지털', '역사', '이론', '도시', '사회', '기술', '실무', '비교과'];
    subjectTypes.forEach(subjectType => {
        if (!commonValuesCopiedBlocks[subjectType]) {
            commonValuesCopiedBlocks[subjectType] = { value1: [], value2: [], value3: [] };
        } else {
            // 기존 데이터가 있는 경우, value1/2/3 속성만 확인하고 없으면 빈 배열로 초기화
            if (!commonValuesCopiedBlocks[subjectType].value1) {
                commonValuesCopiedBlocks[subjectType].value1 = [];
            }
            if (!commonValuesCopiedBlocks[subjectType].value2) {
                commonValuesCopiedBlocks[subjectType].value2 = [];
            }
            if (!commonValuesCopiedBlocks[subjectType].value3) {
                commonValuesCopiedBlocks[subjectType].value3 = [];
            }
        }
    });
    
    // 🔧 공통가치대응 탭 초기 렌더링 추가
    renderCommonValuesTable();
    
    // 이수모형 탭을 기본으로 시작
    showTab('curriculum');
    updateCurrentVersionDisplay();
    updateAllVersionLabels();
    updateVersionNavigationButtons();
    
    // 저장된 이수모형 글씨 크기 적용
    setTimeout(() => {
        updateCurriculumFontSize();
    }, 100);
    
    // 창 크기 변경 시 차트 재렌더링 및 이수모형 글씨 크기 유지 (디바운싱 적용)
    let resizeTimeout;
    window.addEventListener('resize', () => {
        clearTimeout(resizeTimeout);
        resizeTimeout = setTimeout(() => {
        const activeTab = document.querySelector('.tab.active');
        if (activeTab && activeTab.textContent === '분석 및 통계') {
                drawChart();
                drawSubjectTypeChart();
            }
            
            // 이수모형 탭의 글씨 크기 유지 및 화살표 재그리기
            if (activeTab && activeTab.textContent === '이수모형') {
                updateCurriculumFontSize();
                // 이동된 교과목이 있으면 화살표 재그리기
                const movedCoursesForGhost = getMovedCoursesForGhost();
                if (movedCoursesForGhost.length > 0) {
                    clearMoveArrows();
                    drawMoveArrows(movedCoursesForGhost);
        }
            }
        }, 250); // 디바운싱 시간을 250ms로 설정
    });
    

    // 만약 이수모형 탭이 활성화되어 있다면 diff 반영을 위해 한 번 더 showTab 호출
    setTimeout(() => {
        const curriculumTab = document.getElementById('curriculum');
        if (curriculumTab && curriculumTab.classList.contains('active')) {
            showTab('curriculum');
        }
    }, 200);

    // 모든 렌더링 및 데이터 복원 완료 후 오버레이 숨김
    const overlay = document.getElementById('cloud-loading-overlay');
    if (overlay) overlay.style.display = 'none';
}
